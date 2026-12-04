const { ApiError } = require('./utils');
const { parseNonNegativeQuantity } = require('./inventory-guards');

function countQuantity(value, label) {
  const result = parseNonNegativeQuantity(value, label);
  if (!Number.isInteger(result) || result > 2147483647) throw new ApiError(400, `${label}须为非负整数，最大为 2147483647`);
  return result;
}

async function freezeQuCount(connection, normalized, submittedItems) {
  const [parts] = await connection.query(
    `SELECT i.id, p.code AS materialCode, p.name AS materialDesc,
            COALESCE(NULLIF(TRIM(i.unit_override),''),NULLIF(TRIM(p.unit),''),'个') AS unit,
            COALESCE(i.max_stock_override,p.max_stock) AS maxStock,
            COALESCE(i.safety_stock_override,p.safety_stock) AS reorderPoint
     FROM inventory i INNER JOIN parts p ON p.id=i.part_id
     WHERE i.id IN (?) AND i.workshop_code='qu_making' AND p.workshop_code='qu_making' AND COALESCE(p.active,1)=1`,
    [normalized.inventoryIds]
  );
  const partsById = new Map(parts.map(part => [String(part.id), part]));
  const abnormal = [];
  const items = normalized.normalizedAllList.map((item, index) => {
    const input = submittedItems[index];
    const part = partsById.get(item.partId);
    if (!part) throw new ApiError(409, `库存记录${item.partId}已变化或停用，请刷新后重新盘点`);
    const label = part.materialCode;
    const bookStock = countQuantity(input.bookStock, `${label}的账面数量`);
    const actualStock = countQuantity(input.actualStock, `${label}的实盘数量`);
    const reason = input.differenceReason ?? '';
    if (typeof reason !== 'string' || reason.length > 500 || reason.includes('\0')) throw new ApiError(400, `${label}的差异原因无效或超过500字`);
    const differenceReason = reason.trim();
    const different = actualStock !== bookStock;
    if (different && !differenceReason) throw new ApiError(400, `请填写${label}的差异原因`);
    const row = {
      partId: item.partId, materialCode: label, partName: part.materialDesc, sysStockUnit: part.unit,
      snapshotStock: item.snapshotStock, sysStockNum: item.snapshotStock, actualStock, bookStock,
      maxStock: part.maxStock ?? null, reorderPoint: part.reorderPoint ?? null, differenceReason
    };
    if (different) abnormal.push(row);
    return row;
  });
  return {
    ...normalized,
    normalizedAllList: items,
    normalizedAbnormalList: abnormal,
    abnormalIdSet: new Set(abnormal.map(row => Number(row.partId)))
  };
}

function quCountMonth(value) {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(value) || value === '9999-12') {
    throw new ApiError(400, '请选择有效的盘库月份');
  }
  const [year, month] = value.split('-').map(Number);
  return { start: value + '-01', end: month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, '0')}-01` };
}

function orderWorkbookRows(order) {
  return order.inventoryAllList.map(item => ({
    materialCode: item.materialCode,
    materialDesc: item.partName || item.materialDesc,
    bookStock: item.bookStock,
    actualStock: item.actualStock,
    maxStock: order.filterParams?.quLedger === true ? item.maxStock : null,
    reorderPoint: order.filterParams?.quLedger === true ? item.reorderPoint : null,
    differenceReason: order.filterParams?.quLedger === true ? item.differenceReason : ''
  }));
}

function monthlyWorkbookRows(orders) {
  const latest = new Map();
  for (const order of orders) {
    const rows = orderWorkbookRows(order);
    order.inventoryAllList.forEach((item, index) => {
      const id = String(item.inventoryId ?? item.partId ?? '').trim();
      const key = id || rows[index].materialCode;
      if (key && !latest.has(key)) latest.set(key, rows[index]);
    });
  }
  return [...latest.values()].sort((a, b) => String(a.materialCode ?? '').localeCompare(String(b.materialCode ?? ''), 'zh-CN', { numeric: true }));
}

module.exports = { freezeQuCount, quCountMonth, orderWorkbookRows, monthlyWorkbookRows };
