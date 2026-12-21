const { readFileSync } = require('node:fs');
const path = require('node:path');
const { dbTime } = require('./fire-inspection');

const BEIJING_OFFSET = 8 * 3600000;
const HOURLY = 3600000;
const F = require('./fire-inspection');
const {cycleMonth, groups, inspect, validateMonth} = require('./fire-month-recycle');
const {parseJson} = require('./utils');

async function initializeFireRecordArchiveSchema(db) {
  const sql = readFileSync(path.join(__dirname, '../sql/migration_fire_record_archive_20261128.sql'), 'utf8');
  const statements = sql.replace(/^\s*--.*$/gm, '').split(';').map(statement => statement.trim()).filter(Boolean);
  for (const statement of statements) await db.query(statement);
}

// The first seven Beijing dates of a month still belong to the grace period.
function retentionWindow(now = new Date()) {
  const local = new Date(now.getTime() + BEIJING_OFFSET);
  const start = Date.UTC(local.getUTCFullYear(), local.getUTCMonth() - (local.getUTCDate() <= 7 ? 1 : 0), 1);
  return {keepFrom: validateMonth(new Date(start).toISOString().slice(0,7)), draftCutoff: dbTime(new Date(start - BEIJING_OFFSET))};
}

async function erase(db, prefix, data, totals) {
  for (const [key, table, column] of groups) {
    const ids = data.selection[key] || [];
    const expected = data.counts[key] || 0;
    if (!Array.isArray(ids) || !Number.isSafeInteger(expected) || expected < 0) throw Error('Invalid retention count');
    let count = 0;
    for(let i=0;i<ids.length;i+=400){
      const batch=ids.slice(i,i+400).map(F.id);
      const [result]=await db.query('DELETE FROM '+prefix+table+' WHERE '+column+' IN (?)',[batch]);
      count+=Number(result.affectedRows);
    }
    if(count!==expected) throw Error('Fire retention scope changed: '+table);
    totals[key]=(totals[key]||0)+count;
  }
}

async function purgeExpiredFireMonths(pool, now = new Date()) {
  const {keepFrom, draftCutoff}=retentionWindow(now);
  const [months]=await pool.query("SELECT DISTINCT m FROM (SELECT "+cycleMonth+" AS m FROM fire_cycles UNION SELECT inspection_month AS m FROM fire_month_recycle_batches) t WHERE m<? ORDER BY m",[keepFrom]);
  const result={keepFrom,months:[],drafts:0};
  for(const row of months){
    const month=validateMonth(row.m);
    if(month>=keepFrom||month>=F.beijingMonth(new Date()))continue;
    const counts=await F.transaction(pool,async db=>{
      const live=await inspect(db,month,true);
      const [batches]=await db.query('SELECT * FROM fire_month_recycle_batches WHERE inspection_month=? FOR UPDATE',[month]);
      const totals={};
      if(live.cycleIds.length!==live.counts.cycles)throw Error('Current cycle protected');
      await erase(db,'',live,totals);
      for(const batch of batches){
        if(!batch.restored_at){
          const data=parseJson(batch.manifest_json,{});
          if(data.month!==month||!data.selection||!data.counts)throw Error('Invalid recycle month');
          await erase(db,'recycle_',data,totals);
        }
        await db.query('DELETE FROM fire_month_recycle_batches WHERE id=? AND inspection_month=?',[batch.id,month]);
      }
      return totals;
    },{serializeImport:true});
    result.months.push({month,counts});
  }
  // Unsubmitted and discarded uploads have no cycle. Never date-filter an attached photo.
  let count;
  do{
    const [batch]=await pool.query('DELETE FROM fire_photos WHERE record_id IS NULL AND issue_id IS NULL AND issue_event_id IS NULL AND created_at<? ORDER BY id LIMIT 100',[draftCutoff]);
    count=Number(batch.affectedRows);result.drafts+=count;
  }while(count===100);
  return result;
}

function startFireRecordArchive(db, { now = () => new Date(), log = console, intervalMs = HOURLY, purge=purgeExpiredFireMonths } = {}) {
  let running = false;
  async function run() {
    if (running) return;
    running = true;
    try {
      const summary=await purge(db,now());
      if(summary.months.length||summary.drafts)log.info('Fire monthly retention',JSON.stringify(summary));
    } catch (error) {
      log.error('Fire monthly retention failed:', error);
    } finally {
      running = false;
    }
  }
  const ready = run();
  const timer = setInterval(run, intervalMs).unref();
  return { ready, stop: () => clearInterval(timer) };
}

module.exports = { retentionWindow, purgeExpiredFireMonths, initializeFireRecordArchiveSchema, startFireRecordArchive };
