const { ApiError } = require('./utils');
const inspection = require('./professional-inspection');

const records = {
  inspection: {
    table: 'professional_inspection_issues',
    missing: '点检问题不存在',
    columns: {}
  },
  maintenance: {
    table: 'qu_maintenance_records',
    missing: '维修记录不存在',
    columns: {
      deleted_inspection_id: 'BIGINT UNSIGNED NULL',
      deleted_inspection_link_at: 'DATETIME NULL'
    }
  }
};

async function ensureWorkRecordDeletionSchema(db) {
  for (const { table, columns } of Object.values(records)) {
    const [existing] = await db.query(
      'SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=?',
      [table]
    );
    const present = new Set(existing.map(row => row.name));
    const additions = Object.entries({
      deleted_at: 'DATETIME NULL', deleted_by: 'BIGINT UNSIGNED NULL', ...columns
    }).filter(([name]) => !present.has(name));
    if (additions.length) {
      await db.query('ALTER TABLE ' + table + ' ' + additions.map(([name, type]) => 'ADD COLUMN ' + name + ' ' + type).join(', '));
    }
  }
}

async function deleteWorkRecord(pool, kind, user, id) {
  const { table, missing } = records[kind];
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [[actor]] = await connection.query('SELECT role,username,enabled FROM app_users WHERE id=? FOR UPDATE', [user.id]);
    if (actor?.role !== 'admin' || !Number(actor.enabled) ||
        (kind === 'inspection' && !inspection.allowed(actor))) {
      throw new ApiError(403, '仅系统管理员可以删除记录');
    }
    const recordColumns = kind === 'inspection' ? 'deleted_at,workshop_code' : 'deleted_at';
    const [[record]] = await connection.query('SELECT ' + recordColumns + ' FROM ' + table + ' WHERE id=? FOR UPDATE', [id]);
    if (!record) throw new ApiError(404, missing);
    if (kind === 'inspection') inspection.scope(actor, record.workshop_code);
    if (!record.deleted_at) {
      if (kind === 'maintenance') {
        const [[source]] = await connection.query(
          'SELECT issue_id,created_at FROM qu_maintenance_inspection_sources WHERE record_id=? FOR UPDATE', [id]
        );
        if (source) {
          await connection.query(
            'UPDATE qu_maintenance_records SET deleted_inspection_id=?,deleted_inspection_link_at=? WHERE id=?',
            [source.issue_id, source.created_at, id]
          );
          await connection.query('DELETE FROM qu_maintenance_inspection_sources WHERE record_id=?', [id]);
        }
      }
      await connection.query('UPDATE ' + table + ' SET deleted_at=UTC_TIMESTAMP(),deleted_by=? WHERE id=?', [user.id, id]);
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = { ensureWorkRecordDeletionSchema, deleteWorkRecord };
