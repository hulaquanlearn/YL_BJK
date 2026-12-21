-- 单条手工出入库冲销链。原流水与反向流水均保留。
CREATE TABLE IF NOT EXISTS stock_movement_voids (
  movement_id BIGINT UNSIGNED NOT NULL,
  reversal_id BIGINT UNSIGNED NOT NULL,
  voided_by BIGINT UNSIGNED NOT NULL,
  voided_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  reason VARCHAR(300) NOT NULL,
  PRIMARY KEY (movement_id),
  UNIQUE KEY uk_stock_movement_voids_reversal (reversal_id),
  CONSTRAINT fk_stock_movement_voids_source FOREIGN KEY (movement_id) REFERENCES stock_movements (id),
  CONSTRAINT fk_stock_movement_voids_reversal FOREIGN KEY (reversal_id) REFERENCES stock_movements (id),
  CONSTRAINT chk_stock_movement_voids_pair CHECK (movement_id <> reversal_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 共享的库存、备件和出入库删除审计。
CREATE TABLE IF NOT EXISTS stock_record_deletion_audit (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
