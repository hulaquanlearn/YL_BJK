const express = require('express');
const { pool } = require('../db');
const { ApiError, asyncHandler, positiveInt, toPart } = require('../utils');
const { normalizeWorkshopCode, assertWorkshopWrite, requireAnyWorkshopEditor, partsReadScope } = require('../workshop-scope');
const { parseInventoryId } = require('../inventory-guards');
const { PRICE_SQL, parseInventoryPrice } = require('../inventory-price');
const { summarizeDataQuality, ISSUE_DEFINITIONS } = require('../data-quality');
const { parseMovementMetadata, movementReasonOptions, assertMovementAssociations } = require('../movement-metadata');
const { warehouseJoin } = require('../warehouse-join');

const router = express.Router();

const QUALITY_SELECT = `SELECT i.id, p.id AS partId, p.code AS materialCode, p.name AS materialDesc,
  p.spec, COALESCE(NULLIF(TRIM(i.unit_override), ''), NULLIF(TRIM(p.unit), '')) AS unit,
  COALESCE(i.safety_stock_override, p.safety_stock) AS reorderPoint,
  COALESCE(i.max_stock_override, p.max_stock) AS maxStock,
  ${PRICE_SQL} AS price,
  i.quantity AS totalStock, i.warehouse AS warehouseArea,
  COALESCE(i.workshop_code, w.workshop_code, 'raw_grain') AS workshopCode,
  COALESCE(w.name, i.warehouse) AS warehouseAreaName, i.location AS locationCode,
  i.location_type AS locationType, i.location_note AS locationNote,
  i.shelf, i.direction AS position, i.layer, i.slot AS location,
  i.last_inventory_date AS lastInventoryDate, COALESCE(dup.duplicateCount, 1) AS duplicateCount
  FROM inventory i
  INNER JOIN parts p ON p.id = i.part_id
  ${warehouseJoin()}
  LEFT JOIN (
    SELECT code, workshop_code, COUNT(*) AS duplicateCount FROM parts WHERE COALESCE(active, 1) = 1 GROUP BY workshop_code, code HAVING COUNT(*) > 1
  ) dup ON dup.code = p.code AND dup.workshop_code=p.workshop_code
  WHERE COALESCE(i.active, 1) = 1 AND COALESCE(p.active, 1) = 1`;

function makeNo(prefix) {
  const now = new Date();
  const digits = now.toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);
  return `${prefix}-${digits}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

function optionalText(value, maxLength = 500) {
  const text = String(value ?? '').trim();
  if (!text) return null;
  if (text.length > maxLength) throw new ApiError(400, `文本不能超过${maxLength}个字符`);
  return text;
}

function optionalNumber(value, field, { min = 0, max = Number.POSITIVE_INFINITY } = {}) {
  if (value === '' || value === null || value === undefined) return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < min || number > max) throw new ApiError(400, `${field}必须是${min}至${max === Number.POSITIVE_INFINITY ? '有效上限' : max}之间的数字`);
  return number;
}

function requiredQuantity(value) {
  if (!['number','string'].includes(typeof value)
    || (typeof value === 'string' && !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim()))) {
    throw new ApiError(400, '数量必须是大于0的有效数字');
  }
  const quantity = Number(value);
  if (!Number.isFinite(quantity) || quantity < 0.0001) throw new ApiError(400, '数量必须是大于等于0.0001的有效数字');
  return quantity;
}

router.get('/movement-reasons', (_req, res) => {
  res.json({ success: true, data: movementReasonOptions() });
});

// Keep the six shared inventory filters before profiling, so KPI drill-downs
// and quality percentages use the same population as inventory/statistics.
function buildQualityScope(query) {
  const conditions = [];
  const params = [];
  const safetyStock = 'COALESCE(i.safety_stock_override, p.safety_stock)';
  if (query.workshopCode) {
    conditions.push("COALESCE(i.workshop_code, w.workshop_code, 'raw_grain') = ?");
    params.push(normalizeWorkshopCode(query.workshopCode));
  }
  if (query.warehouseAreaName) {
    conditions.push('(w.name = ? OR i.warehouse = ?)');
    params.push(query.warehouseAreaName, query.warehouseAreaName);
  }
  if (query.partType) {
    conditions.push("COALESCE(NULLIF(TRIM(p.part_type), ''), '未填写') = ?");
    params.push(String(query.partType).trim());
  }
  if (query.searchKeyword) {
    conditions.push(`(p.name LIKE ? OR p.code LIKE ? OR p.spec LIKE ? OR p.brand LIKE ?
      OR p.part_type LIKE ? OR p.usage_description LIKE ? OR i.location LIKE ? OR i.location_note LIKE ?
      OR i.warehouse LIKE ? OR w.name LIKE ?
      OR CONVERT(CAST(i.shelf AS CHAR) USING utf8mb4) COLLATE utf8mb4_general_ci LIKE ? OR CONVERT(CAST(i.layer AS CHAR) USING utf8mb4) COLLATE utf8mb4_general_ci LIKE ?
      OR CONVERT(CAST(i.direction AS CHAR) USING utf8mb4) COLLATE utf8mb4_general_ci LIKE ? OR CONVERT(CAST(i.slot AS CHAR) USING utf8mb4) COLLATE utf8mb4_general_ci LIKE ?)`);
    params.push(...Array(14).fill(`%${String(query.searchKeyword).trim()}%`));
  }
  if (query.lowStock === '1' || query.lowStock === 'true') {
    conditions.push(`${safetyStock} IS NOT NULL AND i.quantity <= ${safetyStock}`);
  }
  if (query.stockStatus === 'zero') conditions.push('i.quantity <= 0');
  else if (query.stockStatus === 'low') conditions.push(`i.quantity > 0 AND ${safetyStock} IS NOT NULL AND i.quantity <= ${safetyStock}`);
  else if (query.stockStatus === 'normal') conditions.push(`i.quantity > 0 AND ${safetyStock} IS NOT NULL AND i.quantity > ${safetyStock}`);
  else if (query.stockStatus === 'unconfigured') conditions.push(`i.quantity > 0 AND ${safetyStock} IS NULL`);
  return { sql: conditions.length ? ` AND ${conditions.join(' AND ')}` : '', params };
}

router.get('/data-quality', asyncHandler(async (req, res) => {
  const page = positiveInt(req.query.page, 1, 100000);
  const pageSize = positiveInt(req.query.pageSize, 30, 200);
  const scope = buildQualityScope({ ...req.query, workshopCode: partsReadScope(req.user, req.query.workshopCode) });
  const [rows] = await pool.query(`${QUALITY_SELECT}${scope.sql}`, scope.params);
  const profile = summarizeDataQuality(rows);
  const issueType = Object.prototype.hasOwnProperty.call(ISSUE_DEFINITIONS, req.query.issueType)
    ? req.query.issueType : '';
  const filtered = profile.records.filter(row => !issueType || row.issues.includes(issueType));
  const offset = (page - 1) * pageSize;
  res.json({
    success: true,
    data: filtered.slice(offset, offset + pageSize).map(row => ({ ...toPart(row), issueDetails: row.issues.map(key => ({ key, ...ISSUE_DEFINITIONS[key] })) })),
    total: filtered.length,
    page,
    pageSize,
    summary: {
      total: profile.total,
      affected: profile.affected,
      healthy: profile.healthy,
      qualityRate: profile.qualityRate,
      issueGroups: profile.issueGroups,
      generatedAt: new Date().toISOString()
    }
  });
}));

router.patch('/parts/:id/config', requireAnyWorkshopEditor, asyncHandler(async (req, res) => {
  const inventoryId = parseInventoryId(req.params.id);
  const data = req.body || {};
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    if (data.partial === true) {
      const [[row]] = await connection.query(`SELECT i.workshop_code AS workshopCode,
        p.safety_stock AS defaultReorderPoint, p.max_stock AS defaultMaxStock,
        COALESCE(i.safety_stock_override,p.safety_stock) AS reorderPoint,
        COALESCE(i.max_stock_override,p.max_stock) AS maxStock,
        ${PRICE_SQL} AS price
        FROM inventory i JOIN parts p ON p.id=i.part_id
        WHERE i.id=? AND COALESCE(i.active,1)=1 AND COALESCE(p.active,1)=1 FOR UPDATE`, [inventoryId]);
      if (!row) throw new ApiError(404, '库存记录不存在');
      assertWorkshopWrite(req.user, row.workshopCode);
      if (data.onlyMissingPrice === true && row.price != null) throw new ApiError(409, '单价已由其他人维护，请刷新');
      const parsers = {
        unit: ['unit_override', value => optionalText(value, 30)],
        price: ['price_override', parseInventoryPrice],
        reorderPoint: ['safety_stock_override', value => optionalNumber(value, '订购点')],
        maxStock: ['max_stock_override', value => optionalNumber(value, '最高储备')],
        locationType: ['location_type', value => value === 'free_text' ? 'free_text' : 'shelf'],
        locationNote: ['location_note', value => optionalText(value, 300)],
        locationCode: ['location', value => optionalText(value, 100)],
        shelf: ['shelf', value => optionalNumber(value, '货架号', { min: 1, max: 99 })],
        position: ['direction', value => optionalNumber(value, '方位', { min: 1, max: 2 })],
        layer: ['layer', value => optionalNumber(value, '层数', { min: 1, max: 4 })],
        location: ['slot', value => optionalNumber(value, '货位', { min: 1, max: 99 })]
      };
      const fields = Object.keys(parsers).filter(key => Object.hasOwn(data, key));
      if (!fields.length) throw new ApiError(400, '请选择要修复的字段');
      const values = Object.fromEntries(fields.map(key => [key, parsers[key][1](data[key])]));
      if (fields.includes('reorderPoint') || fields.includes('maxStock')) {
        const reorderPoint = Object.hasOwn(values, 'reorderPoint') ? values.reorderPoint ?? row.defaultReorderPoint : row.reorderPoint;
        const maxStock = Object.hasOwn(values, 'maxStock') ? values.maxStock ?? row.defaultMaxStock : row.maxStock;
        if (reorderPoint != null && maxStock != null && Number(maxStock) < Number(reorderPoint)) {
          throw new ApiError(400, '最高储备不能低于订购点');
        }
      }
      const assignments = fields.map(key => `${parsers[key][0]} = ?`);
      if (fields.includes('price')) assignments.push('price_is_explicit = 1');
      await connection.query(`UPDATE inventory SET ${assignments.join(', ')} WHERE id = ?`, [...Object.values(values), inventoryId]);
      await connection.commit();
      return res.json({ success: true, msg: '质量问题配置已保存' });
    }
    const [rows] = await connection.query('SELECT part_id, workshop_code AS workshopCode FROM inventory WHERE id = ? FOR UPDATE', [inventoryId]);
    if (!rows.length) throw new ApiError(404, '库存记录不存在');
    assertWorkshopWrite(req.user, rows[0].workshopCode);
    const reorderPoint = optionalNumber(data.reorderPoint, '订购点');
    const maxStock = optionalNumber(data.maxStock, '最高储备');
    if (reorderPoint !== null && maxStock !== null && maxStock < reorderPoint) throw new ApiError(400, '最高储备不能低于订购点');
    const hasPrice = Object.hasOwn(data, 'price');
    const price = hasPrice ? [parseInventoryPrice(data.price)] : [];
    await connection.query(
      `UPDATE inventory
       SET unit_override = ?, safety_stock_override = ?, max_stock_override = ?,
           location_type = ?, location_note = ?, location = ?, shelf = ?, direction = ?, layer = ?, slot = ?${hasPrice ? ',price_override=?,price_is_explicit=1' : ''}
       WHERE id = ?`,
      [optionalText(data.unit, 30), reorderPoint, maxStock,
        data.locationType === 'free_text' ? 'free_text' : 'shelf', optionalText(data.locationNote, 300), optionalText(data.locationCode, 100),
        optionalNumber(data.shelf, '货架号', { min: 1, max: 99 }), optionalNumber(data.position, '方位', { min: 1, max: 2 }), optionalNumber(data.layer, '层数', { min: 1, max: 4 }), optionalNumber(data.location, '货位', { min: 1, max: 99 }), ...price, inventoryId]
    );
    await connection.commit();
    res.json({ success: true, msg: '质量问题配置已保存' });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
}));

router.post('/stock-movements/batch', requireAnyWorkshopEditor, asyncHandler(async (req, res) => {
  const type = req.body?.type;
  const metadata = parseMovementMetadata(type, req.body || {});
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  if (!items.length || items.length > 100) throw new ApiError(400, '请选择1至100条库存记录');
  const normalized = items.map(item => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new ApiError(400, '批量库存条目格式无效');
    return {inventoryId:parseInventoryId(item.inventoryId),quantity:requiredQuantity(item.quantity)};
  });
  if (new Set(normalized.map(item => item.inventoryId)).size !== normalized.length) throw new ApiError(400, '批量操作不能包含重复备件');
  const batchNo = metadata.batchNo || makeNo('PL');
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    assertMovementAssociations(metadata);
    const ids = normalized.map(item => item.inventoryId).sort((a, b) => a - b);
    const [rows] = await connection.query(
      `SELECT i.id, i.quantity, i.workshop_code AS workshopCode
       FROM inventory i
       INNER JOIN parts p ON p.id = i.part_id
       WHERE i.id IN (${ids.map(() => '?').join(',')})
         AND COALESCE(i.active,1)=1 AND COALESCE(p.active,1)=1
       FOR UPDATE`,
      ids
    );
    if (rows.length !== ids.length) throw new ApiError(404, '部分库存记录不存在或已停用');
    rows.forEach(row => assertWorkshopWrite(req.user, row.workshopCode));
    const stocks = new Map(rows.map(row => [Number(row.id), Number(row.quantity) || 0]));
    for (const item of normalized) {
      const before = stocks.get(item.inventoryId);
      const after = type === 'in' ? before + item.quantity : before - item.quantity;
      if (after < 0) throw new ApiError(400, `库存记录${item.inventoryId}库存不足`);
      await connection.query('UPDATE inventory SET quantity=? WHERE id=?', [after, item.inventoryId]);
      await connection.query(
        `INSERT INTO stock_movements
         (inventory_id, movement_type, quantity, before_quantity, after_quantity, reason, reason_code,
          department, recipient, equipment_id, maintenance_order_id, batch_no, operator_user_id, operator_name)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [item.inventoryId, type, item.quantity, before, after, metadata.reason, metadata.reasonCode,
          metadata.department, metadata.recipient, metadata.equipmentId, metadata.maintenanceOrderId,
          batchNo, req.user.id, req.user.displayName]
      );
    }
    await connection.commit();
    res.json({ success: true, msg: `已完成${normalized.length}条批量${type === 'in' ? '入库' : '出库'}`, data: { batchNo } });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
}));

module.exports = router;
