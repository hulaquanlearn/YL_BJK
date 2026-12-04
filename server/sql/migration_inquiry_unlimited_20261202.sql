-- Grant an account unlimited intelligent inquiry separately from its role and workshop.
SET @inquiry_unlimited_sql = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE app_users ADD COLUMN inquiry_unlimited TINYINT(1) NOT NULL DEFAULT 0',
    'SELECT 1')
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'app_users' AND COLUMN_NAME = 'inquiry_unlimited'
);
PREPARE inquiry_unlimited_stmt FROM @inquiry_unlimited_sql;
EXECUTE inquiry_unlimited_stmt;
DEALLOCATE PREPARE inquiry_unlimited_stmt;
