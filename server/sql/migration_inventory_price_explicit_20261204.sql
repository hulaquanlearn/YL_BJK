-- Keep current effective prices and distinguish inherited prices from explicit blanks.
SET @inventory_price_lock_timeout = @@SESSION.lock_wait_timeout;
SET SESSION lock_wait_timeout = 5;
SET @sql = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='inventory' AND COLUMN_NAME='price_is_explicit') = 0,
  'ALTER TABLE inventory ADD COLUMN price_is_explicit TINYINT(1) NOT NULL DEFAULT 0 COMMENT ''1=按库存行的单价记录，空值为未维护；0=按旧单价规则'', ALGORITHM=INSTANT',
  'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET SESSION lock_wait_timeout = @inventory_price_lock_timeout;
