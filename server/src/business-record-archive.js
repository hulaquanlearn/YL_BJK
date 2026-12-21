'use strict';

const { createHash } = require('node:crypto');
const { normalizeWorkshopCode, WORKSHOPS } = require('./workshop-scope');
const { appendStockRecordDeletionAudit } = require('./stock-record-deletion-schema');
const { archiveReviewedRecords } = require('./stock-movement-archive');

const sources = {
  inventory_orders: { table: 'inventory_orders', date: 'createTime' },
  model_reviews: { table: 'part_model_reviews', date: 'reviewed_at' }
};
const isBusinessArchive = kind => Object.hasOwn(sources, kind);

function visibleRecord(kind, idColumn) {
  return `NOT EXISTS (SELECT 1 FROM business_record_archive bra
    WHERE bra.record_kind='${kind}' AND bra.record_id=${idColumn})`;
}

async function listBusinessRecords(db, kind, query, page, pageSize) {
  const order = kind === 'inventory_orders';
  const fields = order
    ? `r.inventoryNo AS title, DATE_FORMAT(r.inventoryDate,'%Y-%m-%d') AS recordDate, r.inventoryUser AS actorName, r.approveStatus AS status,
       COALESCE(r.workshop_code,'raw_grain') AS workshopCode,
       (SELECT COUNT(*) FROM inventory_order_items i WHERE i.order_id=r.id) AS itemCount`
    : `COALESCE(m.name,CONCAT('模型 #',r.model_id)) AS title, r.reviewed_at AS recordDate, r.actor_name AS actorName,
       r.status, r.note, m.workshop_code AS workshopCode`;
  const from = order ? 'FROM inventory_orders r' : 'FROM part_model_reviews r LEFT JOIN part_models m ON m.id=r.model_id';
  const filters = [visibleRecord(kind, 'r.id')], params = [];
  const workshop = normalizeWorkshopCode(query.workshopCode);
  if (workshop) {
    filters.push(order ? "COALESCE(r.workshop_code,'raw_grain')=?" : 'm.workshop_code=?');
    params.push(workshop);
  }
  const keyword = String(query.keyword || '').trim().slice(0,160);
  if (keyword) {
    const columns = order ? ['r.inventoryNo','r.inventoryUser'] : ['m.name','r.actor_name','r.note'];
    filters.push('('+columns.map(field => `LOCATE(?,${field})>0`).concat('CAST(r.id AS CHAR)=?').join(' OR ')+')');
    params.push(...columns.map(() => keyword), keyword);
  }
  const where = 'WHERE '+filters.join(' AND ');
  const [[[count]], [rows]] = await Promise.all([
    db.query(`SELECT COUNT(*) AS total ${from} ${where}`, params),
    db.query(`SELECT CAST(r.id AS CHAR) AS id, ${fields} ${from} ${where}
      ORDER BY r.${sources[kind].date} DESC,r.id DESC LIMIT ? OFFSET ?`, [...params,pageSize,(page-1)*pageSize])
  ]);
  const items = rows.map(row => ({ ...row, materialDesc: row.title, canDelete: true,
    workshopName: WORKSHOPS.find(workshop => workshop.code === row.workshopCode)?.name || row.workshopCode }));
  return { items, total:Number(count.total), page, pageSize };
}

async function previewBusinessArchive(db, kind, ids, lock = false) {
  const { table, date } = sources[kind];
  const [rows] = await db.query(
    `SELECT CAST(r.id AS CHAR) AS id, r.${date} AS createdAt, ${visibleRecord(kind, 'r.id')} AS visible
     FROM ${table} r WHERE r.id IN (${ids.map(() => '?').join(',')}) ORDER BY r.id${lock ? ' FOR UPDATE' : ''}`, ids
  );
  const byId = new Map(rows.map(row => [row.id, row]));
  const items = ids.map(id => {
    const row = byId.get(id);
    const reason = !row ? '记录不存在' : Number(row.visible) !== 1 ? '记录已移入回收' : '';
    return { id, canDelete: !reason, reason };
  });
  const canDelete = items.every(item => item.canDelete);
  return {
    items, canDelete, affectedCount: canDelete ? ids.length : 0, archiveAction: 'archive',
    reason: canDelete ? '' : items.find(item => !item.canDelete).reason,
    reviewState: createHash('sha256').update(JSON.stringify([kind, ids, rows])).digest('hex')
  };
}

function archiveBusinessRecords(pool, user, kind, ids, options) {
  return archiveReviewedRecords(pool, user, ids, options,
    (db, keys, lock) => previewBusinessArchive(db, kind, keys, lock),
    async (connection, { ids, actor, reason, reviewState }) => {
      const detail = { deletedIds: ids, deletedCount: ids.length, archiveAction: 'archive' };
      const auditId = await appendStockRecordDeletionAudit(connection, {
        kind, id: ids[0], actor, reason, reviewState, detail
      });
      await connection.query('INSERT INTO business_record_archive (record_kind, record_id, audit_id) VALUES ?',
        [ids.map(id => [kind, id, auditId])]);
      return { ...detail, auditId };
    });
}

module.exports = { isBusinessArchive, visibleRecord, listBusinessRecords, previewBusinessArchive, archiveBusinessRecords };
