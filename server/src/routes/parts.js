const express = require('express');
const crypto = require('crypto');
const { createWarehouseArea, listWarehouseAreas } = require('../warehouse-areas');
const { compareBusinessNames } = require('../business-order');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const ExcelJS = require('exceljs');
const { readSheet: readXlsxFile } = require('read-excel-file/node');
const config = require('../config');
const { pool } = require('../db');
const { ApiError, asyncHandler, positiveInt, toPart } = require('../utils');
const {
  parseInventoryId,
  parseNonNegativeQuantity
} = require('../inventory-guards');
const {
  requireAnyWorkshopEditor,
  assertWorkshopWrite,
  normalizeWorkshopCode,
  workshopForRole,
  partsReadScope,
  WORKSHOPS
} = require('../workshop-scope');
const { formatUnitTotals, buildAreaStats } = require('../stats-summary');
const { toMovement, toMovementDetail, MOVEMENT_VOID_JOINS, MOVEMENT_VOID_FIELDS, ACTIVE_MOVEMENT } = require('../stock-movements');
const { VISIBLE_MOVEMENT } = require('../stock-movement-archive');
const { visibleRecord } = require('../business-record-archive');
const { parseMovementMetadata, assertMovementAssociations } = require('../movement-metadata');
const { buildReplenishmentItem } = require('../replenishment');
const { buildMovementTrend } = require('../dashboard-stats');
const { workshopImportSchema, makePartsTemplate, makePartsErrorWorkbook, makeModelBindingsTemplate, sendXlsx } = require('../import-workbook');
const { duplicateLocationErrors, duplicateMaterialCodeErrors, quLedgerErrors } = require('../part-import-validation');
const { changedSharedDescriptors } = require('../part-import-identity');
const { deleteParts } = require('../part-deletion');
const { modelId, assertModelWrite, bindPartModel, validateLedgerModels } = require('../model-bindings');
const { readModelLedger, planModelLedger } = require('../model-ledger-import');
const { assertAssetScope, withPartAssetWrite } = require('../part-asset-permissions');
const { summarizeInventory, summarizeInventoryScopes } = require('../inventory-metrics');
const { PRICE_SQL, parseInventoryPrice } = require('../inventory-price');
const { warehouseJoin } = require('../warehouse-join');
const modelReviews = require('../model-reviews');
const WAREHOUSE_JOIN = warehouseJoin();

async function inventoryMetrics(query, exactSearch) {
  const where = buildPartWhere(query, exactSearch);
  const [rows] = await pool.query(`SELECT p.id AS partId,p.part_type AS partType,i.quantity,
    ${UNIT_SQL} AS unit,${PRICE_SQL} AS price,${SAFETY_STOCK_SQL} AS safetyStock,
    COALESCE(i.workshop_code,w.workshop_code,'raw_grain') AS workshopCode,
    COALESCE(w.name,i.warehouse,'未指定货区') AS warehouseAreaName
    FROM inventory i INNER JOIN parts p ON p.id=i.part_id
    ${WAREHOUSE_JOIN} ${where.sql}`, where.params);
  const metrics = summarizeInventory(rows);
  const workshopNames = Object.fromEntries(WORKSHOPS.map(item => [item.code, item.name]));
  return { ...metrics, scopeBreakdown: summarizeInventoryScopes(rows, workshopNames) };
}

const router = express.Router();
router.use(require('./part-model-reviews').createRouter(pool));

function partsReadQuery(req) {
  return { ...req.query, workshopCode: partsReadScope(req.user, req.query.workshopCode) };
}

async function visiblePartRows(user, rows) {
  const workshop = partsReadScope(user);
  const decorated = await modelReviews.decoratePartRows(pool, user, rows);
  return workshop ? decorated.map(row => ({ ...row, assetWorkshopCodes: workshop })) : decorated;
}

const UNIT_SQL = "COALESCE(NULLIF(TRIM(i.unit_override), ''), NULLIF(TRIM(p.unit), ''), '未标单位')";
const SAFETY_STOCK_SQL = 'COALESCE(i.safety_stock_override, p.safety_stock)';
const MAX_STOCK_SQL = 'COALESCE(i.max_stock_override, p.max_stock)';

const PART_SELECT = `
  SELECT i.id, p.id AS partId,
         p.code AS materialCode,
         p.name AS materialDesc,
         p.name AS partName, p.spec,
         ${UNIT_SQL} AS unit, p.category_id AS categoryId, c.name AS categoryName,
            (SELECT GROUP_CONCAT(DISTINCT COALESCE(owner.workshop_code,'raw_grain')) FROM inventory owner WHERE owner.part_id=p.id AND COALESCE(owner.active,1)=1) AS assetWorkshopCodes,
         p.brand, ${SAFETY_STOCK_SQL} AS safetyStock, ${SAFETY_STOCK_SQL} AS reorderPoint,
         ${MAX_STOCK_SQL} AS maxStock, p.part_type AS partType,
         p.usage_description AS usageDescription, ${PRICE_SQL} AS price, i.price_is_explicit AS priceIsExplicit, p.remark,
         p.image_url AS partImageUrl, COALESCE(NULLIF(p.image_url,''),cm.image_url) AS imageUrl,
         CASE WHEN NULLIF(p.image_url,'') IS NOT NULL THEN 'part' WHEN cm.image_url IS NOT NULL THEN 'category' ELSE 'none' END AS imageSource,
         NULL AS modelUrl, 1 AS modelScale,
         p.bound_model_id AS categoryModelId, cm.name AS categoryModelName, cm.quality AS modelQuality,
         (SELECT MAX(mr.id) FROM part_model_reviews mr WHERE mr.model_id=cm.id) AS categoryModelReviewId,
         cm.model_url AS categoryModelUrl, cm.image_url AS categoryImageUrl, COALESCE(cm.model_scale,1) AS categoryModelScale,
         COALESCE(cm.front_rotation_y,0) AS categoryFrontRotationY,
         i.quantity AS totalStock,
         i.shelf, i.direction AS position, i.layer, i.slot AS location,
         i.location AS locationCode, i.warehouse AS warehouseArea,
         i.location_type AS locationType, i.location_note AS locationNote,
         COALESCE(w.name, i.warehouse) AS warehouseAreaName,
         COALESCE(i.workshop_code, w.workshop_code, 'raw_grain') AS workshopCode,
         COALESCE(ws.name, '原粮车间') AS workshopName,
         CASE
           WHEN i.last_inventory_date = CURDATE() THEN '已完成'
           ELSE '未盘点'
         END AS inventoryStatus,
         i.last_inventory_no AS lastInventoryNo,
         i.last_inventory_time AS lastInventoryTime,
         i.last_inventory_date AS lastInventoryDate,
         p.created_at AS createTime, i.updated_at AS updateTime
  FROM inventory i
  INNER JOIN parts p ON p.id = i.part_id
  LEFT JOIN categories c ON c.id = p.category_id
  LEFT JOIN part_models cm ON cm.id = p.bound_model_id AND cm.active = 1
  ${WAREHOUSE_JOIN}
  LEFT JOIN workshops ws ON ws.code = COALESCE(i.workshop_code, w.workshop_code, 'raw_grain')
`;

const SORT_SQL = {
  name: 'p.name ASC, i.id ASC',
  stockAsc: 'i.quantity ASC, i.id ASC',
  stockDesc: 'i.quantity DESC, i.id ASC',
  codeAsc: 'p.code ASC, i.id ASC',
  codeDesc: 'p.code DESC, i.id ASC'
};

function buildPartWhere(query, exactSearch) {
  const conditions = ['COALESCE(p.active, 1) = 1', 'COALESCE(i.active, 1) = 1'];
  const params = [];

  if (query.workshopCode) {
    conditions.push("COALESCE(i.workshop_code, w.workshop_code, 'raw_grain') = ?");
    params.push(normalizeWorkshopCode(query.workshopCode));
  }

  if (query.warehouseAreaName) {
    conditions.push('(w.name = ? OR i.warehouse = ?)');
    params.push(query.warehouseAreaName, query.warehouseAreaName);
  }
  if (query.partType) {
    conditions.push('COALESCE(NULLIF(TRIM(p.part_type), \'\'), \'未填写\') = ?');
    params.push(String(query.partType).trim());
  }
  if (query.warehouseAreaLike) {
    conditions.push('(w.name LIKE ? OR i.warehouse LIKE ?)');
    const area = `%${String(query.warehouseAreaLike).trim()}%`;
    params.push(area, area);
  }
  if (query.shelf === '__EMPTY__') {
    conditions.push('i.shelf IS NULL');
  } else if (query.shelf !== undefined && query.shelf !== '') {
    conditions.push('i.shelf = ?');
    params.push(query.shelf);
  }
  if (query.layer === '__EMPTY__') {
    conditions.push('i.layer IS NULL');
  } else if (query.layer !== undefined && query.layer !== '') {
    conditions.push('i.layer = ?');
    params.push(query.layer);
  }
  if (exactSearch?.code) {
    conditions.push('p.code = ?');
    params.push(exactSearch.code);
  } else if (exactSearch?.subject) {
    const columns = ['p.name','p.code','p.spec','p.brand','p.part_type','p.usage_description','i.location','i.location_note','i.warehouse','w.name'];
    const searchable = "CONCAT_WS(' '," + columns.map(column => `CONVERT(${column} USING utf8mb4) COLLATE utf8mb4_general_ci`).join(',') + ')';
    if (exactSearch.modelPattern) {
      conditions.push(`REGEXP_LIKE(${searchable},?,'i')`);
      params.push(exactSearch.modelPattern);
    } else {
      conditions.push(`LOCATE(?,${searchable})>0`);
      params.push(exactSearch.subject);
    }
  } else if (query.searchKeyword) {
    conditions.push(`(p.name LIKE ? OR p.code LIKE ? OR p.spec LIKE ? OR p.brand LIKE ?
      OR p.part_type LIKE ? OR p.usage_description LIKE ? OR i.location LIKE ? OR i.location_note LIKE ?
      OR i.warehouse LIKE ? OR w.name LIKE ?
      OR CONVERT(CAST(i.shelf AS CHAR) USING utf8mb4) COLLATE utf8mb4_general_ci LIKE ?
      OR CONVERT(CAST(i.layer AS CHAR) USING utf8mb4) COLLATE utf8mb4_general_ci LIKE ?
      OR CONVERT(CAST(i.direction AS CHAR) USING utf8mb4) COLLATE utf8mb4_general_ci LIKE ?
      OR CONVERT(CAST(i.slot AS CHAR) USING utf8mb4) COLLATE utf8mb4_general_ci LIKE ?)`);
    const keyword = `%${String(query.searchKeyword).trim()}%`;
    params.push(keyword, keyword, keyword, keyword, keyword, keyword, keyword, keyword,
      keyword, keyword, keyword, keyword, keyword, keyword);
  }
  if (query.excludeIds) {
    const ids = String(query.excludeIds).split(',').map(Number).filter(Number.isFinite);
    if (ids.length) {
      conditions.push(`i.id NOT IN (${ids.map(() => '?').join(',')})`);
      params.push(...ids);
    }
  }
  if (query.lowStock === '1' || query.lowStock === 'true') {
    conditions.push(`${SAFETY_STOCK_SQL} IS NOT NULL AND i.quantity <= ${SAFETY_STOCK_SQL}`);
  }
  if (query.stockStatus === 'zero') {
    conditions.push('i.quantity <= 0');
  } else if (query.stockStatus === 'low') {
    conditions.push(`i.quantity > 0 AND ${SAFETY_STOCK_SQL} IS NOT NULL AND i.quantity <= ${SAFETY_STOCK_SQL}`);
  } else if (query.stockStatus === 'normal') {
    conditions.push(`i.quantity > 0 AND ${SAFETY_STOCK_SQL} IS NOT NULL AND i.quantity > ${SAFETY_STOCK_SQL}`);
  } else if (query.stockStatus === 'unconfigured') {
    conditions.push(`i.quantity > 0 AND ${SAFETY_STOCK_SQL} IS NULL`);
  }
  if (query.inventoryStatus === 'completed') {
    conditions.push('i.last_inventory_date = CURDATE()');
  } else if (query.inventoryStatus === 'uncompleted') {
    conditions.push(`((i.last_inventory_date IS NULL OR i.last_inventory_date <> CURDATE()) AND NOT ${PENDING_INVENTORY_SQL})`);
  }

  return {
    sql: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '',
    params
  };
}

function optionalValue(value) {
  if (value === undefined || value === null || value === '') return null;
  return value;
}

function ledgerText(value) {
  return String(value ?? '').trim();
}

function ledgerNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(String(value).replace(/,/g, '').trim());
  return Number.isFinite(number) ? number : null;
}

function firstLedgerValue(row, names) {
  for (const name of names) {
    if (row[name] !== undefined && row[name] !== null && ledgerText(row[name])) return row[name];
  }
  return '';
}

function parseLedgerLocation(row) {
  const rawCode = ledgerText(firstLedgerValue(row, ['六位库位码', '货位编码', '库位码'])).replace(/\D/g, '');
  if (/^\d{1,6}$/.test(rawCode) && Number(rawCode) > 0) {
    const code = rawCode.padStart(6, '0');
    return {
      locationCode: code,
      shelf: Number(code.slice(0, 2)),
      position: Number(code.slice(2, 3)),
      layer: Number(code.slice(3, 4)),
      location: Number(code.slice(4, 6))
    };
  }
  const shelf = ledgerNumber(firstLedgerValue(row, ['货架', '货架号']));
  const position = ledgerNumber(firstLedgerValue(row, ['方位', '方向', '东/西侧']));
  const layer = ledgerNumber(firstLedgerValue(row, ['层数', '层位', '层']));
  const location = ledgerNumber(firstLedgerValue(row, ['货位', '货位号']));
  const complete = shelf > 0 && [1, 2].includes(position) && layer > 0 && location > 0;
  return {
    locationCode: complete
      ? `${String(Math.trunc(shelf)).padStart(2, '0')}${position}${layer}${String(Math.trunc(location)).padStart(2, '0')}`
      : null,
    shelf: shelf == null ? null : Math.trunc(shelf),
    position: position == null ? null : Math.trunc(position),
    layer: layer == null ? null : Math.trunc(layer),
    location: location == null ? null : Math.trunc(location)
  };
}

async function parsePartLedger(buffer) {
  const sheetRows = await readXlsxFile(buffer);
  const requiredGroups = [
    ['物料编码', '编码'],
    ['物料描述', '物料名称', '备件名称', '名称']
  ];
  let headerIndex = -1;
  for (let index = 0; index < Math.min(sheetRows.length, 30); index += 1) {
    const headers = sheetRows[index].map(ledgerText);
    if (requiredGroups.every(group => group.some(header => headers.includes(header)))) {
      headerIndex = index;
      break;
    }
  }
  if (headerIndex < 0) throw new ApiError(400, '台账表头不符合要求', {
    errors: [{ row: 1, field: '表头', reason: '缺少“物料编码”和“物料名称/物料描述”列', suggestion: '请下载当前车间的导入模板后填写' }]
  });
  const headers = sheetRows[headerIndex].map(ledgerText);
  const records = [];
  const codes = [];
  const errors = [];
  for (let index = headerIndex + 1; index < sheetRows.length; index += 1) {
    const source = sheetRows[index];
    const row = {};
    headers.forEach((header, columnIndex) => { if (header) row[header] = source[columnIndex] ?? ''; });
    const rawMaterialCode = firstLedgerValue(row, ['物料编码', '编码']);
    const materialCode = ledgerText(rawMaterialCode);
    const materialDesc = ledgerText(firstLedgerValue(row, ['物料描述', '物料名称', '备件名称', '名称']));
    if (!materialCode && !materialDesc && !Object.entries(row).some(([k,v])=>!['原行号','错误原因','修改建议','校验结果','序号'].includes(k)&&ledgerText(v))) continue;
    if (materialCode) codes.push({materialCode,sourceRow:index+1});
    if (!materialCode) errors.push({ row: index + 1, field: '物料编码', reason: '关键字段为空', suggestion: '填写唯一的物料编码' });
    if (typeof rawMaterialCode === 'number' && !Number.isSafeInteger(rawMaterialCode)) {
      errors.push({ row: index + 1, field: '物料编码', reason: '数字格式无法确认完整编码', suggestion: '把物料编码列设为文本并填写原始编码' });
    }
    if (!materialDesc) errors.push({ row: index + 1, field: '物料名称', reason: '关键字段为空', suggestion: '填写完整物料名称' });
    const stockRaw = firstLedgerValue(row, ['实盘数量', '实际库存量', '库存量', '当前库存', '数量']);
    const stockValue = ledgerNumber(stockRaw);
    if (ledgerText(stockRaw) && stockValue === null) errors.push({ row: index + 1, field: '库存量', reason: `“${ledgerText(stockRaw)}”不是有效数字`, suggestion: '填写大于或等于0的数字' });
    if (stockValue !== null && stockValue < 0) errors.push({ row: index + 1, field: '库存量', reason: '库存量不能小于0', suggestion: '改为0或正数' });
    const location = parseLedgerLocation(row);
    const rawLocationCode = ledgerText(firstLedgerValue(row, ['六位库位码', '货位编码', '库位码']));
    if (rawLocationCode && !/^\d{6}$/.test(rawLocationCode.replace(/\.0$/, ''))) {
      errors.push({ row: index + 1, field: '六位库位码', reason: '库位码必须是6位数字', suggestion: '例如011101；无固定库位时留空' });
    }
    if (!materialCode || !materialDesc) continue;
    for (const [field, aliases] of [['订购点', ['订购点','订购值','定购值','安全库存']], ['最高储备', ['最高储备','最高储备值','最高库存']], ['不含税单价', ['不含税单价','单价']]]) {
      const raw = firstLedgerValue(row, aliases);
      const number = ledgerNumber(raw);
      if (ledgerText(raw) && (number === null || number < 0)) errors.push({ row: index + 1, field, reason: '必须是大于或等于0的有效数字', suggestion: '填写0或正数；未知时留空表示未配置' });
    }
    const totalStock = Math.max(0, stockValue || 0);
    const unit = ledgerText(firstLedgerValue(row, ['单位']));
    records.push({
      materialCode,
      materialDesc,
      unit: unit || '个',
      unitProvided: Boolean(unit),
      spec: ledgerText(firstLedgerValue(row, ['规格型号', '规格'])) || null,
      modelName: ledgerText(firstLedgerValue(row, ['模型名称'])) || null,
      partType: ledgerText(firstLedgerValue(row, ['备件类型', '易损件/质保件', '类型'])) || null,
      usageDescription: ledgerText(firstLedgerValue(row, ['用途', '使用位置'])) || null,
      reorderPoint: ledgerNumber(firstLedgerValue(row, ['订购点', '订购值', '定购值', '安全库存'])),
      maxStock: ledgerNumber(firstLedgerValue(row, ['最高储备', '最高储备值', '最高库存'])),
      price: ledgerNumber(firstLedgerValue(row, ['不含税单价', '单价'])),
      remark: ledgerText(firstLedgerValue(row, ['备注', '差异原因'])) || null,
      totalStock,
      stockProvided: stockValue !== null,
      warehouseAreaName: ledgerText(firstLedgerValue(row, ['货区', '库区', '仓库', '存放区域'])) || '',
      locationNote: ledgerText(firstLedgerValue(row, ['存放位置', '位置说明'])) || null,
      sourceRow: index + 1,
      ...location
    });
  }
  if (!records.length && !errors.length) throw new ApiError(400, '台账中没有可导入的备件记录', {
    errors: [{ row: headerIndex + 2, field: '数据', reason: '表头下方没有有效记录', suggestion: '至少保留一行备件数据' }]
  });
  // A missing name must not allow the other half of a duplicate pair through.
  const incomplete = new Set(codes.map(c=>c.sourceRow));
  for(const r of records)incomplete.delete(r.sourceRow);
  if (incomplete.size) {
    const broken = new Set(codes.filter(c=>incomplete.has(c.sourceRow)).map(c=>c.materialCode.toLowerCase()));
    errors.push(...duplicateMaterialCodeErrors(codes.filter(c=>broken.has(c.materialCode.toLowerCase()))));
  }
  if (new Set([...records.map(r=>r.sourceRow),...errors.map(e=>e.row)]).size > 5000) throw new ApiError(400, '单次最多导入 5000 条备件');
  return { records, errors, headers };
}

async function validatePartLedgerLocations(records, workshopCode) {
  if (workshopCode === 'qu_making') {
    if (!records.length) return [];
    const [conflicts] = await pool.query(
      `SELECT p.code FROM parts p JOIN inventory i ON i.part_id=p.id
       WHERE p.workshop_code='qu_making' AND i.workshop_code='qu_making' AND COALESCE(i.active,1)=1
         AND p.code IN (?) GROUP BY p.id,p.code HAVING COUNT(*)>1`,
      [[...new Set(records.map(record => record.materialCode))]]
    );
    return quLedgerErrors(records, new Set(conflicts.map(row => String(row.code).toLowerCase())));
  }
  const repeatedCodes = duplicateMaterialCodeErrors(records);
  const locationCodes = [...new Set(records.map(record => record.locationCode).filter(Boolean))];
  if (!locationCodes.length) return [...repeatedCodes, ...duplicateLocationErrors(records)];
  const placeholders = locationCodes.map(() => '?').join(',');
  const [rows] = await pool.query(
    `SELECT i.location AS locationCode, p.code AS materialCode
     FROM inventory i
     INNER JOIN parts p ON p.id = i.part_id
     WHERE COALESCE(i.workshop_code, 'raw_grain') = ?
       AND COALESCE(i.active, 1) = 1
       AND i.location IN (${placeholders})`,
    [workshopCode, ...locationCodes]
  );
  return [...repeatedCodes, ...duplicateLocationErrors(records, rows)];
}

function importRowSet(raw) {
  if (raw == null) return null;
  let rows;
  try { rows = JSON.parse(raw); } catch {}
  if (!Array.isArray(rows) || rows.length > 5000 || rows.some(n => !Number.isSafeInteger(n) || n < 1))
    throw new ApiError(400, '台账行号无效，请重新校验');
  return new Set(rows);
}

async function partImportPlan(req, workshopCode) {
  const mode = req.body?.mode ?? 'add';
  if (!['add','overwrite'].includes(mode)) throw new ApiError(400, '导入方式无效');
  const { records, errors: parseErrors } = await parsePartLedger(req.file.buffer);
  const errors = [...parseErrors, ...await validatePartLedgerLocations(records, workshopCode), ...await validateLedgerModels(pool, records, workshopCode)];
  const [existing] = records.length ? await pool.query(
    'SELECT code FROM parts WHERE workshop_code=? AND code IN (?)',
    [workshopCode, [...new Set(records.map(r => r.materialCode))]]
  ) : [[]];
  const codes = new Set(existing.map(p => p.code.trim().toLowerCase()));
  const approved = importRowSet(req.body?.approvedRows);
  const updates = importRowSet(req.body?.approvedUpdates);
  const alreadyInvalid = new Set(errors.map(e=>e.row));
  const reject = (row,reason,suggestion) => errors.push({ row, field:'物料编码', reason, suggestion });
  for (const r of records) {
    r.isUpdate = codes.has(r.materialCode.trim().toLowerCase());
    if (mode === 'add' && r.isUpdate) reject(r.sourceRow,'本车间已有该编码','核对编码。如需更新已有备件，请选择覆盖导入');
    else if (approved && !approved.has(r.sourceRow) && !alreadyInvalid.has(r.sourceRow))
      reject(r.sourceRow,'此行不在已确认范围内','请重新校验');
    else if (updates && approved?.has(r.sourceRow) && r.isUpdate !== updates.has(r.sourceRow))
      reject(r.sourceRow,'校验后该编码的状态已变化','请重新校验');
  }
  errors.sort((a,b)=>a.row-b.row);
  const rejected = new Set(errors.map(e=>e.row));
  const valid = records.filter(r => !rejected.has(r.sourceRow));
  const updateRows = valid.filter(r=>r.isUpdate).map(r=>r.sourceRow);
  const info = { mode, workshopCode, total: valid.length + rejected.size, validCount:valid.length, skipped:rejected.size,
    addCount:valid.length-updateRows.length, updateCount:updateRows.length, updateRows,
    validRows:valid.map(r=>r.sourceRow), errorCount:errors.length, errors, sample:valid.slice(0,8) };
  return { valid, info };
}

async function importQuStock(connection, partId, record) {
  const [matches] = await connection.query(
    `SELECT id,quantity FROM inventory WHERE part_id=? AND workshop_code='qu_making'
       AND COALESCE(active,1)=1 ORDER BY id LIMIT 2 FOR UPDATE`, [partId]
  );
  if (matches.length > 1) throw new ApiError(409, `物料 ${record.materialCode} 有多条有效库存，请核对后重新导入`);
  const existing = matches[0];
  const before = Number(existing?.quantity) || 0;
  const quantity = record.stockProvided === false ? before : record.totalStock;
  if (existing) {
    await connection.query(
      `UPDATE inventory SET location_type='free_text',location_note=COALESCE(?,location_note),
         quantity=?,unit_override='个',safety_stock_override=COALESCE(?,safety_stock_override),
         max_stock_override=COALESCE(?,max_stock_override),price_override=COALESCE(?,price_override),
         price_is_explicit=IF(?,1,price_is_explicit)
       WHERE id=? AND workshop_code='qu_making'`,
      [record.locationNote, quantity, record.reorderPoint, record.maxStock, record.price, record.price != null, existing.id]
    );
    return { id: existing.id, existing: true, before, quantity };
  }
  const [inserted] = await connection.query(
    `INSERT INTO inventory(part_id,warehouse,workshop_code,location_type,location_note,quantity,unit_override,
       safety_stock_override,max_stock_override,price_override,price_is_explicit,active)
     VALUES (?,NULL,'qu_making','free_text',?,?,'个',?,?,?,?,1)`,
    [partId, record.locationNote, quantity, record.reorderPoint, record.maxStock, record.price, record.price != null]
  );
  return { id: inserted.insertId, existing: false, before, quantity };
}

async function importLocatedStock(connection, partId, record, workshopCode, defaultWarehouse) {
  const [stockRows] = await connection.query(
    `SELECT id, quantity, warehouse, location, shelf, direction, layer, slot, location_type, location_note
     FROM inventory WHERE part_id=? AND COALESCE(workshop_code,'raw_grain')=? AND COALESCE(active,1)=1
     ORDER BY id FOR UPDATE`, [partId, workshopCode]
  );
  let warehouseCode = defaultWarehouse.code;
  let warehouseName = defaultWarehouse.name;
  const namedArea = Boolean(record.warehouseAreaName);
  if (namedArea) {
    const [[warehouse]] = await connection.query(
      'SELECT code,name FROM warehouses WHERE workshop_code=? AND (name=? OR code=?) ORDER BY (code=?) DESC LIMIT 1',
      [workshopCode, record.warehouseAreaName, record.warehouseAreaName, record.warehouseAreaName]
    );
    warehouseCode = warehouse?.code || `${workshopCode.toUpperCase()}_${crypto.createHash('sha1').update(record.warehouseAreaName).digest('hex').slice(0, 10).toUpperCase()}`;
    warehouseName = warehouse?.name || record.warehouseAreaName;
  }

  let existing = stockRows[0];
  if (stockRows.length > 1) {
    const matches = stockRows.filter(row => {
      if (namedArea && ![warehouseCode, warehouseName, record.warehouseAreaName].includes(row.warehouse)) return false;
      return record.locationCode ? row.location === record.locationCode :
        record.locationNote && !row.location && String(row.location_note || '').trim() === record.locationNote;
    });
    if (matches.length !== 1) throw new ApiError(409, `物料 ${record.materialCode} 有多个库位，请填写能唯一对应现有记录的货区和库位`);
    existing = matches[0];
  }

  if (record.locationCode && record.locationCode !== existing?.location) {
    const [[occupied]] = await connection.query(
      `SELECT id FROM inventory WHERE COALESCE(workshop_code,'raw_grain')=? AND location=? AND COALESCE(active,1)=1
       LIMIT 1 FOR UPDATE`, [workshopCode, record.locationCode]
    );
    if (occupied) throw new ApiError(409, `库位 ${record.locationCode} 已被占用，请核对后重新导入`);
  }

  if (namedArea || !existing) {
    await connection.query(
      `INSERT INTO warehouses(code,name,workshop_code) VALUES(?,?,?)
       ON DUPLICATE KEY UPDATE name=VALUES(name),workshop_code=VALUES(workshop_code)`,
      [warehouseCode, warehouseName, workshopCode]
    );
  }
  const hasPosition = Boolean(record.locationCode || record.locationNote);
  const before = Number(existing?.quantity) || 0;
  const quantity = record.stockProvided === false ? before : record.totalStock;
  const location = !hasPosition && existing
    ? [existing.location, existing.shelf, existing.direction, existing.layer, existing.slot, existing.location_type, existing.location_note]
    : [record.locationCode, record.shelf, record.position, record.layer, record.location,
      record.locationCode ? 'shelf' : 'free_text',
      record.locationCode ? null : record.locationNote || `${warehouseName}（未提供固定库位码）`];
  const warehouse = existing && !namedArea ? existing.warehouse : warehouseCode;
  if (existing) {
    await connection.query(
      `UPDATE inventory SET warehouse=?,location=?,shelf=?,direction=?,layer=?,slot=?,location_type=?,location_note=?,
        quantity=?,unit_override=COALESCE(?,unit_override),safety_stock_override=COALESCE(?,safety_stock_override),
        max_stock_override=COALESCE(?,max_stock_override),price_override=COALESCE(?,price_override),
        price_is_explicit=IF(?,1,price_is_explicit)
       WHERE id=? AND COALESCE(workshop_code,'raw_grain')=?`,
      [warehouse, ...location, quantity, record.unitProvided === false ? null : record.unit,
        record.reorderPoint, record.maxStock, record.price, record.price != null, existing.id, workshopCode]
    );
    return { id: existing.id, existing: true, before, quantity };
  }
  const [inserted] = await connection.query(
    `INSERT INTO inventory(part_id,warehouse,workshop_code,location,shelf,direction,layer,slot,location_type,location_note,
      quantity,unit_override,safety_stock_override,max_stock_override,price_override,price_is_explicit,active)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)`,
    [partId, warehouse, workshopCode, ...location, quantity, record.unit, record.reorderPoint, record.maxStock, record.price, record.price != null]
  );
  return { id: inserted.insertId, existing: false, before, quantity };
}

function resolvePartLedgerWorkshop(user, requestedWorkshop) {
  const workshopCode = normalizeWorkshopCode(requestedWorkshop) || workshopForRole(user?.role);
  if (!workshopCode) throw new ApiError(400, '请选择要导入的车间');
  assertWorkshopWrite(user, workshopCode);
  return workshopCode;
}

const partLedgerUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    const ok = path.extname(file.originalname).toLowerCase() === '.xlsx';
    callback(ok ? null : new Error('仅支持 .xlsx 台账文件'), ok);
  }
}).single('file');

async function assertPartAssetWrite(user, partId) {
  const [rows] = await pool.query("SELECT COALESCE(workshop_code,'raw_grain') AS workshopCode FROM inventory WHERE part_id=? AND COALESCE(active,1)=1", [partId]);
  assertAssetScope(user, rows.map(row => row.workshopCode));
}

router.get('/parts/model-bindings/template', requireAnyWorkshopEditor, asyncHandler(async (req, res) => {
  const [models] = await pool.query('SELECT id,name FROM part_models WHERE active=1 ORDER BY id');
  sendXlsx(res, '模型名称绑定导入模板.xlsx', await makeModelBindingsTemplate(models));
}));

router.post('/parts/model-bindings/preview', requireAnyWorkshopEditor, partLedgerUpload, asyncHandler(async (req, res) => {
  if (!req.file) throw new ApiError(400, '请选择含模型名称的资料表');
  const plan = await planModelLedger(pool, req.user, await readModelLedger(req.file.buffer), req.body?.workshopCode);
  res.json({ success: !plan.errors.length, msg: plan.errors.length ? '发现错误，尚未写入' : `校验通过，将修改${plan.changed}个绑定，库存不变`, data: plan });
}));
router.post('/parts/model-bindings/import', requireAnyWorkshopEditor, partLedgerUpload, asyncHandler(async (req, res) => {
  if (!req.file) throw new ApiError(400, '请选择含模型名称的资料表');
  const records = await readModelLedger(req.file.buffer);
  const plan = await planModelLedger(pool, req.user, records, req.body?.workshopCode);
  if (plan.errors.length) throw new ApiError(422, '模型绑定校验失败，未写入任何数据', plan);
  const updates = plan.items.filter(item => !item.preserve);
  if (updates.length) await withPartAssetWrite(pool, req.user, updates.map(item => item.partId), async connection => {
    // Recheck codes/names under the part locks: a preview is not authorization
    // to overwrite a different master after a concurrent code/name edit.
    for (const item of updates) {
      const [[part]] = await connection.query('SELECT code FROM parts WHERE id=?', [item.partId]);
      if (part.code !== item.code) throw new ApiError(409, '物料编码已变化，请重新校验');
      await bindPartModel(connection, req.user, item.partId, { name: item.modelName }, item.workshopCode);
    }
  });
  res.json({ success: true, msg: `已导入${updates.length}个模型绑定；未修改库存、价格、库位和备件主信息`, data: { affected: updates.length, preserved: plan.preserved } });
}));

function buildMovementWhere(query) {
  const conditions = [VISIBLE_MOVEMENT];
  const params = [];
  const allowedTypes = new Set(['in', 'out', 'inventory_adjustment', 'initial']);
  const activeOnly = String(query.activeOnly) === '1';
  if (activeOnly) {
    const scope = buildPartWhere(query);
    conditions.push(`i.id IN (SELECT i.id FROM inventory i INNER JOIN parts p ON p.id=i.part_id ${WAREHOUSE_JOIN} ${scope.sql})`);
    params.push(...scope.params);
  }

  if (allowedTypes.has(String(query.type || ''))) {
    conditions.push('sm.movement_type = ?');
    params.push(String(query.type));
  }
  if (query.effectiveOnly === '1') conditions.push(ACTIVE_MOVEMENT);
  if (typeof query.orderNo === 'string' && query.orderNo.trim()) {
    conditions.push("sm.movement_type = 'inventory_adjustment' AND sm.related_order_no = ?");
    params.push(query.orderNo.trim());
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(query.dateFrom || ''))) {
    conditions.push('sm.created_at >= ?');
    params.push(`${query.dateFrom} 00:00:00`);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(query.dateTo || ''))) {
    conditions.push('sm.created_at < DATE_ADD(?, INTERVAL 1 DAY)');
    params.push(String(query.dateTo));
  }
  if (query.searchKeyword && !activeOnly) {
    const keyword = `%${String(query.searchKeyword).trim()}%`;
    conditions.push(`(p.code LIKE ? OR p.name LIKE ? OR p.spec LIKE ? OR sm.reason LIKE ?
      OR sm.operator_name LIKE ? OR sm.related_order_no LIKE ? OR i.location LIKE ?
      OR sm.department LIKE ? OR sm.recipient LIKE ? OR sm.batch_no LIKE ?)`);
    params.push(keyword, keyword, keyword, keyword, keyword, keyword, keyword, keyword, keyword, keyword);
  }
  if (query.reasonCode) { conditions.push('sm.reason_code = ?'); params.push(String(query.reasonCode)); }
  if (query.department) { conditions.push('sm.department = ?'); params.push(String(query.department)); }
  if (query.workshopCode) {
    conditions.push("COALESCE(i.workshop_code, 'raw_grain') = ?");
    params.push(normalizeWorkshopCode(query.workshopCode));
  }
  if (query.warehouseAreaName) {
    conditions.push('(w.name = ? OR i.warehouse = ?)');
    params.push(String(query.warehouseAreaName), String(query.warehouseAreaName));
  }
  if (query.partType) {
    conditions.push("COALESCE(NULLIF(TRIM(p.part_type),''),'未填写') = ?");
    params.push(String(query.partType));
  }
  if (['1', 'true'].includes(String(query.lowStock))) conditions.push(`${SAFETY_STOCK_SQL} IS NOT NULL AND i.quantity <= ${SAFETY_STOCK_SQL}`);
  if (query.stockStatus === 'zero') conditions.push('i.quantity <= 0');
  if (query.stockStatus === 'low') conditions.push(`i.quantity > 0 AND ${SAFETY_STOCK_SQL} IS NOT NULL AND i.quantity <= ${SAFETY_STOCK_SQL}`);
  if (query.stockStatus === 'normal') conditions.push(`i.quantity > 0 AND ${SAFETY_STOCK_SQL} IS NOT NULL AND i.quantity > ${SAFETY_STOCK_SQL}`);
  if (query.stockStatus === 'unconfigured') conditions.push(`i.quantity > 0 AND ${SAFETY_STOCK_SQL} IS NULL`);

  return {
    sql: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '',
    params
  };
}

async function resolveWarehouse(connection, data) {
  const workshopCode = normalizeWorkshopCode(data.workshopCode, 'raw_grain');
  const areaName = String(data.warehouseAreaName || '').trim();
  const areaCode = String(data.warehouseArea || '').trim();
  if (!areaName && !areaCode) {
    const defaults = {
      raw_grain: { code: 'RAW_GRAIN_MAIN', name: '原粮车间备件库' },
      qu_making: { code: 'QU_MAKING_MAIN', name: '制曲车间备件库' },
      brewing: { code: 'BREWING_MAIN', name: '酿酒车间备件库' }
    };
    const fallback = defaults[workshopCode];
    if (!fallback) throw new ApiError(400, '请选择或填写货区');
    await connection.query(
      `INSERT INTO warehouses (code, name, workshop_code) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE name=VALUES(name), workshop_code=VALUES(workshop_code)`,
      [fallback.code, fallback.name, workshopCode]
    );
    return fallback;
  }

  if (areaName) {
    const [nameRows] = await connection.query(
      `SELECT code, name
       FROM warehouses
       WHERE name = ? AND workshop_code = ?
       ORDER BY code ASC
       LIMIT 1`,
      [areaName, workshopCode]
    );
    if (nameRows.length) return { code: nameRows[0].code, name: nameRows[0].name };

    // 前端现有版本会用货区名前两个字猜测代码。名称未命中字典时，
    // 必须优先保留完整名称，不能再用猜测代码去命中其他货区。
    return { code: areaName, name: areaName };
  }

  if (areaCode) {
    const [codeRows] = await connection.query(
      'SELECT code, name FROM warehouses WHERE code = ? AND workshop_code = ? LIMIT 1',
      [areaCode, workshopCode]
    );
    if (codeRows.length) return { code: codeRows[0].code, name: codeRows[0].name || codeRows[0].code };
  }

  return { code: areaCode, name: areaCode, workshopCode };
}

async function readPartsPage(query, exactSearch) {
  const page = positiveInt(query.page, 1, 100000);
  const pageSize = positiveInt(query.pageSize, 20, 200);
  const where = buildPartWhere(query, exactSearch);
  const orderSql = SORT_SQL[query.sort] || SORT_SQL.name;
  const [[[countRow]], [rows]] = await Promise.all([
    pool.query(
      `SELECT COUNT(*) AS total FROM inventory i
       INNER JOIN parts p ON p.id = i.part_id
       ${WAREHOUSE_JOIN} ${where.sql}`,
      where.params
    ),
    pool.query(
      `${PART_SELECT} ${where.sql} ORDER BY ${orderSql} LIMIT ? OFFSET ?`,
      [...where.params, pageSize, (page - 1) * pageSize]
    )
  ]);

  return { rows, total: Number(countRow.total) || 0, page, pageSize };
}

async function readInquiryParts(query, exactSearch) {
  const where = buildPartWhere(query, exactSearch);
  const orderSql = SORT_SQL[query.sort] || SORT_SQL.name;
  const [rows] = await pool.query(
    `SELECT i.id, p.code AS materialCode, p.name AS materialDesc, p.spec, p.brand,
            p.part_type AS partType, p.usage_description AS usageDescription, p.remark,
            ${UNIT_SQL} AS unit, i.quantity AS totalStock,
            i.shelf, i.direction AS position, i.layer, i.slot AS location,
            i.location_type AS locationType, i.location_note AS locationNote,
            COALESCE(w.name, i.warehouse) AS warehouseAreaName,
            COALESCE(i.workshop_code, w.workshop_code, 'raw_grain') AS workshopCode
     FROM inventory i INNER JOIN parts p ON p.id = i.part_id
     ${WAREHOUSE_JOIN} ${where.sql} ORDER BY ${orderSql}`,
    where.params
  );
  return rows;
}

router.get('/parts', asyncHandler(async (req, res) => {
  const { rows, total, page, pageSize } = await readPartsPage(partsReadQuery(req));
  res.json({
    success: true,
    data: (await visiblePartRows(req.user, rows)).map(toPart),
    total,
    page,
    pageSize
  });
}));

router.get('/parts/export', requireAnyWorkshopEditor, asyncHandler(async (req, res) => {
  const where = buildPartWhere(req.query);
  const quLedger = normalizeWorkshopCode(req.query.workshopCode) === 'qu_making';
  const orderSql = SORT_SQL[req.query.sort] || SORT_SQL.name;
  const [rows] = await pool.query(`${PART_SELECT} ${where.sql} ORDER BY ${orderSql}`, where.params);
  const columns = workshopImportSchema(quLedger ? 'qu_making' : 'raw_grain').columns;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = '备件管理中心';
  const sheet = workbook.addWorksheet('备件台账', { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.columns = columns.map((header, index) => ({ header, key: `c${index}`, width: Math.max(14, Math.min(36, header.length * 3 + 5)),
    ...(header === '物料编码' ? { style: { numFmt: '@' } } : {}) }));
  sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFB91C2B' } };
  sheet.autoFilter = { from: 'A1', to: `${sheet.getColumn(columns.length).letter}1` };
  for (const row of rows) {
    const part = toPart(row);
    const values = [part.materialCode, part.materialDesc, part.unit, part.spec, part.totalStock, part.reorderPoint ?? '',
      part.maxStock ?? '', part.price ?? '', part.partType];
    if (!quLedger) values.push(part.warehouseAreaName, part.locationType === 'shelf' ? part.locationCode : '');
    values.push(quLedger || part.locationType === 'free_text' ? (part.locationNote || '') : '', part.usageDescription, part.remark, part.categoryModelName || '');
    sheet.addRow(values);
  }
  const filename = `备件台账-${new Date().toISOString().slice(0, 10)}.xlsx`;
  res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`, 'Cache-Control': 'no-store' });
  res.send(await workbook.xlsx.writeBuffer());
}));

router.get('/stats', asyncHandler(async (req, res) => {
  const query = partsReadQuery(req);
  const metrics = await inventoryMetrics(query);
  const scopedWhere = buildPartWhere(query);
  const days = positiveInt(req.query.days, 30, 180);
  const periodStartSql = `DATE_SUB(CURDATE(), INTERVAL ${days - 1} DAY)`;
  const workshopCode = query.workshopCode;
  const workshopSql = ` AND i.id IN (SELECT i.id FROM inventory i INNER JOIN parts p ON p.id=i.part_id ${WAREHOUSE_JOIN} ${scopedWhere.sql})`;
  const workshopParams = scopedWhere.params;
  const physicalScope = " AND COALESCE(i.workshop_code, w.workshop_code, 'raw_grain')<>'qu_making'";
  const [
    [summaryRows],
    [distributionRows],
    [lowRows],
    [areaRows],
    [movementRows],
    [movementSummaryRows],
    [topMovingRows]
  ] = await Promise.all([
    pool.query(
      `SELECT COUNT(DISTINCT p.id) AS materialCategoryCount,
              COUNT(i.id) AS inventoryRecords,
              SUM(CASE WHEN ${SAFETY_STOCK_SQL} IS NOT NULL AND i.quantity <= ${SAFETY_STOCK_SQL} THEN 1 ELSE 0 END) AS lowStock,
              SUM(CASE WHEN i.quantity <= 0 THEN 1 ELSE 0 END) AS zeroStock,
              SUM(CASE WHEN i.quantity > 0 AND ${SAFETY_STOCK_SQL} IS NOT NULL AND i.quantity <= ${SAFETY_STOCK_SQL} THEN 1 ELSE 0 END) AS lowPositiveStock,
              SUM(CASE WHEN i.quantity > 0 AND ${SAFETY_STOCK_SQL} IS NOT NULL AND i.quantity > ${SAFETY_STOCK_SQL} THEN 1 ELSE 0 END) AS healthyStock,
              SUM(CASE WHEN i.quantity > 0 AND ${SAFETY_STOCK_SQL} IS NULL THEN 1 ELSE 0 END) AS unconfiguredStock
       FROM inventory i
       INNER JOIN parts p ON p.id = i.part_id
       WHERE COALESCE(i.active, 1) = 1 AND COALESCE(p.active, 1) = 1${workshopSql}`,
      workshopParams
    ),
    pool.query(
      `SELECT COALESCE(w.name, i.warehouse, '未分区') AS area,
              i.shelf, i.layer,
              ${UNIT_SQL} AS unit,
              COUNT(i.id) AS inventoryCount,
              COALESCE(SUM(i.quantity), 0) AS totalStock
       FROM inventory i
       INNER JOIN parts p ON p.id = i.part_id
       ${WAREHOUSE_JOIN}
       WHERE COALESCE(i.active, 1) = 1 AND COALESCE(p.active, 1) = 1${workshopSql}${physicalScope}
       GROUP BY COALESCE(w.name, i.warehouse, '未分区'), i.shelf, i.layer,
                ${UNIT_SQL}`,
      workshopParams
    ),
    pool.query(
      `${PART_SELECT}
       WHERE COALESCE(i.active, 1) = 1 AND COALESCE(p.active, 1) = 1
         AND ${SAFETY_STOCK_SQL} IS NOT NULL AND i.quantity <= ${SAFETY_STOCK_SQL}${workshopSql}
       ORDER BY i.quantity ASC, i.id ASC LIMIT 15`,
      workshopParams
    ),
    pool.query(
      `SELECT COALESCE(w.name, i.warehouse, '未分区') AS area,
              COUNT(i.id) AS inventoryRecords,
              COUNT(DISTINCT p.id) AS partTypes,
              SUM(CASE WHEN ${SAFETY_STOCK_SQL} IS NOT NULL AND i.quantity <= ${SAFETY_STOCK_SQL} THEN 1 ELSE 0 END) AS lowStock
       FROM inventory i
       INNER JOIN parts p ON p.id = i.part_id
       ${WAREHOUSE_JOIN}
       WHERE COALESCE(i.active, 1) = 1 AND COALESCE(p.active, 1) = 1${workshopSql}${physicalScope}
       GROUP BY COALESCE(w.name, i.warehouse, '未分区')
       ORDER BY inventoryRecords DESC, area ASC`,
      workshopParams
    ),
    pool.query(
      `SELECT DATE(sm.created_at) AS movementDate,
              sm.movement_type AS movementType,
              COUNT(*) AS movementCount
       FROM stock_movements sm
       INNER JOIN inventory i ON i.id = sm.inventory_id
       ${MOVEMENT_VOID_JOINS}
       WHERE ${VISIBLE_MOVEMENT} AND sm.created_at >= ${periodStartSql} AND ${ACTIVE_MOVEMENT}${workshopSql}
       GROUP BY DATE(sm.created_at), sm.movement_type
       ORDER BY movementDate ASC`,
      workshopParams
    ),
    pool.query(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN movement_type = 'in' THEN 1 ELSE 0 END) AS inbound,
              SUM(CASE WHEN movement_type = 'out' THEN 1 ELSE 0 END) AS outbound,
              SUM(CASE WHEN movement_type = 'inventory_adjustment' THEN 1 ELSE 0 END) AS inventoryAdjustment,
              SUM(CASE WHEN movement_type = 'initial' THEN 1 ELSE 0 END) AS initial,
              SUM(CASE WHEN movement_type NOT IN ('in', 'out') THEN 1 ELSE 0 END) AS adjustment
       FROM stock_movements sm
       INNER JOIN inventory i ON i.id = sm.inventory_id
       ${MOVEMENT_VOID_JOINS}
       WHERE ${VISIBLE_MOVEMENT} AND sm.created_at >= ${periodStartSql} AND ${ACTIVE_MOVEMENT}${workshopSql}`,
      workshopParams
    ),
    pool.query(
      `SELECT i.id AS inventoryId, p.code AS materialCode, p.name AS materialDesc,
              COALESCE(i.workshop_code, 'raw_grain') AS workshopCode,
              ${UNIT_SQL} AS unit, COUNT(sm.id) AS movementCount,
              SUM(CASE WHEN sm.movement_type = 'out' THEN sm.quantity ELSE 0 END) AS outboundQuantity,
              MAX(sm.created_at) AS lastMovementAt
       FROM stock_movements sm
       INNER JOIN inventory i ON i.id = sm.inventory_id
       INNER JOIN parts p ON p.id = i.part_id
       ${MOVEMENT_VOID_JOINS}
       WHERE ${VISIBLE_MOVEMENT} AND sm.created_at >= ${periodStartSql}
         AND ${ACTIVE_MOVEMENT} AND COALESCE(i.active, 1) = 1 AND COALESCE(p.active, 1) = 1${workshopSql}
       GROUP BY i.id, p.code, p.name, COALESCE(i.workshop_code, 'raw_grain'), ${UNIT_SQL}
       ORDER BY movementCount DESC, lastMovementAt DESC
       LIMIT 8`,
      workshopParams
    )
  ]);
  const summary = summaryRows[0] || {};
  const movementSummary = movementSummaryRows[0] || {};
  res.json({
    success: true,
    data: {
      summary: {
        totalValue: metrics.totalValue,
        missingPrice: metrics.missingPrice,
        missingReorderPoint: metrics.missingReorderPoint,
        materialCategoryCount: Number(summary.materialCategoryCount) || 0,
        inventoryRecords: Number(summary.inventoryRecords) || 0,
        lowStock: Number(summary.lowStock) || 0,
        zeroStock: Number(summary.zeroStock) || 0,
        lowPositiveStock: Number(summary.lowPositiveStock) || 0,
        healthyStock: Number(summary.healthyStock) || 0,
        unconfiguredStock: Number(summary.unconfiguredStock) || 0
      },
      unitTotals: metrics.unitTotals,
      typeSummaries: metrics.typeSummaries,
      scopeBreakdown: metrics.scopeBreakdown,
      areaStats: buildAreaStats(distributionRows),
      areaOverview: areaRows.map(row => ({
        area: row.area,
        inventoryRecords: Number(row.inventoryRecords) || 0,
        partTypes: Number(row.partTypes) || 0,
        lowStock: Number(row.lowStock) || 0
      })),
      lowStockParts: (await visiblePartRows(req.user, lowRows)).map(toPart),
      movementPeriodDays: days,
      movementSummary: {
        total: Number(movementSummary.total) || 0,
        inbound: Number(movementSummary.inbound) || 0,
        outbound: Number(movementSummary.outbound) || 0,
        inventoryAdjustment: Number(movementSummary.inventoryAdjustment) || 0,
        initial: Number(movementSummary.initial) || 0,
        adjustment: Number(movementSummary.adjustment) || 0
      },
      movementTrend: buildMovementTrend(movementRows, days),
      topMovingParts: topMovingRows.map(row => ({
        inventoryId: String(row.inventoryId),
        workshopCode: row.workshopCode,
        materialCode: row.materialCode,
        materialDesc: row.materialDesc,
        unit: row.unit || '',
        movementCount: Number(row.movementCount) || 0,
        outboundQuantity: Number(row.outboundQuantity) || 0,
        lastMovementAt: row.lastMovementAt
      })),
      generatedAt: new Date().toISOString()
    }
  });
}));

router.get('/stock-movements', asyncHandler(async (req, res) => {
  const page = positiveInt(req.query.page, 1, 100000);
  const pageSize = positiveInt(req.query.pageSize, 20, 200);
  const where = buildMovementWhere(partsReadQuery(req));
  const baseFrom = `FROM stock_movements sm
    INNER JOIN inventory i ON i.id = sm.inventory_id
    INNER JOIN parts p ON p.id = i.part_id
    ${WAREHOUSE_JOIN}
    ${MOVEMENT_VOID_JOINS}
    LEFT JOIN app_users u ON u.id = sm.operator_user_id`;

  const [[[summary]], [rows]] = await Promise.all([
    pool.query(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN sm.movement_type = 'in' AND ${ACTIVE_MOVEMENT} THEN 1 ELSE 0 END) AS inbound,
              SUM(CASE WHEN sm.movement_type = 'out' AND ${ACTIVE_MOVEMENT} THEN 1 ELSE 0 END) AS outbound,
              SUM(CASE WHEN sm.movement_type NOT IN ('in', 'out') THEN 1 ELSE 0 END) AS adjustment,
              COUNT(original_void.movement_id) AS voided,
              COUNT(reversal_void.reversal_id) AS reversal
       ${baseFrom} ${where.sql}`,
      where.params
    ),
    pool.query(
      `SELECT sm.*, ${MOVEMENT_VOID_FIELDS}, p.code AS material_code, p.name AS material_desc, p.spec, ${UNIT_SQL} AS unit,
              i.warehouse, COALESCE(w.name, i.warehouse) AS warehouse_area_name,
              COALESCE(i.workshop_code, w.workshop_code, 'raw_grain') AS workshop_code, i.location_note,
              i.location AS location_code, i.shelf, i.direction, i.layer, i.slot,
              COALESCE(sm.operator_name, u.display_name, u.username, '系统') AS operator_name,
              CASE WHEN sm.movement_type = 'inventory_adjustment' AND sm.related_order_no <> '' THEN EXISTS (
                SELECT 1 FROM inventory_orders WHERE inventoryNo=sm.related_order_no
                AND workshop_code=COALESCE(i.workshop_code,w.workshop_code,'raw_grain')
                AND ${visibleRecord('inventory_orders', 'inventory_orders.id')}
              ) ELSE 0 END AS has_inventory_order
       ${baseFrom} ${where.sql}
       ORDER BY sm.created_at DESC, sm.id DESC
       LIMIT ? OFFSET ?`,
      [...where.params, pageSize, (page - 1) * pageSize]
    )
  ]);

  res.json({
    success: true,
    data: rows.map(row => ({ ...toMovementDetail(row), hasInventoryOrder: Number(row.has_inventory_order) === 1 })),
    total: Number(summary.total) || 0,
    page,
    pageSize,
    summary: {
      total: Number(summary.total) || 0,
      inbound: Number(summary.inbound) || 0,
      outbound: Number(summary.outbound) || 0,
      adjustment: Number(summary.adjustment) || 0,
      voided: Number(summary.voided) || 0,
      reversal: Number(summary.reversal) || 0
    }
  });
}));

router.get('/replenishment', asyncHandler(async (req, res) => {
  const page = positiveInt(req.query.page, 1, 100000);
  const pageSize = positiveInt(req.query.pageSize, 100, 200);
  const where = buildPartWhere({ ...partsReadQuery(req), lowStock: '1' });
  const priced = `${MAX_STOCK_SQL} IS NOT NULL AND ${PRICE_SQL} IS NOT NULL`;
  const groups = {
    zero: 'i.quantity <= 0',
    priced,
    missing_price: `${PRICE_SQL} IS NULL`,
    missing_target: `${MAX_STOCK_SQL} IS NULL`
  };
  const group = Object.hasOwn(groups, req.query.group) ? groups[req.query.group] : '1=1';
  const baseFrom = `FROM inventory i
    INNER JOIN parts p ON p.id = i.part_id
    ${WAREHOUSE_JOIN}`;

  const [[[summary]], [suggestedUnitRows], [rows]] = await Promise.all([
    pool.query(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN ${group} THEN 1 ELSE 0 END) AS selectedTotal,
              SUM(CASE WHEN i.quantity <= 0 THEN 1 ELSE 0 END) AS zeroStock,
              SUM(CASE WHEN ${MAX_STOCK_SQL} IS NULL THEN 1 ELSE 0 END) AS missingTarget,
              SUM(CASE WHEN ${PRICE_SQL} IS NULL THEN 1 ELSE 0 END) AS missingPrice,
              SUM(CASE WHEN ${priced} THEN 1 ELSE 0 END) AS pricedCount,
              COALESCE(SUM(CASE WHEN (${group}) AND (${priced}) THEN 1 ELSE 0 END), 0) AS amountCount,
              COALESCE(SUM(CASE WHEN (${group}) AND (${priced})
                THEN GREATEST(${MAX_STOCK_SQL} - i.quantity, 0) * ${PRICE_SQL}
                ELSE 0 END), 0) AS estimatedAmount,
              COALESCE(SUM(CASE WHEN ${PRICE_SQL} IS NOT NULL THEN i.quantity * ${PRICE_SQL} ELSE 0 END), 0) AS stockAmount
       ${baseFrom} ${where.sql}`,
      where.params
    ),
    pool.query(
      `SELECT ${UNIT_SQL} AS unit,
              COALESCE(SUM(GREATEST(${MAX_STOCK_SQL} - i.quantity, 0)), 0) AS totalStock
       ${baseFrom} ${where.sql} AND (${group}) AND ${MAX_STOCK_SQL} IS NOT NULL
       GROUP BY ${UNIT_SQL}`,
      where.params
    ),
    pool.query(
      `${PART_SELECT} ${where.sql} AND (${group})
       ORDER BY CASE WHEN i.quantity <= 0 THEN 0
                     WHEN ${SAFETY_STOCK_SQL} > 0 AND i.quantity <= ${SAFETY_STOCK_SQL} * 0.5 THEN 1
                     ELSE 2 END,
                i.quantity ASC, p.name ASC, i.id ASC
       LIMIT ? OFFSET ?`,
      [...where.params, pageSize, (page - 1) * pageSize]
    )
  ]);

  res.json({
    success: true,
    data: (await visiblePartRows(req.user, rows)).map(row => buildReplenishmentItem(toPart(row))),
    total: Number(summary.selectedTotal ?? summary.total) || 0,
    page,
    pageSize,
    summary: {
      total: Number(summary.total) || 0,
      zeroStock: Number(summary.zeroStock) || 0,
      missingTarget: Number(summary.missingTarget) || 0,
      missingPrice: Number(summary.missingPrice) || 0,
      pricedCount: Number(summary.pricedCount) || 0,
      amountCount: Number(summary.amountCount) || 0,
      estimatedAmount: Number(summary.estimatedAmount) || 0,
      stockAmount: Number(summary.stockAmount) || 0,
      suggestedUnitTotals: formatUnitTotals(suggestedUnitRows)
    }
  });
}));

router.get('/parts/:id/movements', asyncHandler(async (req, res) => {
  const inventoryId = parseInventoryId(req.params.id);
  const pageSize = positiveInt(req.query.pageSize, 20, 100);
  const workshop = partsReadScope(req.user);
  const workshopCondition = workshop
    ? " AND EXISTS (SELECT 1 FROM inventory i WHERE i.id=sm.inventory_id AND COALESCE(i.workshop_code,'raw_grain')=?)" : '';
  const [rows] = await pool.query(
    `SELECT sm.*, ${MOVEMENT_VOID_FIELDS},
            COALESCE(sm.operator_name, u.display_name, u.username, '系统') AS operator_name
     FROM stock_movements sm
     ${MOVEMENT_VOID_JOINS}
     LEFT JOIN app_users u ON u.id = sm.operator_user_id
     WHERE sm.inventory_id = ? AND ${VISIBLE_MOVEMENT}${workshopCondition}
     ORDER BY sm.created_at DESC, sm.id DESC
     LIMIT ?`,
    workshop ? [inventoryId, workshop, pageSize] : [inventoryId, pageSize]
  );
  res.json({ success: true, data: rows.map(toMovement) });
}));

router.get('/parts/import-template', requireAnyWorkshopEditor, asyncHandler(async (req, res) => {
  const workshopCode = resolvePartLedgerWorkshop(req.user, req.query?.workshopCode);
  const schema = workshopImportSchema(workshopCode);
  const buffer = await makePartsTemplate(workshopCode);
  sendXlsx(res, `${schema.name}备件导入模板.xlsx`, buffer);
}));

router.get('/parts/:id', asyncHandler(async (req, res) => {
  const workshop = partsReadScope(req.user);
  const workshopCondition = workshop ? " AND COALESCE(i.workshop_code,'raw_grain') = ?" : '';
  const [rows] = await pool.query(
    `${PART_SELECT} WHERE i.id = ? AND COALESCE(i.active, 1) = 1 AND COALESCE(p.active, 1) = 1${workshopCondition} LIMIT 1`,
    workshop ? [req.params.id, workshop] : [req.params.id]
  );
  if (!rows.length) throw new ApiError(404, '备件库存记录不存在');
  res.json({ success: true, data: toPart((await visiblePartRows(req.user, rows))[0]) });
}));

router.post('/parts', requireAnyWorkshopEditor, asyncHandler(async (req, res) => {
  const data = req.body || {};
  const workshopCode = normalizeWorkshopCode(data.workshopCode, 'raw_grain');
  assertWorkshopWrite(req.user, workshopCode);
  const quStock = workshopCode === 'qu_making';
  const code = String(data.materialCode || '').trim();
  const name = String(data.materialDesc || '').trim();
  if (!code) throw new ApiError(400, '物料编码不能为空');
  if (!name) throw new ApiError(400, '物料描述不能为空');
  const totalStock = parseNonNegativeQuantity(data.totalStock ?? 0, '初始库存');
  if (quStock && (data.unit && data.unit !== '个' || !Number.isInteger(totalStock) || totalStock > 2147483647)) {
    throw new ApiError(400, '制曲备件单位为“个”，库存量须为有效非负整数');
  }
  for (const [field, label] of [['reorderPoint','订购点'],['maxStock','最高储备']]) {
    if (data[field] !== '' && data[field] != null) data[field] = parseNonNegativeQuantity(data[field], label);
  }
  const price = parseInventoryPrice(data.price);

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [existingParts] = await connection.query(
      'SELECT id,name,spec,part_type,usage_description,remark FROM parts WHERE code = ? AND workshop_code=? LIMIT 1 FOR UPDATE',
      [code, workshopCode]
    );
    const existingPart = existingParts.length > 0;
    let partId;
    if (existingPart) {
      partId = existingParts[0].id;
      let sharedMaster = false;
      if (req.user.role !== 'admin') {
        const [[otherUse]] = await connection.query(
          `SELECT COUNT(*) AS total FROM inventory WHERE part_id=? AND COALESCE(active,1)=1
           AND COALESCE(workshop_code,'raw_grain')<>?`,
          [partId, workshopCode]
        );
        sharedMaster = Number(otherUse.total) > 0;
        if (sharedMaster && changedSharedDescriptors(existingParts[0], {
          materialDesc: name,
          spec: optionalValue(data.spec),
          partType: optionalValue(data.partType),
          usageDescription: optionalValue(data.usageDescription)
        }).length) {
          throw new ApiError(403, '该物料被其他车间使用，主信息只能由总管理员修改；请保留原主信息后新增本车间库位');
        }
      }
      // A local unit/price/threshold belongs to this new inventory record; do
      // not change shared defaults used by another workshop's inventory.
      if (!sharedMaster) {
        await connection.query(
          `UPDATE parts SET active=1, name=?, spec=COALESCE(?, spec), unit=COALESCE(?, unit),
            part_type=COALESCE(?, part_type), usage_description=COALESCE(?, usage_description)
           WHERE id=?`,
          [name, optionalValue(data.spec), optionalValue(data.unit), optionalValue(data.partType), optionalValue(data.usageDescription), partId]
        );
      }
    } else {
      const brand = name.includes(',') ? name.split(',')[0].trim() : null;
      const [partResult] = await connection.query(
        `INSERT INTO parts
         (code, name, spec, unit, brand, safety_stock, max_stock, part_type, usage_description, price, remark, workshop_code, active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [code, name, optionalValue(data.spec), data.unit || '个', brand, optionalValue(data.reorderPoint ?? data.safetyStock),
          optionalValue(data.maxStock), optionalValue(data.partType), optionalValue(data.usageDescription),
          price, data.remark || null, workshopCode]
      );
      partId = partResult.insertId;
    }

    if (Object.hasOwn(data, 'modelId')) await bindPartModel(connection, req.user, partId, data.modelId, workshopCode);

    const warehouse = quStock ? { code: null } : await resolveWarehouse(connection, data);
    const locationCode = quStock ? null : optionalValue(data.locationCode);
    const locationType = quStock || data.locationType === 'free_text' ? 'free_text' : 'shelf';
    const locationNote = optionalValue(data.locationNote);
    const shelf = quStock ? null : optionalValue(data.shelf);
    const position = quStock ? null : optionalValue(data.position);
    const layer = quStock ? null : optionalValue(data.layer);
    const location = quStock ? null : optionalValue(data.location);
    const [duplicateLocations] = quStock ? await connection.query(
      "SELECT i.id FROM inventory i WHERE i.part_id=? AND i.workshop_code='qu_making' AND COALESCE(i.active,1)=1 LIMIT 1 FOR UPDATE",
      [partId]
    ) : await connection.query(
      `SELECT i.id
       FROM inventory i
       ${warehouseJoin('i', 'existing_warehouse')}
       WHERE i.part_id = ?
         AND COALESCE(i.active, 1) = 1
         AND COALESCE(i.workshop_code, 'raw_grain') = ?
         AND (i.warehouse = ? OR COALESCE(existing_warehouse.name, i.warehouse) = ?)
         AND NULLIF(i.location, '') <=> ?
         AND i.shelf <=> ? AND i.direction <=> ? AND i.layer <=> ? AND i.slot <=> ?
       LIMIT 1
       FOR UPDATE`,
      [partId, workshopCode, warehouse.code, warehouse.name, locationCode, shelf, position, layer, location]
    );
    if (duplicateLocations.length) throw new ApiError(409, quStock ? '该制曲物料已存在库存，请编辑原记录' : '该物料的完整库位已存在');

    const [inventoryResult] = await connection.query(
      `INSERT INTO inventory
       (part_id, warehouse, workshop_code, location, shelf, direction, layer, slot, location_type, location_note,
        quantity, unit_override, safety_stock_override, max_stock_override, price_override, price_is_explicit, active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [partId, warehouse.code, workshopCode, locationCode, shelf, position, layer, location, locationType, locationNote,
        totalStock, quStock ? '个' : optionalValue(data.unit), optionalValue(data.reorderPoint ?? data.safetyStock),
        optionalValue(data.maxStock), price, Object.hasOwn(data, 'price')]
    );
    if (totalStock > 0) {
      await connection.query(
        `INSERT INTO stock_movements
         (inventory_id, movement_type, quantity, before_quantity, after_quantity, reason,
          operator_user_id, operator_name)
         VALUES (?, 'initial', ?, 0, ?, '新增备件初始库存', ?, ?)`,
        [inventoryResult.insertId, totalStock, totalStock, req.user.id, req.user.displayName]
      );
    }
    const [rows] = await connection.query(`${PART_SELECT} WHERE i.id = ?`, [inventoryResult.insertId]);
    if (!rows.length) throw new Error('新增库存记录后未能读回数据');
    await connection.commit();
    res.status(201).json({
      success: true,
      msg: existingPart ? '新增备件库位成功' : '新增备件成功',
      data: toPart((await modelReviews.decoratePartRows(connection, req.user, rows))[0])
    });
  } catch (error) {
    await connection.rollback();
    if (error?.code === 'ER_DUP_ENTRY') {
      throw new ApiError(409, '该物料的库位记录已存在');
    }
    throw error;
  } finally {
    connection.release();
  }
}));

router.post('/parts/import-preview', requireAnyWorkshopEditor, partLedgerUpload, asyncHandler(async (req, res) => {
  if (!req.file) throw new ApiError(400, '请选择要校验的 .xlsx 台账文件');
  const workshopCode = resolvePartLedgerWorkshop(req.user, req.body?.workshopCode);
  const { info } = await partImportPlan(req,workshopCode);
  res.json({success:info.validCount>0, msg:'可导入 '+info.validCount+' 行，跳过 '+info.skipped+' 行',data:info});
}));

router.post('/parts/import-error-report', requireAnyWorkshopEditor, partLedgerUpload, asyncHandler(async (req, res) => {
  if (!req.file) throw new ApiError(400, '请选择要生成错误修正表的 .xlsx 台账文件');
  const workshopCode = resolvePartLedgerWorkshop(req.user, req.body?.workshopCode);
  const {info} = await partImportPlan(req,workshopCode);
  const wanted = importRowSet(req.body?.problemRows);
  const errors = wanted ? info.errors.filter(e=>wanted.has(e.row)) : info.errors;
  if(wanted) {
    const present = new Set(errors.map(e=>e.row));
    for(const n of wanted) if(!present.has(n))errors.push({row:n,field:'提交',reason:'写入时校验未通过',suggestion:'核对编码、库位和权限后重新校验'});
  }
  if (!errors.length) throw new ApiError(400, '当前台账校验通过，无需生成错误修正表');
  const schema = workshopImportSchema(workshopCode);
  const buffer = await makePartsErrorWorkbook(req.file.buffer, errors);
  sendXlsx(res, `${schema.name}备件导入错误修正表.xlsx`, buffer);
}));

router.post('/parts/import', requireAnyWorkshopEditor, partLedgerUpload, asyncHandler(async (req, res) => {
  if (!req.file) throw new ApiError(400, '请选择要导入的 .xlsx 台账文件');
  const workshopCode = resolvePartLedgerWorkshop(req.user, req.body?.workshopCode);
  const { valid:records, info } = await partImportPlan(req,workshopCode);
  const errors = info.errors;
  if (!records.length) throw new ApiError(422,'没有可以导入的记录',{errors});
  const defaultWarehouse = {
    raw_grain: { code: 'RAW_GRAIN_MAIN', name: '原粮车间备件库' },
    qu_making: { code: 'QU_MAKING_MAIN', name: '制曲车间备件库' },
    brewing: { code: 'BREWING_MAIN', name: '酿酒车间备件库' }
  }[workshopCode];
  const connection = await pool.getConnection();
  let inserted = 0;
  let updated = 0;
  try {
    await connection.beginTransaction();
    const quLedger = workshopCode === 'qu_making';
    const importedParts = new Set();
    for (const record of records) {
      await connection.query('SAVEPOINT ledger_row');
      try {
        const [[existingPart]] = await connection.query(
          'SELECT id,name,spec,part_type,usage_description,remark FROM parts WHERE code=? AND workshop_code=? LIMIT 1 FOR UPDATE',
          [record.materialCode, workshopCode]
        );
        if (existingPart && info.mode === 'add') throw new ApiError(409,'本车间已有该编码');
        if (req.body.approvedUpdates && Boolean(existingPart)!==record.isUpdate) throw new ApiError(409,'校验后该编码的状态已变化');
        let sharedMaster = false;
        if (existingPart && req.user.role !== 'admin') {
          const [[otherUse]] = await connection.query(
            `SELECT COUNT(*) AS total FROM inventory WHERE part_id=? AND COALESCE(active,1)=1
             AND COALESCE(workshop_code,'raw_grain')<>?`, [existingPart.id, workshopCode]
          );
          sharedMaster = Number(otherUse.total) > 0;
          if (sharedMaster && changedSharedDescriptors(existingPart, record).length) {
            throw new ApiError(403, `物料 ${record.materialCode} 被其他车间使用，主信息不一致，请由总管理员核对`);
          }
        }
        if (!existingPart) {
          await connection.query(
            'INSERT INTO parts (code,name,spec,unit,safety_stock,max_stock,part_type,usage_description,price,remark,workshop_code,active) VALUES (?,?,?,?,?,?,?,?,?,?,?,1)',
            [record.materialCode,record.materialDesc,record.spec,record.unit,record.reorderPoint,record.maxStock,record.partType,record.usageDescription,record.price,record.remark,workshopCode]);
        } else if (!sharedMaster) {
          await connection.query(
            `INSERT INTO parts
             (code, name, spec, unit, safety_stock, max_stock, part_type, usage_description, price, remark, workshop_code, active)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
             ON DUPLICATE KEY UPDATE name=VALUES(name), spec=COALESCE(VALUES(spec), spec),
               unit=IF(?,VALUES(unit),unit), safety_stock=COALESCE(VALUES(safety_stock), safety_stock),
               max_stock=COALESCE(VALUES(max_stock), max_stock), part_type=COALESCE(VALUES(part_type), part_type),
               usage_description=COALESCE(VALUES(usage_description), usage_description),
               remark=COALESCE(VALUES(remark), remark), active=1`,
            [record.materialCode, record.materialDesc, record.spec, record.unit, record.reorderPoint,
              record.maxStock, record.partType, record.usageDescription, record.price, record.remark, workshopCode,
              quLedger || record.unitProvided !== false]
          );
        }
        const [[part]] = await connection.query('SELECT id FROM parts WHERE code=? AND workshop_code=? LIMIT 1 FOR UPDATE', [record.materialCode, workshopCode]);
        if (importedParts.has(part.id)) throw new ApiError(409, `物料 ${record.materialCode} 在本次台账重复`);
        importedParts.add(part.id);
        if (record.modelName) await bindPartModel(connection, req.user, part.id, { name: record.modelName }, workshopCode);
        const stock = quLedger ? await importQuStock(connection, part.id, record)
          : await importLocatedStock(connection, part.id, record, workshopCode, defaultWarehouse);
        if (stock.before !== stock.quantity) {
          await connection.query(
            `INSERT INTO stock_movements
             (inventory_id,movement_type,quantity,before_quantity,after_quantity,reason,operator_user_id,operator_name)
             VALUES (?, 'inventory_adjustment', ?, ?, ?, '备件台账导入', ?, ?)`,
            [stock.id, Math.abs(stock.quantity - stock.before), stock.before, stock.quantity, req.user.id, req.user.displayName]
          );
        }
        if (existingPart) updated++; else inserted++;
      } catch(error) {
        const duplicate = error.code === 'ER_DUP_ENTRY';
        const invalid = ['ER_DATA_TOO_LONG','ER_WARN_DATA_OUT_OF_RANGE'].includes(error.code);
        if (!duplicate && !invalid && !(error instanceof ApiError && [400,403,409,422].includes(error.status))) throw error;
        await connection.query('ROLLBACK TO SAVEPOINT ledger_row');
        errors.push({row:record.sourceRow,field:'提交',reason:duplicate?'编号或库位重复':invalid?'字段超出允许范围':error.message,
          suggestion:'核对编码、库位和权限后重新校验'});
      }
    }
    await connection.commit();
    errors.sort((a,b)=>a.row-b.row);
    const skipped = new Set(errors.map(e=>e.row)).size;
    res.json({
      success: true,
      msg:'新增 '+inserted+' 行，更新 '+updated+' 行，跳过 '+skipped+' 行',
      data: { total:info.total,inserted,updated,skipped,errors,errorCount:errors.length,workshopCode }
    });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

function readStockThresholds(data) {
  const reorderPoint = data.reorderPoint === '' || data.reorderPoint == null ? null : parseNonNegativeQuantity(data.reorderPoint, '订购点');
  const maxStock = data.maxStock === '' || data.maxStock == null ? null : parseNonNegativeQuantity(data.maxStock, '最高储备');
  if (reorderPoint !== null && maxStock !== null && maxStock < reorderPoint) throw new ApiError(400, '最高储备不能低于订购点');
  return { reorderPoint, maxStock };
}

router.patch('/parts/:id', requireAnyWorkshopEditor, asyncHandler(async (req, res) => {
  const inventoryId = parseInventoryId(req.params.id);
  const data = req.body || {};
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.query(
      `SELECT i.part_id AS partId, i.warehouse, COALESCE(i.workshop_code,'raw_grain') AS workshopCode,
              p.code, p.name, p.spec, p.unit, p.brand, p.part_type AS partType,
              p.usage_description AS usageDescription, p.remark
       FROM inventory i INNER JOIN parts p ON p.id=i.part_id
       WHERE i.id=? AND COALESCE(i.active,1)=1 AND COALESCE(p.active,1)=1 FOR UPDATE`,
      [inventoryId]
    );
    if (!rows.length) throw new ApiError(404, '备件库存记录不存在或已停用');
    const current = rows[0];
    assertWorkshopWrite(req.user, current.workshopCode);
    const quStock = current.workshopCode === 'qu_making';

    if (quStock && Object.keys(data).length === 2 && Object.hasOwn(data, 'reorderPoint') && Object.hasOwn(data, 'maxStock')) {
      const { reorderPoint, maxStock } = readStockThresholds(data);
      await connection.query('UPDATE inventory SET safety_stock_override=?, max_stock_override=? WHERE id=?', [reorderPoint, maxStock, inventoryId]);
      const [[saved]] = await connection.query(
        `SELECT ${SAFETY_STOCK_SQL} AS reorderPoint, ${MAX_STOCK_SQL} AS maxStock
         FROM inventory i INNER JOIN parts p ON p.id=i.part_id WHERE i.id=?`,
        [inventoryId]
      );
      if (saved.reorderPoint != null && saved.maxStock != null && saved.maxStock < saved.reorderPoint) {
        throw new ApiError(400, '最高储备不能低于订购点');
      }
      await connection.commit();
      return res.json({ success: true, msg: '储备设置已保存', data: saved });
    }

    const code = String(data.materialCode ?? current.code).trim();
    const name = String(data.materialDesc ?? current.name).trim();
    if (!code) throw new ApiError(400, '物料编码不能为空');
    if (!name) throw new ApiError(400, '物料名称不能为空');
    if (code.length > 60 || name.length > 300) throw new ApiError(400, '物料编码或名称超过长度限制');
    const globalValues = {
      code,
      name,
      spec: optionalValue(data.spec),
      unit: quStock ? '个' : optionalValue(data.unit) || '个',
      brand: optionalValue(data.brand),
      partType: optionalValue(data.partType),
      usageDescription: optionalValue(data.usageDescription),
      remark: optionalValue(data.remark)
    };
    const globalChanged = code !== current.code || name !== current.name
      || ['spec', 'brand', 'partType', 'usageDescription', 'remark']
        .some(key => String(globalValues[key] ?? '') !== String(current[key] ?? ''));
    let sharedAcrossWorkshops = false;
    if (req.user.role !== 'admin') {
      const [[usage]] = await connection.query(
        `SELECT COUNT(DISTINCT COALESCE(workshop_code,'raw_grain')) AS workshopCount
         FROM inventory WHERE part_id=? AND COALESCE(active,1)=1`,
        [current.partId]
      );
      sharedAcrossWorkshops = Number(usage.workshopCount) > 1;
      if (globalChanged && sharedAcrossWorkshops) throw new ApiError(403, '该物料被多个车间共用，物料主信息只能由总管理员修改');
    }
    const [codeRows] = await connection.query('SELECT id FROM parts WHERE code=? AND workshop_code=? AND id<>? LIMIT 1', [code, current.workshopCode, current.partId]);
    if (codeRows.length) throw new ApiError(409, '该物料编码已被其他备件使用');

    const { reorderPoint, maxStock } = readStockThresholds(data);
    const hasPrice = Object.hasOwn(data, 'price');
    const price = hasPrice ? [parseInventoryPrice(data.price)] : [];

    const locationType = quStock || data.locationType === 'free_text' ? 'free_text' : 'shelf';
    const locationCode = locationType === 'shelf' ? String(data.locationCode || '').trim() : '';
    let shelf = null;
    let position = null;
    let layer = null;
    let slot = null;
    if (locationCode) {
      if (!/^\d{6}$/.test(locationCode)) throw new ApiError(400, '六位库位码必须是6位数字');
      shelf = Number(locationCode.slice(0, 2));
      position = Number(locationCode.slice(2, 3));
      layer = Number(locationCode.slice(3, 4));
      slot = Number(locationCode.slice(4, 6));
      if (shelf < 1 || ![1, 2].includes(position) || layer < 1 || layer > 4 || slot < 1) {
        throw new ApiError(400, '六位库位码中的货架、方位、层数或货位无效');
      }
      const [occupied] = await connection.query(
        `SELECT i.id, p.code FROM inventory i INNER JOIN parts p ON p.id=i.part_id
         WHERE i.id<>? AND COALESCE(i.workshop_code,'raw_grain')=?
           AND COALESCE(i.active,1)=1 AND NULLIF(i.location,'')=? LIMIT 1 FOR UPDATE`,
        [inventoryId, current.workshopCode, locationCode]
      );
      if (occupied.length) throw new ApiError(409, `库位${locationCode}已被物料${occupied[0].code}占用`);
    }
    const warehouse = quStock ? { code: current.warehouse } : await resolveWarehouse(connection, { ...data, workshopCode: current.workshopCode });

    await connection.query(
      `UPDATE parts SET code=?,name=?,spec=?,unit=?,brand=?,part_type=?,usage_description=?,remark=? WHERE id=?`,
      [globalValues.code, globalValues.name, globalValues.spec, sharedAcrossWorkshops ? current.unit : globalValues.unit, globalValues.brand,
        globalValues.partType, globalValues.usageDescription, globalValues.remark, current.partId]
    );
    await connection.query(
      `UPDATE inventory SET warehouse=?,location=?,shelf=?,direction=?,layer=?,slot=?,location_type=?,location_note=?,
              unit_override=?,safety_stock_override=?,max_stock_override=?${hasPrice ? ',price_override=?,price_is_explicit=1' : ''} WHERE id=?`,
      [warehouse.code, locationCode || null, shelf, position, layer, slot, locationType,
        locationType === 'free_text' ? optionalValue(data.locationNote) : null,
        globalValues.unit, reorderPoint, maxStock, ...price, inventoryId]
    );
    if (Object.hasOwn(data, 'modelId')) await bindPartModel(connection, req.user, current.partId, data.modelId, current.workshopCode);
    const [updatedRows] = await connection.query(`${PART_SELECT} WHERE i.id=? LIMIT 1`, [inventoryId]);
    await connection.commit();
    res.json({ success: true, msg: '备件信息已保存', data: toPart((await modelReviews.decoratePartRows(connection, req.user, updatedRows))[0]) });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

router.post('/parts/batch-delete', requireAnyWorkshopEditor, asyncHandler(async (req, res) => {
  const data = await deleteParts(pool, req.user, req.body?.ids, { dryRun: req.body?.dryRun === true });
  res.json({ success: true, msg: req.body?.dryRun === true ? '删除条件已校验' : `已删除${data.deletedCount}条备件，历史流水已保留`, data });
}));

router.delete('/parts/:id', requireAnyWorkshopEditor, asyncHandler(async (req, res) => {
  const data = await deleteParts(pool, req.user, [req.params.id]);
  res.json({ success: true, msg: '备件记录已停用，历史流水已保留', data });
}));

router.post('/parts/:id/stock', requireAnyWorkshopEditor, asyncHandler(async (req, res) => {
  const inventoryId = parseInventoryId(req.params.id);
  const type = req.body?.type;
  const quantity = Number(req.body?.quantity);
  if (!['in', 'out'].includes(type)) throw new ApiError(400, '出入库类型无效');
  if (!Number.isFinite(quantity) || quantity <= 0) throw new ApiError(400, '数量必须大于0');
  const metadata = parseMovementMetadata(type, {
    ...(req.body || {}),
    reasonCode: req.body?.reasonCode || (type === 'in' ? 'other_in' : 'other_out'),
    reasonDetail: req.body?.reasonDetail ?? req.body?.reason
  });

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    assertMovementAssociations(metadata);
    const [rows] = await connection.query(
      `SELECT i.quantity, COALESCE(i.workshop_code, 'raw_grain') AS workshop_code
       FROM inventory i
       INNER JOIN parts p ON p.id = i.part_id
       WHERE i.id = ? AND COALESCE(i.active, 1) = 1 AND COALESCE(p.active, 1) = 1
       FOR UPDATE`,
      [inventoryId]
    );
    if (!rows.length) throw new ApiError(404, '备件库存记录不存在或已停用');
    assertWorkshopWrite(req.user, rows[0].workshop_code);

    const currentStock = Number(rows[0].quantity) || 0;
    const newStock = type === 'in' ? currentStock + quantity : currentStock - quantity;
    if (newStock < 0) throw new ApiError(400, '库存不足');
    await connection.query('UPDATE inventory SET quantity = ? WHERE id = ?', [newStock, inventoryId]);
    await connection.query(
      `INSERT INTO stock_movements
       (inventory_id, movement_type, quantity, before_quantity, after_quantity, reason,
        reason_code, department, recipient, equipment_id, maintenance_order_id, batch_no,
        operator_user_id, operator_name)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [inventoryId, type, quantity, currentStock, newStock, metadata.reason, metadata.reasonCode,
        metadata.department, metadata.recipient, metadata.equipmentId, metadata.maintenanceOrderId,
        metadata.batchNo, req.user.id, req.user.displayName]
    );
    const [updatedRows] = await connection.query(`${PART_SELECT} WHERE i.id = ?`, [inventoryId]);
    if (!updatedRows.length) throw new Error('库存更新后未能读回数据');
    await connection.commit();
    res.json({ success: true, msg: '操作成功', data: toPart((await modelReviews.decoratePartRows(connection, req.user, updatedRows))[0]) });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

router.get('/warehouse-areas', asyncHandler(async (req, res) => {
  res.json({ success: true, data: await listWarehouseAreas(pool, partsReadScope(req.user, req.query.workshopCode)) });
}));

router.post('/warehouse-areas', requireAnyWorkshopEditor, asyncHandler(async (req, res) => {
  res.json({ success: true, data: await createWarehouseArea(pool, req.user, req.body) });
}));

async function readInventoryFilters(query) {
  const workshopCode = query.workshopCode ? normalizeWorkshopCode(query.workshopCode) : '';
  const workshopSql = workshopCode ? " AND COALESCE(i.workshop_code, 'raw_grain') = ?" : '';
  const workshopParams = workshopCode ? [workshopCode] : [];
  const [[rows], [partTypeRows]] = await Promise.all([
    pool.query(
    `SELECT DISTINCT i.warehouse, COALESCE(w.name, i.warehouse) AS warehouseAreaName,
            COALESCE(i.workshop_code, w.workshop_code, 'raw_grain') AS workshopCode,
            i.shelf, i.layer
     FROM inventory i
     ${WAREHOUSE_JOIN}
     INNER JOIN parts p ON p.id = i.part_id
     WHERE COALESCE(i.active, 1) = 1 AND COALESCE(p.active, 1) = 1${workshopSql}
     ORDER BY warehouseAreaName ASC, i.shelf ASC, i.layer ASC`,
      workshopParams
    ),
    pool.query(`SELECT DISTINCT COALESCE(NULLIF(TRIM(p.part_type), ''), '未填写') AS partType
                FROM parts p INNER JOIN inventory i ON i.part_id=p.id
                WHERE COALESCE(p.active,1)=1 AND COALESCE(i.active,1)=1${workshopSql}
                ORDER BY partType ASC`, workshopParams)
  ]);
  const areas = [];
  const shelfMap = {};
  const layerMap = {};
  rows.forEach(row => {
    if (workshopCode === 'qu_making' || row.workshopCode === 'qu_making') return;
    const area = row.warehouseAreaName || row.warehouse || '未指定';
    const shelfDisplay = row.shelf === null ? '未指定' : `${row.shelf}号`;
    const layerDisplay = row.layer === null ? '未指定' : `${row.layer}层`;
    if (!areas.includes(area)) areas.push(area);
    if (!shelfMap[area]) shelfMap[area] = [];
    if (!shelfMap[area].includes(shelfDisplay)) shelfMap[area].push(shelfDisplay);
    if (!layerMap[area]) layerMap[area] = {};
    if (!layerMap[area][shelfDisplay]) layerMap[area][shelfDisplay] = [];
    if (!layerMap[area][shelfDisplay].includes(layerDisplay)) layerMap[area][shelfDisplay].push(layerDisplay);
  });
  return {
    areas: areas.sort(compareBusinessNames),
    shelfMap: Object.fromEntries(Object.entries(shelfMap).map(([area,shelves])=>[area,shelves.sort(compareBusinessNames)])),
    layerMap: Object.fromEntries(Object.entries(layerMap).map(([area,shelves])=>[area,Object.fromEntries(Object.entries(shelves).map(([shelf,layers])=>[shelf,layers.sort(compareBusinessNames)]))])),
    workshops: WORKSHOPS,
    partTypes: partTypeRows.map(row => row.partType).filter(Boolean).sort(compareBusinessNames)
  };
}

router.get('/filters', asyncHandler(async (req, res) => {
  const filters = await readInventoryFilters(partsReadQuery(req));
  const workshop = partsReadScope(req.user);
  if (workshop) filters.workshops = filters.workshops.filter(item => item.code === workshop);
  res.json({ success: true, data: filters });
}));

router.get('/dashboard', asyncHandler(async (req, res) => {
  const query = partsReadQuery(req);
  const metrics = await inventoryMetrics(query);
  const where = buildPartWhere(query);
  const [lowRows] = await pool.query(`${PART_SELECT} ${where.sql} AND ${SAFETY_STOCK_SQL} IS NOT NULL AND i.quantity <= ${SAFETY_STOCK_SQL} ORDER BY i.quantity ASC,i.id ASC LIMIT 3`, where.params);
  res.json({ success:true, data:{ dashboard:{ ...metrics, totalStock: metrics.unitTotals.length === 1 ? metrics.unitTotals[0].total : null }, lowStockParts:(await visiblePartRows(req.user, lowRows)).map(toPart) } });
}));

const partImageDir = config.parts.uploadDir;
const categoryModelDir = config.parts.modelDir;
const categoryImageDir = path.join(partImageDir, 'categories');
fs.mkdirSync(partImageDir, { recursive: true });
fs.mkdirSync(categoryModelDir, { recursive: true });
fs.mkdirSync(categoryImageDir, { recursive: true });

const IMAGE_EXTENSIONS = /^\.(jpe?g|png|webp|gif|bmp)$/i;

function imageExtension(file) {
  return path.extname(file?.originalname || file?.filename || '').toLowerCase();
}

function isSupportedImageFile(file) {
  return IMAGE_EXTENSIONS.test(imageExtension(file));
}

async function assertValidImage(file) {
  const handle = await fs.promises.open(file.path, 'r');
  try {
    const header = Buffer.alloc(12);
    const { bytesRead } = await handle.read(header, 0, header.length, 0);
    let detected = '';
    if (bytesRead >= 8 && header.subarray(0, 8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]))) detected = '.png';
    else if (bytesRead >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) detected = '.jpg';
    else if (bytesRead >= 6 && ['GIF87a', 'GIF89a'].includes(header.toString('ascii', 0, 6))) detected = '.gif';
    else if (bytesRead >= 12 && header.toString('ascii', 0, 4) === 'RIFF' && header.toString('ascii', 8, 12) === 'WEBP') detected = '.webp';
    else if (bytesRead >= 2 && header.toString('ascii', 0, 2) === 'BM') detected = '.bmp';
    if (!detected) throw new ApiError(400, '图片内容无效，仅支持 JPG、PNG、WEBP、GIF 或 BMP；不支持 SVG');
    const declared = imageExtension(file);
    const compatible = detected === declared || (detected === '.jpg' && declared === '.jpeg');
    if (!compatible) throw new ApiError(400, '图片内容与文件扩展名不一致，请使用原始图片文件');
    return detected;
  } finally {
    await handle.close();
  }
}

function uploadedCategoryFiles(req) {
  return {
    model: req.files?.model?.[0] || null,
    image: req.files?.image?.[0] || null
  };
}

async function removeUploadedFiles(files) {
  await Promise.all((Array.isArray(files) ? files : [files]).filter(Boolean).map(file => fs.promises.unlink(file.path).catch(() => {})));
}

function uploadedPartImagePath(url) {
  const prefix = '/uploads/part-images/';
  const value = String(url || '');
  if (!value.startsWith(prefix)) return null;
  const relative = value.slice(prefix.length);
  if (!relative || relative.includes('/') || path.basename(relative) !== relative) return null;
  return path.join(partImageDir, relative);
}

function uploadedCategoryImagePath(url) {
  const prefix = '/uploads/part-images/categories/';
  const value = String(url || '');
  if (!value.startsWith(prefix)) return null;
  const relative = value.slice(prefix.length);
  if (!relative || relative.includes('/') || path.basename(relative) !== relative) return null;
  return path.join(categoryImageDir, relative);
}

function uploadedCategoryModelPath(url) {
  const prefix = '/uploads/part-models/';
  const value = String(url || '');
  if (!value.startsWith(prefix)) return null;
  const relative = value.slice(prefix.length);
  if (!relative || relative.includes('/') || path.basename(relative) !== relative) return null;
  return path.join(categoryModelDir, relative);
}

const partImageStorage = multer.diskStorage({
  destination: (_req, _file, callback) => callback(null, partImageDir),
  filename: (_req, file, callback) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!IMAGE_EXTENSIONS.test(ext)) return callback(new Error('仅支持 JPG、PNG、WEBP、GIF 或 BMP 图片；不支持 SVG'));
    callback(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`);
  }
});

const partImageUpload = multer({
  storage: partImageStorage,
  limits: { fileSize: config.parts.maxFileSize, files: 1 },
  fileFilter: (_req, file, callback) => {
    const ok = isSupportedImageFile(file);
    callback(ok ? null : new Error('仅支持 JPG、PNG、WEBP、GIF 或 BMP 图片；不支持 SVG'), ok);
  }
}).single('image');

router.post('/parts/:partId/image', requireAnyWorkshopEditor, asyncHandler(async (req, res) => {
  const partId = positiveInt(req.params.partId, 0, Number.MAX_SAFE_INTEGER);
  if (!partId) throw new ApiError(400, '备件ID无效');
  await assertPartAssetWrite(req.user, partId);
  partImageUpload(req, res, async error => {
    if (error) return res.status(error.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({ success: false, msg: error.message || '图片上传失败' });
    if (!req.file) return res.status(400).json({ success: false, msg: '请选择图片文件' });
    try {
      await assertValidImage(req.file);
      let previousImageUrl;
      const imageUrl = `/uploads/part-images/${req.file.filename}`;
      await withPartAssetWrite(pool, req.user, [partId], async connection => {
        const [[part]]=await connection.query('SELECT image_url FROM parts WHERE id=?',[partId]);
        previousImageUrl=part.image_url;
        return connection.query('UPDATE parts SET image_url=? WHERE id=?',[imageUrl,partId]);
      });
      const previousPath = uploadedPartImagePath(previousImageUrl);
      if (previousPath && previousPath !== req.file.path) await fs.promises.unlink(previousPath).catch(() => {});
      res.json({ success: true, msg: '实物图片已上传', data: { imageUrl, imageSource: 'part' } });
    } catch (cause) {
      await removeUploadedFiles(req.file);
      if (cause instanceof ApiError) return res.status(cause.status || 400).json({ success: false, msg: cause.message });
      return res.status(500).json({ success: false, msg: '保存失败' });
    }
  });
}));

router.delete('/parts/:partId/image', requireAnyWorkshopEditor, asyncHandler(async (req, res) => {
  const partId = positiveInt(req.params.partId, 0, Number.MAX_SAFE_INTEGER);
  if (!partId) throw new ApiError(400, '备件ID无效');
  await assertPartAssetWrite(req.user, partId);
  let previousImageUrl;
  await withPartAssetWrite(pool, req.user, [partId], async connection=>{
    const [[part]]=await connection.query('SELECT image_url FROM parts WHERE id=?',[partId]);
    previousImageUrl=part.image_url;
    if (req.body?.expectedImageUrl !== undefined && req.body.expectedImageUrl !== previousImageUrl) {
      throw new ApiError(409, '备件图片已变化，请重新读取后勾选');
    }
    return connection.query('UPDATE parts SET image_url=NULL WHERE id=?',[partId]);
  });
  const ownedPath = uploadedPartImagePath(previousImageUrl);
  if (ownedPath) await fs.promises.unlink(ownedPath).catch(() => {});
  res.json({ success: true, msg: '实物图片已删除；如已绑定类别模型，将继续显示类别参考图' });
}));

function modelUploadError(error) {
  return error?.code === 'LIMIT_FILE_SIZE' ? {status:413,msg:'模型文件超过50MB，请压缩后重新上传'} : {status:400,msg:error?.message || '模型上传失败'};
}

async function assertValidGlb(file) {
  const handle = await fs.promises.open(file.path, 'r');
  try {
    const header = Buffer.alloc(12);
    const { bytesRead } = await handle.read(header, 0, header.length, 0);
    if (bytesRead !== 12 || header.toString('ascii', 0, 4) !== 'glTF') {
      throw new ApiError(400, 'GLB文件无效：文件头不正确，可能只是修改了扩展名');
    }
    if (header.readUInt32LE(4) !== 2) throw new ApiError(400, '仅支持GLB 2.0格式');
    if (header.readUInt32LE(8) !== Number(file.size)) throw new ApiError(400, 'GLB文件不完整：声明长度与实际文件大小不一致');
  } finally {
    await handle.close();
  }
}

router.get('/part-model-library', asyncHandler(async (req, res) => {
  const ownWorkshop = partsReadScope(req.user);
  const workshopCode = partsReadScope(req.user, req.query.workshopCode);
  const search = String(req.query.search || '').trim();
  const where = ['COALESCE(p.active, 1) = 1'];
  const params = [];
  if (workshopCode) {
    where.push("COALESCE(i.workshop_code, 'raw_grain') = ?");
    params.push(workshopCode);
  }
  if (ownWorkshop) where.push('i.id IS NOT NULL');
  if (search) {
    where.push('(p.code LIKE ? OR p.name LIKE ? OR p.spec LIKE ? OR c.name LIKE ? OR cm.name LIKE ?)');
    const keyword = `%${search}%`;
    params.push(keyword, keyword, keyword, keyword, keyword);
  }
  const [rows] = await pool.query(
    `SELECT p.id, p.code, p.name, p.spec, p.brand, p.unit,
            p.image_url AS partImageUrl,
            COALESCE(NULLIF(p.image_url,''),cm.image_url) AS imageUrl,
            CASE WHEN NULLIF(p.image_url,'') IS NOT NULL THEN 'part' WHEN cm.image_url IS NOT NULL THEN 'category' ELSE 'none' END AS imageSource,
            NULL AS modelUrl, 1 AS modelScale,
            p.bound_model_id AS categoryModelId, cm.name AS categoryModelName, cm.quality AS modelQuality,
            (SELECT MAX(mr.id) FROM part_model_reviews mr WHERE mr.model_id=cm.id) AS categoryModelReviewId,
            cm.model_url AS categoryModelUrl, cm.model_scale AS categoryModelScale,
            cm.image_url AS categoryImageUrl, COALESCE(cm.front_rotation_y,0) AS categoryFrontRotationY,
            p.category_id AS categoryId, c.name AS categoryName,
            (SELECT GROUP_CONCAT(DISTINCT COALESCE(owner.workshop_code,'raw_grain')) FROM inventory owner WHERE owner.part_id=p.id AND COALESCE(owner.active,1)=1) AS assetWorkshopCodes,
            COALESCE(i.workshop_code, 'raw_grain') AS workshopCode,
            i.quantity AS stock, i.shelf, i.location AS locationCode
     FROM parts p
     LEFT JOIN inventory i ON i.part_id = p.id AND COALESCE(i.active, 1) = 1
     LEFT JOIN categories c ON c.id = p.category_id
     LEFT JOIN part_models cm ON cm.id = p.bound_model_id AND cm.active=1
     WHERE ${where.join(' AND ')}
     ORDER BY p.code ASC`,
    params
  );
  const byPart = new Map();
  for (const row of rows) {
    const key = String(row.id);
    const existing = byPart.get(key);
    if (!existing) {
      const assetWorkshopCodes = ownWorkshop || row.assetWorkshopCodes;
      byPart.set(key, { ...row, assetWorkshopCodes, workshopCodes: String(assetWorkshopCodes || row.workshopCode || '').split(',').filter(Boolean) });
      continue;
    }
    if (row.workshopCode && !existing.workshopCodes.includes(row.workshopCode)) existing.workshopCodes.push(row.workshopCode);
  }
  res.json({ success: true, data: await modelReviews.decoratePartRows(pool, req.user, [...byPart.values()]) });
}));

function parsePartIds(value) {
  let source = value;
  if (typeof value === 'string') {
    try { source = JSON.parse(value); } catch { source = value.split(','); }
  }
  const ids = [...new Set((Array.isArray(source) ? source : []).map(Number).filter(id => Number.isInteger(id) && id > 0))];
  if (!ids.length) throw new ApiError(400, '请至少选择一个备件');
  if (ids.length > 500) throw new ApiError(400, '单次最多处理500个备件');
  return ids;
}

router.post('/parts/batch-model', requireAnyWorkshopEditor, asyncHandler(async (req, res) => {
  const partIds = parsePartIds(req.body?.partIds);
  if (!Object.hasOwn(req.body || {}, 'modelId')) throw new ApiError(400, '请选择模型或明确解除绑定');
  const id = modelId(req.body.modelId);
  await withPartAssetWrite(pool, req.user, partIds, async connection => {
    for (const partId of partIds) await bindPartModel(connection, req.user, partId, id, workshopForRole(req.user.role));
  });
  res.json({ success: true, msg: id ? `已绑定${partIds.length}个备件` : `已解除${partIds.length}个模型绑定`, data: { affected: partIds.length } });
}));

const categoryModelStorage = multer.diskStorage({
  destination: (_req, file, callback) => {
    if (file.fieldname === 'model') return callback(null, categoryModelDir);
    if (file.fieldname === 'image') return callback(null, categoryImageDir);
    return callback(new Error('上传字段无效'));
  },
  filename: (_req, file, callback) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (file.fieldname === 'model' && ext !== '.glb') return callback(new Error('仅支持自包含GLB文件；请先把GLTF及其BIN、贴图打包导出为GLB'));
    if (file.fieldname === 'image' && !IMAGE_EXTENSIONS.test(ext)) return callback(new Error('类别参考图仅支持 JPG、PNG、WEBP、GIF 或 BMP；不支持 SVG'));
    callback(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`);
  }
});
const categoryModelUpload = multer({
  storage: categoryModelStorage,
  limits: { fileSize: 50 * 1024 * 1024, files: 2 },
  fileFilter: (_req, file, callback) => {
    if (file.fieldname === 'model') {
      const ok = path.extname(file.originalname).toLowerCase() === '.glb';
      return callback(ok ? null : new Error('仅支持自包含GLB文件；请先把GLTF及其BIN、贴图打包导出为GLB'), ok);
    }
    if (file.fieldname === 'image') {
      const ok = isSupportedImageFile(file);
      return callback(ok ? null : new Error('类别参考图仅支持 JPG、PNG、WEBP、GIF 或 BMP；不支持 SVG'), ok);
    }
    return callback(new Error('上传字段无效'));
  }
}).fields([{ name: 'model', maxCount: 1 }, { name: 'image', maxCount: 1 }]);

function normalizeFrontRotation(value, fallback = 0) {
  const angle = Number(value);
  if (!Number.isFinite(angle)) return Number(fallback) || 0;
  const fullTurn = Math.PI * 2;
  const normalized = ((angle + Math.PI) % fullTurn + fullTurn) % fullTurn - Math.PI;
  return Math.abs(normalized) < 1e-10 ? 0 : normalized;
}

function categoryModelPayload(body, requireName = true, fallback = {}) {
  const name = String(body?.name ?? fallback.name ?? '').trim().slice(0, 80);
  if (requireName && !name) throw new ApiError(400, '请填写类别模型名称');
  const rawScale = body?.modelScale ?? fallback.model_scale ?? 1;
  return {
    name,
    keywords: String(body?.keywords || '').trim().slice(0, 500) || null,
    description: String(body?.description || '').trim().slice(0, 500) || null,
    modelScale: Math.min(Math.max(Number(rawScale) || 1, 0.1), 10),
    frontRotationY: normalizeFrontRotation(body?.frontRotationY, fallback.front_rotation_y)
  };
}

router.get('/part-models', asyncHandler(async (req, res) => {
  const search = String(req.query?.search || '').trim();
  const workshop = partsReadScope(req.user);
  const visiblePart = workshop ? ` AND EXISTS (SELECT 1 FROM inventory i WHERE i.part_id=p.id
      AND COALESCE(i.active,1)=1 AND COALESCE(i.workshop_code,'raw_grain')=?)` : '';
  const params = workshop ? [workshop] : [];
  const where = ['pcm.active=1'];
  if (search) {
    where.push('(pcm.name LIKE ? OR pcm.keywords LIKE ? OR pcm.description LIKE ?)');
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  const [rows] = await pool.query(
    `SELECT pcm.id,pcm.name,pcm.keywords,pcm.description,pcm.model_url AS modelUrl,pcm.image_url AS imageUrl,
            pcm.model_scale AS modelScale,COALESCE(pcm.front_rotation_y,0) AS frontRotationY,
            pcm.workshop_code AS workshopCode,pcm.quality AS quality,pcm.built_in AS builtIn,pcm.created_at AS createdAt,pcm.updated_at AS updatedAt,
            (SELECT COUNT(*) FROM parts p WHERE p.bound_model_id=pcm.id AND COALESCE(p.active,1)=1${visiblePart}) AS associatedParts
     FROM part_models pcm WHERE ${where.join(' AND ')}
     ORDER BY pcm.id ASC`,
    params
  );
  res.json({ success: true, data: await modelReviews.decorateModels(pool, req.user, rows) });
}));

router.post('/part-models', requireAnyWorkshopEditor, (req, res, next) => {
  categoryModelUpload(req, res, async error => {
    if (error) {
      await removeUploadedFiles(Object.values(req.files || {}).flat());
      const detail = modelUploadError(error);
      return res.status(detail.status).json({ success: false, msg: detail.msg });
    }
    const files = uploadedCategoryFiles(req);
    try {
      // Names may be registered before geometry is ready.
      if (files.model) await assertValidGlb(files.model);
      if (files.image && files.image.size > config.parts.maxFileSize) throw new ApiError(413, '类别参考图文件过大');
      if (files.image) await assertValidImage(files.image);
      const data = categoryModelPayload(req.body);
      const modelUrl = files.model ? `/uploads/part-models/${files.model.filename}` : null;
      const imageUrl = files.image ? `/uploads/part-images/categories/${files.image.filename}` : null;
      const [result] = await pool.query(
        `INSERT INTO part_models (name,keywords,description,model_url,image_url,model_scale,front_rotation_y,built_in,active,created_by,workshop_code)
         VALUES (?,?,?,?,?,?,?,0,1,?,?)`,
        [data.name, data.keywords, data.description, modelUrl, imageUrl, data.modelScale, data.frontRotationY, req.user.id, req.user.role === 'admin' ? null : workshopForRole(req.user.role)]
      );
      res.status(201).json({ success: true, msg: '类别模型、参考图和正面方向已新增', data: { id: result.insertId, ...data, modelUrl, imageUrl } });
    } catch (err) {
      await removeUploadedFiles([files.model, files.image]);
      next(err);
    }
  });
});

router.put('/part-models/:id', requireAnyWorkshopEditor, (req, res, next) => {
  categoryModelUpload(req, res, async error => {
    if (error) {
      await removeUploadedFiles(Object.values(req.files || {}).flat());
      const detail = modelUploadError(error);
      return res.status(detail.status).json({ success: false, msg: detail.msg });
    }
    const files = uploadedCategoryFiles(req);
    try {
      const id = modelId(req.params.id);
      if (!id) throw new ApiError(400, '类别模型ID无效');
      const [[current]] = await pool.query('SELECT * FROM part_models WHERE id=? AND active=1', [id]);
      if (!current) throw new ApiError(404, '模型不存在');
      assertModelWrite(req.user, current);
      if (files.image && files.image.size > config.parts.maxFileSize) throw new ApiError(413, '类别参考图文件过大');
      if (files.model) await assertValidGlb(files.model);
      if (files.image) await assertValidImage(files.image);
      const data = categoryModelPayload(req.body, true, current);
      const modelUrl = files.model ? `/uploads/part-models/${files.model.filename}` : current.model_url;
      const imageUrl = files.image ? `/uploads/part-images/categories/${files.image.filename}` : current.image_url;
      await pool.query(
        `UPDATE part_models SET name=?,keywords=?,description=?,model_url=?,image_url=?,model_scale=?,front_rotation_y=? WHERE id=?`,
        [data.name, data.keywords, data.description, modelUrl, imageUrl, data.modelScale, data.frontRotationY, id]
      );
      const previousModelPath = files.model && uploadedCategoryModelPath(current.model_url);
      const previousImagePath = files.image && uploadedCategoryImagePath(current.image_url);
      await Promise.all([previousModelPath && fs.promises.unlink(previousModelPath).catch(() => {}), previousImagePath && fs.promises.unlink(previousImagePath).catch(() => {})]);
      res.json({ success: true, msg: '类别模型、参考图和正面方向已更新', data: { id, ...data, modelUrl, imageUrl } });
    } catch (err) {
      await removeUploadedFiles([files.model, files.image]);
      next(err);
    }
  });
});

router.delete('/part-models/:id', requireAnyWorkshopEditor, asyncHandler(async (req, res) => {
  const id = modelId(req.params.id);
  if (!id) throw new ApiError(400, '模型ID无效');
  const connection = await pool.getConnection();
  let current;
  try {
    await connection.beginTransaction();
    [[current]] = await connection.query('SELECT name AS title,model_url AS modelUrl,image_url AS imageUrl,updated_at AS updatedAt,built_in AS builtIn,workshop_code FROM part_models WHERE id=? AND active=1 FOR UPDATE', [id]);
    if (!current) throw new ApiError(404, '模型不存在');
    assertModelWrite(req.user, current);
    if (req.body?.expectedModel !== undefined) {
      const expected = req.body.expectedModel;
      if (Number(current.builtIn)) throw new ApiError(409, '内置模型由系统版本维护');
      if (!expected || ['title','modelUrl','imageUrl','updatedAt'].some(key =>
        JSON.stringify(current[key]) !== JSON.stringify(expected[key]))) {
        throw new ApiError(409, '模型资料已变化，请重新读取后勾选');
      }
    }
    await connection.query('UPDATE parts SET bound_model_id=NULL WHERE bound_model_id=?', [id]);
    await connection.query('UPDATE part_models SET active=0 WHERE id=?', [id]);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
  const modelPath = uploadedCategoryModelPath(current.modelUrl);
  const imagePath = uploadedCategoryImagePath(current.imageUrl);
  await Promise.all([modelPath && fs.promises.unlink(modelPath).catch(() => {}), imagePath && fs.promises.unlink(imagePath).catch(() => {})]);
  res.json({ success: true, msg: '模型已停用，原关联备件已解除绑定' });
}));

router.post('/parts/batch-images', requireAnyWorkshopEditor, asyncHandler(async (req, res) => {
  const updates = Array.isArray(req.body?.updates) ? req.body.updates : [];
  if (!updates.length || updates.length > 500) throw new ApiError(400, '请选择1至500条备件');
  const affected = await withPartAssetWrite(pool, req.user, updates.map(item => item.partId), async connection => {
    let count = 0;
    for (const item of updates) {
      const imageUrl = item.imageUrl === null ? null : String(item.imageUrl || '').slice(0,500);
      const [result] = await connection.query('UPDATE parts SET image_url=? WHERE id=? AND active=1',[imageUrl,Number(item.partId)]);
      count += result.affectedRows;
    }
    return count;
  });
  res.json({success:true,msg:`已更新 ${affected} 个备件图片`,data:{affected}});
}));

module.exports = router;
module.exports.inquiryInventory = { readInquiryParts, readInventoryFilters, inventoryMetrics };
