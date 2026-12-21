'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'../../miniprogram');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
test('mini repair page asks for consent from an actual tap, requires a fresh wx.login and supports unbinding',async()=>{
 assert.ok(JSON.parse(read('app.json')).pages.includes('pages/repair/repair'));
 const auth={requireLogin:()=>true,getToken:()=>'session1',canRepair:()=>true};
 const events=[];
 const api={
   repairInbox:async()=>({data:{items:[],total:0,pending:0}}),
   repairMini:async()=>({data:{templateId:'test_template'}}),
   repairSubscribe:async data=>events.push(data.remove?'remove':data.code),
   repairAccept:async id=>events.push('ack'+id)
 };
 let page,consent='reject';
 const wx={
  requestSubscribeMessage(opts){events.push('ask');opts.success({[opts.tmplIds[0]]:consent});},
  login(opts){events.push('login');opts.success({code:'wx-code'});},
  showToast(){},showModal(){}
 };
 vm.runInNewContext(read('pages/repair/repair.js'),{Page:p=>{page=p;},wx,require:n=>n.includes('auth')?auth:api});
 page.setData=patch=>Object.assign(page.data,patch);
 const settle=()=>new Promise(resolve=>setImmediate(resolve));
 page.onLoad({id:'10'});page.onShow();await settle();
 assert.equal(page.data.selected,'10');assert.deepEqual(events,[]);
 page.subscribe();await settle();assert.deepEqual(events,['ask']);
 consent='accept';page.subscribe();await settle();
 assert.deepEqual(events,['ask','ask','login','wx-code']);
 page.remove();await settle();assert.equal(events.at(-1),'remove');
 page.accept({currentTarget:{dataset:{id:10}}});await settle();
 assert.equal(events.at(-1),'ack10');
 auth.getToken=()=>'session2';
 page.subscribe();await settle();assert.equal(events.at(-1),'ack10');
});
test('mini includes only authorized roles and respects read/deny caps',()=>{
 const auth=require('../../miniprogram/services/auth');
 const u={role:'viewer',staffWorkshopCode:'qu_making',staffPosition:'manufacturer_maintenance'};
 assert.ok(auth.canRepair(u,true));
 assert.equal(auth.canRepair({...u,staffWorkshopCode:'raw_grain'}),false);
 assert.equal(auth.canRepair({...u,staffWorkshopCode:'raw_grain',staffPosition:'shift_leader'}),true);
 assert.ok(auth.canRepair({...u,staffPosition:'shift_leader'}));
 assert.ok(!auth.canRepair({...u,featurePermissions:{'repair-orders':'read'}},true));
 assert.ok(!auth.canRepair({...u,featurePermissions:{'repair-orders':'deny'}}));
});
test('mini mail keeps the form while switching to mail and clears it on account change',async()=>{
 assert.ok(JSON.parse(read('app.json')).pages.includes('pages/mail/mail'));
 let session='first',page,binds=0;
 const auth={getToken:()=>session,canRepair:()=>true,requireLogin:()=>true};
 const api={
  myMail:async()=>({data:{enabled:true,bound:false}}),
  sendMailCode:async email=>{assert.equal(email,'a@qq.com');return {data:{retryAfter:60}};},
  bindMyMail:async data=>{binds++;assert.equal(data.email,'a@qq.com');assert.equal(data.makePrimary,true);return {data:{bound:true,primary:true}};},
  unbindMyMail:async()=>({data:{bound:false}})
 };
 const wx={showModal:opts=>opts.success({confirm:true})};
 vm.runInNewContext(read('pages/mail/mail.js'),{Page:p=>{page=p;},wx,require:n=>n.includes('auth')?auth:api,setInterval:()=>0,clearInterval(){}});
 page.setData=patch=>Object.assign(page.data,patch);
 const settle=()=>new Promise(resolve=>setImmediate(resolve));
 page.onShow();await settle();page.openForm();
 page.emailInput({detail:{value:'12345678'}});assert.equal(page.qqAddress(),'12345678@qq.com');assert.equal(page.data.hasDomain,false);
 page.emailInput({detail:{value:'a@other.com'}});assert.equal(page.qqAddress(),'');
 page.emailInput({detail:{value:'a@qq.com'}});assert.equal(page.data.hasDomain,true);await page.issue();
 page.onShow();assert.equal(page.data.email,'a@qq.com');
 page.emailInput({detail:{value:'a'}});page.codeInput({detail:{value:'001345'}});await page.bind();
 assert.equal(page.data.status.bound,true);assert.equal(page.data.code,'');
 page.remove();await settle();assert.equal(page.data.status.bound,false);
 page.openForm();page.emailInput({detail:{value:'test@qq.com'}});
 page.codeInput({detail:{value:'001345'}});session='second';await page.bind();assert.equal(binds,1);
 page.onShow();await settle();assert.equal(page.data.email,'');assert.equal(page.data.editing,false);
});
