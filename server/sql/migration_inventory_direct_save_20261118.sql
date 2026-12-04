-- Only change the default for new count records. Preserve all historical records.
ALTER TABLE inventory_orders ALTER COLUMN approveStatus SET DEFAULT '已完成';
