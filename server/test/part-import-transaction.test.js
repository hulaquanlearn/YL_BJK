const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { ApiError } = require('../src/utils');
const { changedSharedDescriptors } = require('../src/part-import-identity');
const { duplicateLocationErrors, duplicateMaterialCodeErrors, quLedgerErrors } = require('../src/part-import-validation');
const { normalizeWorkshopCode, workshopForRole, assertWorkshopWrite } = require('../src/workshop-scope');

function fixture(records, { shared = false, quRows = [], physicalRows = [shelfStock()], occupying = [], masterExists = true } = {}) {
  const source = fs.readFileSync(path.join(__dirname, '../src/routes/parts.js'), 'utf8');
  const start = source.indexOf("router.post('/parts/import',");
  const end = source.indexOf("router.patch('/parts/:id',", start);
  const quStart = source.indexOf('async function validatePartLedgerLocations(');
  const quEnd = source.indexOf('const partLedgerUpload',quStart);
  let handler;
  const state = { writes: [], committed: false, rolledBack: false, lookups: [], result: null };
  const connection = {
    async beginTransaction() {}, async commit() { state.committed = true; },
    async rollback() { state.rolledBack = true; }, release() {},
    async query(sql, args) {
      if (sql==='SAVEPOINT ledger_row') {state.saveAt=state.writes.length;return []}
      if (sql==='ROLLBACK TO SAVEPOINT ledger_row') {state.writes.length=state.saveAt;state.skipped=true;return []}
      if (sql.startsWith('SELECT id,name,spec')) return [masterExists ? [{ id: 10, name: '电机', spec: 'M1', part_type: '质保件' }] : []];
      if (sql.includes('SELECT COUNT(*)')) return [[{ total: shared ? 1 : 0 }]];
      if (sql.startsWith('SELECT id FROM parts')) return [[{ id: 10 }]];
      if (sql.includes('SELECT code,name FROM warehouses')) {
        const name = args[1];
        return [[{ code: name === '货区B' ? 'B' : 'A', name }]];
      }
      if (sql.startsWith("SELECT id,quantity FROM inventory WHERE part_id=? AND workshop_code='qu_making'")) return [quRows];
      if (sql.startsWith('SELECT id, quantity, warehouse, location')) {
        state.lookups.push({ sql, args: [...args] });
        return [physicalRows];
      }
      if (sql.includes('FOR UPDATE') && sql.includes('FROM inventory')) return [occupying];
      state.writes.push({ sql, args: [...args] }); return [{ insertId: 22 }];
    }
  };
  vm.runInNewContext(source.slice(quStart, quEnd)+source.slice(start, end), {
    router: { post(_path, ...chain) { handler = chain.at(-1); } },
    requireAnyWorkshopEditor() {}, partLedgerUpload() {}, asyncHandler: fn => fn,
    normalizeWorkshopCode, workshopForRole, assertWorkshopWrite,
    parsePartLedger: async () => ({ records, errors: [] }), validateLedgerModels: async () => [],
    pool: { query: async () => [[]], getConnection: async () => connection }, ApiError, changedSharedDescriptors,
    duplicateLocationErrors, duplicateMaterialCodeErrors, quLedgerErrors,
    crypto: require('node:crypto')
  });
  return { state, run: (role = 'admin', workshopCode = 'raw_grain', mode='overwrite') => handler({ file: { buffer: Buffer.alloc(0) }, body: { workshopCode,mode }, user: { id: 1, role, displayName: '测试' } }, { json(value) { state.result = value; } }) };
}
const row = locationCode => ({
  sourceRow: 2, materialCode: 'P1', materialDesc: '电机', spec: 'M1', partType: '质保件', totalStock: 5,
  stockProvided: true, unit: '个', warehouseAreaName: '货区A', locationCode,
  shelf: locationCode ? 1 : null, position: locationCode ? 1 : null,
  layer: locationCode ? 1 : null, location: locationCode ? Number(locationCode.slice(-2)) : null
});
function shelfStock(overrides = {}) {
  return {
    id: 8, quantity: 4, warehouse: 'A', location: '011101', shelf: 1, direction: 1, layer: 1, slot: 1,
    location_type: 'shelf', location_note: null, ...overrides
  };
}
const stockUpdates = state => state.writes.filter(write => /^UPDATE inventory SET/.test(write.sql));
const stockInserts = state => state.writes.filter(write => /^INSERT INTO inventory[(\s]/.test(write.sql));
const stockMovements = state => state.writes.filter(write => /^INSERT INTO stock_movements[(\s]/.test(write.sql));

test('ledger import moves a sole existing stock row to a new shelf without adding another row', async () => {
  const f = fixture([row('011102')]);
  await f.run();
  assert.equal(f.state.committed, true);
  assert.equal(stockInserts(f.state).length, 0);
  const [update] = stockUpdates(f.state);
  assert.deepEqual(update.args.slice(0, 9), ['A', '011102', 1, 1, 1, 2, 'shelf', null, 5]);
  assert.deepEqual(update.args.slice(-2), [8, 'raw_grain']);
  assert.deepEqual(f.state.lookups[0].args, [10, 'raw_grain']);
  assert.equal(f.state.result.data.updated, 1);
  assert.equal(stockMovements(f.state).length, 1);
  assert.deepEqual(stockMovements(f.state)[0].args.slice(0, 4), [8, 1, 4, 5]);
});

test('omitting stock, area and location keeps a sole existing stock row without a movement', async () => {
  const recipe = { ...row(null), warehouseAreaName: '', locationNote: null, stockProvided: false, totalStock: 0, unitProvided: false };
  const f = fixture([recipe], { physicalRows: [shelfStock({ warehouse: 'B' })] });
  await f.run();
  assert.equal(stockInserts(f.state).length, 0);
  const [update] = stockUpdates(f.state);
  assert.deepEqual(update.args.slice(0, 10), ['B', '011101', 1, 1, 1, 1, 'shelf', null, 4, null]);
  assert.deepEqual(update.args.slice(-2), [8, 'raw_grain']);
  assert.equal(stockMovements(f.state).length, 0);
});

test('an imported code without stock inserts exactly one row for the selected workshop', async () => {
  const f = fixture([row('011101')], { physicalRows: [], masterExists: false });
  await f.run('brewing', 'brewing');
  assert.equal(f.state.committed, true);
  assert.deepEqual(f.state.lookups[0].args, [10, 'brewing']);
  assert.equal(stockUpdates(f.state).length, 0);
  const [insert] = stockInserts(f.state);
  assert.deepEqual(insert.args.slice(0, 4), [10, 'A', 'brewing', '011101']);
  const [master] = f.state.writes.filter(write => /^INSERT INTO parts\s/.test(write.sql));
  assert.equal(master.args[0], 'P1');
  assert.equal(master.args[10], 'brewing');
  assert.deepEqual(stockMovements(f.state)[0].args.slice(0, 4), [22, 5, 0, 5]);
  assert.equal(f.state.result.data.inserted, 1);
});

test('ledger import defaults to the account workshop and rejects missing admin or foreign scope', async () => {
  const account = fixture([row('011101')], { physicalRows: [], masterExists: false });
  await account.run('brewing', '');
  assert.equal(account.state.result.data.workshopCode, 'brewing');
  assert.deepEqual(account.state.lookups[0].args, [10, 'brewing']);
  assert.equal(stockInserts(account.state)[0].args[2], 'brewing');

  const denied = fixture([row('011101')]);
  await assert.rejects(denied.run('admin', ''), { status: 400 });
  await assert.rejects(denied.run('brewing', 'raw_grain'), { status: 403 });
  assert.equal(denied.state.lookups.length, 0);
  assert.equal(denied.state.writes.length, 0);
});

test('a shelf occupied after preflight rolls back only its row', async () => {
  const f = fixture([row('011102')], { occupying: [{ id: 99 }] });
  await f.run();assert.equal(f.state.result.data.skipped,1);assert.equal(f.state.skipped,true);assert.equal(f.state.committed,true);assert.equal(f.state.writes.length,0);
  assert.equal(stockUpdates(f.state).length, 0);
  assert.equal(stockInserts(f.state).length, 0);
  assert.equal(stockMovements(f.state).length, 0);
});

test('repeated material codes in a worksheet fail before writing even when their locations differ', async () => {
  const f = fixture([row('011101'), { ...row('011102'), sourceRow: 5, materialCode: ' p1 ' }]);
  await assert.rejects(f.run(), error => {
    assert.equal(error.status, 422);
    assert.deepEqual(Array.from(error.details.errors, item => item.row), [2, 5]);
    return true;
  });
  assert.deepEqual(f.state.writes, []);
  assert.equal(f.state.committed, false);
});

test('workshop import preserves shared master data and refuses conflicting descriptors', async () => {
  const valid = fixture([row('011101')], { shared: true }); await valid.run('raw_grain');
  assert.equal(valid.state.writes.filter(w => /INSERT INTO parts\s/.test(w.sql)).length, 0);
  assert.equal(valid.state.committed, true);
  const conflict = fixture([{ ...row('011101'), materialDesc: '不同物料' }], { shared: true });
  await conflict.run('raw_grain');assert.equal(conflict.state.skipped,true);assert.equal(conflict.state.writes.length,0);assert.match(conflict.state.result.data.errors[0].reason,/主信息不一致/);
});

test('a single free-text location can be renamed while keeping its stock ID', async () => {
  const f = fixture([{ ...row(null), locationNote: '南墙' }], {
    physicalRows: [shelfStock({ location: null, location_type: 'free_text', location_note: '北墙', shelf: null, direction: null, layer: null, slot: null })]
  });
  await f.run();
  assert.equal(stockInserts(f.state).length, 0);
  const [update] = stockUpdates(f.state);
  assert.deepEqual(update.args.slice(0, 9), ['A', null, null, null, null, null, 'free_text', '南墙', 5]);
  assert.deepEqual(update.args.slice(-2), [8, 'raw_grain']);
});

test('multiple stock rows require exactly one existing location and area resolves repeated slots', async () => {
  const physicalRows = [shelfStock(), shelfStock({ id: 9, warehouse: 'B' })];
  const matching = fixture([{ ...row('011101'), warehouseAreaName: '货区B' }], { physicalRows });
  await matching.run();
  assert.deepEqual(stockUpdates(matching.state)[0].args.slice(-2), [9, 'raw_grain']);
  assert.equal(stockInserts(matching.state).length, 0);
  for (const item of [
    { ...row('011101'), warehouseAreaName: '' },
    row('011102'),
    { ...row(null), warehouseAreaName: '' }
  ]) {
    const ambiguous = fixture([item], { physicalRows });
    await ambiguous.run();assert.equal(ambiguous.state.skipped,true);assert.equal(ambiguous.state.writes.length,0);assert.equal(ambiguous.state.result.data.skipped,1);
    assert.equal(stockInserts(ambiguous.state).length, 0);
    assert.equal(stockUpdates(ambiguous.state).length, 0);
  }
});

test('Qu import reuses the item ID regardless of legacy warehouse and keeps blanks without creating a warehouse',async()=>{
  const item={...row(null),warehouseAreaName:'',locationNote:null,stockProvided:false,totalStock:0,reorderPoint:null,maxStock:null,price:null};
  const f=fixture([item],{quRows:[{id:8,quantity:4}]});
  await f.run('qu_making','qu_making');
  assert.equal(f.state.committed,true);
  const stock=f.state.writes.find(w=>w.sql.startsWith('UPDATE inventory'));
  assert.deepEqual(stock.args,[null,4,null,null,null,false,8]);
  assert.match(stock.sql,/price_is_explicit=IF\(\?,1,price_is_explicit\)/);
  assert.ok(f.state.writes.every(w=>!w.sql.includes('INTO warehouses')&&!w.sql.includes('INTO inventory')&&!w.sql.includes('INTO stock_movements')));
  const ambiguous=fixture([item],{quRows:[{id:8,quantity:4},{id:9,quantity:1}]});
  await ambiguous.run('qu_making','qu_making');
  assert.equal(ambiguous.state.skipped,true);assert.equal(ambiguous.state.writes.length,0);
});

test('importing an explicit zero updates only the targeted stock price and leaves the shared fallback alone', async () => {
  const f = fixture([{ ...row('011101'), price: 0 }]);
  await f.run();
  const [stock] = stockUpdates(f.state);
  assert.deepEqual(stock.args.slice(-4), [0, true, 8, 'raw_grain']);
  const masters = f.state.writes.find(write => write.sql.startsWith('INSERT INTO parts'));
  assert.doesNotMatch(masters.sql.split('ON DUPLICATE KEY UPDATE')[1], /\bprice=/);
});

test('Qu import updates the same stock ID when a new text location is supplied', async () => {
  const item = { ...row(null), warehouseAreaName: '', locationNote: '南侧机柜', totalStock: 4 };
  const f = fixture([item], { quRows: [{ id: 17, quantity: 4 }] });
  await f.run('qu_making','qu_making');
  assert.deepEqual(stockUpdates(f.state)[0].args.slice(0, 2), ['南侧机柜', 4]);
  assert.equal(stockUpdates(f.state)[0].args.at(-1), 17);
  assert.equal(f.state.result.data.updated, 1);
  assert.equal(stockInserts(f.state).length, 0);
  assert.equal(stockMovements(f.state).length, 0);
});

test('add mode refuses an existing code even if a master appears after preview',async()=>{
  const f=fixture([row('011102')]);
  await f.run('admin','raw_grain','add');
  assert.equal(f.state.result.data.skipped,1);
  assert.equal(f.state.writes.length,0);
});
test('mixed file writes the unique row once and excludes every duplicate occurrence',async()=>{
  const f=fixture([row('011101'),{...row('011102'),sourceRow:3},{...row('011103'),sourceRow:4,materialCode:'OK'}],{physicalRows:[],masterExists:false});
  await f.run('admin','raw_grain','add');
  assert.equal(f.state.result.data.skipped,2);
  assert.equal(f.state.result.data.inserted,1);
  assert.equal(stockInserts(f.state).length,1);
  assert.equal(stockMovements(f.state).length,1);
});
