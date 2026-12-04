-- 结构化流水与历史关联兼容。
-- 仅做增量 CREATE/ALTER，不包含 DROP/TRUNCATE/DELETE，不改写现有库存数量。
USE spare_parts;

SET @db_name = DATABASE();

-- 设备型号与备件功能已退役。只保留既有关系数据，新安装不建立关系表。

SET @sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db_name AND TABLE_NAME='stock_movements' AND COLUMN_NAME='reason_code')=0,
  'ALTER TABLE stock_movements ADD COLUMN reason_code VARCHAR(50) DEFAULT NULL AFTER reason', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db_name AND TABLE_NAME='stock_movements' AND COLUMN_NAME='department')=0,
  'ALTER TABLE stock_movements ADD COLUMN department VARCHAR(100) DEFAULT NULL AFTER reason_code', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db_name AND TABLE_NAME='stock_movements' AND COLUMN_NAME='recipient')=0,
  'ALTER TABLE stock_movements ADD COLUMN recipient VARCHAR(50) DEFAULT NULL AFTER department', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db_name AND TABLE_NAME='stock_movements' AND COLUMN_NAME='equipment_id')=0,
  'ALTER TABLE stock_movements ADD COLUMN equipment_id BIGINT UNSIGNED DEFAULT NULL AFTER recipient', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db_name AND TABLE_NAME='stock_movements' AND COLUMN_NAME='maintenance_order_id')=0,
  'ALTER TABLE stock_movements ADD COLUMN maintenance_order_id BIGINT UNSIGNED DEFAULT NULL AFTER equipment_id', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db_name AND TABLE_NAME='stock_movements' AND COLUMN_NAME='batch_no')=0,
  'ALTER TABLE stock_movements ADD COLUMN batch_no VARCHAR(100) DEFAULT NULL AFTER maintenance_order_id', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql = IF((SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=@db_name AND TABLE_NAME='stock_movements' AND INDEX_NAME='idx_stock_movements_reason_time')=0,
  'ALTER TABLE stock_movements ADD KEY idx_stock_movements_reason_time (reason_code, created_at)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
