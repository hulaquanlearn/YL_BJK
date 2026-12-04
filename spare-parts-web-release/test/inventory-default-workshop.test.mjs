import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import * as scopes from '../src/utils/inventory-scope.mjs'
import * as presentation from '../src/utils/inventory-presentation.mjs'
import { partDocumentsRoute } from '../src/utils/spare-documents.mjs'

const script=fs.readFileSync(new URL('../src/views/Inventory.vue',import.meta.url),'utf8').match(/<script setup>([\s\S]*?)<\/script>/)[1].replace(/^import .+$/gm,'')
const tick=()=>new Promise(resolve=>setImmediate(resolve))
const plain=value=>JSON.parse(JSON.stringify(value))
function subject({user={id:7,role:'qu_making',workshopCode:'qu_making'},route={},storage={},view=null,historyState={},desktop=false,
 partsReply=()=>({data:[],total:0}),dashboardReply=()=>({data:{}})}={}){
 const calls=[],values=storage instanceof Map?storage:new Map(Object.entries(storage)),localStorage={getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value)}
 let mount, refresh
 const document={visibilityState:'visible'}
 const context={...scopes,...presentation,partDocumentsRoute,AbortController,document,
  getUser:()=>user,getToken:()=> 'inventory-test',isAppSurface:()=>!desktop,isRawEmployee:()=>false,canEditAnyWorkshop:()=>true,canEditWorkshop:()=>true,
  ref:value=>({value}),reactive:value=>value,computed:options=>({
   get value(){return typeof options==='function'?options():options.get()},
   set value(value){options.set(value)}
  }),watch(){},useAppPullRefresh(){},
  useVisiblePageRefresh:(run,options)=>{refresh={run,...options}},onMounted:fn=>{mount=fn},onBeforeUnmount(){},onBeforeRouteLeave(){},nextTick:async()=>{},
  useRoute:()=>({path:'/inventory',fullPath:'/inventory?scope=1',query:route}),useRouter:()=>({push(){},replace(){},options:{history:{state:historyState}}}),createListViewState:()=>({read:()=>view,save(){}}),boundedPage:x=>Number(x)||1,
  emptyPartLocation:()=>({}),stockHealth:()=>({key:'normal'}),window:{innerWidth:390,innerHeight:844,localStorage,scrollY:0,addEventListener(){},removeEventListener(){}},sessionStorage:localStorage,
  getParts:async(query,options)=>{calls.push({api:'parts',query:{...query},options});return partsReply(query,options)},
  getFilters:async query=>{calls.push({api:'filters',query:{...query}});return {data:{}}},
  getDashboard:async(query,options)=>{calls.push({api:'dashboard',query:{...query},options});return dashboardReply(query,options)},
  getMovementReasons:async()=>({data:{in:[],out:[]}}),ElMessage:{warning(){},success(){},info(){}}
 }
 vm.runInNewContext(script+'\nthis.state={query,load,search,resetFilters,workshopChanged,selectedRows,list,dashboard,loading,detailVisible,currentPart,desktopLocationFields,desktopDocumentsRoute,detailMaterialFields,visibleColumns,columnOptions,columnVisible};',context)
 return {...context.state,calls,mount,refresh,document}
}

test('inventory initially queries the signed-in account workshop for parts, filters and totals',async()=>{
 const s=subject();assert.equal(s.query.workshopCode,'qu_making');s.search();await tick()
 assert.equal(s.calls.length,3)
 assert.equal(s.calls.find(c=>c.api==='parts').query.workshopCode,'qu_making')
 assert.equal(s.calls.find(c=>c.api==='filters').query.workshopCode,'qu_making')
 assert.equal(s.calls.find(c=>c.api==='dashboard').query.workshopCode,'qu_making')
})
test('legacy workshop roles and assigned staff workshops establish the account default',()=>{
 assert.equal(subject({user:{id:8,role:'brewing'}}).query.workshopCode,'brewing')
 assert.equal(subject({user:{id:9,role:'viewer',staffWorkshopCode:'raw_grain'}}).query.workshopCode,'raw_grain')
 assert.equal(subject({user:{id:10,role:'admin'}}).query.workshopCode,'raw_grain')
})

test('column defaults and custom selections are scoped to the account and layout',()=>{
 const storage=new Map([['spare-parts-inventory-columns-v2',JSON.stringify(['model'])]])
 const first={id:'11',role:'admin'}, second={id:'12',role:'admin'}
 const defaults=['spec','partType','location','reorderPoint','status']
 const firstView=subject({user:first,storage})
 assert.deepEqual(plain(firstView.visibleColumns.value),defaults)
 firstView.visibleColumns.value=['status','model']
 assert.deepEqual(plain(subject({user:second,storage}).visibleColumns.value),defaults)
 assert.deepEqual(plain(subject({user:first,storage}).visibleColumns.value),['model','status'])

 const textView=subject({user:first,route:{scope:'1',workshopCode:'qu_making'},storage})
 assert.deepEqual(plain(textView.visibleColumns.value),defaults)
 assert.equal(textView.columnVisible('partType'),true)
 assert.equal(textView.columnOptions.value.find(item=>item.value==='location').label,'存放位置')
 textView.visibleColumns.value=[]
 assert.deepEqual(plain(subject({user:first,route:{scope:'1',workshopCode:'qu_making'},storage}).visibleColumns.value),[])
 assert.deepEqual(plain(subject({user:first,storage}).visibleColumns.value),['model','status'])
})
test('an empty workshop selection falls back to the account while keeping the keyword',async()=>{
 const s=subject();s.query.workshopCode='';s.query.searchKeyword='轴承';s.search();await tick()
 assert.equal(s.calls.find(c=>c.api==='parts').query.workshopCode,'qu_making')
 assert.equal(s.calls.find(c=>c.api==='parts').query.searchKeyword,'轴承')
 assert.equal(s.calls.find(c=>c.api==='filters').query.workshopCode,'qu_making')
})
test('resetting filters returns to the account workshop while clearing the keyword and location',async()=>{
 const s=subject();Object.assign(s.query,{workshopCode:'',searchKeyword:'轴承',warehouseAreaName:'二楼',page:4});s.resetFilters();await tick()
 assert.equal(s.query.workshopCode,'qu_making');assert.equal(s.query.searchKeyword,'');assert.equal(s.query.warehouseAreaName,'');assert.equal(s.query.page,1)
 assert.equal(s.calls.find(c=>c.api==='parts').query.workshopCode,'qu_making')
})
test('explicit route scopes and current return context preserve an explicit workshop and reject the former all-workshops view',()=>{
 assert.equal(subject({route:{scope:'1',workshopCode:'brewing'}}).query.workshopCode,'brewing')
 assert.equal(subject({route:{scope:'1',searchKeyword:'轴承'}}).query.workshopCode,'qu_making')
 assert.equal(subject({view:{query:{workshopCode:'',searchKeyword:'轴承',page:2},selectedIds:[],scrollTop:100}}).query.workshopCode,'qu_making')
})
test('returning from part documents restores the selected workshop and other current filters',async()=>{
 const user={id:10,role:'admin'}
 const view={query:{workshopCode:'qu_making',searchKeyword:'轴承',stockStatus:'low',sort:'stockAsc',page:2},selectedIds:[],scrollTop:0}
 assert.equal(subject({user,view}).query.workshopCode,'raw_grain')
 const s=subject({user,route:{workshopCode:'raw_grain'},view,historyState:{inventoryDetailId:'123'}})
 assert.equal(s.query.workshopCode,'qu_making')
 assert.equal(s.query.searchKeyword,'轴承')
 assert.equal(s.query.stockStatus,'low')
 assert.equal(s.query.sort,'stockAsc')
 assert.equal(s.query.page,2)
})
test('a pre-change saved all-workshops default does not override the new account default',()=>{
 assert.equal(subject({storage:{'spare-parts-inventory-filters:7':JSON.stringify({workshopCode:'',searchKeyword:''})}}).query.workshopCode,'qu_making')
})
test('a saved all-workshops preference returns to the account default; partial deep-links retain the account default',()=>{
 assert.equal(subject({storage:{'spare-parts-inventory-filters-v2:7:qu_making':JSON.stringify({workshopCode:'',searchKeyword:'轴承'})}}).query.workshopCode,'qu_making')
 assert.equal(subject({route:{lowStock:'1'}}).query.workshopCode,'qu_making')
 assert.equal(subject({route:{workshopCode:'unrecognized'}}).query.workshopCode,'qu_making')
})
test('changing query workshop clears a warehouse area from the former workshop before searching',async()=>{
 const s=subject();Object.assign(s.query,{workshopCode:'',warehouseAreaName:'制曲二楼',searchKeyword:'轴承'});s.workshopChanged();await tick()
 const query=s.calls.find(c=>c.api==='parts').query
 assert.equal(query.workshopCode,'qu_making');assert.equal(query.warehouseAreaName,'');assert.equal(query.searchKeyword,'轴承')
})

test('background refresh preserves the current page and defers while working or editing filters',async()=>{
 const s=subject({desktop:true,partsReply:(_query,options)=>({data:[{_id: options?.silentError?'new':'old'}],total:50}),
  dashboardReply:(_query,options)=>({data:{dashboard:{partTypes:options?.silentError?7:6}}})})
 Object.assign(s.query,{page:2,searchKeyword:'轴承',stockStatus:'low',sort:'stockDesc'})
 await s.mount()
 assert.equal(s.refresh.enabled,true)
 assert.equal(s.refresh.intervalMs,15000)
 assert.equal(s.refresh.canRefresh(),true)
 const oldQuery=plain(s.query)
 const first=s.refresh.run()
 assert.equal(s.loading.value,false)
 s.selectedRows.value=[{_id:'old'}]
 await first
 assert.equal(s.list.value[0]._id,'old')
 assert.equal(s.dashboard.value.partTypes,6)
 assert.equal(s.refresh.canRefresh(),false)
 s.selectedRows.value=[]
 s.detailVisible.value=true
 assert.equal(s.refresh.canRefresh(),false)
 s.detailVisible.value=false
 s.query.searchKeyword='未提交的筛选'
 assert.equal(s.refresh.canRefresh(),false)
 s.query.searchKeyword=oldQuery.searchKeyword
 await s.refresh.run()
 assert.deepEqual(plain(s.query),oldQuery)
 assert.equal(s.list.value[0]._id,'new')
 assert.equal(s.dashboard.value.partTypes,7)
 const reads=s.calls.filter(call=>call.options?.silentError)
 assert.deepEqual(reads.map(read=>read.api),['parts','dashboard','parts','dashboard'])
 assert.ok(reads.every(read=>read.query.page===2 && read.query.searchKeyword==='轴承'))
 assert.equal(subject().refresh.enabled,false)
})

test('background errors and obsolete responses leave foreground inventory data intact',async()=>{
 let finishBackground
 let failMetrics=true, unavailablePage=false
 const s=subject({desktop:true,
  partsReply:(query,options)=>options?.silentError
   ? (unavailablePage ? {data:query.page===1?[{_id:'remaining'}]:[],total:1} : new Promise(resolve=>{finishBackground=resolve}))
   : {data:[{_id:query.searchKeyword||'initial'}],total:50},
  dashboardReply:(_query,options)=>{
   if (options?.silentError && failMetrics) throw new Error('dashboard unavailable')
   return {data:{dashboard:{partTypes:3}}}
  }})
 Object.assign(s.query,{page:2,searchKeyword:'initial'})
 await s.mount()
 const failed=s.refresh.run()
 finishBackground({data:[{_id:'inconsistent'}],total:50})
 await failed
 assert.equal(s.list.value[0]._id,'initial')
 failMetrics=false
 unavailablePage=true
 await s.refresh.run()
 assert.equal(s.query.page,1)
 assert.equal(s.list.value[0]._id,'remaining')
 assert.deepEqual(s.calls.filter(call=>call.api==='parts'&&call.options?.silentError).slice(-2).map(call=>call.query.page),[2,1])
 assert.equal(s.refresh.canRefresh(),true)
 unavailablePage=false
 const obsolete=s.refresh.run()
 s.query.searchKeyword='new filtered query'
 s.search()
 await tick()
 finishBackground({data:[{_id:'obsolete'}],total:50})
 await obsolete
 assert.equal(s.list.value[0]._id,'new filtered query')
 assert.ok(s.calls.filter(call=>call.options?.silentError).at(-1).options.signal.aborted)
})

test('desktop details fill gaps around full-width fields and reuse the document return route',()=>{
 const s=subject({desktop:true,user:{id:9,role:'admin'}})
 s.currentPart.value={workshopCode:'raw_grain',warehouseAreaName:'五粮货区',locationCode:'011101',shelf:1,layer:1,position:1,spec:'UCP308',partType:'易损件',remark:'备注内容'}
 assert.deepEqual(plain(s.desktopLocationFields.value.map(([label,,wide])=>[label,Boolean(wide)])),
  [['货区',true],['库位编码',true],['货架',false],['层数',false],['方位',true]])
 assert.deepEqual(plain(s.detailMaterialFields.value.map(([label,,wide])=>[label,Boolean(wide)])),
  [['规格型号',true],['备件类型',true],['备注',true],['盘点状态',true]])
 assert.deepEqual(plain(s.desktopDocumentsRoute.value),{
  path:'/knowledge',query:{library:'parts',search:'UCP308'},state:{inventoryDetailBack:'/inventory?scope=1'}
 })
 s.currentPart.value={workshopCode:'qu_making',spec:'UCP308'}
 assert.equal(s.desktopDocumentsRoute.value,undefined)
})
