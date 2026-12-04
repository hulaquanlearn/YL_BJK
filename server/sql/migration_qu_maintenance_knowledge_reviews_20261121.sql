CREATE TABLE IF NOT EXISTS qu_maintenance_knowledge_reviews (
  fingerprint CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  source_record_id BIGINT UNSIGNED NOT NULL,
  decision VARCHAR(12) CHARACTER SET ascii NOT NULL,
  entry_id BIGINT UNSIGNED DEFAULT NULL,
  entry_revision INT UNSIGNED DEFAULT NULL,
  reviewer_id BIGINT UNSIGNED NOT NULL,
  reviewed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_qu_maintenance_knowledge_entry(entry_id,source_record_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
