'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'../../miniprogram',f),'utf8');
test('mini opens personal messages for raw staff without opening repair or stock writes',async()=>{
  const user={role:'viewer',staffWorkshopCode:'raw_grain',staffPosition:'employee'};
  let current='pages/messages/messages',route;
  const wx={getStorageSync:key=>key.endsWith('token')?'fixture':user,reLaunch:o=>route=o.url,
    request:o=>o.success({statusCode:200,data:{success:true,data:{unread:0}}})};
  const exported={};
  vm.runInNewContext(read('services/auth.js'),{module:exported,wx,getCurrentPages:()=>[{route:current}]});
  const auth=exported.exports;
  assert.ok(auth.requireLogin());
  current='pages/repair/repair';
  assert.equal(auth.requireLogin(),false);
  assert.equal(route,'/pages/home/home');
  const service={};
  vm.runInNewContext(read('services/api.js'),{module:service,wx,require:n=>n.includes('auth')?auth:{}});
  const api=service.exports;
  await api.messages({});
  await api.messageSummary();
  await api.readMessages({source:'system',id:1});
  await assert.rejects(api.repairInbox(1,1),{statusCode:403});
  await assert.rejects(api.repairAccept(1),{statusCode:403});
});
test('mini uses a per-source read snapshot, opens order by ID, and discards rows on hide',async()=>{
  let p,link,through,hint;
  const auth={requireLogin:()=>true,getToken:()=>1,canRepair:()=>true};
  const api={
    messages:async()=>({data:{unread:2,notice:{id:8},canMarkRepair:true,systemId:'9',items:[
      {source:'repair',event_kind:'assigned',id:8,order_id:11,created_at:'2026-12-16 03:22:14'}]}}),
    readMessages:async body=>{through=body.through;}
  };
  vm.runInNewContext(read('pages/messages/messages.js'),{Page:page=>{p=page;},wx:{navigateTo:o=>link=o.url,showToast:o=>hint=o.title},require:n=>n.includes('auth')?auth:api});
  p.setData=patch=>Object.assign(p.data,patch);
  p.onShow();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(p.data.items[0].stamp,'12-16 11:22');
  p.visit({currentTarget:{dataset:{index:0}}});
  assert.equal(link,'/pages/repair/repair?id=11&message=8');
  auth.canRepair=()=>false;
  link=undefined;
  p.visit({currentTarget:{dataset:{index:0}}});
  assert.equal(link,undefined);
  assert.match(hint,/网页或 App/);
  p.allRead();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(through.system,'9');assert.equal(through.repair,8);
  p.onHide();assert.equal(p.data.items.length,0);assert.equal(p.data.unread,0);
});
