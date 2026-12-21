const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const guards=require('../src/inventory-guards'),utils=require('../src/utils'),scope=require('../src/workshop-scope');
const photos=require('../src/inventory-count-photos');
function fixture(thresholds={maxStock:10,reorderPoint:4}){
 const state={inventory:[{id:11,part_id:1,quantity:3,workshop_code:'raw_grain'},{id:12,part_id:2,quantity:1,workshop_code:'raw_grain'},{id:22,part_id:3,quantity:7,workshop_code:'qu_making'}],orders:[],items:[],movements:[],photos:[]};
 let before,failMovement=false,transactions=0;const handlers=new Map();
 const connection={async beginTransaction(){before=structuredClone(state)},async commit(){},async rollback(){Object.assign(state,before)},release(){},async query(sql,args){
  if(sql.includes('FROM inventory')&&sql.includes('FOR UPDATE'))return[state.inventory.filter(r=>args.includes(r.id))];
  if(sql.includes('p.code AS materialCode'))return[[{id:22,materialCode:'502006618',materialDesc:'接近开关',unit:'个',...thresholds}]];
  if(sql.includes('INSERT INTO inventory_orders')){state.orders.push({args});return[{insertId:state.orders.length}]}
  if(sql.includes('INSERT INTO inventory_order_items')){state.items.push([...args]);return[{}]}
  if(sql.startsWith('UPDATE inventory_count_photos')){const [orderId,id,itemId,ownerId,workshop]=args;const photo=state.photos.find(p=>p.id===id&&p.itemId===itemId&&p.ownerId===ownerId&&p.workshop===workshop&&!p.orderId);if(photo)photo.orderId=orderId;return[{affectedRows:photo?1:0}]}
  if(sql.startsWith('UPDATE inventory SET quantity=')){const r=state.inventory.find(r=>r.id===args[3]);r.quantity=args[0];r.last_inventory_no=args[1];return[{}]}
  if(sql.includes('INSERT INTO stock_movements')){if(failMovement)throw Error('write failed');state.movements.push([...args]);return[{}]}
  throw Error('unexpected query '+sql);
 }};
 const pool={getConnection:async()=>{transactions++;return connection}};const router=Object.fromEntries(['get','post'].map(method=>[method,(path,...chain)=>handlers.set(method+' '+path,chain.at(-1))]));
 const mocks={express:{Router:()=>router},'../db':{pool},'../utils':{...utils,asyncHandler:fn=>fn},'../inventory-order-view':{},'../inventory-count-photos':photos,'../inventory-guards':guards,'../workshop-scope':scope,'../qu-inventory-count':require('../src/qu-inventory-count'),'../qu-inventory-count-export':require('../src/qu-inventory-count-export')};
 mocks['../business-record-archive']=require('../src/business-record-archive');
 mocks['../stock-movement-archive']=require('../src/stock-movement-archive');
 vm.runInNewContext(fs.readFileSync(require.resolve('../src/routes/inventory'),'utf8'),{require:n=>mocks[n],module:{exports:{}},console});
 return {state,handlers,get transactions(){return transactions},fail(){failMovement=true},async save(user,rows,filterParams,workshopCode,photos){let body,status;await handlers.get('post /inventory-orders')({user,body:{inventoryDate:'2026-11-18',inventoryAllList:rows,abnormalList:[],filterParams,workshopCode,photos}},{status:s=>{status=s;return{json:b=>body=b}}});return{status,body}}};
}
const raw={id:1,role:'raw_grain',displayName:'原粮管理员'},qu={id:2,role:'qu_making',displayName:'制曲管理员'};
test('盘点照片只关联所属盘点项，关联失败或后续写入失败时回滚',async()=>{
 const f=fixture(),id='d15d9581-6c41-410f-b21a-e31d4d767bde',rows=[{partId:11,snapshotStock:3,actualStock:2},{partId:12,snapshotStock:1,actualStock:1}];
 f.state.photos.push({id,itemId:11,ownerId:raw.id,workshop:'raw_grain'});
 await assert.rejects(f.save(raw,rows,{},'raw_grain',[{inventoryId:12,photoId:id}]),{status:409});
 assert.equal(f.state.orders.length,0);
 const selected=[{inventoryId:11,photoId:id}];
 assert.equal((await f.save(raw,rows,{},'raw_grain',selected)).status,201);
 assert.equal(f.state.photos[0].orderId,1);
 const second=fixture();
 second.state.photos.push({id,itemId:11,ownerId:raw.id,workshop:'raw_grain'});
 second.fail();
 await assert.rejects(second.save(raw,rows,{},'raw_grain',selected),/write failed/);
 assert.equal(second.state.photos[0].orderId,undefined);
 assert.equal(second.state.orders.length,0);
});
test('saving a count commits the count, actual inventory and adjustment movement together without approval',async()=>{
 const f=fixture(),result=await f.save(raw,[{partId:11,snapshotStock:3,actualStock:0},{partId:12,snapshotStock:1,actualStock:1}]);
 assert.equal(result.status,201);assert.equal(result.body.data.approveStatus,'已完成');assert.equal(f.state.inventory[0].quantity,0);assert.equal(f.state.inventory[1].quantity,1);assert.equal(f.state.movements.length,1);assert.deepEqual(f.state.movements[0].slice(0,4),[11,3,3,0]);assert.equal(f.state.orders.length,1);assert.equal(f.state.items[0].length,10);assert.ok(!f.handlers.has('post /inventory-orders/:id/approve'));
});
test('assigned workshop staff may save counts, cross-workshop and mixed batches stay forbidden',async()=>{
 const f=fixture();await f.save({id:3,role:'viewer',staffWorkshopCode:'qu_making',workshopCode:'qu_making',staffPosition:'maintenance',displayName:'维修人员'},[{partId:22,snapshotStock:7,actualStock:6}]);assert.equal(f.state.inventory[2].quantity,6);
 await assert.rejects(f.save(raw,[{partId:22,snapshotStock:6,actualStock:5}]),e=>e.status===403);
 await assert.rejects(f.save({id:1,role:'admin',displayName:'管理员'},[{partId:11,snapshotStock:3,actualStock:3},{partId:22,snapshotStock:6,actualStock:6}]),e=>e.status===400);assert.equal(f.state.orders.length,1);
});

test('declared and legacy count targets must match both the account and locked rows', async () => {
  const f = fixture();
  const admin = { id: 1, role: 'admin', displayName: '系统管理员' };
  const rawItems = [{ partId: 11, snapshotStock: 3, actualStock: 3 }];
  const quItems = [{ partId: 22, snapshotStock: 7, actualStock: 6 }];

  await assert.rejects(f.save(raw, rawItems, undefined, 'qu_making'), { status: 403 });
  await assert.rejects(f.save(admin, rawItems, { workshopCode: 'raw_grain' }, 'qu_making'), { status: 400 });
  await assert.rejects(f.save(admin, rawItems, { workshopCode: 'invalid' }), { status: 400 });
  assert.equal(f.transactions, 0);

  await assert.rejects(f.save(admin, rawItems, { workshopCode: 'qu_making' }), { status: 403 });
  await assert.rejects(f.save(raw, quItems, undefined, 'raw_grain'), { status: 403 });
  assert.equal(f.state.orders.length, 0);
  assert.equal(f.state.movements.length, 0);

  const explicit = await f.save(admin, quItems, { workshopCode: 'qu_making' }, 'qu_making');
  assert.equal(explicit.body.data.workshopCode, 'qu_making');
  assert.equal(f.state.orders[0].args[1], 'qu_making');
  const legacy = await f.save(admin, rawItems);
  assert.equal(legacy.body.data.workshopCode, 'raw_grain');
});
test('stale stock snapshots and invalid counts never overwrite current inventory',async()=>{
 const f=fixture();await assert.rejects(f.save(raw,[{partId:11,snapshotStock:2,actualStock:0}]),e=>e.status===409);
 for(const actual of [-1,'',false])await assert.rejects(f.save(raw,[{partId:11,snapshotStock:3,actualStock:actual}]),e=>e.status===400);assert.equal(f.state.inventory[0].quantity,3);assert.equal(f.state.orders.length,0);
});
test('a failed stock movement rolls back both the saved count and every quantity update',async()=>{
 const f=fixture();f.fail();await assert.rejects(f.save(raw,[{partId:11,snapshotStock:3,actualStock:2}]),/write failed/);assert.equal(f.state.inventory[0].quantity,3);assert.equal(f.state.orders.length,0);assert.equal(f.state.items.length,0);
});

test('the Qu worksheet saves the edited book and ledger thresholds while applying the locked live-to-actual movement', async()=>{
 const f=fixture();
 await f.save(qu,[{partId:22,snapshotStock:7,bookStock:9,actualStock:6,maxStock:11,reorderPoint:0,differenceReason:'  借出待归还  '}],{quLedger:true});
 const item=JSON.parse(f.state.orders[0].args[4])[0];
 assert.deepEqual(item,{partId:'22',materialCode:'502006618',partName:'接近开关',sysStockUnit:'个',snapshotStock:7,sysStockNum:7,actualStock:6,bookStock:9,maxStock:10,reorderPoint:4,differenceReason:'借出待归还'});
 assert.equal(f.state.inventory[2].quantity,6);
 assert.deepEqual(f.state.movements[0].slice(0,4),[22,1,7,6]);
 assert.equal(f.state.items[0][4],1);
});

test('a Qu discrepancy is determined from editable book and always needs a manual reason',async()=>{
 const f=fixture({maxStock:null,reorderPoint:0}),item={partId:22,snapshotStock:7,bookStock:9,actualStock:7};
 await assert.rejects(f.save(qu,[item],{quLedger:true}),{status:400,message:'请填写502006618的差异原因'});
 await assert.rejects(f.save(qu,[{...item,actualStock:7.5,differenceReason:'已核对'}],{quLedger:true}),{status:400});
 await assert.rejects(f.save(qu,[{...item,snapshotStock:9,differenceReason:'已核对'}],{quLedger:true}),{status:409});
 await assert.rejects(f.save(raw,[{partId:11,snapshotStock:3,bookStock:3,actualStock:3}],{quLedger:true}),{status:400});
 assert.equal(f.state.orders.length,0);
 await f.save(qu,[{...item,bookStock:6,actualStock:6,maxStock:0,reorderPoint:1}],{quLedger:true});
 const itemSaved=JSON.parse(f.state.orders[0].args[4])[0];
 assert.equal(itemSaved.maxStock,null);
 assert.equal(itemSaved.reorderPoint,0);
 assert.equal(f.state.items[0][4],0);
 assert.deepEqual(f.state.movements[0].slice(0,4),[22,1,7,6]);
});
