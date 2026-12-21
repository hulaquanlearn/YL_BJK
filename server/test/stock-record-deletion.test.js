const test = require('node:test');
const assert = require('node:assert/strict');
const { previewStockRecordDelete, deleteStockRecord, previewStockRecordDeleteBatch, deleteStockRecordBatch } = require('../src/stock-record-deletion');
const { ensureStockRecordDeletionSchema } = require('../src/stock-record-deletion-schema');

const admin = { id: 41, role: 'admin' };
const reason = '合并重复台账记录';
const options = preview => ({ reviewState: preview.reviewState, reason });
const master = id => ({ id, code: 'P'+id, name: '备件'+id, spec: '', unit: '个', workshopCode: 'raw_grain', active: 1 });
const stock = (id, partId, quantity = '0.0000', workshopCode = 'raw_grain') => ({
  id, partId, quantity, active: 1, workshopCode, warehouse: 'main', location: 'A1', unitOverride: null
});

function fixture({ parts = [master(5)], inventory = [stock(11,5), stock(12,5,'0.0000','qu_making')] } = {}) {
  const state = { parts, inventory, audit: [], writes: [], locks: [], commits: 0, actor: { role: 'admin', enabled: 1, name: '系统管理员' } };
  let before;
  const connection = {
    async beginTransaction() { before = structuredClone({ parts: state.parts, inventory: state.inventory, audit: state.audit }); },
    async commit() { state.commits++; },
    async rollback() { Object.assign(state, before); },
    release() {},
    async query(sql, args) {
      const matchId = (row, id) => String(row.id) === String(id);
      if (sql.includes('FROM app_users')) return [[state.actor]];
      if (sql.startsWith('SELECT part_id')) {
        const selected = state.inventory.find(row => matchId(row,args[0]));
        return [selected ? [{ partId: selected.partId }] : []];
      }
      if (sql.startsWith('SELECT id, part_id')) return [state.inventory.filter(row => args.some(id=>matchId(row,id)))];
      if (sql.includes('FROM parts WHERE')) {
        assert.match(sql, /FOR UPDATE/);
        state.locks.push('master');
        return [state.parts.filter(row => matchId(row,args[0])).map(row=>({...row}))];
      }
      if (sql.includes('FROM inventory i WHERE')) {
        assert.match(sql, /ORDER BY i.id FOR UPDATE/);
        assert.match(sql, /CAST\(i.quantity AS CHAR\)/);
        state.locks.push('inventory');
        const partCount = sql.match(/i\.part_id IN \(([?,]+)\)/)?.[1].split(',').length || 1;
        const partIds = args.slice(0,partCount), selected = args.slice(partCount);
        return [state.inventory.filter(row => partIds.includes(row.partId) && (row.active || selected.some(id=>matchId(row,id))))
          .sort((left,right)=>left.id-right.id).map(row=>({...row}))];
      }
      if (sql.includes('SELECT id, reason, detail_json AS detail')) {
        const [kind,id,actorId,reviewState] = args;
        return [state.audit.filter(event => event.kind === kind && event.recordId === id && event.actorId === actorId && event.reviewState === reviewState).slice(-1)];
      }
      state.writes.push({ sql, args });
      if (sql.startsWith('UPDATE inventory')) {
        const targets = state.inventory.filter(row => row.active && args.some(id => matchId(row,id)));
        for (const target of targets) target.active = 0;
        return [{ affectedRows: targets.length }];
      }
      if (sql.startsWith('UPDATE parts')) {
        const targets = state.parts.filter(row => row.active && args.some(id=>matchId(row,id)));
        for (const target of targets) target.active = 0;
        return [{ affectedRows: targets.length }];
      }
      if (sql.startsWith('INSERT INTO stock_record_deletion_audit')) {
        if (state.rejectAudit) throw new Error('audit unavailable');
        const [kind,recordId,actorId,actorName,reason,reviewState,detail] = args;
        const id = state.audit.length+1;
        state.audit.push({ id, kind, recordId, actorId, actorName, reason, reviewState, detail });
        return [{ insertId: id }];
      }
      assert.fail(`Unexpected query: ${sql}`);
    }
  };
  return { pool: { getConnection: async () => connection }, state };
}

test('a legacy master delete cannot skip the associated inventory review, even for offsetting quantities', async () => {
  const {pool,state} = fixture({ inventory: [stock(11,5,'0.0001'), stock(12,5,'-0.0001','brewing')] });
  const preview = await previewStockRecordDelete(pool, admin, 'parts', 5);
  assert.equal(preview.inventoryBefore,0);
  assert.equal(preview.canDelete,false);
  assert.match(preview.reason,/11.*0\.0001/);
  await assert.rejects(deleteStockRecord(pool, admin, 'parts', 5, options(preview)), error => error.status === 409);
  assert.deepEqual(state.writes,[]);
  assert.deepEqual(state.locks,['master','inventory','master','inventory']);
});

test('a master review and delete includes exact nonzero quantities from every active workshop', async () => {
  const {pool,state} = fixture({parts:[master(5),master(6)],inventory:[
    {...stock(11,5,'2.0000'),location:'A1'},
    {...stock(12,5,'1.0001','brewing'),warehouse:'酒库',location:null,locationNote:'二楼东侧',unitOverride:'套'},
    {...stock(13,5,'8.0000','qu_making'),active:0},stock(14,6,'4.0000','brewing')
  ]});
  const includeAssociatedStock=true;
  const preview=await previewStockRecordDelete(pool,admin,'parts',5,{includeAssociatedStock});
  assert.equal(preview.canDelete,true);
  assert.equal(preview.affectedCount,3);
  assert.deepEqual(preview.inventoryIds,['11','12']);
  assert.deepEqual(preview.effects.filter(row=>row.kind==='inventory').map(row=>[
    row.workshopCode,row.locationCode||row.locationNote,row.inventoryBefore,row.unit
  ]),[['raw_grain','A1','2.0000','个'],['brewing','二楼东侧','1.0001','套']]);
  await assert.rejects(deleteStockRecord(pool,admin,'parts',5,options(preview)),{status:409});
  state.inventory[1].quantity='1.0002';
  await assert.rejects(deleteStockRecord(pool,admin,'parts',5,{...options(preview),includeAssociatedStock}),{status:409});
  assert.deepEqual(state.writes,[]);
  const updated=await previewStockRecordDelete(pool,admin,'parts',5,{includeAssociatedStock});
  await deleteStockRecord(pool,admin,'parts',5,{...options(updated),includeAssociatedStock});
  assert.deepEqual(state.parts.map(row=>row.active),[0,1]);
  assert.deepEqual(state.inventory.map(row=>[row.active,row.quantity]),[
    [0,'2.0000'],[0,'1.0002'],[0,'8.0000'],[1,'4.0000']
  ]);
  assert.equal(JSON.parse(state.audit[0].detail).effects.find(row=>row.id==='12').inventoryBefore,'1.0002');
});

test('a master batch previews and removes nonzero inventory while a missing master blocks the whole batch', async () => {
  const {pool,state} = fixture({parts:[master(5),master(6)],inventory:[
    stock(11,5,'1.0000'),stock(12,5,'2.0000','brewing'),stock(13,6,'3.0000','qu_making')
  ]});
  const includeAssociatedStock=true;
  const blocked=await previewStockRecordDeleteBatch(pool,admin,'parts',[5,6,7],{includeAssociatedStock});
  assert.deepEqual(blocked.items.map(item=>item.canDelete),[true,true,false]);
  await assert.rejects(deleteStockRecordBatch(pool,admin,'parts',[5,6,7],{...options(blocked),includeAssociatedStock}),{status:409});
  assert.deepEqual(state.writes,[]);
  const preview=await previewStockRecordDeleteBatch(pool,admin,'parts',[5,6],{includeAssociatedStock});
  assert.deepEqual(preview.effects.filter(row=>row.kind==='inventory').map(row=>row.inventoryBefore),['1.0000','2.0000','3.0000']);
  const result=await deleteStockRecordBatch(pool,admin,'parts',[5,6],{...options(preview),includeAssociatedStock});
  assert.deepEqual(result.inventoryIds,['11','12','13']);
  assert.ok(state.inventory.every(row=>row.active===0));
  assert.ok(state.parts.every(row=>row.active===0));
});

test('a reviewed master deactivates its exact zero stock rows and preserves other masters and history', async () => {
  const {pool,state} = fixture({ parts:[master(5),master(11)], inventory:[
    stock(11,5), {...stock(12,5,'-0.0000','qu_making'),unitOverride:'套'}, stock(13,11,'9.0000')
  ] });
  const preview = await previewStockRecordDelete(pool, admin, 'parts', '5');
  assert.deepEqual(preview.inventoryIds,['11','12']);
  assert.equal(preview.affectedCount,3);
  assert.equal(preview.inventoryBefore,null);
  assert.equal(preview.inventoryAfter,null);
  const result = await deleteStockRecord(pool, admin, 'parts', 5, options(preview));
  assert.deepEqual(result.inventoryIds,['11','12']);
  assert.equal(result.auditId,'1');
  assert.equal(result.masterDeactivated,true);
  assert.deepEqual(state.parts.map(row=>row.active),[0,1]);
  assert.deepEqual(state.inventory.map(row=>[row.active,row.quantity]),[[0,'0.0000'],[0,'-0.0000'],[1,'9.0000']]);
  assert.equal(state.audit[0].actorId,41);
  assert.equal(state.audit[0].reason,reason);
  assert.deepEqual(JSON.parse(state.audit[0].detail).inventoryIds,['11','12']);
  assert.equal(state.writes.length,3);
  const replay = await deleteStockRecord(pool, admin, 'parts', 5, options(preview));
  assert.equal(replay.auditId,result.auditId);
  assert.equal(replay.alreadyDeleted,true);
  assert.equal(state.writes.length,3);
});

test('the retired inventory delete operation rejects independent stock rows', async () => {
  const {pool,state} = fixture();
  await assert.rejects(previewStockRecordDelete(pool,admin,'inventory',11),{status:400});
  await assert.rejects(deleteStockRecordBatch(pool,admin,'inventory',[11,12],{}),{status:400});
  assert.deepEqual(state.writes,[]);
});

test('stocktake or sibling changes between review and commit require a fresh review', async () => {
  const {pool,state} = fixture();
  const original = await previewStockRecordDelete(pool, admin, 'parts', 5);
  state.inventory[0].lastInventoryNo='NEW-STOCKTAKE';
  await assert.rejects(deleteStockRecord(pool, admin, 'parts', 5, options(original)), error => error.status === 409);
  const reviewed = await previewStockRecordDelete(pool, admin, 'parts', 5);
  state.inventory.push(stock(13,5));
  await assert.rejects(deleteStockRecord(pool, admin, 'parts', 5, options(reviewed)), error => error.status === 409);
  assert.deepEqual(state.writes,[]);
});

test('authorization checks both API identity and the current database actor', async () => {
  const {pool,state} = fixture();
  const preview = await previewStockRecordDelete(pool, admin, 'parts', 5);
  const ordinary = { id: 41, role: 'raw_grain' };
  await assert.rejects(previewStockRecordDelete(pool, ordinary, 'parts', 5), error => error.status === 403);
  await assert.rejects(deleteStockRecord(pool, ordinary, 'parts', 5, options(preview)), error => error.status === 403);
  state.actor.enabled=0;
  await assert.rejects(deleteStockRecord(pool, admin, 'parts', 5, options(preview)), error => error.status === 403);
  assert.deepEqual(state.writes,[]);
});

test('if audit cannot be inserted, both the inventory and master changes roll back', async () => {
  const {pool,state} = fixture();
  const preview = await previewStockRecordDelete(pool, admin, 'parts', 5);
  state.rejectAudit=true;
  await assert.rejects(deleteStockRecord(pool, admin, 'parts', 5, options(preview)), /audit unavailable/);
  assert.equal(state.parts[0].active,1);
  assert.ok(state.inventory.every(row=>row.active===1));
  assert.equal(state.commits,0);
});

test('schema initialization creates the audit table and links recycled movements to their audit', async () => {
  const statements=[];
  await ensureStockRecordDeletionSchema({query:async sql=>statements.push(sql)});
  assert.equal(statements.length,3);
  assert.match(statements[0],/^CREATE TABLE IF NOT EXISTS stock_record_deletion_audit/);
  assert.match(statements[0],/KEY idx_stock_deletion_review \(record_kind, record_id, actor_user_id, review_state\)/);
  assert.match(statements[1],/^CREATE TABLE IF NOT EXISTS stock_movement_archive/);
  assert.match(statements[1],/FOREIGN KEY \(movement_id\) REFERENCES stock_movements \(id\)/);
  assert.match(statements[1],/FOREIGN KEY \(audit_id\) REFERENCES stock_record_deletion_audit \(id\)/);
  assert.match(statements[2],/^CREATE TABLE IF NOT EXISTS business_record_archive/);
  assert.match(statements[2],/PRIMARY KEY \(record_kind, record_id\)/);
});

test('a batch replay cannot delete another master or write a second audit', async () => {
  const {pool,state} = fixture({parts:[master(5),master(6)],inventory:[stock(11,5),stock(12,6),stock(13,5)]});
  const preview = await previewStockRecordDeleteBatch(pool,admin,'parts',[5,5]);
  await deleteStockRecordBatch(pool,admin,'parts',[5],options(preview));
  const replay = await deleteStockRecordBatch(pool,admin,'parts',[5],options(preview));
  await assert.rejects(deleteStockRecordBatch(pool,admin,'parts',[6],options(preview)),{status:409});
  assert.equal(replay.alreadyDeleted,true);
  assert.deepEqual(state.parts.map(row=>row.active),[0,1]);
  assert.deepEqual(state.inventory.map(row=>row.active),[0,1,0]);
  assert.equal(state.audit.length,1);
});

test('batch master rejects nonzero and missing items before making any change', async () => {
  const {pool,state} = fixture({ parts:[master(5),master(6)], inventory:[stock(11,5),stock(12,6,'0.0001','qu_making')] });
  const blocked = await previewStockRecordDeleteBatch(pool,admin,'parts',[7,6,5]);
  assert.deepEqual(blocked.items.map(row=>row.canDelete),[true,false,false]);
  assert.equal(blocked.canDelete,false);
  assert.equal(blocked.affectedCount,0);
  assert.deepEqual(blocked.effects,[]);
  await assert.rejects(deleteStockRecordBatch(pool,admin,'parts',[5,6,7],options(blocked)), error=>error.status===409);
  assert.deepEqual(state.writes,[]);
  state.inventory[1].quantity='0.0000';
  const valid = await previewStockRecordDeleteBatch(pool,admin,'parts',[5,6]);
  const result = await deleteStockRecordBatch(pool,admin,'parts',[6,5],options(valid));
  assert.equal(result.deletedCount,2);
  assert.equal(result.affectedCount,4);
  assert.deepEqual(result.partIds,['5','6']);
  assert.deepEqual(state.parts.map(row=>row.active),[0,0]);
});

test('batch changes are rolled back on stale sibling scope or audit failure', async () => {
  const {pool,state} = fixture();
  const preview = await previewStockRecordDeleteBatch(pool,admin,'parts',[5]);
  state.inventory.push(stock(13,5));
  await assert.rejects(deleteStockRecordBatch(pool,admin,'parts',[5],options(preview)), error=>error.status===409);
  assert.deepEqual(state.writes,[]);
  const current = await previewStockRecordDeleteBatch(pool,admin,'parts',[5]);
  state.rejectAudit=true;
  await assert.rejects(deleteStockRecordBatch(pool,admin,'parts',[5],options(current)),/audit unavailable/);
  assert.ok(state.inventory.every(row=>row.active===1));
  assert.ok(state.parts.every(row=>row.active===1));
  assert.equal(state.commits,0);
});

test('batch rejects empty and over-limit selections before opening a connection', async () => {
  const pool = {async getConnection(){assert.fail('should validate selection before SQL')}};
  await assert.rejects(previewStockRecordDeleteBatch(pool,admin,'parts',[]),error=>error.status===400);
  await assert.rejects(previewStockRecordDeleteBatch(pool,admin,'parts',Array(201).fill(1)),error=>error.status===400);
  await assert.rejects(previewStockRecordDeleteBatch(pool,{id:41,role:'viewer'},'inventory',[1]),error=>error.status===403);
});
