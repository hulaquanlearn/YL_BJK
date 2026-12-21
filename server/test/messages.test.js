'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {fixture}=require('./fixtures/repair-sql.cjs');
const inbox=require('../src/messages'),repair=require('../src/repair-orders');
const tech={id:33,role:'viewer',staffWorkshopCode:'qu_making',staffPosition:'maintenance'};
async function setup(){
  const db=await fixture();
  await inbox.ensureSchema(db);
  await inbox.ensureSchema(db);
  const create=n=>repair.create(db,{id:1},repair.input({requestId:'platform_messages_'+n,kind:'electrical',priority:'urgent',
    equipment:'输送机',location:'东区',description:'合成故障',recipients:[33,34]}),[]);
  await create(1);
  return {db,create};
}
test('platform notices go only to enabled account or role recipients, independently of work orders',async()=>{
  const {db}=await setup();
  await inbox.permissionsChanged(db,'account',35);
  assert.equal((await inbox.summary(db,tech)).unread,1);
  const result=await inbox.list(db,{role:'viewer',id:35});
  assert.deepEqual(result.items.map(x=>x.event_kind),['access_updated']);
  assert.equal(result.notice,null);
  assert.equal(result.canReadRepair,false);
  assert.equal((await inbox.mark(db,tech,{source:'system',id:result.items[0].id})).changed,0);
  await inbox.permissionsChanged(db,'role','viewer');
  assert.equal((await inbox.summary(db,{id:36})).unread,0);
  assert.equal((await inbox.summary(db,{id:35})).unread,2);
  assert.equal((await inbox.mark(db,{id:35},{through:{system:result.systemId}})).changed,1);
  assert.equal((await inbox.summary(db,{id:35})).unread,1);
});
test('denied, hidden, unrelated and read-only sessions cannot mutate repair receipts',async()=>{
  const {db}=await setup();
  for(const extra of [{featurePermissions:{'repair-orders':'deny'}},{featureVisibility:{'repair-orders':'hide'}}]){
    const user={...tech,...extra};
    assert.equal((await inbox.list(db,user)).items.length,0);
    assert.equal((await inbox.summary(db,user)).unread,0);
    await assert.rejects(inbox.mark(db,user,{through:{repair:200}}),{status:403});
  }
  const moved={...tech,staffWorkshopCode:'raw_grain'};
  assert.equal((await inbox.list(db,moved)).items.length,0);
  assert.equal((await inbox.mark(db,moved,{through:{repair:200}})).changed,0);
  const reader={...tech,featurePermissions:{'repair-orders':'read'}};
  assert.equal((await inbox.summary(db,reader)).unread,1);
  await assert.rejects(inbox.mark(db,reader,{source:'repair',id:1}),{status:403});
  await assert.rejects(inbox.mark(db,tech,{source:'repair',id:1,order:5}),{status:404});
  for(const body of [{},{source:'unknown',id:4},{through:{system:'1 OR 1'}},{id:1,source:'system',through:{system:1}}])
    await assert.rejects(inbox.mark(db,tech,body),{status:400});
  assert.equal((await inbox.mark(db,tech,{source:'repair',id:1,order:1})).changed,1);
  assert.equal((await repair.list(db,tech)).pending,1);
  assert.equal((await repair.summary(db,{...tech,id:34})).unread,1);
});
test('mixed-source paging and read-all keep later arrivals and publish only after commit',async()=>{
  const {db,create}=await setup();
  for(let n=2;n<=24;n++)await create(n);
  for(let n=1;n<=22;n++)await inbox.permissionsChanged(db,'account',33);
  const first=await inbox.list(db,tech);
  const second=await inbox.list(db,tech,first.next);
  const third=await inbox.list(db,tech,second.next);
  assert.equal(new Set([...first.items,...second.items,...third.items].map(m=>m.source+m.id)).size,46);
  assert.equal(third.more,false);
  const req={user:tech,query:{},res:new (require('node:events').EventEmitter)()};
  const {cursor}=await inbox.events(req,()=>inbox.summary(db,tech));
  const wake=inbox.events({...req,query:{cursor}},()=>assert.fail());
  await create(25);await inbox.permissionsChanged(db,'account',33);
  await inbox.mark(db,tech,{through:{system:first.systemId,repair:first.notice.id}});
  assert.deepEqual(await wake,{refresh:true});
  assert.equal((await inbox.summary(db,tech)).unread,2);
  assert.equal((await inbox.list(db,tech,{unread:'1'})).items.length,2);
});
