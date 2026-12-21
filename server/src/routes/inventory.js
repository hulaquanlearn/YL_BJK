const express = require('express');
const { pool } = require('../db');
const { ApiError, asyncHandler, positiveInt } = require('../utils');
const { inventoryOrderViews } = require('../inventory-order-view');
const { visibleRecord } = require('../business-record-archive');
const { VISIBLE_MOVEMENT } = require('../stock-movement-archive');
const { photoSelection, bindPhotos, registerPhotoRoutes, photoInventoryIds } = require('../inventory-count-photos');
const { freezeQuCount, quCountMonth, orderWorkbookRows, monthlyWorkbookRows } = require('../qu-inventory-count');
const { makeQuInventoryCountWorkbook } = require('../qu-inventory-count-export');
const {
  parseInventoryId,
  normalizeInventoryOrderLists,
  assertInventorySnapshots,
  lockInventoryRows
} = require('../inventory-guards');
const {
  normalizeWorkshopCode,
  inventoryOrderScope,
  inventoryOrderSubmitScope
} = require('../workshop-scope');

const router = express.Router();
registerPhotoRoutes(router, pool);
const visibleOrder = visibleRecord('inventory_orders', 'inventory_orders.id');

function requireDate(value) {
  const date = String(value || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new ApiError(400, '盘点日期格式无效');
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new ApiError(400, '盘点日期格式无效');
  }
  return date;
}

function requireBoundedText(value, label, maxLength, { allowEmpty = false } = {}) {
  const text = String(value ?? '').trim();
  if (!allowEmpty && !text) throw new ApiError(400, `${label}不能为空`);
  if (text.length > maxLength) throw new ApiError(400, `${label}不能超过${maxLength}个字符`);
  return text;
}

async function sendQuCountWorkbook(res, rows, name) {
  const buffer = await makeQuInventoryCountWorkbook(rows);
  res.set('Cache-Control', 'private, no-store');
  res.attachment(name+'.xlsx');
  res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(buffer);
}

router.get('/inventory-orders', asyncHandler(async (req, res) => {
  const conditions = [visibleOrder];
  const params = [];
  const workshopCode = inventoryOrderScope(req.user, req.query.workshopCode);
  if (workshopCode) {
    conditions.push('workshop_code = ?');
    params.push(workshopCode);
  }
  if (req.query.date) {
    conditions.push('inventoryDate = ?');
    params.push(req.query.date);
  }
  if (req.query.orderNo) {
    conditions.push('inventoryNo = ?');
    params.push(requireBoundedText(req.query.orderNo, '盘点单号', 100));
  }
  const scopeSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const [[counts]] = await pool.query(`SELECT COUNT(*) AS total,
    SUM(approveStatus IN ('已完成','已通过')) AS completed,
    SUM(approveStatus NOT IN ('已完成','已通过')) AS legacy FROM inventory_orders ${scopeSql}`, params);
  if (req.query.status === '已完成') conditions.push("approveStatus IN ('已完成','已通过')");
  else if (req.query.status === '历史未生效') conditions.push("approveStatus NOT IN ('已完成','已通过')");
  const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const pageSize = positiveInt(req.query.pageSize ?? req.query.limit, 100, 200);
  const page = positiveInt(req.query.page, 1, 1000000);
  const [[totalRows], [rows]] = await Promise.all([
    pool.query(`SELECT COUNT(*) AS total FROM inventory_orders ${whereSql}`, params),
    pool.query(`SELECT * FROM inventory_orders ${whereSql} ORDER BY createTime DESC,id DESC LIMIT ? OFFSET ?`, [...params, pageSize, (page - 1) * pageSize])
  ]);
  const summary = Object.fromEntries(Object.entries(counts).map(([key, value]) => [key, Number(value) || 0]));
  res.json({ success: true, data: await inventoryOrderViews(pool, rows), total: Number(totalRows[0].total), page, pageSize, summary });
}));

router.get('/inventory-orders/export', asyncHandler(async (req, res) => {
  inventoryOrderScope(req.user, 'qu_making');
  const { start, end } = quCountMonth(req.query.month);
  const [orders] = await pool.query(
    `SELECT * FROM inventory_orders WHERE workshop_code='qu_making' AND inventoryDate>=? AND inventoryDate<? AND ${visibleOrder}
       AND approveStatus IN ('已完成','已通过') ORDER BY inventoryDate DESC,createTime DESC,id DESC`,
    [start, end]
  );
  const rows = monthlyWorkbookRows(await inventoryOrderViews(pool, orders));
  if (!rows.length) throw new ApiError(404, '所选月份暂无制曲盘库记录');
  await sendQuCountWorkbook(res, rows, 'qu-inventory-count-' + req.query.month);
}));

router.get('/inventory-orders/:id/export', asyncHandler(async (req, res) => {
  inventoryOrderScope(req.user, 'qu_making');
  const orderId = parseInventoryId(req.params.id, '盘点单ID');
  const [[order]] = await pool.query(`SELECT * FROM inventory_orders WHERE id=? AND workshop_code='qu_making' AND ${visibleOrder} LIMIT 1`, [orderId]);
  if (!order) throw new ApiError(404, '制曲盘点单不存在');
  const [detail] = await inventoryOrderViews(pool, [order]);
  await sendQuCountWorkbook(res, orderWorkbookRows(detail), 'qu-inventory-count-' + orderId);
}));

router.get('/inventory-orders/:id', asyncHandler(async (req, res) => {
  const orderId = parseInventoryId(req.params.id, '盘点单ID');
  const [rows] = await pool.query(`SELECT * FROM inventory_orders WHERE id = ? AND ${visibleOrder} LIMIT 1`, [orderId]);
  if (!rows.length) throw new ApiError(404, '盘点单不存在');
  inventoryOrderScope(req.user, rows[0].workshop_code || 'raw_grain');
  const [[order], photos, [[movement]]] = await Promise.all([
    inventoryOrderViews(pool, rows),
    photoInventoryIds(pool, orderId),
    pool.query(`SELECT 1 FROM stock_movements sm JOIN inventory i ON i.id=sm.inventory_id
      WHERE sm.movement_type='inventory_adjustment' AND sm.related_order_no=?
      AND COALESCE(i.workshop_code,'raw_grain')=? AND ${VISIBLE_MOVEMENT} LIMIT 1`,
    [rows[0].inventoryNo, rows[0].workshop_code || 'raw_grain'])
  ]);
  res.json({ success: true, data: { ...order, photoInventoryIds: photos, hasAdjustmentMovements: Boolean(movement) } });
}));

router.post('/inventory-orders', asyncHandler(async (req, res) => {
  const data = req.body || {};
  const filterParams = data.filterParams && typeof data.filterParams === 'object' && !Array.isArray(data.filterParams)
    ? data.filterParams
    : {};
  const requestedWorkshop = normalizeWorkshopCode(data.workshopCode);
  const filterWorkshop = normalizeWorkshopCode(filterParams.workshopCode);
  if (requestedWorkshop && filterWorkshop && requestedWorkshop !== filterWorkshop) {
    throw new ApiError(400, '盘点车间与筛选车间不一致');
  }
  const expectedWorkshop = inventoryOrderSubmitScope(req.user, requestedWorkshop || filterWorkshop);
  const inventoryNo = requireBoundedText(data.inventoryNo || `INV-${Date.now()}`, '盘点单号', 100);
  const inventoryDate = requireDate(data.inventoryDate);
  const inventoryUser = requireBoundedText(req.user?.displayName || req.user?.username, '盘点人', 100);
  const inventoryRemark = requireBoundedText(data.inventoryRemark, '盘点说明', 60000, { allowEmpty: true });
  let normalized = normalizeInventoryOrderLists(data.inventoryAllList, data.abnormalList || []);
  const photos = photoSelection(data.photos, normalized.inventoryIds);

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const inventoryRows = await lockInventoryRows(connection, normalized.inventoryIds);
    if (inventoryRows.length !== normalized.inventoryIds.length) {
      throw new ApiError(400, '部分盘点备件已不存在，请刷新后重试');
    }
    const workshopCodes = [...new Set(inventoryRows.map(row => normalizeWorkshopCode(row.workshop_code, 'raw_grain')))];
    if (workshopCodes.length !== 1) {
      throw new ApiError(400, '一次盘点只能选择同一车间的备件');
    }
    const workshopCode = workshopCodes[0];
    // Older clients may omit the target. The locked inventory rows still establish one workshop.
    if (expectedWorkshop && workshopCode !== expectedWorkshop) {
      throw new ApiError(403, '所选备件不属于当前盘点车间');
    }
    assertInventorySnapshots(normalized, inventoryRows);
    if (filterParams.quLedger === true) {
      if (workshopCode !== 'qu_making') throw new ApiError(400, '盘库清单仅适用于制曲车间');
      normalized = await freezeQuCount(connection, normalized, data.inventoryAllList);
    }

    const [result] = await connection.query(
      `INSERT INTO inventory_orders
       (inventoryNo, workshop_code, inventoryDate, filterParams, inventoryAllList, abnormalList,
        inventoryUser, inventoryRemark, approveStatus)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, '已完成')`,
      [
        inventoryNo,
        workshopCode,
        inventoryDate,
        JSON.stringify(filterParams),
        JSON.stringify(normalized.normalizedAllList),
        JSON.stringify(normalized.normalizedAbnormalList),
        inventoryUser,
        inventoryRemark
      ]
    );

    const inventoryRowById = new Map(inventoryRows.map(row => [Number(row.id), row]));
    const itemSql = normalized.inventoryIds.map(() => '(?, ?, ?, ?, ?)').join(',');
    const itemParams = [];
    for (const inventoryId of normalized.inventoryIds) {
      const isAbnormal = normalized.abnormalIdSet.has(inventoryId);
      itemParams.push(
        result.insertId,
        inventoryId,
        Number(inventoryRowById.get(inventoryId).quantity),
        normalized.actualQuantityById.get(inventoryId),
        isAbnormal ? 1 : 0
      );
    }
    await connection.query(
      `INSERT INTO inventory_order_items
       (order_id, inventory_id, snapshot_quantity, actual_quantity, is_abnormal)
       VALUES ${itemSql}`,
      itemParams
    );
    await bindPhotos(connection, photos, result.insertId, req.user, workshopCode);

    for (const inventoryId of normalized.inventoryIds) {
      const before = Number(inventoryRowById.get(inventoryId).quantity);
      const actual = normalized.actualQuantityById.get(inventoryId);
      await connection.query(`UPDATE inventory SET quantity=?,last_inventory_no=?,last_inventory_time=NOW(),last_inventory_date=? WHERE id=?`,
        [actual, inventoryNo, inventoryDate, inventoryId]);
      if (Math.abs(actual - before) > 1e-9) await connection.query(
        `INSERT INTO stock_movements (inventory_id,movement_type,quantity,before_quantity,after_quantity,reason,operator_user_id,operator_name,related_order_no)
         VALUES (?,'inventory_adjustment',?,?,?,?,?,?,?)`,
        [inventoryId,Math.abs(actual-before),before,actual,'盘点差异调整',req.user.id,inventoryUser,inventoryNo]);
    }

    await connection.commit();
    res.status(201).json({
      success: true,
      msg: '盘点已保存，库存已同步',
      data: { _id: String(result.insertId), inventoryNo, workshopCode, approveStatus: '已完成' }
    });
  } catch (error) {
    await connection.rollback();
    if (error?.code === 'ER_DUP_ENTRY') throw new ApiError(409, '盘点单号已存在，请刷新后重试');
    throw error;
  } finally {
    connection.release();
  }
}));

module.exports = router;
