const { ApiError } = require('./utils');

const MAX_INVENTORY_ITEMS = 2000;

function parseInventoryId(value, label = '库存记录ID') {
  const text = typeof value === 'string' ? value.trim() : String(value ?? '');
  if (!/^\d+$/.test(text)) throw new ApiError(400, `${label}无效`);

  const id = Number(text);
  if (!Number.isSafeInteger(id) || id < 1) throw new ApiError(400, `${label}无效`);
  return id;
}

function parseNonNegativeQuantity(value, label = '实盘库存') {
  if (!['number', 'string'].includes(typeof value) || (typeof value === 'string' && !value.trim())) {
    throw new ApiError(400, `${label}无效`);
  }
  const quantity = Number(value);
  if (!Number.isFinite(quantity) || quantity < 0) throw new ApiError(400, `${label}无效`);
  return quantity;
}

function normalizeInventoryOrderLists(allList, abnormalList) {
  if (!Array.isArray(allList) || !allList.length) throw new ApiError(400, '盘点备件不能为空');
  if (allList.length > MAX_INVENTORY_ITEMS) {
    throw new ApiError(400, `单次盘点不能超过${MAX_INVENTORY_ITEMS}条库存记录`);
  }
  if (!Array.isArray(abnormalList)) throw new ApiError(400, '异常备件列表无效');

  const inventoryIds = [];
  const allIdSet = new Set();
  const normalizedAllList = allList.map((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new ApiError(400, `第${index + 1}条盘点备件无效`);
    }
    const id = parseInventoryId(item.inventoryId ?? item.partId, `第${index + 1}条库存记录ID`);
    if (allIdSet.has(id)) throw new ApiError(400, `库存记录${id}重复`);
    allIdSet.add(id);
    inventoryIds.push(id);
    const snapshotStock = parseNonNegativeQuantity(item.snapshotStock ?? item.sysStockNum, `库存记录${id}的账面快照`);
    const { maxStock, reorderPoint, ...countItem } = item;
    return { ...countItem, partId: String(id), snapshotStock, sysStockNum: snapshotStock };
  });

  const submittedAbnormalById = new Map();
  abnormalList.forEach((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new ApiError(400, `第${index + 1}条异常备件无效`);
    }
    const id = parseInventoryId(item.inventoryId ?? item.partId, `第${index + 1}条异常库存记录ID`);
    if (!allIdSet.has(id)) throw new ApiError(400, `异常库存记录${id}不在本次盘点范围内`);
    if (submittedAbnormalById.has(id)) throw new ApiError(400, `异常库存记录${id}重复`);

    const actualQuantity = parseNonNegativeQuantity(item.actualStock, `库存记录${id}的实盘库存`);
    const { maxStock, reorderPoint, ...countItem } = item;
    submittedAbnormalById.set(id, { ...countItem, actualStock: actualQuantity });
  });
  const abnormalIdSet = new Set(), actualQuantityById = new Map(), normalizedAbnormalList = [];
  for (const item of normalizedAllList) {
    const id = Number(item.partId), submitted = submittedAbnormalById.get(id);
    const ownActual = item.actualStock === undefined ? null : parseNonNegativeQuantity(item.actualStock, `库存记录${id}的实盘库存`);
    if (submitted && ownActual !== null && Math.abs(ownActual - submitted.actualStock) > 1e-9) throw new ApiError(400, `库存记录${id}的实盘数量记录不一致`);
    const actual = submitted ? submitted.actualStock : ownActual === null ? item.snapshotStock : ownActual;
    item.actualStock = actual;
    actualQuantityById.set(id, actual);
    if (Math.abs(actual - item.snapshotStock) > 1e-9) {
      abnormalIdSet.add(id);
      normalizedAbnormalList.push({ ...item, ...submitted, partId: String(id), snapshotStock: item.snapshotStock, sysStockNum: item.snapshotStock, actualStock: actual });
    }
  }

  return {
    inventoryIds: [...inventoryIds].sort((a, b) => a - b),
    abnormalIdSet,
    actualQuantityById,
    normalizedAllList,
    normalizedAbnormalList
  };
}

function assertInventorySnapshots(normalized, rows) {
  const current = new Map(rows.map(row => [String(row.id), row]));
  for (const item of normalized.normalizedAllList) {
    const row = current.get(item.partId);
    if (!row || row.active === 0 || !Number.isFinite(Number(row.quantity))
      || Math.abs(Number(row.quantity) - item.snapshotStock) > 1e-9) {
      throw new ApiError(409, `库存记录${item.partId}已变化或停用，请刷新后重新盘点`);
    }
  }
}

async function lockInventoryRows(connection, inventoryIds) {
  if (!inventoryIds.length) return [];
  const placeholders = inventoryIds.map(() => '?').join(',');
  const [rows] = await connection.query(
    `SELECT id, part_id, quantity, workshop_code
     FROM inventory
     WHERE id IN (${placeholders}) AND COALESCE(active, 1) = 1
     ORDER BY id
     FOR UPDATE`,
    inventoryIds
  );
  return rows;
}

module.exports = {
  MAX_INVENTORY_ITEMS,
  parseInventoryId,
  parseNonNegativeQuantity,
  normalizeInventoryOrderLists,
  assertInventorySnapshots,
  lockInventoryRows
};
