import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import { computed,ref } from 'vue'
import { fileSize } from '../src/utils/file-display.mjs'
import { groupDataCategories } from '../src/utils/data-category-groups.mjs'
import { actions,fileCleanupKinds,monthCleanupKinds,protectionReason,workCleanupKinds } from '../src/utils/data-cleanup-policy.mjs'

const source=fs.readFileSync(new URL('../src/components/CatalogCleanup.vue',import.meta.url),'utf8')
const script=source.match(/<script setup>([\s\S]*?)<\/script>/)[1].replace(/^import .+$/gm,'')
const dateRows=[
 {id:'2024-06-01',title:'2024-06-01',recordCount:3,eligibleCount:2},
 {id:'2024-06-02',title:'2024-06-02',recordCount:1,eligibleCount:1},
 {id:'2026-12-08',title:'2026-12-08',reason:'近 90 天内的调用记录须保留'}
]
const filePreview={id:'preview-1',itemCount:2,totalBytes:64,groups:[dateRows[0]]}
const delayed=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve}}
const clone=object=>JSON.parse(JSON.stringify(object))

function subject({
 kind='ai_logs',items=[],list=async()=>dateRows,preview=async()=>filePreview,confirm=async()=>{},remove=async()=>{},
 disabled=false
}={}){
 const calls=[]
 let token='admin-a',admin=true,unmount,mount
 const context=vm.createContext({
  AbortController,ref,computed,fileSize,actions,fileCleanupKinds,monthCleanupKinds,protectionReason,workCleanupKinds,
  getToken:()=>token,isAdmin:()=>admin,onMounted:fn=>mount=fn,onBeforeUnmount:fn=>unmount=fn,
  h:(...args)=>args,defineProps:()=>({category:{id:kind,title:'测试',items},sessionToken:'admin-a',disabled}),
  defineEmits:()=> (...args)=>calls.push({emit:args}),
  ElMessageBox:{confirm:async(...args)=>{calls.push({confirm:args});return confirm()}},
  office:{
   get:async(url,config)=>{calls.push({method:'GET',url,config});return {data:await list(config.params)}},
   post:async(url,body)=>{calls.push({method:'POST',url,body:clone(body)});return {data:url.endsWith('/cleanup-preview')||url.endsWith('/preview')?await preview():{itemCount:2,recycledBytes:64}}},
   delete:async(url,config)=>{calls.push({method:'DELETE',url,config:clone(config)});return remove(url,config)}
  }
 })
 vm.runInContext(script+'\nthis.state={perform,visible,busy,error,notice,failures,readRows,search,toggle,togglePage,picked,eligible};',context)
 return {state:context.state,calls,unmount:()=>unmount(),mount:()=>mount(),switchSession:(next='admin-b',role=true)=>{token=next;admin=role}}
}
const writes=app=>app.calls.filter(call=>call.url==='/data-management/cleanup')
async function selectFirstDate(app){
 await app.state.readRows()
 const [first,,protectedRow]=app.state.visible.value
 assert.equal(app.state.eligible(protectedRow),false)
 app.state.toggle(protectedRow,true)
 app.state.toggle(first,true)
 assert.deepEqual(Array.from(app.state.picked.value.keys()),['2024-06-01'])
}

test('confirmed cleanup reviews only selected dates and excludes protected records',async()=>{
 const app=subject()
 await selectFirstDate(app)
 await app.state.perform('ai_logs')
 assert.deepEqual(app.calls.find(c=>c.url.endsWith('cleanup-preview')).body,{kind:'ai_logs',ids:['2024-06-01']})
 assert.deepEqual(writes(app).map(c=>c.body),[{previewId:'preview-1'}])
 assert.match(app.state.notice.value,/已回收 2 个文件/)
})
test('cancel and mismatched previews release the preview without writing',async()=>{
 for(const options of [{confirm:async()=>{throw 'cancel'}},{preview:async()=>({...filePreview,groups:[dateRows[1]]})}]){
  const app=subject(options)
  await selectFirstDate(app)
  await app.state.perform('ai_logs')
  assert.ok(app.calls.some(c=>c.method==='DELETE'&&c.url.endsWith('/cleanup-preview/preview-1')))
  assert.equal(writes(app).length,0)
  assert.equal(app.state.busy.value,false)
 }
})
test('a response after unmount is released without opening a confirmation',async()=>{
 const pending=delayed()
 const app=subject({preview:()=>pending.promise})
 await selectFirstDate(app)
 const reviewing=app.state.perform('ai_logs')
 app.unmount()
 pending.resolve(filePreview)
 await reviewing
 assert.equal(writes(app).length,0)
 assert.ok(app.calls.some(c=>c.method==='DELETE'&&c.url.endsWith('/cleanup-preview/preview-1')))
 assert.equal(app.calls.filter(c=>c.confirm).length,0)
})
test('pending item confirmation is invalidated by leaving or changing the administrator session',async()=>{
 for(const leave of [app=>app.unmount(),app=>app.switchSession(),app=>app.switchSession('admin-a',false)]){
  const confirm=delayed()
  const app=subject({kind:'images',items:[{id:5,title:'测试备件',imageUrl:'/uploads/part-images/5.jpg'}],confirm:()=>confirm.promise})
  const pending=app.state.perform('images',app.state.visible.value)
  leave(app);confirm.resolve()
  await pending
  assert.equal(app.calls.filter(call=>call.method==='DELETE').length,0)
 }
})
test('a protected built-in model cannot be submitted, and selected models keep their expected versions',async()=>{
 const model={id:5,title:'测试模型',revision:2,modelUrl:'/file.glb',imageUrl:null,updatedAt:'2026-12-08',boundCount:0}
 const app=subject({kind:'models',items:[model,{id:6,title:'内置模型',builtIn:1}]})
 app.state.togglePage()
 await app.state.perform('models')
 assert.deepEqual(app.calls.filter(call=>call.method==='DELETE'),[{
  method:'DELETE',url:'/part-models/5',config:{expectedSessionToken:'admin-a',validationRequest:true,
   data:{revision:2,expectedModel:{title:'测试模型',modelUrl:'/file.glb',imageUrl:null,updatedAt:'2026-12-08'}}}
 }])
})
test('a batch reports each failed record and keeps successful deletions distinct',async()=>{
 const app=subject({kind:'robot',items:[{id:'active',title:'第一项',revision:11},{id:'busy',title:'第二项',revision:12}],
  remove:async url=>{if(url.endsWith('busy'))throw {response:{data:{msg:'备份分析中'}}}}
 })
 app.state.togglePage()
 await app.state.perform('robot')
 assert.deepEqual(app.calls.filter(c=>c.method==='DELETE').map(c=>c.url),['/robot-program/library/active','/robot-program/library/busy'])
 assert.match(app.state.notice.value,/1 项/)
 assert.equal(app.state.failures.value[0].reason,'备份分析中')
 assert.equal(app.state.picked.value.size,0)
})
test('grouping places work data together and exposes equipment under fire',()=>{
 const groups=groupDataCategories([{id:'professional_inspection'},{id:'maintenance_records'},{id:'maintenance_standards'},{id:'repair_orders'},{id:'tool_ledger'},{id:'fire_equipment'},{id:'accounts'}])
 assert.deepEqual(groups.find(group=>group.id==='work').items.map(category=>category.id),['professional_inspection','repair_orders','maintenance_records','maintenance_standards'])
 assert.deepEqual(groups.find(group=>group.id==='spare').items.map(category=>category.id),['tool_ledger'])
 assert.deepEqual(groups.find(group=>group.id==='fire').items.map(category=>category.id),['fire_equipment'])
})
test('only the month view can clear fire records and it reviews the selected month before submitting',async()=>{
 const counts={records:8,issues:2,events:3,photos:4,cycles:1}
 const app=subject({kind:'fire_records',list:async()=>[{month:'2026-09',...counts}],preview:async()=>({counts,revision:'month-revision'})})
 await app.state.readRows()
 await app.state.perform('fire_records',app.state.visible.value)
 const confirmation=app.calls.find(call=>call.confirm).confirm
 assert.equal(confirmation[1],'删除 2026年9月')
 assert.match(JSON.stringify(confirmation[0]),/点检 8 条 · 异常 2 条 · 事件 3 条 · 照片 4 张/)
 assert.match(JSON.stringify(confirmation[0]),/次月 8 日起永久清除，无法恢复/)
 assert.deepEqual(app.calls.filter(call=>call.url?.endsWith('/clear')).map(call=>call.body),[{revision:'month-revision'}])
 const photos=subject({kind:'fire_photos',items:[{id:'photos',title:'消防照片'}]})
 assert.equal(photos.state.eligible(photos.state.visible.value[0]),false)
})
test('read-only categories explain their business relationships',()=>{
 for(const item of ['fire_imports','fire_areas','fire_points','fire_admin_events','app_users','app_sessions']){
  const app=subject({kind:item,items:[{id:item,title:'受保护项目',protected:true}]})
  const [row]=app.state.visible.value
  assert.equal(app.state.eligible(row),false)
  assert.notEqual(protectionReason(item,row),'此项目保存关联业务或审计数据，需按原业务规则处理。')
 }
})
