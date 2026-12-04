'use strict';

// A material code identifies a part within a workshop. Existing part IDs,
// inventory IDs and model/image references are preserved by this migration.
async function ensureWorkshopPartsSchema(db) {
  const [[column]] = await db.query("SELECT COUNT(*) AS total FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='parts' AND COLUMN_NAME='workshop_code'");
  if (!Number(column.total)) {
    const [shared] = await db.query("SELECT part_id FROM inventory GROUP BY part_id HAVING COUNT(DISTINCT COALESCE(workshop_code,'raw_grain'))>1 LIMIT 1");
    if (shared.length) throw new Error('存在跨车间共用物料，请先核对拆分后再启用车间独立主档');
    await db.query("ALTER TABLE parts ADD COLUMN workshop_code VARCHAR(30) NOT NULL DEFAULT 'raw_grain'");
    await db.query("UPDATE parts p JOIN (SELECT part_id,MIN(COALESCE(workshop_code,'raw_grain')) AS workshop_code FROM inventory GROUP BY part_id) owners ON owners.part_id=p.id SET p.workshop_code=owners.workshop_code WHERE p.workshop_code<>owners.workshop_code");
  }
  const [indexes] = await db.query("SELECT INDEX_NAME AS indexName,GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS columnsList FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='parts' AND NON_UNIQUE=0 GROUP BY INDEX_NAME");
  if (!indexes.some(index => index.columnsList === 'workshop_code,code')) {
    await db.query('ALTER TABLE parts ADD UNIQUE KEY uk_parts_workshop_code(workshop_code,code)');
  }
  for (const index of indexes.filter(index => index.columnsList === 'code')) {
    await db.query('ALTER TABLE parts DROP INDEX `' + index.indexName.replace(/`/g, '``') + '`');
  }
}

module.exports = { ensureWorkshopPartsSchema };
