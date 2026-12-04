// NULL expiry represents an explicitly persistent native App session.
async function ensureSessionSchema(connection) {
  const [[column]] = await connection.query(
    `SELECT IS_NULLABLE AS nullable FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='app_sessions' AND COLUMN_NAME='expires_at'`
  );
  if (column?.nullable === 'NO') {
    await connection.query('ALTER TABLE app_sessions MODIFY COLUMN expires_at DATETIME NULL DEFAULT NULL');
  }
}

module.exports = { ensureSessionSchema };
