const { createHash } = require('node:crypto');
const { ApiError } = require('./utils');
const { appendStockRecordDeletionAudit } = require('./stock-record-deletion-schema');

const VISIBLE_MOVEMENT = 'NOT EXISTS (SELECT 1 FROM stock_movement_archive ma WHERE ma.movement_id=sm.id)';

async function readMovements(db, ids, lock = false) {
  const [rows] = await db.query(
    `SELECT CAST(sm.id AS CHAR) AS id, sm.created_at AS createdAt, ${VISIBLE_MOVEMENT} AS visible
     FROM stock_movements sm WHERE sm.id IN (${ids.map(() => '?').join(',')})
     ORDER BY sm.id${lock ? ' FOR UPDATE' : ''}`, ids
  );
  return rows;
}

function describe(ids, rows) {
  const byId = new Map(rows.map(row => [row.id, row]));
  const items = ids.map(id => {
    const row = byId.get(id);
    const reason = !row ? '流水不存在' : Number(row.visible) !== 1 ? '该流水已移入回收记录' : '';
    return { id, canDelete: !reason, reason };
  });
  const canDelete = items.every(item => item.canDelete);
  const reason = canDelete ? '' : ids.length === 1 ? items[0].reason : '部分流水已变化，请重新核对';
  return {
    items, canDelete, reason, movementAction: 'archive', affectedCount: canDelete ? ids.length : 0,
    reviewState: createHash('sha256').update(JSON.stringify([ids, rows])).digest('hex')
  };
}

async function previewMovementArchive(pool, ids) {
  return describe(ids, await readMovements(pool, ids));
}

async function writeMovementArchive(connection, { ids, actor, reason, reviewState }) {
  const detail = { deletedIds: ids, deletedCount: ids.length, movementAction: 'archive' };
  const auditId = await appendStockRecordDeletionAudit(connection, {
    kind: 'stock_movements_archive', id: ids[0], actor, reason, reviewState, detail
  });
  await connection.query('INSERT INTO stock_movement_archive (movement_id, audit_id) VALUES ?', [ids.map(id => [id, auditId])]);
  return { ...detail, auditId };
}

async function archiveReviewedRecords(pool, user, ids, { reviewState, reason }, inspect, write) {
  if (user?.role !== 'admin' || !user.id) throw new ApiError(403, '仅系统管理员可以清理流水');
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [[actor]] = await connection.query(
      'SELECT role, enabled, display_name AS name, username FROM app_users WHERE id=? FOR SHARE', [user.id]
    );
    if (actor?.role !== 'admin' || Number(actor.enabled) !== 1) throw new ApiError(403, '仅系统管理员可以清理流水');
    const review = await inspect(connection, ids, true);
    if (!review.canDelete || review.reviewState !== reviewState) {
      throw new ApiError(409, review.reason || '流水已变化，请重新核对');
    }
    const result = await write(connection, {
      ids, actor: { id: user.id, name: actor.name || actor.username }, reason, reviewState
    });
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    if (['ER_DUP_ENTRY', 'ER_LOCK_DEADLOCK', 'ER_LOCK_WAIT_TIMEOUT'].includes(error.code)) {
      throw new ApiError(409, '流水正在更新，请重新核对');
    }
    throw error;
  } finally {
    connection.release();
  }
}

function archiveMovements(pool, user, ids, options) {
  return archiveReviewedRecords(pool, user, ids, options,
    async (db, keys, lock) => describe(keys, await readMovements(db, keys, lock)), writeMovementArchive);
}

module.exports = { VISIBLE_MOVEMENT, previewMovementArchive, archiveMovements, writeMovementArchive, archiveReviewedRecords };
