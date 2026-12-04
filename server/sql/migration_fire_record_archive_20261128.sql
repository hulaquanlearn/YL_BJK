-- Preserve inspection records and their evidence while marking expired records as archived.
SET @fire_record_archive_column_sql = (SELECT IF(COUNT(*)=0,'ALTER TABLE fire_records ADD COLUMN archived_at DATETIME DEFAULT NULL','SELECT 1') FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='fire_records' AND COLUMN_NAME='archived_at');
PREPARE fire_record_archive_column_stmt FROM @fire_record_archive_column_sql;
EXECUTE fire_record_archive_column_stmt;
DEALLOCATE PREPARE fire_record_archive_column_stmt;
SET @fire_record_archive_index_sql = (SELECT IF(COUNT(*)=0,'ALTER TABLE fire_records ADD INDEX idx_fire_record_archive (archived_at,actual_checked_at,id)','SELECT 1') FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='fire_records' AND INDEX_NAME='idx_fire_record_archive');
PREPARE fire_record_archive_index_stmt FROM @fire_record_archive_index_sql;
EXECUTE fire_record_archive_index_stmt;
DEALLOCATE PREPARE fire_record_archive_index_stmt;
