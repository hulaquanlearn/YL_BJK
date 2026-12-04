const { readFileSync } = require('node:fs');
const path = require('node:path');
const { dbTime } = require('./fire-inspection');

const BEIJING_OFFSET = 8 * 3600000;
const HOURLY = 3600000;
const BATCH_SIZE = 1000;

async function initializeFireRecordArchiveSchema(db) {
  const sql = readFileSync(path.join(__dirname, '../sql/migration_fire_record_archive_20261128.sql'), 'utf8');
  const statements = sql.replace(/^\s*--.*$/gm, '').split(';').map(statement => statement.trim()).filter(Boolean);
  for (const statement of statements) await db.query(statement);
}

function archiveCutoff(now = new Date()) {
  const local = new Date(now.getTime() + BEIJING_OFFSET);
  const month = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() - 3, 1));
  const year = month.getUTCFullYear(), monthIndex = month.getUTCMonth();
  const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const day = Math.min(local.getUTCDate(), lastDay);
  return dbTime(new Date(Date.UTC(year, monthIndex, day) - BEIJING_OFFSET));
}

async function archiveExpiredFireRecords(db, now = new Date()) {
  const cutoff = archiveCutoff(now);
  let archived = 0, batch;
  do {
    const [result] = await db.query(`
      UPDATE fire_records SET archived_at=UTC_TIMESTAMP()
      WHERE archived_at IS NULL AND actual_checked_at<?
      ORDER BY actual_checked_at,id LIMIT ${BATCH_SIZE}
    `, [cutoff]);
    batch = Number(result.affectedRows);
    archived += batch;
  } while (batch === BATCH_SIZE);
  return { archived, cutoff };
}

function startFireRecordArchive(db, { now = () => new Date(), log = console, intervalMs = HOURLY } = {}) {
  let running = false;
  async function run() {
    if (running) return;
    running = true;
    try {
      const { archived, cutoff } = await archiveExpiredFireRecords(db, now());
      if (archived) log.info(`Archived ${archived} fire inspection records before ${cutoff} UTC`);
    } catch (error) {
      log.error('Fire inspection record archive failed:', error);
    } finally {
      running = false;
    }
  }
  const ready = run();
  const timer = setInterval(run, intervalMs).unref();
  return { ready, stop: () => clearInterval(timer) };
}

module.exports = { archiveCutoff, archiveExpiredFireRecords, initializeFireRecordArchiveSchema, startFireRecordArchive };
