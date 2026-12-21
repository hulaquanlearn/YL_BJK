const { createHash } = require('node:crypto');
const { ApiError, parseJson } = require('./utils');
const { parseInventoryId } = require('./inventory-guards');
const { appendStockRecordDeletionAudit } = require('./stock-record-deletion-schema');

const placeholders = values => values.map(() => '?').join(',');

function assertAdmin(user) {
  if (user?.role !== 'admin') throw new ApiError(403, '仅系统管理员可以删除库存资料');
  return parseInventoryId(user.id, '操作账号ID');
}

function recordId(kind, id) {
  if (kind !== 'parts') throw new ApiError(400, '台账类型无效');
  return parseInventoryId(id, '备件台账ID');
}

function batchIds(kind, values) {
  if (!Array.isArray(values) || !values.length) throw new ApiError(400, '请先选择要删除的台账记录');
  if (values.length > 200) throw new ApiError(400, '每次最多删除200条台账记录');
  return [...new Set(values.map(value => recordId(kind,value)))].sort((a,b) => a-b);
}

function decimalUnits(value) {
  const match = String(value ?? '').match(/^(-?)(\d+)(?:\.(\d{1,4}))?$/);
  if (!match) return null;
  const units = BigInt(match[2] + (match[3] || '').padEnd(4, '0'));
  return match[1] ? -units : units;
}

async function lockMaster(connection, partId) {
  const [[part]] = await connection.query(
    `SELECT id, code, name, spec, unit, workshop_code AS workshopCode, COALESCE(active,1) AS active
     FROM parts WHERE id=? FOR UPDATE`, [partId]
  );
  return part;
}

async function lockInventory(connection, partIds) {
  if (!partIds.length) return [];
  const related = partIds.length === 1 ? 'i.part_id=?' : `i.part_id IN (${placeholders(partIds)})`;
  const [inventory] = await connection.query(
    `SELECT i.id, i.part_id AS partId, CAST(i.quantity AS CHAR) AS quantity, COALESCE(i.active,1) AS active,
        COALESCE(i.workshop_code,'raw_grain') AS workshopCode, warehouse, location,
        shelf, direction, layer, slot, location_note AS locationNote, unit_override AS unitOverride,
        last_inventory_no AS lastInventoryNo, last_inventory_time AS lastInventoryTime
     FROM inventory i WHERE ${related} AND COALESCE(i.active,1)=1
     ORDER BY i.id FOR UPDATE`, partIds
  );
  return inventory;
}

async function readLockedBatch(connection, ids) {
  // Create and import lock the master before adding stock rows.
  const parts = new Map();
  for (const partId of ids) {
    const part = await lockMaster(connection,partId);
    if (part) parts.set(partId,part);
  }
  const inventory = await lockInventory(connection,[...parts.keys()]);
  const activeByPart = new Map();
  for (const row of inventory) {
    if (Number(row.active) !== 1) continue;
    const partId = Number(row.partId);
    if (!activeByPart.has(partId)) activeByPart.set(partId,[]);
    activeByPart.get(partId).push(row);
  }
  return ids.map(id => {
    const part = parts.get(id);
    return part ? { part, targets:activeByPart.get(id) || [] } : null;
  });
}

function describe(kind, id, state, includeAssociatedStock) {
  if (!state) throw new ApiError(404, '台账记录不存在');
  const { part, targets } = state;
  const amounts = targets.map(row => decimalUnits(row.quantity));
  const units = new Set(targets.map(row => row.unitOverride || part.unit || ''));
  const comparable = units.size <= 1 && amounts.every(amount => amount !== null);
  const before = comparable ? Number(amounts.reduce((sum, amount) => sum + amount, 0n)) / 10000 : null;
  const allowNonzero = includeAssociatedStock === true;
  const blockedIndex = amounts.findIndex(amount => amount === null || !allowNonzero && amount !== 0n);
  const active = Number(part.active) === 1;
  let reason = '';
  if (!active) reason = '台账记录已删除';
  else if (blockedIndex >= 0) {
    const blocked = targets[blockedIndex];
    reason = amounts[blockedIndex] === null ? `库存记录 ${blocked.id} 的当前数量无法核对`
      : `库存记录 ${blocked.id} 当前库存为 ${blocked.quantity}，须先处理库存`;
  }
  const reviewState = createHash('sha256').update(JSON.stringify([
    kind, id, part, targets, targets.map(row => String(row.id)), active
  ])).digest('hex');
  const canDelete = !reason;
  const affectedCount = canDelete ? targets.length + 1 : 0;
  const inventoryAfter = canDelete && comparable ? 0 : before;
  const base = { partId:String(part.id), materialCode:part.code, materialDesc:part.name };
  const effects = canDelete ? targets.map(row => ({
    ...base, kind:'inventory', id:String(row.id), workshopCode:row.workshopCode, warehouseArea:row.warehouse,
    locationCode:row.location, locationNote:row.locationNote, unit:row.unitOverride || part.unit,
    inventoryBefore:String(row.quantity), inventoryAfter:0
  })) : [];
  if (canDelete) effects.push({
    ...base, kind:'parts', id:base.partId, workshopCode:part.workshopCode, inventoryBefore:before, inventoryAfter
  });
  return { kind, id: String(id), materialCode: part.code, materialDesc: part.name, spec: part.spec,
    workshopCode: part.workshopCode, canDelete, reason, partId: String(part.id),
    inventoryBefore:before, inventoryAfter, inventoryIds:canDelete ? targets.map(row => String(row.id)) : [],
    effects, affectedCount,
    masterDeactivated: canDelete, reviewState };
}

function describeBatch(kind, ids, states, includeAssociatedStock) {
  const statesForReview = [];
  const itemEffects = [];
  const items = ids.map((id,index) => {
    if (!states[index]) {
      statesForReview.push(null);
      return { kind, id:String(id), canDelete:false, reason:'台账记录不存在', affectedCount:0 };
    }
    const { reviewState, effects, ...item } = describe(kind,id,states[index],includeAssociatedStock);
    statesForReview.push(reviewState);
    itemEffects.push(...effects);
    return item;
  });
  const canDelete = items.every(item => item.canDelete);
  const effects = canDelete ? itemEffects : [];
  const reviewState = createHash('sha256').update(JSON.stringify([kind,ids,statesForReview])).digest('hex');
  return { kind, canDelete, reason:canDelete ? '' : '部分台账记录不满足删除条件，本次不会删除任何记录',
    items, effects, affectedCount:effects.length, reviewState };
}

async function transaction(pool, shouldCommit, work) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    if (shouldCommit) await connection.commit();
    else await connection.rollback();
    return result;
  } catch (error) {
    await connection.rollback();
    if (['ER_LOCK_DEADLOCK', 'ER_LOCK_WAIT_TIMEOUT'].includes(error.code)) {
      throw new ApiError(409, '台账正在更新，请重新核对后再试');
    }
    throw error;
  } finally {
    connection.release();
  }
}

async function previewStockRecordDelete(pool, user, kind, id, { includeAssociatedStock } = {}) {
  assertAdmin(user);
  id = recordId(kind, id);
  return transaction(pool, false, async connection => describe(kind, id, (await readLockedBatch(connection, [id]))[0], includeAssociatedStock));
}

async function previewStockRecordDeleteBatch(pool, user, kind, ids, { includeAssociatedStock } = {}) {
  assertAdmin(user);
  ids = batchIds(kind,ids);
  return transaction(pool,false,async connection => describeBatch(kind,ids,await readLockedBatch(connection,ids),includeAssociatedStock));
}

function verifyDeleteOptions(reviewState, reason) {
  if (typeof reviewState !== 'string' || !/^[a-f0-9]{64}$/.test(reviewState)) throw new ApiError(400, '请先核对删除范围');
  reason = typeof reason === 'string' ? reason.trim() : '';
  if (reason.length < 2 || reason.length > 300) throw new ApiError(400, '请输入2至300字的删除原因');
  return reason;
}

async function lockActor(connection, actorId) {
  const [[actor]] = await connection.query(
    'SELECT role, enabled, display_name AS name, username FROM app_users WHERE id=? FOR SHARE', [actorId]
  );
  if (actor?.role !== 'admin' || Number(actor.enabled) !== 1) throw new ApiError(403, '仅系统管理员可以删除库存资料');
  return { id:actorId, name:actor.name || actor.username };
}

async function priorDelete(connection, kind, id, actorId, reviewState, reason) {
  const [[prior]] = await connection.query(
    `SELECT id, reason, detail_json AS detail FROM stock_record_deletion_audit
     WHERE record_kind=? AND record_id=? AND actor_user_id=? AND review_state=? ORDER BY id DESC LIMIT 1 FOR UPDATE`,
    [kind,id,actorId,reviewState]
  );
  if (prior?.reason === reason) return { ...parseJson(prior.detail,{}), auditId:String(prior.id), alreadyDeleted:true };
  return null;
}

async function deactivateRows(connection, kind, ids) {
  if (!ids.length) return;
  const [change] = await connection.query(
    `UPDATE ${kind} SET active=0 WHERE id IN (${placeholders(ids)}) AND COALESCE(active,1)=1`,ids
  );
  if (change.affectedRows !== ids.length) throw new ApiError(409, '台账记录已变化，请重新核对后再删除');
}

async function deleteStockRecord(pool, user, kind, id, { reviewState, reason, includeAssociatedStock } = {}) {
  const actorId = assertAdmin(user);
  id = recordId(kind, id);
  reason = verifyDeleteOptions(reviewState,reason);
  return transaction(pool, true, async connection => {
    const actor = await lockActor(connection,actorId);
    const [state] = await readLockedBatch(connection, [id]);
    const preview = describe(kind, id, state, includeAssociatedStock);
    if (Number(state.part.active) !== 1) {
      const prior = await priorDelete(connection,kind,id,actorId,reviewState,reason);
      if (prior) return prior;
    }
    if (!preview.canDelete || preview.reviewState !== reviewState) {
      throw new ApiError(409, preview.reason || '台账状态已变化，请重新核对后再删除');
    }
    // Stocktakes lock and verify the same active inventory rows before writing quantities.
    await deactivateRows(connection,'inventory',preview.inventoryIds);
    if (preview.masterDeactivated) await deactivateRows(connection,'parts',[preview.partId]);
    const { reviewState: reviewed, canDelete: _eligible, reason: _blocker, ...detail } = preview;
    const auditId = await appendStockRecordDeletionAudit(connection, {
      kind, id, actor, reason, reviewState: reviewed, detail
    });
    return { ...detail, auditId, alreadyDeleted: false };
  });
}

async function deleteStockRecordBatch(pool, user, kind, ids, { reviewState, reason, includeAssociatedStock } = {}) {
  const actorId = assertAdmin(user);
  ids = batchIds(kind,ids);
  reason = verifyDeleteOptions(reviewState,reason);
  return transaction(pool,true,async connection => {
    const actor = await lockActor(connection,actorId);
    const states = await readLockedBatch(connection,ids), preview = describeBatch(kind,ids,states,includeAssociatedStock);
    const deletedIds = ids.map(String), auditKind = kind+'_batch';
    if (states.every(state => state && Number(state.part.active) !== 1)) {
      const prior = await priorDelete(connection,auditKind,ids[0],actorId,reviewState,reason);
      if (prior && JSON.stringify(prior.deletedIds) === JSON.stringify(deletedIds)) return prior;
    }
    if (!preview.canDelete || preview.reviewState !== reviewState) {
      throw new ApiError(409, preview.reason || '台账状态已变化，请重新核对后再删除',{ items:preview.items });
    }
    const inventoryIds = preview.effects.filter(row => row.kind === 'inventory').map(row => row.id);
    const partIds = preview.effects.filter(row => row.kind === 'parts').map(row => row.id);
    await deactivateRows(connection,'inventory',inventoryIds);
    await deactivateRows(connection,'parts',partIds);
    const detail = { kind, deletedIds, inventoryIds, partIds, affectedCount:preview.affectedCount,
      deletedCount:deletedIds.length, effects:preview.effects };
    const auditId = await appendStockRecordDeletionAudit(connection,{
      kind:auditKind, id:ids[0], actor, reason, reviewState, detail
    });
    return { ...detail, auditId, alreadyDeleted:false };
  });
}

module.exports = { previewStockRecordDelete, deleteStockRecord, previewStockRecordDeleteBatch, deleteStockRecordBatch };
