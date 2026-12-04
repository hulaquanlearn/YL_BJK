const test=require('node:test');
const assert=require('node:assert/strict');
const express=require('express');
const {once}=require('node:events');
const path=require('node:path');
const {pool}=require('../src/db');
const {enforceReadOnly}=require('../src/workshop-scope');

test('viewer cannot enumerate accounts and all business writes fail before database access',async()=>{
  const saved=pool.query;let queries=0;
  pool.query=async()=>{queries++;return [[{id:1,username:'test',displayName:'测试账号',role:'admin',enabled:1,lastLoginAt:'private-metadata',createdAt:'private-metadata'}]]};
  const app=express();app.use(express.json());app.use((req,_res,next)=>{req.user={id:9,role:'viewer'};next()});
  app.use(enforceReadOnly);app.use('/users',require('../src/routes/users'));
  app.use((err,_req,res,_next)=>res.status(err.status||500).json({msg:err.message}));
  const server=app.listen(0,'127.0.0.1');await once(server,'listening');const base=`http://127.0.0.1:${server.address().port}`;
  try{
    const response=await fetch(base+'/users');assert.equal(response.status,403);
    assert.equal((await fetch(base+'/users/roles')).status,403);
    assert.equal(queries,0);const before=queries;
    for(const [method,url] of [['POST','/users'],['PATCH','/users/1'],['POST','/users/1/reset-password'],['POST','/parts'],['PATCH','/parts/1'],['DELETE','/parts/1'],['POST','/inventory-orders/1/approve'],['PUT','/knowledge/1'],['POST','/plc/projects'],['POST','/part-category-model-matches/apply']]){
      const result=await fetch(base+url,{method});assert.equal(result.status,403,url);assert.match((await result.json()).msg,/权限不足/);
    }
    assert.equal(queries,before);
  }finally{pool.query=saved;await new Promise(resolve=>server.close(resolve))}
});

test('mini-program viewer sees role context, visits read pages and gets permission feedback before write handlers or requests',async()=>{
  const requests=[],modals=[],navigations=[];
  let user={id:9,role:'viewer',displayName:'只读测试',staffPosition:'employee'};
  global.wx={getStorageSync:key=>key.endsWith('token')?'synthetic-token':user,showModal:options=>modals.push(options),showToast(){},showLoading(){},hideLoading(){},stopPullDownRefresh(){},navigateTo:options=>navigations.push(options.url),request:options=>{requests.push(options);options.success({statusCode:200,data:{success:true,data:[]}})}};
  const miniRoot=path.resolve(__dirname,'../../miniprogram');
  function page(name){let definition;global.Page=value=>definition=value;const file=path.join(miniRoot,'pages',name,name+'.js');delete require.cache[require.resolve(file)];require(file);const instance={...definition,data:structuredClone(definition.data),setData(values){Object.assign(this.data,values)}};return instance}
  try{
    const home=page('home');home.onShow();assert.equal(home.data.canBrowseWorkshops,false);assert.equal(home.data.workshopCode,'');assert.equal(home.data.canEditParts,false);assert.equal(home.data.canSubmitInventory,false);
    home.gotoCountRecords();assert.equal(navigations.length,0);
    const beforeNavigation=navigations.length;home.gotoAddPart();assert.equal(navigations.length,beforeNavigation);assert.equal(modals.at(-1).title,'权限不足');
    const users=page('users');users.onLoad();await new Promise(resolve=>setImmediate(resolve));assert.equal(requests.some(r=>r.url.endsWith('/users')),false);
    const inventory=page('inventory'),records=page('records'),add=page('addPart');
    await records.onLoad();assert.equal(requests.some(r=>r.url.includes('/inventory-orders')),false);
    assert.match(modals.at(-1).content,/无权查看盘点记录/);
    const unassigned=user;
    user={...user,workshopCode:'qu_making',staffWorkshopCode:'qu_making'};
    home.onShow();assert.equal(home.data.canSubmitInventory,true);
    home.gotoCountRecords();assert.match(navigations.at(-1),/records.*workshopCode=qu_making/);
    await records.onLoad({workshopCode:'brewing'});
    assert.ok(requests.some(r=>r.url.includes('/inventory-orders')&&r.url.includes('workshopCode=qu_making')));
    user=unassigned;
    const before=requests.length;
    for(const action of [()=>inventory.saveInventory(),()=>users.openCreate(),()=>users.openReset({currentTarget:{dataset:{id:1}}}),()=>add.submitAdd()]){
      const count=modals.length;await action();assert.equal(modals.length,count+1);assert.equal(modals.at(-1).title,'权限不足');
    }
    assert.equal(requests.length,before);assert.equal(users.data.showCreate,false);assert.equal(users.data.showReset,false);
    const api=require(path.join(miniRoot,'services/api.js'));
    for(const request of [()=>api.addPart({}),()=>api.createInventoryOrder({}),()=>api.createUser({}),()=>api.updateUser(1,{}),()=>api.resetUserPassword(1,'Test12')])await assert.rejects(request(),{statusCode:403});
    await assert.rejects(api.getParts(),{statusCode:403});
    assert.equal(requests.length,before);
    user={...unassigned,workshopCode:'qu_making',staffWorkshopCode:'qu_making'};
    await api.getParts();
    await api.inquire({question:'测试查询',mode:'inventory'});
    assert.equal(requests.length,before+2);
    assert.equal(new URL(requests.at(-2).url).searchParams.get('workshopCode'),'qu_making');
    assert.ok(requests.at(-1).url.endsWith('/ai/inquiry'));
  }finally{delete global.wx;delete global.Page}
});
