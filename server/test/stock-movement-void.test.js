const assert = require('node:assert/strict');
const test = require('node:test');
const { previewMovementVoid, voidMovement, previewMovementVoidBatch, voidMovementBatch } = require('../src/stock-movement-void');
const { toMovementDetail } = require('../src/stock-movements');

const user = { id: '4', role: 'admin' };
const id = '9007199254740993';

function fixture({ movement = {}, inventory = {}, laterAdjustment = false, admin = {}, failAudit = false,
  stockSchema = {}, roundStock = false, extraMovements = {}, extraStocks = {}, failAuditAt = -1 } = {}) {
  const source = { inventoryId: '66', movementType: 'in', quantity: '2.1234', beforeQuantity: '2.0000',
    afterQuantity: '4.1234', reason: '正常入库', createdAt: '2026-01-01 07:00:00', ...movement };
  const movements = { [id]: source };
  for (const [movementId, fields] of Object.entries(extraMovements)) movements[movementId] = { ...source, ...fields };
  const state = {
    stock: { quantity: '1000000000000000.3100', inventoryActive: 1, partActive: 1, ...inventory },
    extraStocks: Object.fromEntries(Object.entries(extraStocks).map(([inventoryId, fields]) =>
      [inventoryId, { inventoryActive: 1, partActive: 1, ...fields }])),
    reversals: [], voids: [], audits: []
  };
  const calls = [];
  const queries = [];
  let snapshot;

  function stockOf(inventoryId) {
    return inventoryId === '66' ? state.stock : state.extraStocks[inventoryId];
  }

  async function query(sql, bind = []) {
    const normalized = sql.replace(/\s+/g, ' ').trim();
    calls.push(normalized);
    queries.push({ sql: normalized, bind });
    if (sql.startsWith('SET TRANSACTION')) return [[]];
    if (sql.includes('FROM app_users')) return [[{ role: 'admin', enabled: 1, display_name: '审计管理员', ...admin }]];
    if (sql.startsWith('SELECT CAST(inventory_id')) {
      const any = movements[bind[0]] ?? state.reversals.find(row => row.id === bind[0]);
      return [[any].filter(Boolean)];
    }
    if (sql.includes('FROM inventory i')) return [[stockOf(bind[0])].filter(Boolean)];
    if (sql.includes('FROM information_schema.COLUMNS')) {
      return [[{ dataType: 'decimal', columnType: 'decimal(20,4)', maxDigits: 20, decimalPlaces: 4, ...stockSchema }]];
    }
    if (sql.startsWith('SELECT CAST(quantity AS CHAR)')) return [[{ quantity: stockOf(bind[0]).quantity }]];
    if (sql.includes('FROM stock_movement_voids')) {
      const voided = state.voids.find(row => row.movementId === bind[0] || row.reversalId === bind[0]);
      return [[voided].filter(Boolean)];
    }
    if (sql.includes('movement_type NOT IN')) return [laterAdjustment ? [{ id: '1' }] : []];
    if (sql.startsWith('UPDATE inventory')) {
      stockOf(bind[1]).quantity = roundStock ? String(Math.round(Number(bind[0]))) : bind[0];
      return [{ affectedRows: 1 }];
    }
    if (sql.includes('INSERT INTO stock_movements')) {
      const [inventoryId, movementType, quantity, beforeQuantity, afterQuantity, reason, reasonCode, actorId, actorName] = bind;
      const reversalId = String(9007199254741994n + BigInt(state.reversals.length));
      state.reversals.push({ id: reversalId, inventoryId, movementType, quantity, beforeQuantity, afterQuantity,
        reason, reasonCode, actorId, actorName });
      return [{ insertId: Number(reversalId) }];
    }
    if (sql.includes('LAST_INSERT_ID()')) return [[{ id: state.reversals.at(-1).id }]];
    if (sql.includes('INSERT INTO stock_movement_voids')) {
      const [movementId, reversalId, voidedBy, reason] = bind;
      const { beforeQuantity, afterQuantity } = state.reversals.at(-1);
      state.voids.push({ movementId, reversalId, voidedBy, reason, beforeQuantity, afterQuantity });
      return [{ affectedRows: 1 }];
    }
    if (sql.includes('INSERT INTO stock_record_deletion_audit')) {
      if (failAudit || state.audits.length + 1 === failAuditAt) throw new Error('审计写入失败');
      state.audits.push(bind);
      return [{ insertId: 6 }];
    }
    throw new Error(`Unexpected SQL: ${sql}`);
  }

  const pool = { query, async getConnection() {
    return { query, async beginTransaction() { snapshot = structuredClone(state); }, async commit() {},
      async rollback() { Object.assign(state, snapshot); }, release() {} };
  } };
  const preview = (movementId = id, actor = user) => previewMovementVoid(pool, actor, movementId);
  const commit = (reviewState, reason = '原单重复录入', actor = user) => voidMovement(pool, actor, id, { reviewState, reason });
  const batchPreview = (ids, actor = user) => previewMovementVoidBatch(pool, actor, ids);
  const batchCommit = (ids, reviewState, reason = '批量冲销误录', actor = user) => voidMovementBatch(pool, actor, ids, { reviewState, reason });
  return { state, calls, queries, preview, commit, batchPreview, batchCommit };
}

test('decimal inverse, original immutability and exact linked audit are applied once', async () => {
  const f = fixture();
  const preview = await f.preview();
  assert.equal(preview.inventoryBefore, '1000000000000000.31');
  assert.equal(preview.inventoryAfter, '999999999999998.1866');
  assert.equal(preview.affectedCount, 1);
  assert.ok(f.calls.every(sql => !/^(UPDATE|INSERT|DELETE)/.test(sql)));

  const reason = '重复录入'.repeat(60);
  const first = await f.commit(preview.reviewState, reason);
  const retried = await f.commit(preview.reviewState, reason);
  assert.deepEqual(retried, { ...first, alreadyDeleted: true });
  assert.equal(first.reversalId, '9007199254741994');
  assert.equal(f.state.stock.quantity, preview.inventoryAfter);
  assert.equal(f.state.reversals.length, 1);
  assert.equal(f.state.voids.length, 1);
  assert.equal(f.state.voids[0].reason, reason);
  assert.equal(f.state.reversals[0].movementType, 'out');
  assert.equal(f.state.reversals[0].quantity, '2.1234');
  assert.equal(f.state.reversals[0].reason, `冲销流水 #${id}`);
  assert.equal(f.state.reversals[0].actorName, '审计管理员');
  assert.equal(f.state.audits.length, 1);
  const [kind, recordId, actorId, , auditReason, reviewHash, detailJson] = f.state.audits[0];
  assert.deepEqual([kind, recordId, actorId, auditReason], ['stock_movements', id, user.id, reason]);
  assert.match(reviewHash, /^[a-f0-9]{64}$/);
  assert.equal(JSON.parse(detailJson).reversalId, first.reversalId);

  const inventoryLock = f.calls.findIndex(sql => sql.includes('FROM inventory i') && sql.endsWith('FOR UPDATE'));
  const movementLock = f.calls.findIndex(sql => sql.includes('FROM stock_movements') && sql.endsWith('FOR UPDATE'));
  assert.ok(inventoryLock >= 0 && movementLock > inventoryLock);
  assert.match((await f.preview()).reason, /已删除/);
  assert.match((await f.preview(first.reversalId)).reason, /不可再次删除/);
  await assert.rejects(f.commit(preview.reviewState, '另一次请求'), error => error.status === 409);
});

test('outbound inverse restores the original change to current inventory', async () => {
  const f = fixture({ movement: { movementType: 'out', beforeQuantity: '4.1234', afterQuantity: '2.0000' }, inventory: { quantity: '11' } });
  const preview = await f.preview();
  const result = await f.commit(preview.reviewState);
  assert.equal(result.inventoryAfter, '13.1234');
  assert.equal(f.state.reversals[0].movementType, 'in');
});

test('protected and invalid movements have no review state', async () => {
  for (const [data, message] of [
    [{ inventory: { quantity: '2' } }, /库存将不足/],
    [{ inventory: { inventoryActive: 0 } }, /已停用/],
    [{ inventory: { partActive: 0 } }, /已停用/],
    [{ inventory: { lastInventoryTime: '2026-01-02 07:00:00' } }, /之后已有库存盘点/],
    [{ laterAdjustment: true }, /之后已有库存调整/],
    [{ movement: { movementType: 'inventory_adjustment' } }, /系统流水受保护/],
    [{ movement: { movementType: 'initial' } }, /系统流水受保护/],
    [{ movement: { relatedOrderNo: '盘点单' } }, /关联业务单据/],
    [{ movement: { equipmentId: '5' } }, /关联业务单据或设备/],
    [{ movement: { reasonCode: 'transfer_in' } }, /调拨/],
    [{ movement: { quantity: '0.0000' } }, /历史数量不完整/],
    [{ movement: { quantity: '2.1235' } }, /与历史库存变化不一致/],
    [{ movement: { movementType: 'out', beforeQuantity: '4.1234', afterQuantity: '2.0000' },
      inventory: { quantity: '9999999999999999.9999' } }, /超出当前库存可保存的范围或精度/]
  ]) {
    const f = fixture(data);
    const result = await f.preview();
    assert.equal(result.canDelete, false);
    assert.equal(result.reviewState, null);
    assert.match(result.reason, message);
  }
});

test('live signed integer schema accepts exact stock and blocks fractional or out-of-range results', async () => {
  const stockSchema = { dataType: 'int', columnType: 'int', maxDigits: 10, decimalPlaces: 0 };
  const valid = fixture({ stockSchema, inventory: { quantity: '10' },
    movement: { quantity: '2.0000', beforeQuantity: '2.0000', afterQuantity: '4.0000' } });
  const { reviewState } = await valid.preview();
  assert.equal((await valid.commit(reviewState)).inventoryAfter, '8');

  const fractional = fixture({ stockSchema, inventory: { quantity: '10' } });
  const oversized = fixture({ stockSchema, inventory: { quantity: '2147483647' },
    movement: { movementType: 'out', quantity: '1', beforeQuantity: '2', afterQuantity: '1' } });
  for (const f of [fractional, oversized]) {
    assert.match((await f.preview()).reason, /库存可保存的范围或精度/);
    assert.equal(f.state.reversals.length, 0);
  }

  const rounded = fixture({ inventory: { quantity: '10' }, roundStock: true });
  await assert.rejects(rounded.commit((await rounded.preview()).reviewState), /未能精确保存/);
  assert.equal(rounded.state.stock.quantity, '10');
  assert.equal(rounded.state.reversals.length, 0);
});

test('admin permissions, fresh review and audit failure preserve the original records', async () => {
  const f = fixture();
  await assert.rejects(f.preview(id, { id: '4', role: 'raw_admin' }), error => error.status === 403);
  await assert.rejects(fixture({ admin: { enabled: 0 } }).preview(), error => error.status === 403);
  const { reviewState } = await f.preview();
  await assert.rejects(f.commit(reviewState, '', user), error => error.status === 400);
  f.state.stock.quantity = '1000000000000000.32';
  await assert.rejects(f.commit(reviewState), error => error.status === 409 && /重新预览/.test(error.message));
  assert.equal(f.state.reversals.length, 0);
  assert.equal(f.state.stock.quantity, '1000000000000000.32');

  const failed = fixture({ failAudit: true });
  const reviewed = await failed.preview();
  await assert.rejects(failed.commit(reviewed.reviewState), /审计写入失败/);
  assert.equal(failed.state.stock.quantity, '1000000000000000.3100');
  assert.deepEqual([failed.state.reversals, failed.state.voids, failed.state.audits], [[], [], []]);
});

test('ordinary history distinguishes both sides of a reversal and preserves active states', () => {
  const row = { id, inventory_id: '66', movement_type: 'out', voided_by: '4', void_reason: '误录', voided_at: '2026-01-01' };
  const original = toMovementDetail({ ...row, reversal_id: '9007199254740994' });
  const reversal = toMovementDetail({ ...row, id: original.reversalId, reverses_id: id });
  assert.deepEqual([original.voidState, reversal.voidState, toMovementDetail({ id, inventory_id: '66' }).voidState], ['voided', 'reversal', 'active']);
  assert.equal(reversal.reversesId, original.id);
  assert.equal(reversal.voidReason, '误录');
});

const sameStockOutbound = '9007199254740997';
const differentStockInbound = '9007199254740992';

function batchFixture(options = {}) {
  return fixture({
    movement: { quantity: '6', beforeQuantity: '1', afterQuantity: '7' },
    inventory: { quantity: '4', unit: '件', materialCode: 'A1', materialDesc: '轴承', workshopCode: 'raw_grain',
      warehouseArea: '输送货区', locationCode: 'A-01', locationNote: null },
    extraMovements: {
      [sameStockOutbound]: { movementType: 'out', quantity: '5', beforeQuantity: '5', afterQuantity: '0' },
      [differentStockInbound]: { inventoryId: '7', quantity: '2', beforeQuantity: '2', afterQuantity: '4' }
    },
    extraStocks: { '7': { quantity: '8', unit: '只', materialCode: 'B1', materialDesc: '开关', workshopCode: 'brewing',
      warehouseArea: '备件库', locationCode: null, locationNote: '东墙柜' } },
    ...options
  });
}

test('batch aggregates same-stock reversals, locks exact IDs in order and applies the reviewed ledger', async () => {
  const f = batchFixture();
  assert.match((await f.preview()).reason, /库存将不足/);
  const ids = [sameStockOutbound, id, differentStockInbound];
  const preview = await f.batchPreview(ids);
  assert.equal(preview.canDelete, true);
  assert.equal(preview.affectedCount, 3);
  assert.deepEqual(preview.items.map(row => [row.id, row.inventoryBefore, row.inventoryAfter]), [
    [sameStockOutbound, '4', '9'], [id, '9', '3'], [differentStockInbound, '8', '6']
  ]);
  assert.deepEqual(preview.effects, [
    { inventoryId: '7', unit: '只', materialCode: 'B1', materialDesc: '开关', workshopName: '酿酒车间',
      warehouseArea: '备件库', locationCode: null, locationNote: '东墙柜', inventoryBefore: '8', inventoryAfter: '6' },
    { inventoryId: '66', unit: '件', materialCode: 'A1', materialDesc: '轴承', workshopName: '原粮车间',
      warehouseArea: '输送货区', locationCode: 'A-01', locationNote: null, inventoryBefore: '4', inventoryAfter: '3' }
  ]);
  assert.deepEqual(preview.items.map(row => row.materialDesc), ['轴承', '轴承', '开关']);
  assert.deepEqual((await f.batchPreview([...ids].reverse())).reviewState, preview.reviewState);
  assert.ok(f.calls.every(sql => !/^(UPDATE|INSERT|DELETE)/.test(sql)));
  const applied = await f.batchCommit([...ids].reverse(), preview.reviewState);
  assert.equal(applied.deletedCount, 3);
  assert.deepEqual(applied.effects, preview.effects);
  assert.deepEqual(applied.items.map(row => row.id), [...ids].reverse());
  assert.deepEqual(f.queries.filter(x => x.sql.endsWith('FOR UPDATE')).map(x => x.bind[0]),
    ['7', '66', differentStockInbound, id, sameStockOutbound]);
  assert.deepEqual(f.state.reversals.map(row => [row.inventoryId, row.movementType, row.beforeQuantity, row.afterQuantity]),
    [['7', 'out', '8', '6'], ['66', 'in', '4', '9'], ['66', 'out', '9', '3']]);
  assert.deepEqual([f.state.stock.quantity, f.state.extraStocks['7'].quantity], ['3', '6']);
  assert.equal(new Set(f.state.audits.map(row => row[5])).size, 1);
  assert.equal(new Set(applied.items.map(row => row.reversalId)).size, 3);
  await assert.rejects(f.batchCommit(ids, preview.reviewState), error => error.status === 409 &&
    error.details.items.every(item => /已删除/.test(item.reason)));
  assert.equal(f.state.reversals.length, 3);
});

test('batch rejects missing, protected, duplicate and over-limit input without mutating any record', async () => {
  const f = batchFixture({ extraMovements: {
    [sameStockOutbound]: { movementType: 'inventory_adjustment' },
    [differentStockInbound]: { inventoryId: '7', quantity: '2', beforeQuantity: '2', afterQuantity: '4' }
  } });
  const missing = '90';
  const ids = [sameStockOutbound, missing, differentStockInbound];
  const preview = await f.batchPreview(ids);
  assert.equal(preview.canDelete, false);
  assert.equal(preview.affectedCount, 0);
  assert.equal(preview.reviewState, null);
  assert.match(preview.items.find(row => row.id === sameStockOutbound).reason, /盘点调整、建账等系统流水受保护/);
  assert.match(preview.items.find(row => row.id === missing).reason, /不存在/);
  assert.equal(preview.items.find(row => row.id === differentStockInbound).canDelete, true);
  await assert.rejects(f.batchPreview([id, id]), error => error.status === 400);
  await assert.rejects(f.batchPreview(Array.from({ length: 201 }, (_, i) => String(i + 1))), error => error.status === 400);
  await assert.rejects(f.batchPreview([id], { role: 'raw_admin' }), error => error.status === 403);
  await assert.rejects(f.batchCommit(ids, preview.reviewState), error => error.status === 409);
  assert.deepEqual([f.state.reversals, f.state.voids, f.state.audits], [[], [], []]);
});

test('batch rejects combined insufficient stock and any inexact projected integer step', async () => {
  const f = batchFixture({ inventory: { quantity: '3' }, extraMovements: {
    [sameStockOutbound]: { movementType: 'in', quantity: '4', beforeQuantity: '0', afterQuantity: '4' }
  } });
  const insufficient = await f.batchPreview([id, sameStockOutbound]);
  assert.equal(insufficient.canDelete, false);
  assert.ok(insufficient.items.every(item => /合计冲销所选流水后库存将不足/.test(item.reason)));
  assert.equal(insufficient.effects[0].inventoryAfter, null);

  const fractional = fixture({ inventory: { quantity: '10' }, stockSchema: { dataType: 'int', columnType: 'int' },
    extraMovements: { [sameStockOutbound]: { movementType: 'out', beforeQuantity: '4.1234', afterQuantity: '2' } } });
  const inexact = await fractional.batchPreview([id, sameStockOutbound]);
  assert.equal(inexact.canDelete, false);
  assert.ok(inexact.items.every(item => /库存可保存的范围或精度/.test(item.reason)));
});

test('stale and partly voided batches do not commit eligible rows and second audit failure rolls everything back', async () => {
  const ids = [sameStockOutbound, id, differentStockInbound];
  const stale = batchFixture();
  const review = await stale.batchPreview(ids);
  stale.state.extraStocks['7'].quantity = '7';
  await assert.rejects(stale.batchCommit(ids, review.reviewState), error => error.status === 409 && /库存发生变化/.test(error.message));
  assert.deepEqual([stale.state.reversals, stale.state.voids, stale.state.audits], [[], [], []]);

  const partiallyVoided = batchFixture();
  const prior = await partiallyVoided.batchPreview(ids);
  const single = await partiallyVoided.batchPreview([differentStockInbound]);
  await partiallyVoided.batchCommit([differentStockInbound], single.reviewState);
  await assert.rejects(partiallyVoided.batchCommit(ids, prior.reviewState), error => error.status === 409);
  assert.equal(partiallyVoided.state.stock.quantity, '4');
  assert.equal(partiallyVoided.state.reversals.length, 1);

  const failed = batchFixture({ failAuditAt: 2 });
  const ready = await failed.batchPreview(ids);
  await assert.rejects(failed.batchCommit(ids, ready.reviewState), /审计写入失败/);
  assert.deepEqual([failed.state.stock.quantity, failed.state.extraStocks['7'].quantity], ['4', '8']);
  assert.deepEqual([failed.state.reversals, failed.state.voids, failed.state.audits], [[], [], []]);
});
