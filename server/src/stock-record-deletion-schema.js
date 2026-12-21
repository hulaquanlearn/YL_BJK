async function ensureStockRecordDeletionSchema(db) {
  await db.query(`CREATE TABLE IF NOT EXISTS stock_record_deletion_audit (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    record_kind VARCHAR(32) NOT NULL,
    record_id BIGINT UNSIGNED NOT NULL,
    actor_user_id BIGINT UNSIGNED NOT NULL,
    actor_name VARCHAR(100) NOT NULL,
    reason VARCHAR(300) NOT NULL,
    review_state CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    detail_json JSON NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_stock_deletion_review (record_kind, record_id, actor_user_id, review_state)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  await db.query(`CREATE TABLE IF NOT EXISTS stock_movement_archive (
    movement_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
    audit_id BIGINT UNSIGNED NOT NULL,
    KEY idx_stock_movement_archive_audit (audit_id),
    CONSTRAINT fk_stock_movement_archive_movement FOREIGN KEY (movement_id) REFERENCES stock_movements (id),
    CONSTRAINT fk_stock_movement_archive_audit FOREIGN KEY (audit_id) REFERENCES stock_record_deletion_audit (id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  await db.query(`CREATE TABLE IF NOT EXISTS business_record_archive (
    record_kind VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    record_id BIGINT UNSIGNED NOT NULL,
    audit_id BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (record_kind, record_id),
    KEY idx_business_record_archive_audit (audit_id),
    CONSTRAINT fk_business_record_archive_audit FOREIGN KEY (audit_id) REFERENCES stock_record_deletion_audit (id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
}

async function appendStockRecordDeletionAudit(connection, { kind, id, actor, reason, reviewState, detail }) {
  const [result] = await connection.query(
    `INSERT INTO stock_record_deletion_audit
     (record_kind, record_id, actor_user_id, actor_name, reason, review_state, detail_json, created_at)
     VALUES (?,?,?,?,?,?,?,UTC_TIMESTAMP())`,
    [kind, id, actor.id, actor.name, reason, reviewState, JSON.stringify(detail)]
  );
  return String(result.insertId);
}

module.exports = { ensureStockRecordDeletionSchema, appendStockRecordDeletionAudit };
