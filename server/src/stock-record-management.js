'use strict';

const { randomUUID } = require('node:crypto');
const { ApiError, positiveInt } = require('./utils');
const { parseInventoryId } = require('./inventory-guards');
const { normalizeWorkshopCode, WORKSHOPS } = require('./workshop-scope');
const movementArchive = require('./stock-movement-archive');
const { isBusinessArchive, listBusinessRecords, previewBusinessArchive, archiveBusinessRecords } = require('./business-record-archive');

const WORKSHOP_NAMES = new Map(WORKSHOPS.map(workshop => [workshop.code, workshop.name]));
const REVIEW_MS = 5 * 60 * 1000;
const MAX_BATCH_SIZE = 200;
const MAX_MOVEMENT_BATCH_SIZE = 10000;
const kinds = new Set(['parts', 'stock_movements', 'inventory_orders', 'model_reviews']);

function validateAccess(user, kind) {
  if (user?.role !== 'admin' || !user.id) throw new ApiError(403, '仅系统管理员可管理库存资料');
  if (!kinds.has(kind)) throw new ApiError(400, '库存资料类型无效');
}

function recordId(kind, value) {
  if (kind !== 'stock_movements' && !isBusinessArchive(kind)) return parseInventoryId(value, '记录编号');
  const id = String(value ?? '');
  if (!/^[1-9]\d{0,19}$/.test(id) || BigInt(id) > 18446744073709551615n) throw new ApiError(400, '记录编号无效');
  return id;
}

function batchIds(kind, values) {
  if (!Array.isArray(values) || !values.length) throw new ApiError(400, '请先勾选要删除的记录');
  const limit = kind === 'stock_movements' ? MAX_MOVEMENT_BATCH_SIZE : MAX_BATCH_SIZE;
  if (values.length > limit) throw new ApiError(400, `每次最多核对${limit}条记录`);
  return [...new Set(values.map(value => recordId(kind, value)))].sort((a, b) => {
    const left = BigInt(a), right = BigInt(b);
    return left < right ? -1 : left > right ? 1 : 0;
  });
}

async function listStockRecords(pool, user, kind, query = {}) {
  validateAccess(user, kind);
  const page = positiveInt(query.page, 1, 100000);
  const pageSize = positiveInt(query.pageSize, 20, 100);
  if (isBusinessArchive(kind)) return listBusinessRecords(pool, kind, query, page, pageSize);
  const workshop = normalizeWorkshopCode(query.workshopCode);
  const keyword = String(query.keyword || '').trim().slice(0, 160);
  const eligibleOnly = ['1', 'true'].includes(String(query.eligibleOnly));
  const params = [];
  const conditions = [];
  const master = kind === 'parts';
  const includeAssociatedStock = master && String(query.includeAssociatedStock) === '1';
  const movement = kind === 'stock_movements';
  let select, from, order;
  if (master) {
    select = `p.id, p.code AS materialCode, p.name AS materialDesc,
      IF(COUNT(i.id)=1, MIN(COALESCE(i.workshop_code,'raw_grain')), NULL) AS workshopCode,
      GROUP_CONCAT(DISTINCT COALESCE(i.workshop_code,'raw_grain') ORDER BY i.workshop_code) AS workshops,
      COUNT(i.id) AS activeInventoryCount, COALESCE(SUM(i.quantity<>0),0) AS nonzeroInventoryCount,
      IF(COUNT(i.id)=1, MIN(i.quantity), NULL) AS stock,
      IF(COUNT(i.id)=1, MIN(COALESCE(NULLIF(i.unit_override,''),p.unit)), NULL) AS unit`;
    from = `FROM (SELECT p.id FROM parts p /* stock-record-filter */ ORDER BY p.code, p.id LIMIT ? OFFSET ?) selected
      JOIN parts p ON p.id=selected.id
      LEFT JOIN inventory i ON i.part_id=p.id AND COALESCE(i.active,1)=1`;
    conditions.push('COALESCE(p.active,1)=1');
    if (workshop) {
      conditions.push("EXISTS (SELECT 1 FROM inventory iw WHERE iw.part_id=p.id AND COALESCE(iw.active,1)=1 AND COALESCE(iw.workshop_code,'raw_grain')=?)");
      params.push(workshop);
    }
    order = 'GROUP BY p.id, p.code, p.name, p.unit ORDER BY p.code, p.id';
  } else {
    select = `CAST(sm.id AS CHAR) AS id, p.code AS materialCode, p.name AS materialDesc,
      COALESCE(i.workshop_code,'raw_grain') AS workshopCode,
      COALESCE(NULLIF(i.unit_override,''),p.unit) AS unit,
      i.location AS locationCode, i.location_note AS locationNote, i.warehouse AS warehouseArea,
      sm.movement_type AS movementType, CAST(sm.quantity AS CHAR) AS quantity,
      CAST(sm.before_quantity AS CHAR) AS beforeQuantity, CAST(sm.after_quantity AS CHAR) AS afterQuantity,
      sm.created_at AS createdAt, sm.operator_name AS operatorName, sm.reason AS movementReason,
      CASE WHEN reversed.movement_id IS NOT NULL THEN 'reversal'
           WHEN original.movement_id IS NOT NULL THEN 'voided' ELSE 'active' END AS status,
      original.voided_at AS voidedAt, original.reason AS voidReason`;
    from = `FROM stock_movements sm
      JOIN inventory i ON i.id=sm.inventory_id JOIN parts p ON p.id=i.part_id
      LEFT JOIN stock_movement_voids original ON original.movement_id=sm.id
      LEFT JOIN stock_movement_voids reversed ON reversed.reversal_id=sm.id`;
    conditions.push(movementArchive.VISIBLE_MOVEMENT);
    order = 'ORDER BY sm.created_at DESC, sm.id DESC';
  }
  if (workshop && !master) {
    conditions.push("COALESCE(i.workshop_code,'raw_grain')=?");
    params.push(workshop);
  }
  if (eligibleOnly && master && !includeAssociatedStock) {
    conditions.push('NOT EXISTS (SELECT 1 FROM inventory nz WHERE nz.part_id=p.id AND COALESCE(nz.active,1)=1 AND nz.quantity<>0)');
  }
  if (keyword) {
    const fields = master ? ['p.code', 'p.name'] : ['p.code', 'p.name', 'i.location', 'i.location_note'];
    if (movement) fields.push('sm.reason', 'sm.operator_name');
    const keyConditions = fields.map(field => `LOCATE(?, ${field})>0`);
    params.push(...fields.map(() => keyword));
    if (/^[1-9]\d{0,19}$/.test(keyword) && BigInt(keyword) <= 18446744073709551615n) {
      keyConditions.push(`${master ? 'p' : 'sm'}.id=?`);
      params.push(keyword);
    }
    conditions.push(`(${keyConditions.join(' OR ')})`);
  }
  const where = conditions.length ? 'WHERE '+conditions.join(' AND ') : '';
  const selecting = movement && query.selection === '1';
  if (selecting) {
    const [rows] = await pool.query(`SELECT CAST(sm.id AS CHAR) AS id, p.code AS materialCode, p.name AS materialDesc,
      COALESCE(i.workshop_code,'raw_grain') AS workshopCode ${from} ${where} ${order} LIMIT ?`, [...params,MAX_MOVEMENT_BATCH_SIZE+1]);
    if (rows.length > MAX_MOVEMENT_BATCH_SIZE) throw new ApiError(400, `筛选结果超过 ${MAX_MOVEMENT_BATCH_SIZE} 条，请缩小范围后全选`);
    return { items: rows.map(row => ({ ...row, workshopName:WORKSHOP_NAMES.get(row.workshopCode) || row.workshopCode })) };
  }
  const offset = (page - 1) * pageSize;
  const countFrom = master ? 'FROM parts p' : from;
  const listSql = master
    ? `SELECT ${select} ${from.replace('/* stock-record-filter */', where)} ${order}`
    : `SELECT ${select} ${from} ${where} ${order} LIMIT ? OFFSET ?`;
  const [[[count]], [rows]] = await Promise.all([
    pool.query(`SELECT COUNT(*) AS total ${countFrom} ${where}`, params),
    pool.query(listSql, [...params, pageSize, offset])
  ]);
  const items = rows.map(row => {
    const status = row.status || 'active';
    const workshops = master && Number(row.activeInventoryCount) ? String(row.workshops || '').split(',') : [];
    const workshopName = row.workshopCode ? WORKSHOP_NAMES.get(row.workshopCode) || row.workshopCode
      : workshops.map(code => WORKSHOP_NAMES.get(code) || code).join('、');
    const reason = master && !includeAssociatedStock && Number(row.nonzeroInventoryCount)
      ? '该备件有库存，请刷新网页后核对关联库位再删除' : '';
    return { ...row, id: String(row.id), status, workshopName, canDelete: !reason, reason };
  });
  return { items, total: Number(count.total), page, pageSize };
}

function createStockRecordManager({ pool, now = Date.now, stockRecords, movements = movementArchive }) {
  const reviews = new Map();
  const stockService = () => stockRecords || require('./stock-record-deletion');
  const keyFor = (user, kind, scope) => `${user.id}:${kind}:${scope}`;

  function previewMovements(body, ids) {
    if (body?.movementAction !== 'archive') throw new ApiError(409, '流水清理方式已更新，请刷新页面后再操作');
    return movements.previewMovementArchive(pool, ids);
  }

  function previewRecords(user, kind, ids, body, includeAssociatedStock, batch) {
    if (kind === 'stock_movements') return previewMovements(body, ids);
    if (isBusinessArchive(kind)) return previewBusinessArchive(pool, kind, ids);
    const service = stockService();
    return batch ? service.previewStockRecordDeleteBatch(pool, user, kind, ids, { includeAssociatedStock })
      : service.previewStockRecordDelete(pool, user, kind, ids[0], { includeAssociatedStock });
  }

  function removeRecords(user, kind, ids, options, batch) {
    if (kind === 'stock_movements') return movements.archiveMovements(pool, user, ids, options);
    if (isBusinessArchive(kind)) return archiveBusinessRecords(pool, user, kind, ids, options);
    const service = stockService();
    return batch ? service.deleteStockRecordBatch(pool, user, kind, ids, options)
      : service.deleteStockRecord(pool, user, kind, ids[0], options);
  }

  function issueReview(key, data, includeAssociatedStock) {
    const { reviewState, ...details } = data;
    const time = now();
    for (const [candidate, review] of reviews) {
      if (!review.running && review.expiresAt <= time) reviews.delete(candidate);
    }
    if (reviews.get(key)?.running) throw new ApiError(409, '此记录正在删除，请稍后查看结果');
    reviews.delete(key);
    if (!details.canDelete) return details;
    if (reviewState == null) throw new Error('Record deletion preview has no reviewed state');
    const reviewToken = randomUUID(), expiresAt = time + REVIEW_MS;
    reviews.set(key, { reviewToken, reviewState, expiresAt, includeAssociatedStock });
    return { ...details, reviewToken, expiresAt: new Date(expiresAt).toISOString() };
  }

  async function useReview(key, body, commit) {
    const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
    if (reason.length < 2 || reason.length > 300) throw new ApiError(400, '请输入2至300字的删除原因');
    const review = reviews.get(key);
    if (!review || review.expiresAt <= now() || review.reviewToken !== body.reviewToken) {
      throw new ApiError(409, '删除确认已失效，请重新核对记录');
    }
    if (review.result) {
      if (reason !== review.reason) throw new ApiError(409, '记录已处理，请刷新查看结果');
      return review.result;
    }
    if (review.running) throw new ApiError(409, '此记录正在删除，请稍后查看结果');
    review.running = true;
    try {
      const result = await commit({ reviewState: review.reviewState, reason,
        ...(review.includeAssociatedStock ? { includeAssociatedStock:true } : {}) });
      review.result = result;
      review.reason = reason;
      return result;
    } catch (error) {
      if ([404, 409].includes(error.status)) reviews.delete(key);
      throw error;
    } finally {
      review.running = false;
    }
  }

  async function preview(user, kind, rawId, body) {
    validateAccess(user, kind);
    const id = recordId(kind, rawId);
    const includeAssociatedStock = kind === 'parts' && body?.includeAssociatedStock === true;
    const data = await previewRecords(user, kind, [id], body, includeAssociatedStock, false);
    return issueReview(keyFor(user, kind, id), data, includeAssociatedStock);
  }

  async function remove(user, kind, rawId, body = {}) {
    validateAccess(user, kind);
    const id = recordId(kind, rawId);
    return useReview(keyFor(user, kind, id), body, options => removeRecords(user, kind, [id], options, false));
  }

  async function previewBatch(user, kind, values, body) {
    validateAccess(user, kind);
    const ids = batchIds(kind, values);
    const includeAssociatedStock = kind === 'parts' && body?.includeAssociatedStock === true;
    const data = await previewRecords(user, kind, ids, body, includeAssociatedStock, true);
    return issueReview(keyFor(user, kind, 'batch:'+ids.join(',')), data, includeAssociatedStock);
  }

  async function removeBatch(user, kind, body = {}) {
    validateAccess(user, kind);
    const ids = batchIds(kind, body?.ids);
    return useReview(keyFor(user, kind, 'batch:'+ids.join(',')), body, options => removeRecords(user, kind, ids, options, true));
  }

  return { list: (user, kind, query) => listStockRecords(pool, user, kind, query), preview, remove, previewBatch, removeBatch };
}

module.exports = { createStockRecordManager, listStockRecords };
