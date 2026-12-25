import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
const source = fs.readFileSync(new URL('../src/views/Inventory.vue', import.meta.url), 'utf8')
const handler = source.slice(source.indexOf('async function exportCurrent()'), source.indexOf('async function downloadImportTemplate()'))
function subject(overrides = {}) {
  const calls = [], saved = [], messages = []
  const context = { exporting:{value:false}, loading:{value:false}, loadError:{value:''}, total:{value:65}, canExportAny:true,
    viewAlive:true, initialViewToken:'session', getToken:()=> 'session',
    query:{page:3,pageSize:20,workshopCode:'qu_making',searchKeyword:'轴承',stockStatus:'low',sort:'stockAsc'},
    exportParts:async filters=>{calls.push(filters);return 'workbook'}, downloadRecordWorkbook:(...args)=>saved.push(args),
    ElMessage:{success:msg=>messages.push(msg)}, ...overrides }
  vm.createContext(context);vm.runInContext(handler,context)
  return {context,calls,saved,messages}
}
test('export button is shared with App while import and create remain desktop-only',()=>{
  const toolbar=source.slice(source.indexOf('<div class="table-actions">'),source.indexOf('<div v-if="selectedRows.length"'))
  assert.match(toolbar,/<\/template>\s*<el-button v-if="\$showControl\(canExportAny\)"[^>]+aria-label="导出备件" @click="exportCurrent">/)
  assert.match(toolbar,/nativeAndroid\?'导出':'导出备件'/)
  assert.match(toolbar,/:disabled="!canExportAny \|\| !total \|\| loading \|\| !!loadError \|\| exporting"/)
  assert.match(source,/import \{ downloadRecordWorkbook \} from/)
  assert.match(source,/const canExportAny = canEditAnyWorkshop\(\)/)
  assert.match(source,/const canEditAny = !nativeAndroid && canEditAnyWorkshop\(\)/)
})
test('exports all submitted filters, not page or an unsubmitted keyword draft',async()=>{
  const s=subject();await s.context.exportCurrent()
  assert.deepEqual(JSON.parse(JSON.stringify(s.calls)),[{workshopCode:'qu_making',searchKeyword:'轴承',stockStatus:'low',sort:'stockAsc'}])
  assert.equal(s.saved[0][0],'workbook');assert.match(s.saved[0][1],/^备件台账-\d{4}-\d{2}-\d{2}\.xlsx$/)
  assert.equal(s.context.exporting.value,false)
})
test('blocks duplicate taps, unavailable results, read-only users and stale sessions',async()=>{
  for(const overrides of [{exporting:{value:true}},{loading:{value:true}},{loadError:{value:'offline'}},{total:{value:0}},{canExportAny:false},{viewAlive:false},{getToken:()=> 'changed'}]){
    const s=subject(overrides);await s.context.exportCurrent();assert.equal(s.calls.length,0);assert.equal(s.saved.length,0)
  }
})
test('a request is single-flight and does not save after leaving or changing accounts',async()=>{
  for(const change of [s=>s.context.viewAlive=false,s=>s.context.getToken=()=> 'changed']){
    let resolve;const s=subject({exportParts:()=>new Promise(r=>{resolve=r})})
    const pending=s.context.exportCurrent();await s.context.exportCurrent()
    change(s);resolve('workbook');await pending
    assert.equal(s.saved.length,0);assert.equal(s.context.exporting.value,false)
  }
})
test('failure unlocks export without changing filters and permits retry',async()=>{
  const s=subject({exportParts:async()=>{throw Error('offline')}})
  await s.context.exportCurrent();assert.equal(s.context.exporting.value,false);assert.equal(s.saved.length,0)
  s.context.exportParts=async()=> 'retry';await s.context.exportCurrent();assert.equal(s.saved[0][0],'retry')
})
