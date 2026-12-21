import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import { computed,nextTick,reactive,ref,watch } from 'vue'

const source=fs.readFileSync(new URL('../src/components/StockRecordManagement.vue',import.meta.url),'utf8')
const script=source.match(/<script setup>([\s\S]*?)<\/script>/)[1].replace(/^import .*$/gm,'')
const inventory={id:'17',materialDesc:'制曲轴承',workshopCode:'qu_making',status:'active',movementType:'in',canDelete:true}
const preview={canDelete:true,movementAction:'archive',inventoryBefore:'11.2500',inventoryAfter:'9.5000',quantity:'1.7500',affectedCount:2,reviewToken:'opaque-review',effects:[
 {kind:'parts',id:'17'},{kind:'inventory',id:'42',workshopCode:'qu_making',locationCode:'B1',inventoryBefore:'11.2500'}
]}
const deferred=()=>{let resolve;const promise=new Promise(done=>resolve=done);return {promise,resolve}}

function subject({kind='stock_movements',check=async()=>preview,commit=async()=>({success:true,msg:'流水已移入回收记录'}),list=async()=>({items:[inventory],total:42,page:1,pageSize:20})}={}){
 const calls=[],emitted=[]
 const listeners=new Map()
 const props=reactive({kind,sessionToken:'first-admin',disabled:false})
 let token='first-admin',admin=true,leave,destroy,mount
 const ctx=vm.createContext({AbortController,computed,nextTick,ref,watch,
  defineProps:()=>props,defineEmits:()=>event=>emitted.push(event),
  getToken:()=>token,isAdmin:()=>admin,
  onBeforeUnmount:fn=>destroy=fn,onMounted:fn=>mount=fn,onBeforeRouteLeave:fn=>leave=fn,
  window:{addEventListener:(name,fn)=>listeners.set(name,fn),removeEventListener:name=>listeners.delete(name)},
  office:{
   get:async(url,config)=>{calls.push({method:'GET',url,config});return {data:await list(config.params)}},
   post:async(url,body,config)=>{
    calls.push({method:'POST',url,body,config})
    return url.endsWith('/batch/delete') ? await commit() : {data:await check(body)}
   },
   delete:async(url,config)=>{calls.push({method:'DELETE',url,config});return await commit()}
  }
 })
 vm.runInContext(script+'\nthis.state={search,load,selectAllFiltered,reviewRecord,reviewBatch,deleteRecord,clearReview,clearSelection,toggleRow,togglePage,removeBlocked,rows,selected,selectedIds,reviewedIds,preview,notice,reason,listError,reviewError,actionLabel,workshopCode,keyword,page};',ctx)
 mount()
 return {state:ctx.state,calls,emitted,props,leave,destroy,switchSession:(newToken,hasRole=true)=>{
  token=newToken
  admin=hasRole
  listeners.get('auth-changed')?.()
 }}
}

test('selects one reviewed record and sends the exact sampled ID, review token and trimmed reason',async()=>{
 for(const kind of ['parts','stock_movements']){
  const app=subject({kind})
  app.state.workshopCode.value='qu_making'
  app.state.keyword.value='  轴承  '
  await app.state.search()
  const scopedRead=app.calls.find(call=>call.config.params?.keyword==='轴承')
  assert.equal(scopedRead.url,`/data-management/stock-records/${kind}`)
  assert.equal(scopedRead.config.params.workshopCode,'qu_making')
  assert.equal(scopedRead.config.params.pageSize,20)
  assert.equal(scopedRead.config.params.includeAssociatedStock,kind==='parts'?1:undefined)
  app.state.reason.value='录入错误'
  await app.state.deleteRecord()
  assert.equal(app.calls.some(call=>call.method==='DELETE'),false)
  await app.state.reviewRecord(inventory)
  assert.equal(app.calls.find(call=>call.method==='POST').url,`/data-management/stock-records/${kind}/17/delete-preview`)
  assert.equal(app.calls.find(call=>call.method==='POST').body.includeAssociatedStock,kind==='parts'?true:undefined)
  assert.equal(app.calls.find(call=>call.method==='POST').body.movementAction,kind==='stock_movements'?'archive':undefined)
  app.state.reason.value='  字 '
  await app.state.deleteRecord()
  assert.equal(app.calls.some(call=>call.method==='DELETE'),false)
  app.state.reason.value='  录入错误  '
  await app.state.deleteRecord()
  const writes=app.calls.filter(call=>call.method==='DELETE')
  assert.equal(writes.length,1)
  assert.equal(writes[0].url,`/data-management/stock-records/${kind}/17`)
  assert.deepEqual(JSON.parse(JSON.stringify(writes[0].config)),{expectedSessionToken:'first-admin',validationRequest:true,data:{reviewToken:'opaque-review',reason:'录入错误'}})
  assert.deepEqual(app.emitted,['submitting','changed','submitting'])
  assert.equal(app.state.selected.value,null)
  app.destroy()
 }
})

test('a master needs a complete inventory effects list even if the API issues a token',async()=>{
 const app=subject({kind:'parts',check:async()=>({...preview,effects:[]})})
 await app.state.search()
 await app.state.reviewRecord(inventory)
 assert.match(app.state.reviewError.value,/关联库存明细/)
 app.state.reason.value='合并登记'
 await app.state.deleteRecord()
 assert.equal(app.calls.filter(call=>call.method==='DELETE').length,0)
 app.destroy()
})

test('a legacy reversal preview cannot authorize movement cleanup',async()=>{
 const app=subject({check:async()=>({...preview,movementAction:undefined})})
 await app.state.search()
 await app.state.reviewRecord(inventory)
 assert.match(app.state.reviewError.value,/流水清理方式未确认/)
 app.state.reason.value='清理历史流水'
 await app.state.deleteRecord()
 assert.equal(app.calls.some(call=>call.method==='DELETE'),false)
 app.destroy()
})
 
test('neither a blocked preview nor a missing token can authorize deletion',async()=>{
 for(const result of [{canDelete:false,reason:'已有在用库存'}, {canDelete:true}]){
  const app=subject({check:async()=>({movementAction:'archive',...result})})
  await app.state.search()
  await app.state.reviewRecord(inventory)
  assert.ok(app.state.reviewError.value || app.state.preview.value.reason)
  app.state.reason.value='确认录入错误'
  await app.state.deleteRecord()
  assert.equal(app.calls.some(call=>call.method==='DELETE'),false)
  app.destroy()
 }
})

test('filter edits, route departure and session changes invalidate late previews',async()=>{
 for(const invalidate of [app=>{app.state.keyword.value='其他物料'},app=>app.leave(),app=>app.switchSession('another-admin'),app=>{app.props.disabled=true},app=>app.destroy()]){
  const response=deferred()
  const app=subject({check:()=>response.promise})
  await app.state.search()
  const pending=app.state.reviewRecord(inventory)
  const signal=app.calls.find(call=>call.method==='POST').config.signal
  invalidate(app)
  assert.equal(signal.aborted,true)
  response.resolve(preview)
  await pending
  assert.equal(app.state.preview.value,null)
  app.state.reason.value='确认录入错误'
  await app.state.deleteRecord()
  assert.equal(app.calls.some(call=>call.method==='DELETE'),false)
  app.destroy()
 }
})

test('a single submitted deletion is protected from duplicate clicks and route departure',async()=>{
 const response=deferred()
 const app=subject({commit:()=>response.promise})
 await app.state.search()
 await app.state.reviewRecord(inventory)
 app.state.reason.value='选错了记录'
 const submitted=app.state.deleteRecord()
 assert.equal(app.leave(),false)
 await app.state.deleteRecord()
 assert.equal(app.calls.filter(call=>call.method==='DELETE').length,1)
 response.resolve({success:true,msg:'已处理'})
 await submitted
 assert.equal(app.state.notice.value,'已处理')
 app.destroy()
})

test('a failed deletion clears its review token and refreshes the current records',async()=>{
 const app=subject({commit:async()=>{throw {response:{data:{msg:'库存状态发生变化，请重新核对'}}}}})
 await app.state.search()
 await app.state.reviewRecord(inventory)
 app.state.reason.value='确认录入错误'
 await app.state.deleteRecord()
 assert.equal(app.state.preview.value,null)
 assert.equal(app.state.listError.value,'库存状态发生变化，请重新核对')
 await app.state.deleteRecord()
 assert.equal(app.calls.filter(call=>call.method==='DELETE').length,1)
 assert.equal(app.calls.at(-1).method,'GET')
 app.destroy()
})

const another={...inventory,id:'26',materialDesc:'酿酒联轴器',workshopCode:'brewing'}
const protectedRow={...inventory,id:'99',materialDesc:'盘点调整',canDelete:false,movementType:'inventory_adjustment'}
const paged=async ({page})=>({items:page===1?[inventory,protectedRow]:[another],total:40,page,pageSize:20})
const selection=app=>Array.from(app.state.selectedIds.value)
const batchWrites=app=>app.calls.filter(call=>call.url.endsWith('/batch/delete'))

test('all 902 filtered movements can be selected and reviewed in one request',async()=>{
 const entries=Array.from({length:902},(_,index)=>({...inventory,id:String(index+1)}))
 const app=subject({list:async({selection,page})=>selection
  ? {items:entries} : {items:entries.slice((page-1)*20,page*20),total:entries.length,page},
 check:async({ids})=>({...preview,items:ids.map(id=>({id,canDelete:true})),affectedCount:ids.length})})
 app.state.workshopCode.value='brewing'
 await app.state.search()
 await app.state.selectAllFiltered()
 assert.equal(app.calls.at(-1).config.params.workshopCode,'brewing')
 assert.equal(selection(app).length,902)
 await app.state.load(2)
 app.state.toggleRow(app.state.rows.value[0],false)
 await app.state.reviewBatch()
 assert.equal(app.state.reviewedIds.value.length,901)
 assert.equal(app.state.reviewedIds.value.includes('21'),false)
 assert.equal(batchWrites(app).length,0)
 app.destroy()
})

test('changing filters invalidates a pending cross-page selection',async()=>{
 const pending=deferred()
 const app=subject({list:async({selection})=>selection?pending.promise:{items:[inventory],total:2,page:1}})
 await app.state.search()
 const request=app.state.selectAllFiltered()
 const signal=app.calls.at(-1).config.signal
 app.state.keyword.value='其他备件'
 pending.resolve({items:[inventory,another]})
 await request
 assert.equal(signal.aborted,true)
 assert.deepEqual(selection(app),[])
 app.destroy()
})

test('current-page selection excludes protected rows and remains picked across pages of the same filter',async()=>{
 const app=subject({list:paged})
 await app.state.search()
 app.state.togglePage()
 assert.deepEqual(selection(app),['17'])
 app.state.toggleRow(protectedRow,true)
 assert.deepEqual(selection(app),['17'])
 await app.state.load(2)
 app.state.togglePage()
 assert.deepEqual(selection(app),['17','26'])
 app.state.togglePage()
 assert.deepEqual(selection(app),['17'])
 await app.state.load(1)
 assert.deepEqual(selection(app),['17'])
 app.state.workshopCode.value='brewing'
 assert.deepEqual(selection(app),[])
 await app.state.search()
 assert.equal(app.calls.at(-1).config.params.workshopCode,'brewing')
 app.state.togglePage()
 app.props.kind='parts'
 assert.deepEqual(selection(app),[])
 app.destroy()
})

test('current-page selection stops at 200 unique rows and can remove part of the selection',async()=>{
 const app=subject({kind:'parts',list:async({page})=>({items:Array.from({length:20},(_,index)=>({...inventory,id:String((page-1)*20+index+1)})),total:240,page,pageSize:20})})
 await app.state.search()
 for(let page=1;page<=10;page++){
  await app.state.load(page)
  app.state.togglePage()
 }
 assert.equal(selection(app).length,200)
 await app.state.load(11)
 app.state.togglePage()
 assert.equal(selection(app).length,200)
 await app.state.load(10)
 app.state.togglePage()
 assert.equal(selection(app).length,180)
 app.destroy()
})

test('a batch with any blocked record cannot run; removing blocked records gets a new review and only deletes the remaining IDs',async()=>{
 const app=subject({list:paged,check:async({ids})=>{
  const items=ids.map(id=>({id,canDelete:id!=='17',reason:id==='17'?'已有在用库存':''}))
  return {canDelete:ids.length===1,items,affectedCount:1,movementAction:'archive',reviewToken:'new-batch-token'}
 }})
 await app.state.search()
 app.state.togglePage()
 await app.state.load(2)
 app.state.togglePage()
 await app.state.reviewBatch()
 assert.deepEqual(Array.from(app.state.reviewedIds.value),['17','26'])
 app.state.reason.value='确认不应录入'
 await app.state.deleteRecord()
 assert.deepEqual(batchWrites(app),[])
 await app.state.removeBlocked()
 assert.deepEqual(selection(app),['26'])
 assert.deepEqual(app.calls.filter(c=>c.url.endsWith('/batch/preview')).map(c=>Array.from(c.body.ids)),[['17','26'],['26']])
 assert.equal(app.state.reason.value,'')
 app.state.reason.value=' 重新核对后确认 '
 await app.state.deleteRecord()
 assert.equal(batchWrites(app).length,1)
 assert.deepEqual(JSON.parse(JSON.stringify(batchWrites(app)[0].body)),{reviewToken:'new-batch-token',reason:'重新核对后确认',ids:['26']})
 assert.equal(batchWrites(app)[0].config.expectedSessionToken,'first-admin')
 assert.deepEqual(selection(app),[])
 app.destroy()
})

test('missing echo IDs and dismissed same-session reviews cannot trigger a batch write',async()=>{
 const partial=subject({list:paged,check:async()=>({canDelete:true,movementAction:'archive',items:[],reviewToken:'unexpected'})})
 await partial.state.search()
 partial.state.togglePage()
 await partial.state.reviewBatch()
 assert.match(partial.state.reviewError.value,/不一致/)
 await partial.state.deleteRecord()
 assert.deepEqual(batchWrites(partial),[])
 partial.destroy()

 for(const cancel of [app=>app.leave(),app=>app.switchSession('another-admin'),app=>{app.state.workshopCode.value='brewing'}]){
  const pending=deferred()
  const app=subject({list:paged,check:()=>pending.promise})
  await app.state.search()
  app.state.togglePage()
  const reviewing=app.state.reviewBatch()
  cancel(app)
  assert.equal(app.calls.find(c=>c.url.endsWith('/batch/preview')).config.signal.aborted,true)
  pending.resolve({canDelete:true,items:[{id:'17',canDelete:true}],reviewToken:'aborted'})
  await reviewing
  assert.equal(app.state.preview.value,null)
  app.state.reason.value='已经切换了记录'
  await app.state.deleteRecord()
  assert.deepEqual(batchWrites(app),[])
  assert.deepEqual(selection(app),[])
  app.destroy()
 }
})
