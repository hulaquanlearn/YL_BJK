const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
function page(name,{admin=true,api={},user={role:admin?'admin':'viewer',staffWorkshopCode:admin?undefined:'qu_making'}}={}){
 let definition;const calls=[];
 const auth={requireLogin:()=>true,isAdmin:()=>user.role==='admin',isViewer:()=>user.role==='viewer',getToken:()=>'synthetic-token',getUser:()=>({...user,displayName:'合成盘点员'}),userWorkshopCode:()=>user.staffWorkshopCode||'',isRawEmployee:()=>false,canEditAnyWorkshop:()=>admin,requireWrite:()=>admin,canReadInventoryOrders:()=>true,canSubmitInventory:()=>true,requireInventorySubmit:()=>true};
 const wx={showToast:o=>calls.push({toast:o.title}),navigateTo:o=>calls.push({url:o.url}),navigateBack:()=>calls.push({back:true}),redirectTo:o=>calls.push({url:o.url}),showLoading(){},hideLoading(){}};
 const defaults={getFilters:async()=>({data:{workshops:[{code:'raw_grain',name:'原粮车间'},{code:'qu_making',name:'制曲车间'},{code:'brewing',name:'酿酒车间'}],areas:['合成货区'],shelfMap:{},layerMap:{}}}),getInventoryOrders:async()=>({data:[]}),getParts:async()=>({data:[],total:0}),createInventoryOrder:async()=>{calls.push({created:true})}};
 vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,`../../miniprogram/pages/${name}/${name}.js`),'utf8'),{Page:p=>definition=p,require:p=>p.includes('/api')?{...defaults,...api}:p.includes('/auth')?auth:p.endsWith('/inventory-display.js')?require('../../miniprogram/services/inventory-display.js'):require('../../miniprogram/services/utils'),wx,console,setTimeout,clearTimeout});
 const s={...definition,data:structuredClone(definition.data),setData(values,callback){Object.assign(this.data,values);callback?.()}};return {s,calls};
}
test('mini administrator chooses a business workshop before loading count locations or navigating',async()=>{
 const scopes=[],{s,calls}=page('filter',{api:{getFilters:async options=>{scopes.push({...options});return {data:{workshops:[{code:'raw_grain',name:'原粮车间'},{code:'qu_making',name:'制曲车间'}],areas:['制曲货区'],shelfMap:{},layerMap:{}}}}}});
 await s.onLoad();assert.equal(s.data.workshops.length,1);s.confirmFinalFilter();assert.equal(calls.some(c=>c.url),false);
 await s.onBusinessWorkshop({detail:{value:2}});assert.equal(scopes.at(-1).workshopCode,'qu_making');assert.equal(s.data.workshops[1],'制曲货区');s.confirmFinalFilter();assert.match(calls.at(-1).url,/workshopCode=qu_making/)
})
test('mini count requires admin scope and forces assigned staff scope over forged link parameters',async()=>{
 const missing=page('inventory');missing.s.onLoad({});assert.equal(missing.calls.some(c=>c.back),true);assert.equal(missing.s.data.isReadOnly,true);
 const seen=[],staff=page('inventory',{admin:false,api:{getParts:async p=>{seen.push({...p});return {data:[],total:0}}}});staff.s.onLoad({workshopCode:'raw_grain',workshop:'货区50%',shelf:'1号',layer:'2层'});await new Promise(r=>setImmediate(r));assert.equal(seen[0].workshopCode,'qu_making');assert.equal(seen[0].warehouseAreaName,undefined);assert.equal(seen[0].shelf,undefined);assert.equal(seen[0].layer,undefined);
})
test('mini count scopes every list request and blocks mixed workshop rows before submit',async()=>{
 const seen=[],{s,calls}=page('inventory',{api:{getParts:async params=>{
  seen.push({...params});
  return {data:[{_id:1,workshopCode:'brewing',totalStock:3},{_id:2,workshopCode:'qu_making',totalStock:1}],total:2};
 }}});
 await s.onLoad({workshopCode:'brewing'});
 assert.equal(seen[0].workshopCode,'brewing');
 s.onCountInput(rowEvent(1,'3'));
 s.onCountInput(rowEvent(2,'1'));
 await s.saveInventory();
 assert.equal(calls.some(c=>c.created),false);
 assert.match(calls.at(-1).toast,/其他车间/);
})
test('mini count ignores obsolete location filters when the workshop changes during a pending response',async()=>{
 const pending=[];const {s}=page('filter',{api:{getFilters:()=>new Promise(resolve=>pending.push(resolve))}});s.data.selectedWorkshopCode='raw_grain';const first=s.loadFilterOptions();s.data.selectedWorkshopCode='qu_making';const second=s.loadFilterOptions();pending[1]({data:{areas:['制曲'],workshops:[],layerMap:{}}});await second;pending[0]({data:{areas:['原粮'],workshops:[],layerMap:{}}});await first;assert.equal(s.data.workshops[1],'制曲')
})

test('mini inventory home carries the selected workshop and discards a late dashboard from the previous workshop',async()=>{
 const pending=[];
 const {s,calls}=page('home',{api:{getDashboard:params=>new Promise(resolve=>pending.push({params,resolve}))}});
 s.onShow();
 s.changeWorkshop({detail:{value:1}});
 assert.equal(pending[0].params.workshopCode,'raw_grain');
 assert.equal(pending[1].params.workshopCode,'qu_making');
 assert.equal(s.data.usesArea,false);
 pending[1].resolve({data:{dashboard:{partTypes:271}}});
 await new Promise(r=>setImmediate(r));
 pending[0].resolve({data:{dashboard:{partTypes:572}}});
 await new Promise(r=>setImmediate(r));
 assert.equal(s.data.dashboard.partTypes,271);
 for(const action of ['gotoPartList','gotoLowStock','gotoPartStats','gotoAddPart','gotoCountRecords']){
  s[action]();assert.match(calls.at(-1).url,/[?&]workshopCode=qu_making(?:&|$)/,action);
 }
 s.gotoFilter();assert.equal(calls.at(-1).url,'/pages/filter/filter');
 s.gotoaiAgent();assert.equal(calls.at(-1).url,'/pages/aiAgent/aiAgent');
})

test('mini workshop admins and leads may browse another workshop while counts stay assigned',async()=>{
 const users=[{role:'brewing'},{role:'viewer',staffWorkshopCode:'brewing',staffPosition:'group_leader'},{role:'viewer',staffWorkshopCode:'brewing',staffPosition:'shift_leader'}];
 for(const user of users){
  const scopes=[];
  const home=page('home',{admin:false,user,api:{getDashboard:async params=>{scopes.push(params.workshopCode);return {data:{}}}}});
  home.s.onShow();home.s.changeWorkshop({detail:{value:1}});
  assert.equal(home.s.data.canBrowseWorkshops,true);
  assert.deepEqual(scopes,['brewing','qu_making']);
  const count=page('filter',{admin:false,user});
  await count.s.onLoad({workshopCode:'qu_making'});
  assert.equal(count.s.data.isAdmin,false);
  assert.equal(count.s.data.selectedWorkshopCode,'brewing');
  count.s.confirmFilter();
  assert.match(count.calls.at(-1).url,/workshopCode=brewing/);
 }
});

test('mini ordinary staff API pins inventory reads and denies users with no workshop',async()=>{
 const calls=[];
 let user={role:'viewer',staffWorkshopCode:'brewing',staffPosition:'employee'};
 global.wx={getStorageSync:key=>key.endsWith('token')?'synthetic-token':user,request:options=>{
  calls.push(options.url);options.success({statusCode:200,data:{success:true}});
 }};
 const api=require('../../miniprogram/services/api');
 try{
  await Promise.all([api.getParts({workshopCode:'qu_making'}),api.getFilters({workshopCode:'raw_grain'}),api.getDashboard(),api.getPart(12)]);
  assert.equal(calls.length,4);
  assert.ok(calls.every(url=>new URL(url).searchParams.get('workshopCode')==='brewing'));
  user={role:'viewer'};
  await assert.rejects(api.getParts({workshopCode:'raw_grain'}),{statusCode:403});
  assert.equal(calls.length,4);
 }finally{delete global.wx;}
});

test('mini stock lookup/statistics/add/records use the selected workshop and ignore forged staff scope',async()=>{
 const requests=[];
 const parts=page('index',{admin:false,api:{getParts:async params=>{requests.push(params);return {data:[]}}}});
 parts.s.onLoad({workshopCode:'brewing'});
 const stats=page('stats',{api:{getStats:async params=>{requests.push(params);return {data:{}}}}});
 stats.s.onLoad({workshopCode:'brewing'});stats.s.goToLowStockParts();
 assert.match(stats.calls.at(-1).url,/workshopCode=brewing/);
 const added=page('addPart',{api:{getFilters:async params=>{requests.push(params);return {data:{}}}}});
 added.s.onLoad({workshopCode:'qu_making'});
 assert.equal(added.s.data.selectedWorkshopCode,'qu_making');
 assert.equal(added.s.data.usesWarehouseArea,false);
 const records=page('records',{api:{
  getInventoryOrders:async params=>{requests.push(params);return {data:[]}},
  getInventoryOrder:async()=>({data:{workshopCode:'qu_making',inventoryAllList:[
   {snapshotStock:10,bookStock:7,actualStock:0,maxStock:9,reorderPoint:0,differenceReason:'清点短缺'},
   {snapshotStock:0,actualStock:0}
  ]}})
 }});
 await records.s.onLoad({workshopCode:'qu_making'});
 await records.s.open({currentTarget:{dataset:{id:1}}});
 const [record,legacy]=records.s.data.detail.inventoryAllList;
 assert.equal(record.bookDisplay,7);assert.equal(record.actualDisplay,0);assert.equal(record.deltaDisplay,'-7');
 assert.equal(record.reorderDisplay,0);assert.equal(record.differenceReason,'清点短缺');
 assert.equal(legacy.bookDisplay,0);assert.equal(legacy.maxDisplay,'未记录');
 assert.deepEqual(requests.map(p=>p.workshopCode),['qu_making','brewing','qu_making']);
})

const rowEvent = (id, value, field) => ({currentTarget:{dataset:{id,field}},detail:{value}});

test('mini Qu count saves explicit zero and an edited book count while preserving the live snapshot',async()=>{
 const submitted=[];
 const {s,calls}=page('inventory',{admin:false,api:{
  getParts:async()=>({data:[
   {_id:'1',workshopCode:'qu_making',totalStock:8,materialCode:'500001',maxStock:9,reorderPoint:2},
   {_id:'2',workshopCode:'qu_making',totalStock:2,materialCode:'500002',maxStock:0,reorderPoint:0},
   {_id:'3',workshopCode:'qu_making',totalStock:3,materialCode:'500003'}
  ],total:3}),
  createInventoryOrder:async data=>{submitted.push(data)}
 }});
 await s.onLoad();
 s.onLedgerField(rowEvent('1','7','bookStock'));
 s.onCountInput(rowEvent('1','0'));
 assert.equal(s.data.pendingCount,1);
 await s.saveInventory();
 assert.equal(submitted.length,0);
 assert.match(calls.at(-1).toast,/差异原因/);
 s.onLedgerField(rowEvent('1',' 现场少件 ','differenceReason'));
 await s.saveInventory();
 assert.equal(submitted[0].filterParams.quLedger,true);
 assert.equal(submitted[0].inventoryAllList.length,1);
 const count=submitted[0].inventoryAllList[0];
 assert.equal(count.snapshotStock,8);
 assert.equal(count.bookStock,7);
 assert.equal(count.actualStock,0);
 assert.equal(count.maxStock,undefined);
 assert.equal(count.reorderPoint,undefined);
 assert.equal(count.differenceReason,'现场少件');
 assert.equal(s.data.pendingCount,0);
 assert.deepEqual(Array.from(s.data.rows,item=>item._id),['2','3']);
});

test('mini count searches the fetched scope and preserves unsaved inputs across searches and a failed save',async()=>{
 const submitted=[];
 const {s,calls}=page('inventory',{api:{
  getParts:async()=>({data:[
   {_id:'1',materialCode:'100001',materialDesc:'接近开关',spec:'M12',totalStock:5},
   {_id:'2',materialCode:'100002',materialDesc:'电机',locationNote:'二楼',locationType:'free_text',totalStock:2},
   {_id:'3',materialCode:'100003',materialDesc:'皮带',totalStock:4},
   {_id:'4',materialCode:'100004',materialDesc:'轴承',totalStock:6,inventoryStatus:'已完成'}
  ],total:4}),
  createInventoryOrder:async data=>{submitted.push(data);if(submitted.length===1)throw new Error('请求失败')}
 }});
 await s.onLoad({workshopCode:'raw_grain'});
 const search=value=>s.onSearch({detail:{value}});
 search('m12');
 assert.deepEqual(Array.from(s.data.rows,item=>item._id),['1']);
 s.onCountInput(rowEvent('1','0'));
 search('二楼');
 assert.deepEqual(Array.from(s.data.rows,item=>item._id),['2']);
 assert.equal(s.data.pendingCount,1);
 s.onCountInput(rowEvent('2','2'));
 search('不存在');
 assert.equal(s.data.rows.length,0);
 assert.equal(s.data.pendingCount,2);
 await s.saveInventory();
 assert.match(calls.at(-1).toast,/请求失败/);
 assert.equal(s.data.pendingCount,2);
 search('');
 assert.equal(s.data.rows[0].actualStock,'0');
 await s.saveInventory();
 assert.deepEqual(Array.from(submitted[1].inventoryAllList,item=>[item.partId,item.actualStock]),[['1',0],['2',2]]);
 assert.deepEqual(Array.from(submitted[1].abnormalList,item=>item.partId),['1']);
 assert.equal(s.data.pendingCount,0);
 assert.deepEqual(Array.from(s.data.rows,item=>item._id),['3']);
 assert.equal(calls.some(call=>call.back),false);
});

test('mini assistant leaves workshop scope to the server and labels stock detail links',async()=>{
 const requests=[];
 const {s,calls}=page('aiAgent',{admin:false,api:{inquire:async request=>{
  requests.push({...request});
   return request.question==='有多少种备件'
   ? {data:{kind:'inventory',answer:'共有 271 种备件'}}
    : {data:{kind:'inventory',answer:'找到 1 条库存',items:[{id:'12',title:'制曲备件',url:'/inventory?inventoryId=12',quantity:0,unit:'件',location:'二楼电气柜旁',workshopCode:'qu_making'}]}};
 }}});
  s.onLoad?.({workshopCode:'raw_grain'});
 s.onShow();
 assert.equal(s.data.canReadKnowledge,true);
 s.data.userQuestion='500001234还有多少库存';
 await s.callAi();
 assert.equal(s.data.resultItems[0].location,'二楼电气柜旁');
  assert.equal(s.data.resultItems[0].workshopName,'制曲车间');
 assert.equal(s.data.resultItems[0].hasQuantity,true);
 s.viewResult({currentTarget:{dataset:{index:0}}});
 assert.equal(calls.at(-1).url,'/pages/detail/detail?id=12');
 s.data.userQuestion='有多少种备件';
 await s.callAi();
 assert.equal(s.data.resultText,'共有 271 种备件');
 assert.deepEqual(requests,[
   {question:'500001234还有多少库存',mode:'auto'},
   {question:'有多少种备件',mode:'auto'}
 ]);
});

test('mini assistant resubmits the original question for a clarification choice',async()=>{
 const requests=[];
 const {s}=page('aiAgent',{api:{inquire:async request=>{
  requests.push({...request});
  return request.mode==='auto'
   ? {data:{kind:'clarify',answer:'请选择要查询的货区',options:[
      {label:'五粮货区',mode:'inventory',workshopCode:'raw_grain',area:'五粮货区'}
     ]}}
   : {data:{kind:'inventory',answer:'找到五粮货区的库存'}};
 }}});
  s.onLoad?.({workshopCode:'raw_grain'});
 s.onShow();
 s.data.userQuestion='4号货架有哪些备件';
 await s.callAi();
 s.data.userQuestion='尚未提交的新文字';
 await s.chooseClarification({currentTarget:{dataset:{index:0}}});
 assert.deepEqual(requests[1],{
  question:'4号货架有哪些备件',mode:'inventory',workshopCode:'raw_grain',area:'五粮货区'
 });
 assert.equal(s.data.resultText,'找到五粮货区的库存');
});

test('mini assistant forwards an explicit server-issued workshop confirmation',async()=>{
 const requests=[];
 const {s}=page('aiAgent',{api:{inquire:async request=>{
  requests.push({...request});
  return {data:{kind:'clarify',answer:'请选择车间',options:[
   {label:'制曲车间',mode:'auto',workshopCode:'qu_making',confirmWorkshop:true}
  ]}};
 }}});
  s.onLoad?.({workshopCode:'raw_grain'});
 s.onShow();
 s.data.userQuestion='查原粮车间和制曲车间的库存';
 await s.callAi();
 await s.chooseClarification({currentTarget:{dataset:{index:0}}});
  assert.deepEqual(requests[0],{question:'查原粮车间和制曲车间的库存',mode:'auto'});
 assert.deepEqual(requests[1],{
  question:'查原粮车间和制曲车间的库存',mode:'auto',workshopCode:'qu_making',confirmWorkshop:true
 });
});
