const test=require('node:test'),assert=require('node:assert/strict');
const {pool}=require('../src/db'),{createRouter}=require('../src/routes/fire-inspection');
function call(router,url,user={id:0,role:'admin'}){
 return new Promise((resolve,reject)=>router.handle({method:'GET',url,originalUrl:url,query:Object.fromEntries(new URL(url,'http://fixture').searchParams),headers:{},user},{set(){return this;},status(){return this;},json:resolve},error=>reject(error||Error('No route'))));
}
test('fire bootstrap applies the same numbered area order and keeps scoped IDs and configured month',async()=>{
 const db={query:async(sql,args)=>{
  if(sql.includes('FROM fire_areas'))return [[{id:7,name:'四部原粮七车间'},{id:2,name:'四部原粮二车间'},{id:1,name:'四部原粮一车间'}]];
  if(sql.includes('FROM fire_cycles'))return [[]];
  if(sql.includes('DISTINCT section_name'))return [[{section_name:'十工段'},{section_name:'二工段'}]];
  if(sql.includes('FROM app_users')||sql.includes('FROM fire_imports'))return [[]];
  throw Error('Unexpected query '+sql);
 }};
 const router=createRouter(db,{currentPeriod:async()=>({id:19,inspectionMonth:'2026-11'}),photoConfig:()=>({enabled:false})});
 const result=await call(router,'/bootstrap',{id:7,role:'raw_grain'});
 assert.deepEqual(result.data.areas.map(r=>r.id),[1,2,7]);assert.deepEqual(result.data.sections,['二工段','十工段']);assert.equal(result.data.selectedCycleId,19);
});
test('inventory filter areas, shelves, layers and categories are sorted before all clients receive them',async t=>{
 const original=pool.query;t.after(()=>pool.query=original);
 pool.query=async sql=>sql.includes('AS partType')?[[{partType:'类型10'},{partType:'类型2'}]]:[[{warehouseAreaName:'二号货区',shelf:10,layer:10},{warehouseAreaName:'一号货区',shelf:1,layer:1},{warehouseAreaName:'二号货区',shelf:2,layer:10},{warehouseAreaName:'二号货区',shelf:2,layer:2},{warehouseAreaName:'二号货区',shelf:null,layer:null}]];
 const result=await call(require('../src/routes/parts'),'/filters?workshopCode=raw_grain');
 assert.deepEqual(result.data.areas,['一号货区','二号货区']);assert.deepEqual(result.data.shelfMap['二号货区'],['2号','10号','未指定']);assert.deepEqual(result.data.layerMap['二号货区']['2号'],['2层','10层']);assert.deepEqual(result.data.partTypes,['类型2','类型10']);
});
