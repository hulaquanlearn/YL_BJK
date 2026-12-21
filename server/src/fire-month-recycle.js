const { createHash, randomUUID } = require('node:crypto');
const F = require('./fire-inspection');
const { parseJson } = require('./utils');

const cycleMonth = "COALESCE(inspection_month,DATE_FORMAT(DATE_ADD(created_at, INTERVAL 8 HOUR),'%Y-%m'))";
const groups = [
  ['photos', 'fire_photos', 'id'],
  ['events', 'fire_issue_events', 'id'],
  ['issues', 'fire_issues', 'id'],
  ['assetChecks', 'fire_record_assets', 'record_id'],
  ['records', 'fire_records', 'id'],
  ['snapshots', 'fire_cycle_points', 'cycle_id'],
  ['cycles', 'fire_cycles', 'id']
];

function checkAdmin(user) {
  if (user?.role !== 'admin') F.fail(403, '仅系统管理员可清除消防点检数据');
}

function validateMonth(value) {
  if (typeof value !== 'string' || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(value)) F.fail(400, '请选择有效的点检月份');
  return value;
}

async function ensureSchema(db) {
  await db.query(`CREATE TABLE IF NOT EXISTS fire_month_recycle_batches (
    id CHAR(36) CHARACTER SET ascii PRIMARY KEY, inspection_month CHAR(7) NOT NULL,
    actor_id BIGINT UNSIGNED NOT NULL, manifest_json JSON NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, restored_at DATETIME DEFAULT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`);
  for (const [, table] of groups) {
    if (table === 'fire_record_assets') {
      await db.query(`CREATE TABLE IF NOT EXISTS recycle_fire_record_assets (
        cycle_id BIGINT UNSIGNED NOT NULL, point_id BIGINT UNSIGNED NOT NULL, asset_id BIGINT UNSIGNED NOT NULL,
        record_id BIGINT UNSIGNED NOT NULL, result VARCHAR(20) NOT NULL, PRIMARY KEY(record_id,asset_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`);
    } else await db.query(`CREATE TABLE IF NOT EXISTS recycle_${table} LIKE ${table}`);
  }
}

async function months(db, user) {
  checkAdmin(user);
  const [rows] = await db.query(`WITH cycle_months AS (
    SELECT id,${cycleMonth} AS month FROM fire_cycles
  ), record_months AS (
    SELECT r.id,c.month FROM fire_records r JOIN cycle_months c ON c.id=r.cycle_id
  ), issue_months AS (
    SELECT i.id,r.month FROM fire_issues i JOIN record_months r ON r.id=i.record_id
  ), event_months AS (
    SELECT e.id,i.month FROM fire_issue_events e JOIN issue_months i ON i.id=e.issue_id
  ), photo_months AS (
    SELECT COALESCE(r.month,i.month,e.month) AS month FROM fire_photos p
    LEFT JOIN record_months r ON r.id=p.record_id
    LEFT JOIN issue_months i ON i.id=p.issue_id
    LEFT JOIN event_months e ON e.id=p.issue_event_id
  ), counts AS (
    SELECT month,0 records,0 issues,0 events,0 photos FROM cycle_months
    UNION ALL SELECT month,COUNT(*),0,0,0 FROM record_months GROUP BY month
    UNION ALL SELECT month,0,COUNT(*),0,0 FROM issue_months GROUP BY month
    UNION ALL SELECT month,0,0,COUNT(*),0 FROM event_months GROUP BY month
    UNION ALL SELECT month,0,0,0,COUNT(*) FROM photo_months GROUP BY month
  )
  SELECT month,SUM(records) AS records,SUM(issues) AS issues,SUM(events) AS events,SUM(photos) AS photos
  FROM counts WHERE month IS NOT NULL GROUP BY month ORDER BY month DESC`);
  return rows.map(row => ({ month: row.month, records: Number(row.records), issues: Number(row.issues),
    events: Number(row.events), photos: Number(row.photos) }));
}

async function inspect(db, month, locked) {
  const lock = locked ? ' FOR UPDATE' : '';
  const query = async (sql, params) => (await db.query(sql + lock, params))[0];
  const cycles = await query(`SELECT id FROM fire_cycles WHERE ${cycleMonth}=? ORDER BY id`, [month]);
  const entries = { records: [], assetChecks: [], issues: [], events: [], photos: [], snapshots: [], cycles: [] };
  const ids = rows => rows.map(row => row.id);
  if (cycles.length) {
    const cycleIds = ids(cycles);
    entries.records = await query('SELECT id,archived_at,cycle_id FROM fire_records WHERE cycle_id IN (?) ORDER BY id', [cycleIds]);
    if (month !== F.beijingMonth(new Date())) {
      entries.cycles = cycles;
      entries.snapshots = await query('SELECT cycle_id,point_id,area_id FROM fire_cycle_points WHERE cycle_id IN (?) ORDER BY cycle_id,point_id', [cycleIds]);
    }
  }
  if (entries.records.length) {
    const records = ids(entries.records);
    entries.assetChecks = await query('SELECT record_id,asset_id,result FROM fire_record_assets WHERE record_id IN (?) ORDER BY record_id,asset_id', [records]);
    entries.issues = await query('SELECT id,status FROM fire_issues WHERE record_id IN (?) ORDER BY id', [records]);
    const issues = ids(entries.issues);
    if (issues.length) entries.events = await query('SELECT id FROM fire_issue_events WHERE issue_id IN (?) ORDER BY id', [issues]);
    const photoFilters = ['record_id IN (?)'];
    const photoParams = [records];
    if (issues.length) { photoFilters.push('issue_id IN (?)'); photoParams.push(issues); }
    if (entries.events.length) { photoFilters.push('issue_event_id IN (?)'); photoParams.push(ids(entries.events)); }
    entries.photos = await query(`SELECT id,byte_size,discarded_at FROM fire_photos WHERE ${photoFilters.join(' OR ')} ORDER BY id`, photoParams);
  }
  const counts = Object.fromEntries(Object.entries(entries).map(([key, rows]) => [key, rows.length]));
  const selection = Object.fromEntries(groups.map(([key, , column]) => [key, [...new Set(entries[key].map(row => row[column]))]]));
  const cycleIds = ids(cycles);
  const revision = createHash('sha256').update(JSON.stringify([month, cycleIds, entries])).digest('hex');
  return { month, counts, selection, cycleIds, revision };
}

async function preview(pool, user, month) {
  checkAdmin(user);
  const { selection, cycleIds, ...summary } = await F.transaction(pool, db => inspect(db, validateMonth(month), false));
  return summary;
}

async function transfer(db, source, destination, column, ids, expected) {
  if (!ids.length) return;
  const [copy] = await db.query(`INSERT INTO ${destination} SELECT * FROM ${source} WHERE ${column} IN (?)`, [ids]);
  if (Number(copy.affectedRows) !== expected) F.fail(409, '备份数量与预览不一致，操作已撤回');
  const [remove] = await db.query(`DELETE FROM ${source} WHERE ${column} IN (?)`, [ids]);
  if (Number(remove.affectedRows) !== expected) F.fail(409, '在用记录已变化，操作已撤回');
}

async function clear(pool, user, value, revision) {
  checkAdmin(user);
  const month = validateMonth(value);
  if (typeof revision !== 'string' || !/^[\da-f]{64}$/.test(revision)) F.fail(400, '请先核对清除预览');
  return F.transaction(pool, async db => {
    const data = await inspect(db, month, true);
    if (data.revision !== revision) F.fail(409, '该月份的记录已变化，请重新预览');
    if (!data.counts.records && !data.counts.cycles) return { month, counts: data.counts };
    const batchId = randomUUID();
    for (const [key, table, column] of groups) {
      await transfer(db, table, 'recycle_' + table, column, data.selection[key], data.counts[key]);
    }
    await db.query('INSERT INTO fire_month_recycle_batches(id,inspection_month,actor_id,manifest_json) VALUES(?,?,?,?)',
      [batchId, month, F.id(user.id), JSON.stringify(data)]);
    await db.query('INSERT INTO fire_admin_events(actor_id,action,detail_json) VALUES(?,?,?)',
      [user.id, 'inspection_month_recycled', JSON.stringify({ month, batchId, counts: data.counts })]);
    return { month, batchId, counts: data.counts };
  });
}

async function restore(pool, user, batchId) {
  checkAdmin(user);
  return F.transaction(pool, async db => {
    const [[batch]] = await db.query('SELECT * FROM fire_month_recycle_batches WHERE id=? FOR UPDATE', [batchId]);
    if (!batch || batch.restored_at) F.fail(404, '可恢复批次不存在');
    const { month, selection, counts, cycleIds } = parseJson(batch.manifest_json, {});
    const live = await inspect(db, month, true);
    if (!counts.cycles && cycleIds?.some(id => !live.cycleIds.includes(id))) F.fail(409, '请先恢复该月份的点检范围');
    if (!counts.cycles && !live.cycleIds.length && counts.records) F.fail(409, '请先恢复该月份的点检范围');
    for (const [key, table, column] of [...groups].reverse()) {
      await transfer(db, 'recycle_' + table, table, column, selection[key] || [], counts[key] || 0);
    }
    await db.query('UPDATE fire_month_recycle_batches SET restored_at=UTC_TIMESTAMP() WHERE id=?', [batchId]);
    await db.query('INSERT INTO fire_admin_events(actor_id,action,detail_json) VALUES(?,?,?)',
      [user.id, 'inspection_month_restored', JSON.stringify({ month, batchId, counts })]);
    return { month, batchId, counts };
  });
}

module.exports = { ensureSchema, months, preview, clear, restore, cycleMonth, groups, inspect, validateMonth };
