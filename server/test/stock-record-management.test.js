const test = require('node:test');
const assert = require('node:assert/strict');
const { createStockRecordManager, listStockRecords } = require('../src/stock-record-management');

const admin = { id: 1, role: 'admin' };
const archive = { movementAction: 'archive' };
const anotherAdmin = { id: 2, role: 'admin' };
const previewRow = { canDelete: true, inventoryBefore: '10.0000', inventoryAfter: '6.0000', affectedCount: 1, reviewState: { current: '10.0000' } };

test('movement select-all uses the same workshop, keyword and archive filters and can preview 902 IDs', async () => {
 const ids = Array.from({length:902}, (_,index) => String(index+1));
 const pool = { query:async(sql,params)=>{
  assert.match(sql,/stock_movement_archive/);
  assert.match(sql,/LOCATE/);
  assert.equal(params[0],'brewing');
  assert.equal(params[1],'轴承');
  return [ids.map(id=>({id,workshopCode:'brewing'}))];
 }};
 const manager=createStockRecordManager({pool,movements:{previewMovementArchive:async(_pool,keys)=>{
  assert.deepEqual(keys,ids);
  return {canDelete:true,...archive,affectedCount:keys.length,reviewState:'reviewed'};
 }}});
 const result=await manager.list(admin,'stock_movements',{selection:'1',workshopCode:'brewing',keyword:'轴承'});
 assert.equal(result.items.length,902);
 assert.equal(result.items[0].workshopName,'酿酒车间');
 assert.equal((await manager.previewBatch(admin,'stock_movements',ids,archive)).affectedCount,902);
});

test('reviewed count and model records are recycled by marker and audit only',async()=>{
 for(const kind of ['inventory_orders','model_reviews']){
  const writes=[];
  const pool={getConnection:async()=>pool,beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},release(){},
   query:async(sql,params)=>{
    if(sql.includes('FROM app_users'))return [[{role:'admin',enabled:1,name:'管理员'}]];
    if(sql.startsWith('SELECT CAST'))return [[{id:'9',createdAt:'2026-12-09',visible:1}]];
    writes.push({sql,params});
    return [{insertId:8}];
   }};
  const manager=createStockRecordManager({pool});
  const result=await manager.preview(admin,kind,'9');
  assert.equal(result.archiveAction,'archive');
  assert.equal((await manager.remove(admin,kind,'9',{reviewToken:result.reviewToken,reason:'重复录入'})).deletedCount,1);
  assert.equal(writes.length,2);
  assert.match(writes[0].sql,/^INSERT INTO stock_record_deletion_audit/);
  assert.match(writes[1].sql,/^INSERT INTO business_record_archive/);
  assert.deepEqual(writes[1].params,[[[kind,'9','8']]]);
 }
});

test('stock deletion requires an unexpired review for the same administrator, kind and record', async () => {
  const calls = [];
  let now = 1000;
  const manager = createStockRecordManager({
    now: () => now, pool: {},
    movements: {
      previewMovementArchive: async () => ({ canDelete: true, affectedCount: 1, ...archive, reviewState: previewRow.reviewState }),
      archiveMovements: async (...args) => { calls.push(args); return { deletedCount: 1 }; }
    }
  });
  await assert.rejects(manager.preview(admin, 'stock_movements', '20'), { status: 409 });
  const preview = await manager.preview(admin, 'stock_movements', '20', archive);
  assert.equal(preview.movementAction, 'archive');
  assert.equal(preview.inventoryAfter, undefined);
  assert.equal(preview.reviewState, undefined);
  const body = { reviewToken: preview.reviewToken, reason: ' 重复录入 ' };
  await assert.rejects(manager.remove(anotherAdmin, 'stock_movements', '20', body), { status: 409 });
  await assert.rejects(manager.remove(admin, 'parts', '20', body), { status: 409 });
  await assert.rejects(manager.remove(admin, 'stock_movements', '21', body), { status: 409 });
  await assert.rejects(manager.remove(admin, 'stock_movements', '20', { ...body, reason: '短' }), { status: 400 });
  assert.equal(calls.length, 0);
  assert.deepEqual(await manager.remove(admin, 'stock_movements', '20', body), { deletedCount: 1 });
  assert.deepEqual(await manager.remove(admin, 'stock_movements', '20', body), { deletedCount: 1 });
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].slice(1), [admin, ['20'], { reviewState: previewRow.reviewState, reason: '重复录入' }]);
  now += 300001;
  await assert.rejects(manager.remove(admin, 'stock_movements', '20', body), { status: 409 });
});

test('a stale or in-flight record cannot be removed using another preview', async () => {
  let finish;
  let calls = 0;
  const manager = createStockRecordManager({
    pool: {},
    stockRecords: {
      previewStockRecordDelete: async () => previewRow,
      deleteStockRecord: async () => {
        calls++;
        return new Promise(resolve => { finish = resolve; });
      }
    }
  });
  const first = await manager.preview(admin, 'parts', 9);
  const latest = await manager.preview(admin, 'parts', 9);
  const body = { reviewToken: latest.reviewToken, reason: '无用库存' };
  await assert.rejects(manager.remove(admin, 'parts', 9, { ...body, reviewToken: first.reviewToken }), { status: 409 });
  const pending = manager.remove(admin, 'parts', 9, body);
  await assert.rejects(manager.remove(admin, 'parts', 9, body), { status: 409 });
  await assert.rejects(manager.preview(admin, 'parts', 9), { status: 409 });
  finish({ deletedCount: 1 });
  assert.deepEqual(await pending, { deletedCount: 1 });
  assert.equal(calls, 1);
});

test('only an administrator can read or act on managed record kinds', async () => {
  const staff = { id: 3, role: 'qu_making' };
  const pool = { query: async () => assert.fail('Unauthorized request must not query') };
  const manager = createStockRecordManager({ pool });
  await assert.rejects(manager.list(staff, 'parts', {}), { status: 403 });
  await assert.rejects(manager.preview(staff, 'inventory', 3), { status: 403 });
  await assert.rejects(manager.remove(staff, 'stock_movements', 3), { status: 403 });
  await assert.rejects(manager.previewBatch(staff, 'stock_movements', [3]), { status: 403 });
  await assert.rejects(manager.removeBatch(staff, 'inventory', { ids: [3] }), { status: 403 });
  await assert.rejects(manager.list(staff, 'inventory_orders', {}), { status: 403 });
  await assert.rejects(manager.preview(staff, 'model_reviews', '4'), { status: 403 });
  await assert.rejects(manager.list(admin, 'inventory', {}), { status: 400 });
  await assert.rejects(manager.preview(admin, 'inventory', 3), { status: 400 });
  await assert.rejects(manager.removeBatch(admin, 'inventory', { ids: [3] }), { status: 400 });
  await assert.rejects(manager.list(admin, 'unknown', {}), { status: 400 });
});

test('a batch review is bound to the exact sorted set and cannot authorize partial or individual deletion', async () => {
  const calls = [];
  const reviewState = { records: ['9', '20'], projected: '3' };
  const manager = createStockRecordManager({
    pool: {},
    movements: {
      previewMovementArchive: async (_pool, ids) => {
        assert.deepEqual(ids, ['9', '20']);
        return { canDelete: true, items: ids.map(id => ({ id, canDelete: true })), effects: [], reviewState };
      },
      archiveMovements: async (_pool, _user, ids, options) => {
        calls.push({ ids, options });
        return { deletedCount: ids.length };
      }
    }
  });
  const preview = await manager.previewBatch(admin, 'stock_movements', ['20', '9', '20'], archive);
  assert.equal(preview.reviewState, undefined);
  assert.equal(preview.items.length, 2);
  const body = { reviewToken: preview.reviewToken, reason: '重复登记' };
  await assert.rejects(manager.removeBatch(admin, 'stock_movements', { ...body, ids: ['9'] }), { status: 409 });
  await assert.rejects(manager.removeBatch(anotherAdmin, 'stock_movements', { ...body, ids: ['9', '20'] }), { status: 409 });
  await assert.rejects(manager.remove(admin, 'stock_movements', '9', body), { status: 409 });
  assert.deepEqual(await manager.removeBatch(admin, 'stock_movements', { ...body, ids: ['20', '9'] }), { deletedCount: 2 });
  assert.deepEqual(await manager.removeBatch(admin, 'stock_movements', { ...body, ids: ['9', '20'] }), { deletedCount: 2 });
  assert.deepEqual(calls, [{ ids: ['9', '20'], options: { reviewState, reason: '重复登记' } }]);
});

test('blocked batches do not receive a review token and cap validation runs before preview queries', async () => {
  let calls = 0;
  const manager = createStockRecordManager({
    pool: {}, stockRecords: {
      previewStockRecordDeleteBatch: async () => {
        calls++;
        return { canDelete: false, items: [{ id: '99', canDelete: false, reason: '仍有库存' }], reviewState: null };
      }
    }
  });
  await assert.rejects(manager.previewBatch(admin, 'parts', []), { status: 400 });
  await assert.rejects(manager.previewBatch(admin, 'parts', Array.from({ length: 201 }, (_, i) => i + 1)), { status: 400 });
  await assert.rejects(manager.previewBatch(admin, 'parts', ['99', '无效']), { status: 400 });
  const preview = await manager.previewBatch(admin, 'parts', ['99']);
  assert.equal(preview.reviewToken, undefined);
  assert.equal(preview.items[0].reason, '仍有库存');
  assert.equal(calls, 1);
});

test('master records are filtered by an active workshop but their full inventory scope is shown', async () => {
  const calls = [];
  const pool = { query: async (sql, params) => {
    calls.push({ sql, params });
    return sql.includes('AS total') ? [[{ total: 1 }]]
      : [[{ id: 11, workshopCode: null, workshops: 'brewing,qu_making', activeInventoryCount: 2, nonzeroInventoryCount: 1 }]];
  }};
  const result = await listStockRecords(pool, admin, 'parts', { workshopCode: 'qu_making', keyword: "多'行", page: '2', pageSize: '10', eligibleOnly:'1',includeAssociatedStock:'1' });
  assert.equal(result.total, 1);
  assert.equal(result.items[0].id, '11');
  assert.equal(result.items[0].workshopName, '酿酒车间、制曲车间');
  assert.equal(result.items[0].canDelete, true);
  assert.doesNotMatch(calls[1].sql,/inventory nz/);
  assert.deepEqual(calls[1].params, ['qu_making', "多'行", "多'行", 10, 10]);
  assert.match(calls[1].sql, /EXISTS \(SELECT 1 FROM inventory iw/);
  assert.match(calls[1].sql, /LEFT JOIN inventory i ON i.part_id=p.id/);
  assert.ok(calls.every(call => !call.sql.includes("多'行")));
});

test('a master deletion uses the associated inventory option from its review, not from the commit request', async () => {
  const previews=[],commits=[];
  const manager=createStockRecordManager({pool:{},stockRecords:{
    previewStockRecordDelete:async (_pool,_user,_kind,_id,options)=>{
      previews.push(options);
      return previewRow;
    },
    deleteStockRecord:async (_pool,_user,_kind,_id,options)=>{commits.push(options);return {deletedCount:1}}
  }});
  const legacy=await manager.preview(admin,'parts',3);
  await manager.remove(admin,'parts',3,{reviewToken:legacy.reviewToken,reason:'合并登记',includeAssociatedStock:true});
  assert.equal(commits[0].includeAssociatedStock,undefined);
  const current=await manager.preview(admin,'parts',3,{includeAssociatedStock:true});
  await manager.remove(admin,'parts',3,{reviewToken:current.reviewToken,reason:'合并登记'});
  assert.deepEqual(previews,[{includeAssociatedStock:false},{includeAssociatedStock:true}]);
  assert.equal(commits[1].includeAssociatedStock,true);
});

test('only archived records are excluded from movement management, including with the old eligibleOnly filter', async () => {
  const calls = [];
  await listStockRecords({ query: async (sql, params) => {
    calls.push({ sql, params });
    return sql.includes('AS total') ? [[{ total: 0 }]] : [[]];
  } }, admin, 'stock_movements', { workshopCode: 'brewing', eligibleOnly: '1' });
  assert.equal(calls.length, 2);
  for (const { sql, params } of calls) {
    assert.match(sql, /NOT EXISTS \(SELECT 1 FROM stock_movement_archive/);
    assert.doesNotMatch(sql, /sm.movement_type IN|sm.maintenance_order_id|i.active/);
    assert.equal(params[0], 'brewing');
  }
});
