const { createHash } = require('node:crypto');
const { ApiError } = require('./utils');
const { appendStockRecordDeletionAudit } = require('./stock-record-deletion-schema');
const { WORKSHOPS } = require('./workshop-scope');

const MAX_ID = 18446744073709551615n;
const STOCK_SCALE = 10000n;
const MAX_STOCK = 99999999999999999999n;
const MAX_BATCH_SIZE = 200;
const VOID_REASON_CODE = 'movement_void';
const INTEGER_BITS = { tinyint: 8, smallint: 16, mediumint: 24, int: 32, bigint: 64 };

async function ensureStockMovementVoidSchema(db) {
  await db.query(`CREATE TABLE IF NOT EXISTS stock_movement_voids (
    movement_id BIGINT UNSIGNED NOT NULL,
    reversal_id BIGINT UNSIGNED NOT NULL,
    voided_by BIGINT UNSIGNED NOT NULL,
    voided_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    reason VARCHAR(300) NOT NULL,
    PRIMARY KEY (movement_id),
    UNIQUE KEY uk_stock_movement_voids_reversal (reversal_id),
    CONSTRAINT fk_stock_movement_voids_source FOREIGN KEY (movement_id) REFERENCES stock_movements (id),
    CONSTRAINT fk_stock_movement_voids_reversal FOREIGN KEY (reversal_id) REFERENCES stock_movements (id),
    CONSTRAINT chk_stock_movement_voids_pair CHECK (movement_id <> reversal_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`);
}

function parseId(value) {
  const id = String(value);
  if (!/^[1-9]\d{0,19}$/.test(id) || BigInt(id) > MAX_ID) throw new ApiError(400, '出入库流水编号无效');
  return id;
}

function parseQuantity(value) {
  const match = /^(\d{1,16})(?:\.(\d{1,4}))?$/.exec(value);
  if (!match) return null;
  return BigInt(match[1]) * STOCK_SCALE + BigInt((match[2] || '').padEnd(4, '0'));
}

function formatQuantity(value) {
  const fraction = String(value % STOCK_SCALE).padStart(4, '0').replace(/0+$/, '');
  return `${value / STOCK_SCALE}${fraction ? `.${fraction}` : ''}`;
}

async function getStockColumn(db) {
  const [[column]] = await db.query(
    `SELECT DATA_TYPE AS dataType, COLUMN_TYPE AS columnType, NUMERIC_PRECISION AS maxDigits, NUMERIC_SCALE AS decimalPlaces
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'inventory' AND COLUMN_NAME = 'quantity'`
  );
  return column;
}

function stockCanStore(column, amount) {
  if (amount > MAX_STOCK) return false;
  const bits = INTEGER_BITS[column?.dataType];
  if (bits) {
    const limit = 2n ** BigInt(bits - (column.columnType.includes('unsigned') ? 0 : 1));
    return amount % STOCK_SCALE === 0n && amount < limit * STOCK_SCALE;
  }
  if (column?.dataType === 'decimal') {
    const places = Number(column.decimalPlaces);
    const limit = 10n ** BigInt(Number(column.maxDigits) - places);
    return amount < limit * STOCK_SCALE && (places >= 4 || amount % (10n ** BigInt(4 - places)) === 0n);
  }
  return false;
}

async function getAdmin(db, user, lock) {
  if (user?.role !== 'admin') throw new ApiError(403, '仅系统管理员可以删除出入库流水');
  const id = parseId(user.id);
  const [[admin]] = await db.query(
    `SELECT role, enabled, display_name, username FROM app_users WHERE id = ?${lock ? ' FOR SHARE' : ''}`, [id]
  );
  if (admin?.role !== 'admin' || !Number(admin.enabled)) throw new ApiError(403, '仅系统管理员可以删除出入库流水');
  return { id, name: admin.display_name || admin.username };
}

async function getMovement(db, id, { lock = false, required = true } = {}) {
  const [[row]] = await db.query(
    `SELECT CAST(inventory_id AS CHAR) AS inventoryId, movement_type AS movementType,
            CAST(quantity AS CHAR) AS quantity, CAST(before_quantity AS CHAR) AS beforeQuantity,
            CAST(after_quantity AS CHAR) AS afterQuantity, reason, reason_code AS reasonCode,
            related_order_no AS relatedOrderNo, maintenance_order_id AS maintenanceOrderId,
            equipment_id AS equipmentId, created_at AS createdAt
     FROM stock_movements WHERE id = ?${lock ? ' FOR UPDATE' : ''}`, [id]
  );
  if (!row && required) throw new ApiError(404, '出入库流水不存在');
  return row;
}

async function getInventory(db, inventoryId, lock) {
  const [[row]] = await db.query(
    `SELECT CAST(i.quantity AS CHAR) AS quantity, i.last_inventory_time AS lastInventoryTime,
            COALESCE(NULLIF(i.unit_override, ''), p.unit) AS unit,
            p.code AS materialCode, p.name AS materialDesc, COALESCE(i.workshop_code, 'raw_grain') AS workshopCode,
            COALESCE((SELECT w.name FROM warehouses w WHERE w.workshop_code = COALESCE(i.workshop_code, 'raw_grain')
                      AND w.code = i.warehouse LIMIT 1), i.warehouse) AS warehouseArea,
            i.location AS locationCode, i.location_note AS locationNote,
            COALESCE(i.active, 1) AS inventoryActive, COALESCE(p.active, 1) AS partActive
     FROM inventory i INNER JOIN parts p ON p.id = i.part_id WHERE i.id = ?${lock ? ' FOR UPDATE' : ''}`,
    [inventoryId]
  );
  return row;
}

async function getVoid(db, id) {
  const [[row]] = await db.query(
    `SELECT CAST(v.movement_id AS CHAR) AS movementId, CAST(v.reversal_id AS CHAR) AS reversalId,
            CAST(v.voided_by AS CHAR) AS voidedBy, v.reason,
            CAST(r.before_quantity AS CHAR) AS beforeQuantity, CAST(r.after_quantity AS CHAR) AS afterQuantity
     FROM stock_movement_voids v INNER JOIN stock_movements r ON r.id = v.reversal_id
     WHERE v.movement_id = ?
     UNION ALL
     SELECT CAST(v.movement_id AS CHAR), CAST(v.reversal_id AS CHAR), CAST(v.voided_by AS CHAR), v.reason,
            CAST(r.before_quantity AS CHAR), CAST(r.after_quantity AS CHAR)
     FROM stock_movement_voids v INNER JOIN stock_movements r ON r.id = v.reversal_id
     WHERE v.reversal_id = ?`, [id, id]
  );
  return row;
}

async function inspectMovementSource(db, id, movement, inventory, existingVoid) {
  const current = parseQuantity(inventory?.quantity);
  const blocked = reason => ({ reason, current });
  if (existingVoid?.reversalId === id || movement.reasonCode === VOID_REASON_CODE) return blocked('冲销流水不可再次删除');
  if (existingVoid) return blocked('这条流水已删除并冲销');
  if (!['in', 'out'].includes(movement.movementType)) return blocked('盘点调整、建账等系统流水受保护');
  if (movement.relatedOrderNo || movement.maintenanceOrderId || movement.equipmentId) return blocked('这条流水关联业务单据或设备');
  if (['transfer_in', 'transfer_out', 'inventory_correction'].includes(movement.reasonCode) ||
      /调拨|盘点/.test(movement.reason || '')) return blocked('调拨和盘点类流水受保护');
  if (Number(inventory?.inventoryActive) !== 1 || Number(inventory?.partActive) !== 1) return blocked('对应的库存或备件已停用');
  if (inventory.lastInventoryTime && inventory.lastInventoryTime >= movement.createdAt) return blocked('这条流水之后已有库存盘点');

  const [[laterAdjustment]] = await db.query(
    `SELECT id FROM stock_movements WHERE inventory_id = ? AND id > ? AND movement_type NOT IN ('in', 'out') LIMIT 1`,
    [movement.inventoryId, id]
  );
  if (laterAdjustment) return blocked('这条流水之后已有库存调整');

  const before = parseQuantity(movement.beforeQuantity);
  const after = parseQuantity(movement.afterQuantity);
  const quantity = parseQuantity(movement.quantity);
  if (current === null || before === null || after === null || quantity === null || quantity === 0n) {
    return blocked('这条流水的历史数量不完整');
  }
  const delta = after - before;
  if (delta !== (movement.movementType === 'in' ? quantity : -quantity)) return blocked('这条流水的入库、出库数量与历史库存变化不一致');
  return { current, before, after, quantity, delta };
}

function reviewedMovement(id, movement, source, stockBefore, stockAfter) {
  return {
    movementId: id, inventoryId: movement.inventoryId, inventoryBefore: formatQuantity(stockBefore), inventoryAfter: formatQuantity(stockAfter),
    sourceType: movement.movementType, sourceBefore: formatQuantity(source.before), sourceAfter: formatQuantity(source.after)
  };
}

async function inspectMovement(db, id, movement, inventory, existingVoid) {
  const source = await inspectMovementSource(db, id, movement, inventory, existingVoid);
  const blocked = reason => ({
    canDelete: false, reason, inventoryBefore: source.current === null ? null : formatQuantity(source.current),
    inventoryAfter: null, affectedCount: 0, reviewState: null
  });
  if (source.reason) return blocked(source.reason);
  const adjusted = source.current - source.delta;
  if (adjusted < 0n) return blocked('冲销这条入库流水后库存将不足');
  if (!stockCanStore(await getStockColumn(db), adjusted)) return blocked('冲销后的数量超出当前库存可保存的范围或精度');
  const reviewState = reviewedMovement(id, movement, source, source.current, adjusted);
  return { canDelete: true, reason: '', inventoryBefore: reviewState.inventoryBefore, inventoryAfter: reviewState.inventoryAfter,
    affectedCount: 1, reviewState, quantity: formatQuantity(source.quantity) };
}

async function previewMovementVoid(db, user, value) {
  const id = parseId(value);
  await getAdmin(db, user, false);
  const movement = await getMovement(db, id);
  const [inventory, existingVoid] = await Promise.all([getInventory(db, movement.inventoryId, false), getVoid(db, id)]);
  return inspectMovement(db, id, movement, inventory, existingVoid);
}

function parseVoidReason(reason) {
  if (typeof reason !== 'string' || !reason.trim() || Array.from(reason.trim()).length > 300) {
    throw new ApiError(400, '请填写300字以内的删除原因');
  }
  return reason.trim();
}

function reviewHash(review) {
  return createHash('sha256').update(JSON.stringify(review)).digest('hex');
}

async function applyMovementVoid(db, admin, review, reason, auditHash = reviewHash(review)) {
  const { movementId: id, inventoryId, inventoryBefore, inventoryAfter } = review;
  const result = { movementId: id, inventoryId, inventoryBefore, inventoryAfter };
  const inverseType = review.sourceType === 'in' ? 'out' : 'in';
  const quantity = formatQuantity(inverseType === 'out' ?
    parseQuantity(review.sourceAfter) - parseQuantity(review.sourceBefore) :
    parseQuantity(review.sourceBefore) - parseQuantity(review.sourceAfter));
  await db.query('UPDATE inventory SET quantity = ? WHERE id = ?', [inventoryAfter, inventoryId]);
  const [[saved]] = await db.query('SELECT CAST(quantity AS CHAR) AS quantity FROM inventory WHERE id = ?', [inventoryId]);
  if (parseQuantity(saved?.quantity) !== parseQuantity(inventoryAfter)) {
    throw new ApiError(409, '库存未能精确保存冲销数量');
  }
  const [{ insertId }] = await db.query(
    `INSERT INTO stock_movements (inventory_id, movement_type, quantity, before_quantity, after_quantity,
                                 reason, reason_code, operator_user_id, operator_name)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [inventoryId, inverseType, quantity, inventoryBefore, inventoryAfter,
      `冲销流水 #${id}`, VOID_REASON_CODE, admin.id, admin.name]
  );
  const reversalId = Number.isSafeInteger(insertId) ? String(insertId) :
    (await db.query('SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id'))[0][0].id;
  await db.query('INSERT INTO stock_movement_voids (movement_id, reversal_id, voided_by, reason) VALUES (?, ?, ?, ?)',
    [id, reversalId, admin.id, reason]);
  await appendStockRecordDeletionAudit(db, {
    kind: 'stock_movements', id, actor: admin, reason,
    reviewState: auditHash,
    detail: { ...result, reversalId, quantity, type: inverseType }
  });
  return { ...result, reversalId, alreadyDeleted: false };
}

async function voidMovement(pool, user, value, { reviewState, reason } = {}) {
  const id = parseId(value);
  reason = parseVoidReason(reason);
  if (reviewState?.movementId !== id) throw new ApiError(409, '请重新预览该流水的删除影响');
  const db = await pool.getConnection();
  try {
    await db.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
    await db.beginTransaction();
    const admin = await getAdmin(db, user, true);
    // Read the owning inventory ID without a lock, then lock in the same order as stock writers.
    const [[source]] = await db.query('SELECT CAST(inventory_id AS CHAR) AS inventoryId FROM stock_movements WHERE id = ?', [id]);
    if (!source) throw new ApiError(404, '出入库流水不存在');
    const inventory = await getInventory(db, source.inventoryId, true);

    // At READ COMMITTED, these checks see any previous writer that held the inventory lock.
    const movement = await getMovement(db, id, { lock: true });
    const existingVoid = await getVoid(db, id);
    const result = {
      movementId: id, inventoryId: movement.inventoryId,
      inventoryBefore: reviewState.inventoryBefore, inventoryAfter: reviewState.inventoryAfter
    };
    if (existingVoid?.movementId === id && existingVoid.voidedBy === admin.id && existingVoid.reason === reason &&
        reviewState.inventoryId === movement.inventoryId &&
        parseQuantity(existingVoid.beforeQuantity) === parseQuantity(result.inventoryBefore) &&
        parseQuantity(existingVoid.afterQuantity) === parseQuantity(result.inventoryAfter)) {
      await db.commit();
      return { ...result, reversalId: existingVoid.reversalId, alreadyDeleted: true };
    }

    const preview = await inspectMovement(db, id, movement, inventory, existingVoid);
    if (!preview.canDelete) throw new ApiError(409, preview.reason);
    if (Object.entries(preview.reviewState).some(([key, amount]) => reviewState[key] !== amount)) {
      throw new ApiError(409, '复核后库存发生变化，请重新预览');
    }

    const applied = await applyMovementVoid(db, admin, preview.reviewState, reason);
    await db.commit();
    return applied;
  } catch (error) {
    await db.rollback();
    throw error;
  } finally {
    db.release();
  }
}

function compareIds(left, right) {
  return left.length - right.length || (left < right ? -1 : Number(left > right));
}

function parseBatchIds(values) {
  if (!Array.isArray(values) || !values.length || values.length > MAX_BATCH_SIZE) {
    throw new ApiError(400, `请选择1至${MAX_BATCH_SIZE}条出入库流水`);
  }
  const ids = values.map(parseId);
  if (new Set(ids).size !== ids.length) throw new ApiError(400, '出入库流水编号不能重复');
  return ids;
}

function describeInventory(inventory) {
  if (!inventory) return {};
  const { materialCode, materialDesc, workshopCode, warehouseArea, locationCode, locationNote } = inventory;
  const workshopName = WORKSHOPS.find(workshop => workshop.code === workshopCode)?.name || workshopCode;
  return { materialCode, materialDesc, workshopName, warehouseArea, locationCode, locationNote };
}

async function loadBatch(db, ids, lock) {
  const movements = new Map();
  for (const id of ids) {
    movements.set(id, await getMovement(db, id, { required: false }));
  }

  // Stock writers acquire inventory locks before appending a movement. Lock each inventory in numeric order.
  const inventories = new Map();
  const inventoryIds = [...new Set([...movements.values()].filter(Boolean).map(row => row.inventoryId))].sort(compareIds);
  for (const inventoryId of inventoryIds) {
    inventories.set(inventoryId, await getInventory(db, inventoryId, lock));
  }

  if (lock) {
    for (const [id, original] of movements) {
      if (!original) continue;
      const current = await getMovement(db, id, { lock: true, required: false });
      if (current && current.inventoryId !== original.inventoryId) throw new ApiError(409, '流水所属库存已变化，请重新预览');
      movements.set(id, current);
    }
  }
  return { movements, inventories };
}

async function planBatch(db, ids, requestedIds, lock = false) {
  const { movements, inventories } = await loadBatch(db, ids, lock);
  const items = new Map();
  const groups = new Map();
  for (const [id, movement] of movements) {
    if (!movement) {
      items.set(id, { id, canDelete: false, reason: '出入库流水不存在' });
      continue;
    }
    const inventoryId = movement.inventoryId;
    const inventory = inventories.get(inventoryId);
    const existingVoid = await getVoid(db, id);
    const source = await inspectMovementSource(db, id, movement, inventory, existingVoid);
    if (source.reason) {
      items.set(id, { id, inventoryId, ...describeInventory(inventory), canDelete: false, reason: source.reason,
        inventoryBefore: source.current === null ? null : formatQuantity(source.current), inventoryAfter: null });
      continue;
    }
    if (!groups.has(inventoryId)) groups.set(inventoryId, []);
    groups.get(inventoryId).push({ id, movement, source });
  }

  const effects = [];
  const reviewed = [];
  const column = groups.size ? await getStockColumn(db) : undefined;
  for (const inventoryId of [...groups.keys()].sort(compareIds)) {
    const group = groups.get(inventoryId);
    // Reversing prior outbound movements adds stock before any inbound reversal deducts it.
    group.sort((left, right) => Number(left.source.delta > 0n) - Number(right.source.delta > 0n) || compareIds(left.id, right.id));
    const inventory = inventories.get(inventoryId);
    const metadata = describeInventory(inventory);
    const unit = inventory?.unit || '';
    const inventoryBefore = formatQuantity(group[0].source.current);
    let stock = group[0].source.current;
    let reason = '';
    const steps = [];
    for (const { id, movement, source } of group) {
      const projected = stock - source.delta;
      if (projected < 0n) {
        reason = '合计冲销所选流水后库存将不足';
        break;
      }
      if (!stockCanStore(column, projected)) {
        reason = '批量冲销的数量超出当前库存可保存的范围或精度';
        break;
      }
      steps.push(reviewedMovement(id, movement, source, stock, projected));
      stock = projected;
    }
    if (reason) {
      for (const { id } of group) items.set(id, { id, inventoryId, ...metadata, canDelete: false, reason, inventoryBefore, inventoryAfter: null });
      effects.push({ inventoryId, unit, ...metadata, inventoryBefore, inventoryAfter: null });
      continue;
    }
    reviewed.push(...steps);
    effects.push({ inventoryId, unit, ...metadata, inventoryBefore, inventoryAfter: formatQuantity(stock) });
    for (const step of steps) {
      items.set(step.movementId, { id: step.movementId, inventoryId, ...metadata, canDelete: true, reason: '',
        inventoryBefore: step.inventoryBefore, inventoryAfter: step.inventoryAfter });
    }
  }
  const canDelete = reviewed.length === ids.length;
  const stockEffects = effects.map(({ inventoryId, unit, inventoryBefore, inventoryAfter }) => ({ inventoryId, unit, inventoryBefore, inventoryAfter }));
  return { canDelete, items: requestedIds.map(id => items.get(id)), effects, affectedCount: canDelete ? reviewed.length : 0,
    reviewState: canDelete ? { ids, movements: reviewed, effects: stockEffects } : null };
}

async function previewMovementVoidBatch(db, user, values) {
  const requestedIds = parseBatchIds(values);
  await getAdmin(db, user, false);
  return planBatch(db, [...requestedIds].sort(compareIds), requestedIds);
}

async function voidMovementBatch(pool, user, values, { reviewState, reason } = {}) {
  const requestedIds = parseBatchIds(values);
  const ids = [...requestedIds].sort(compareIds);
  reason = parseVoidReason(reason);
  if (!reviewState || JSON.stringify(reviewState.ids) !== JSON.stringify(ids)) {
    throw new ApiError(409, '所选流水已变化，请重新预览');
  }
  const db = await pool.getConnection();
  try {
    await db.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
    await db.beginTransaction();
    const admin = await getAdmin(db, user, true);
    const plan = await planBatch(db, ids, requestedIds, true);
    if (!plan.canDelete) throw new ApiError(409, '所选流水中有不能删除的记录，请重新预览', { items: plan.items });
    const hash = reviewHash(plan.reviewState);
    if (hash !== reviewHash(reviewState)) throw new ApiError(409, '复核后库存发生变化，请重新预览');
    const applied = new Map();
    for (const step of plan.reviewState.movements) {
      const item = await applyMovementVoid(db, admin, step, reason, hash);
      applied.set(item.movementId, { id: item.movementId, ...item });
    }
    await db.commit();
    return { deletedCount: applied.size, items: requestedIds.map(id => applied.get(id)), effects: plan.effects };
  } catch (error) {
    await db.rollback();
    if (['ER_LOCK_DEADLOCK', 'ER_LOCK_WAIT_TIMEOUT'].includes(error.code)) {
      throw new ApiError(409, '库存正在处理其他操作，请重新预览');
    }
    throw error;
  } finally {
    db.release();
  }
}

module.exports = { ensureStockMovementVoidSchema, previewMovementVoid, voidMovement, previewMovementVoidBatch, voidMovementBatch };
