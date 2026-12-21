import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import * as scopes from '../src/utils/inventory-scope.mjs'
import * as presentation from '../src/utils/inventory-presentation.mjs'
import { partDocumentsRoute } from '../src/utils/spare-documents.mjs'
import { collectFilteredParts } from '../src/utils/selection.mjs'
import { parseStockQuantity } from '../src/utils/stock-quantity.mjs'

const script=fs.readFileSync(new URL('../src/views/Inventory.vue',import.meta.url),'utf8').match(/<script setup>([\s\S]*?)<\/script>/)[1].replace(/^import .+$/gm,'')
const tick=()=>new Promise(resolve=>setImmediate(resolve))
const plain=value=>JSON.parse(JSON.stringify(value))
function subject({user={id:7,role:'qu_making',workshopCode:'qu_making'},route={},storage={},view=null,historyState={},desktop=false,
 partsReply=()=>({data:[],total:0}),dashboardReply=()=>({data:{}}),updateReply=()=>({data:{}})}={}){
 const calls=[],warnings=[],values=storage instanceof Map?storage:new Map(Object.entries(storage)),localStorage={getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value)}
 let mount, refresh
 const document={visibilityState:'visible'}
 const context={...scopes,...presentation,partDocumentsRoute,collectFilteredParts,parseStockQuantity,AbortController,document,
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
  updatePart:async(id,fields)=>{calls.push({api:'update',id,fields:{...fields}});return updateReply(id,fields)},
  getMovementReasons:async()=>({data:{in:[],out:[]}}),ElMessage:{warning:message=>warnings.push(message),success(){},info(){}},
  ElMessageBox:{confirm:async()=>{}},
  batchDeleteParts:async(ids,preview)=>{calls.push({api:'delete',ids:[...ids],preview});return {data:{eligibleIds:ids}}},
  batchUpdateStock:async({items})=>{calls.push({api:'stock',ids:items.map(item=>item.inventoryId)})}
 }
 vm.runInNewContext(script+`\nthis.state={query,searchKeywordDraft,load,search,refreshAll,changePageSize,resetFilters,workshopChanged,
  selectedRows,list,dashboard,loading,detailVisible,currentPart,detailLocationFields,desktopDocumentsRoute,detailMaterialFields,visibleColumns,columnOptions,columnVisible,partPriceText,
  openDetail,openEdit,cancelEdit,submitEdit,editForm,editTarget,
  allFilteredSelected,changeSelection,selectAllFiltered,openBatch,openBatchDelete,submitBatch,submitBatchDelete,batchVisible,batchForm,batchRows,deleteVisible};`,context)
 return {...context.state,calls,warnings,mount,refresh,document}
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
 const storage=new Map([
  ['spare-parts-inventory-columns-v2',JSON.stringify(['model'])],
  ['spare-parts-inventory-columns-v3:11:area',JSON.stringify(['spec','location','workshop'])]
 ])
 const first={id:'11',role:'admin'}, second={id:'12',role:'admin'}
 const defaults=['partType','location','reorderPoint','status']
 const firstView=subject({user:first,storage})
 assert.deepEqual(plain(firstView.visibleColumns.value),['location'])
 assert.equal(firstView.columnOptions.value.some(item=>item.value==='spec'),false)
 assert.equal(firstView.columnOptions.value.some(item=>item.value==='workshop'),false)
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
test('unit prices stay accurate across workshop price conventions',()=>{
 const { partPriceText } = subject()
 const displayed = (workshopCode,price) => partPriceText({workshopCode,price}).replace(/^[￥¥]/,'')
 for(const workshopCode of ['raw_grain','qu_making','brewing']){
  assert.equal(displayed(workshopCode,null),'未维护')
  assert.equal(displayed(workshopCode,1234.5678),'1,234.5678')
 }
 assert.equal(displayed('raw_grain',0),'0.00')
 assert.equal(displayed('brewing',0),'0.00')
 assert.equal(displayed('qu_making',0),'未维护')
})
test('an empty workshop selection falls back to the account while keeping the keyword',async()=>{
 const s=subject();s.query.workshopCode='';s.searchKeywordDraft.value='轴承';s.search();await tick()
 assert.equal(s.calls.find(c=>c.api==='parts').query.workshopCode,'qu_making')
 assert.equal(s.calls.find(c=>c.api==='parts').query.searchKeyword,'轴承')
 assert.equal(s.calls.find(c=>c.api==='filters').query.workshopCode,'qu_making')
})
test('resetting filters returns to the account workshop while clearing the keyword and location',async()=>{
 const s=subject();Object.assign(s.query,{workshopCode:'',searchKeyword:'轴承',warehouseAreaName:'二楼',page:4});s.searchKeywordDraft.value='未提交关键词';s.resetFilters();await tick()
 assert.equal(s.query.workshopCode,'qu_making');assert.equal(s.query.searchKeyword,'');assert.equal(s.query.warehouseAreaName,'');assert.equal(s.query.page,1)
 assert.equal(s.searchKeywordDraft.value,'')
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
 assert.equal(s.searchKeywordDraft.value,'轴承')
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
 const s=subject();Object.assign(s.query,{workshopCode:'',warehouseAreaName:'制曲二楼',searchKeyword:'轴承'});s.searchKeywordDraft.value='接触器';s.workshopChanged();await tick()
 const query=s.calls.find(c=>c.api==='parts').query
 assert.equal(query.workshopCode,'qu_making');assert.equal(query.warehouseAreaName,'');assert.equal(query.searchKeyword,'轴承')
 assert.equal(s.searchKeywordDraft.value,'接触器')
})

test('typing an inventory keyword leaves the submitted scope and cross-page selection intact until search',async()=>{
 const originalRows=Array.from({length:60},(_,i)=>({_id:i+1,workshopCode:'qu_making'}))
 const searchedRows=[{_id:61,workshopCode:'qu_making'}]
 const s=subject({route:{searchKeyword:'轴承'},partsReply:({page,pageSize,searchKeyword})=>{
  const rows=searchKeyword==='接触器'?searchedRows:originalRows
  return {data:rows.slice((page-1)*pageSize,page*pageSize),total:rows.length}
 }})
 await s.mount()
 assert.equal(s.searchKeywordDraft.value,'轴承')
 s.changeSelection([s.list.value[0]],true)
 s.searchKeywordDraft.value='接触器'
 s.query.page=2
 await s.load()
 assert.equal(s.list.value[0]._id,21)
 assert.deepEqual(Array.from(s.selectedRows.value,row=>row._id),[1])

 s.query.pageSize=50
 await s.changePageSize()
 await s.refreshAll()
 assert.equal(s.query.page,1)
 assert.equal(s.list.value.length,50)
 assert.equal(s.searchKeywordDraft.value,'接触器')
 assert.deepEqual(Array.from(s.selectedRows.value,row=>row._id),[1])
 assert.ok(s.calls.filter(call=>call.api==='parts'||call.api==='dashboard').every(call=>call.query.searchKeyword==='轴承'))

 await s.search()
 await tick()
 assert.equal(s.query.searchKeyword,'接触器')
 assert.equal(s.calls.findLast(call=>call.api==='parts').query.searchKeyword,'接触器')
 assert.equal(s.calls.findLast(call=>call.api==='dashboard').query.searchKeyword,'接触器')
 assert.deepEqual(Array.from(s.list.value,row=>row._id),[61])
 assert.equal(s.selectedRows.value.length,0)
})

function batchSubject() {
 let rows = [1, 2, 3, 4].map(_id=>({_id,workshopCode:'qu_making',totalStock:5}))
 const s=subject({partsReply:({page,pageSize})=>({data:rows.slice((page-1)*pageSize,page*pageSize),total:rows.length})})
 s.query.pageSize=2
 return {...s,replaceOffPageRow(){rows=[...rows.slice(0,3),{_id:5,workshopCode:'qu_making',totalStock:5}]}}
}

test('a replacement on the newly opened page invalidates a same-size all-filtered selection',async()=>{
 const s=batchSubject()
 await s.load()
 await s.selectAllFiltered()
 assert.equal(s.allFilteredSelected.value,true)
 assert.deepEqual(Array.from(s.selectedRows.value,row=>row._id),[1,2,3,4])

 s.replaceOffPageRow()
 s.query.page=2
 await s.load()
 assert.deepEqual(Array.from(s.list.value,row=>row._id),[3,5])
 assert.equal(s.allFilteredSelected.value,false)
 await s.openBatch()
 assert.equal(s.batchVisible.value,false)
 assert.ok(s.warnings.some(message=>/重新/.test(message)))

 s.changeSelection([s.list.value[0]],true)
 await s.selectAllFiltered()
 await s.openBatch()
 assert.equal(s.batchVisible.value,true)
 assert.deepEqual(Array.from(s.batchRows.value,row=>row._id),[1,2,3,5])
})

test('batch actions reject a stale selection when an unvisited page changed without changing the total',async()=>{
 for(const action of ['openBatch','openBatchDelete']){
  const s=batchSubject()
  await s.load()
  await s.selectAllFiltered()
  s.changeSelection([s.list.value[0]],false)
  s.replaceOffPageRow()
  await s[action]()
  assert.deepEqual(Array.from(s.list.value,row=>row._id),[1,2])
  assert.equal(s.batchVisible.value,false)
  assert.equal(s.deleteVisible.value,false)
  assert.equal(s.calls.some(call=>call.api==='stock'||call.api==='delete'),false)
  assert.ok(s.warnings.some(message=>/重新/.test(message)))
 }
})

test('a replacement after opening the stock dialog blocks the entire batch on submit',async()=>{
 const s=batchSubject()
 await s.load()
 await s.selectAllFiltered()
 await s.openBatch()
 assert.equal(s.batchVisible.value,true)
 s.batchForm.reasonCode='test'
 s.replaceOffPageRow()
 await s.submitBatch()
 assert.equal(s.calls.some(call=>call.api==='stock'),false)
 assert.equal(s.allFilteredSelected.value,false)
 assert.ok(s.warnings.some(message=>/重新/.test(message)))
})

test('a replacement after a delete preview prevents committing that preview',async()=>{
 const s=batchSubject()
 await s.load()
 await s.selectAllFiltered()
 await s.openBatchDelete()
 assert.equal(s.deleteVisible.value,true)
 assert.deepEqual(s.calls.filter(call=>call.api==='delete').map(call=>call.preview),[true])
 s.replaceOffPageRow()
 await s.submitBatchDelete()
 assert.equal(s.deleteVisible.value,false)
 assert.deepEqual(s.calls.filter(call=>call.api==='delete').map(call=>call.preview),[true])
 assert.ok(s.warnings.some(message=>/重新/.test(message)))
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
 s.query.stockStatus='normal'
 assert.equal(s.refresh.canRefresh(),false)
 s.query.stockStatus=oldQuery.stockStatus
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
 s.searchKeywordDraft.value='new filtered query'
 s.search()
 await tick()
 finishBackground({data:[{_id:'obsolete'}],total:50})
 await obsolete
 assert.equal(s.list.value[0]._id,'new filtered query')
 assert.ok(s.calls.filter(call=>call.options?.silentError).at(-1).options.signal.aborted)
})

test('desktop details show complete business fields and reuse the document return route',()=>{
 const s=subject({desktop:true,user:{id:9,role:'admin'}})
 s.currentPart.value={workshopCode:'raw_grain',warehouseAreaName:'五粮货区',locationCode:'011101',shelf:1,layer:1,position:1,location:1,spec:'UCP308',partType:'易损件',remark:'备注内容',brand:'测试品牌',reorderPoint:0,price:0}
 assert.deepEqual(plain(s.detailLocationFields.value),
  [['所属车间','原粮车间',true],['货区','五粮货区',true],['库位编码','011101',true],['货架','1号'],['层数','1层'],['方位','东侧'],['货位',1]])
 const fields=Object.fromEntries(s.detailMaterialFields.value)
 assert.equal(fields['规格型号'],'UCP308')
 assert.equal(fields['品牌'],'测试品牌')
 assert.equal(fields['绑定模型'],'未绑定')
 assert.equal(fields['订购点'],0)
 assert.equal(fields['最高储备'],'未设置')
 assert.equal(fields['不含税单价'].replace(/^[￥¥]/,''),'0.00')
 assert.equal(fields['最近盘点'],'暂无记录')
 assert.equal(fields['用途'],'未填写')
 assert.equal(fields['备注'],'备注内容')
 assert.deepEqual(plain(s.desktopDocumentsRoute.value),{
  path:'/knowledge',query:{library:'parts',search:'UCP308'},state:{inventoryDetailBack:'/inventory?scope=1'}
 })
 s.currentPart.value={workshopCode:'qu_making',spec:'UCP308'}
 assert.deepEqual(plain(s.detailLocationFields.value),[['所属车间','制曲车间',true],['存放位置','未设置',true]])
 assert.equal(s.desktopDocumentsRoute.value,undefined)
})

test('details stay open through edit, cancel, failed save and successful retry',async()=>{
 const part={_id:'123',workshopCode:'raw_grain',warehouseAreaName:'原粮库',materialCode:'A123',materialDesc:'测试电机',totalStock:4,price:0}
 let fail=true
 const s=subject({desktop:true,user:{id:9,role:'admin'},updateReply:(_id,fields)=>{
  if(fail)throw new Error('update interrupted')
  return {data:{...part,...fields}}
 }})
 s.openDetail(part)
 s.openEdit(part)
 s.editForm.brand='试填品牌'
 s.cancelEdit()
 assert.equal(s.detailVisible.value,true)
 assert.equal(s.editTarget.value,null)
 assert.equal(s.currentPart.value.brand,undefined)
 s.openEdit(part)
 s.editForm.brand='验证品牌'
 await s.submitEdit()
 assert.equal(s.editForm.brand,'验证品牌')
 assert.equal(s.editTarget.value,part)
 fail=false
 await s.submitEdit()
 assert.equal(s.detailVisible.value,true)
 assert.equal(s.editTarget.value,null)
 assert.equal(s.currentPart.value.brand,'验证品牌')
 assert.equal(s.currentPart.value.totalStock,4)
 const writes=s.calls.filter(call=>call.api==='update')
 assert.equal(writes.length,2)
 assert.equal(writes[1].id,'123')
 assert.equal(Object.hasOwn(writes[1].fields,'price'),false)
 assert.equal(Object.hasOwn(writes[1].fields,'totalStock'),false)
})

test('manual workshop switches never retain old metrics or rows on partial failure',async()=>{
 let fail=''
 const s=subject({desktop:true,partsReply:q=>{if(fail==='parts')throw Error('offline');return {data:[{_id:q.workshopCode}],total:1}},dashboardReply:()=>{if(fail==='metrics')throw Error('timeout');return {data:{dashboard:{partTypes:98,unitTotals:[]}}}}})
 await s.refreshAll()
 assert.equal(s.dashboard.value.partTypes,98)
 fail='metrics';s.query.workshopCode='raw_grain';await s.refreshAll()
 assert.equal(s.dashboard.value.partTypes,undefined)
 assert.equal(s.list.value[0]._id,'raw_grain')
 fail='parts';s.query.workshopCode='qu_making';await s.refreshAll()
 assert.equal(s.list.value.length,0)
 fail='';await s.refreshAll()
 assert.equal(s.list.value[0]._id,'qu_making')
 assert.equal(s.dashboard.value.partTypes,98)
})
