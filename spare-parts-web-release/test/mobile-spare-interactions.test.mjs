import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import { parseStockQuantity } from '../src/utils/stock-quantity.mjs'
import { validStockCount } from '../src/utils/list-view-state.mjs'
import { inventoryQuantitiesDiffer } from '../src/utils/inventory-count.mjs'
import { assignedInventoryWorkshop } from '../src/utils/inventory-scope.mjs'

const inventory = fs.readFileSync(new URL('../src/views/Inventory.vue', import.meta.url), 'utf8')
const check = fs.readFileSync(new URL('../src/views/InventoryCount.vue', import.meta.url), 'utf8')
const section = (source, from, to) => source.slice(source.indexOf(from), source.indexOf(to, source.indexOf(from)))
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b }); return { promise, resolve, reject } }
function stockSubject(overrides = {}) {
  const messages = [], writes = []
  const context = {
    parseStockQuantity, canEditAny: false, canEditAnyWorkshop: () => true, canEditWorkshop: () => true,
    loading: { value: false }, loadError: { value: '' }, stockPart: { value: null }, stockVisible: { value: false },
    stockForm: {}, stockBaseline: '', stockFromDetail: false, stockSubmitting: { value: false }, stockError: { value: '' },
    movementReasons: { value: { in: [], out: [] } }, movementReasonsLoading: { value: false }, movementReasonsError: { value: '' },
    currentReasonOptions: { value: [{ value: 'other_out' }] },
    ElMessage: { warning: value => messages.push(value), success: value => messages.push(value) },
    ElMessageBox: { confirm: async () => {} }, getMovementReasons: async () => ({ data: { in: [{ value: 'purchase' }], out: [] } }),
    updateStock: async (id, payload) => { writes.push({ id, payload }); return { data: null } },
    load: async () => {}, loadDashboard: async () => {}, ...overrides
  }
  vm.createContext(context)
  vm.runInContext(section(inventory, 'async function loadOperationOptions()', '\nasync function refreshAll()'), context)
  vm.runInContext(section(inventory, 'function openStock(', '\nasync function openBatch()'), context)
  return { ...context, messages, writes }
}

test('App stock permissions load movement reasons independently from hidden desktop maintenance controls', async () => {
  let calls = 0
  const s = stockSubject({ getMovementReasons: async () => { calls++; return { data: { in: [{ value: 'purchase' }], out: [] } } } })
  await s.loadOperationOptions()
  assert.equal(calls, 1)
  assert.equal(s.movementReasons.value.in[0].value, 'purchase')
  assert.equal(s.movementReasonsLoading.value, false)
})

test('a reason dictionary failure can be retried without closing the stock form', async () => {
  let online = false
  const s = stockSubject({ getMovementReasons: async () => { if (!online) throw Error('offline'); return { data: { in: [], out: [{ value: 'other_out' }] } } } })
  s.openStock({ _id: 1, totalStock: 8, unit: '个' })
  await s.loadOperationOptions(); assert.match(s.movementReasonsError.value, /读取失败/)
  assert.equal(s.stockVisible.value, true)
  online = true; await s.loadOperationOptions()
  assert.equal(s.movementReasonsError.value, ''); assert.equal(s.movementReasons.value.out[0].value, 'other_out')
})

test('repeated submit taps during confirmation create one stock write with the confirmed payload', async () => {
  const confirmation = deferred()
  const s = stockSubject({ ElMessageBox: { confirm: () => confirmation.promise } })
  s.openStock({ _id: 'first', totalStock: 8, unit: '个' })
  Object.assign(s.stockForm, { type: 'out', quantity: 2, reasonCode: 'other_out' })
  const pending = s.submitStock(); await s.submitStock()
  assert.equal(s.stockSubmitting.value, true); assert.equal(s.writes.length, 0)
  s.stockForm.quantity = 7
  confirmation.resolve(); await pending
  assert.equal(s.writes.length, 1); assert.equal(s.writes[0].id, 'first'); assert.equal(s.writes[0].payload.quantity, 2)
  assert.equal(s.stockSubmitting.value, false); assert.equal(s.stockVisible.value, false)
})

test('cancelling confirmation unlocks stock editing; write failure retains entered values and a persistent error', async () => {
  const cancelled = stockSubject({ ElMessageBox: { confirm: async () => { throw Error('cancel') } } })
  cancelled.openStock({ _id: 1, totalStock: 4 }); Object.assign(cancelled.stockForm, { quantity: 1, reasonCode: 'purchase' })
  await cancelled.submitStock()
  assert.equal(cancelled.stockSubmitting.value, false); assert.equal(cancelled.stockVisible.value, true); assert.equal(cancelled.writes.length, 0)
  const failed = stockSubject({ updateStock: async () => { throw Error('offline') } })
  failed.openStock({ _id: 1, totalStock: 4 }); Object.assign(failed.stockForm, { quantity: 3, reasonCode: 'purchase', recipient: '维修班' })
  await failed.submitStock()
  assert.equal(failed.stockForm.quantity, 3); assert.equal(failed.stockForm.recipient, '维修班'); assert.equal(failed.stockVisible.value, true)
  assert.equal(failed.stockSubmitting.value, false); assert.match(failed.stockError.value, /核对库存和流水/)
})

test('old pending markers do not freeze stock and cancelling discard preserves the form', async () => {
  const s = stockSubject({ ElMessageBox: { confirm: async () => { throw Error('keep') } } })
  s.openStock({ _id: 1, totalStock: 3, inventoryStatus: '待审批' })
  assert.equal(s.stockVisible.value, true); assert.equal(s.messages.length,0)
  s.openStock({ _id: 2, totalStock: 3 }); s.stockForm.quantity = 2
  await s.closeStock(); assert.equal(s.stockVisible.value, true); assert.equal(s.stockForm.quantity, 2)
})

function countSubject(overrides = {}) {
  const payloads = []
  const context = {
    ref:value=>({value}), shallowRef:value=>({value}), reactive:value=>value, computed:get=>({get value(){return get()}}),
    onBeforeUnmount(){}, onMounted(){}, onBeforeRouteLeave(){}, getUser:()=>({role:'qu_making'}),
    nextTick:async()=>{}, document:{getElementById:()=>null},
    useRoute:()=>({query:{}}), isAppSurface:()=>true, useAppPullRefresh(){}, AbortController,
    navigator:{userAgent:'DigitalWorkbenchAndroid/1.9.10'}, assignedInventoryWorkshop, validStockCount, inventoryQuantitiesDiffer,
    getParts(){}, collectParts:async()=>[], createInventoryOrder:async payload=>{payloads.push(payload);await overrides.request?.()},
    ...overrides
  }
  const source=check.match(/<script setup>([\s\S]*?)<\/script>/)[1].replace(/^import .+$/gm,'')
  vm.runInNewContext(source+'\nthis.subject={draft,save,saving,saveError,rowError,displayParts,setCount,setLedgerField,difference,recognize,photo,parts,form}',context)
  return {...context.subject,payloads}
}

test('failed Qu count submission keeps entered zero and can retry without changing the request number', async () => {
  let offline = true
  const {draft,save,saving,saveError,payloads}=countSubject({request:()=>{if(offline)throw Error('offline')}})
  draft.set('1',{_id:1,totalStock:4,actualStock:0,differenceReason:'现场查无库存'})
  await save()
  assert.equal(draft.get('1').actualStock,0);assert.equal(saving.value,false);assert.match(saveError.value,/核对是否已生成记录/)
  offline=false;await save()
  assert.equal(payloads[0].filterParams.source,'android');assert.equal(payloads[0].inventoryAllList[0].actualStock,0)
  assert.equal(payloads[0].workshopCode,'qu_making')
  assert.equal(payloads[1].inventoryNo,payloads[0].inventoryNo);assert.equal(draft.size,0)
})

test('Qu inventory reports use the editable book count without replacing the live-stock guard', async () => {
  const s=countSubject(), part={_id:1,materialDesc:'传感器',totalStock:4,maxStock:5,reorderPoint:1}
  s.setLedgerField(part,'bookStock','7')
  s.setCount(part,'6')
  assert.equal(s.difference(part),-1)
  await s.save()
  assert.equal(s.rowError.value.field,'differenceReason')
  assert.equal(s.displayParts.value[0]._id,part._id)
  assert.equal(s.payloads.length,0)
  s.setLedgerField(part,'differenceReason',' 柜内实盘  ')
  s.setLedgerField(part,'maxStock','')
  s.setLedgerField(part,'reorderPoint','2.125')
  await s.save()
  const written=s.payloads[0]
  assert.equal(written.filterParams.quLedger,true)
  const row=written.inventoryAllList[0]
  assert.deepEqual([row.snapshotStock,row.sysStockNum,row.bookStock,row.actualStock,row.differenceReason],[4,4,7,6,'柜内实盘'])
  assert.equal(Object.hasOwn(row,'maxStock'),false)
  assert.equal(Object.hasOwn(row,'reorderPoint'),false)
})

test('desktop direct Qu entry uses Qu scope and requires whole count quantities', async () => {
  const s=countSubject({
    isAppSurface:()=>false,getUser:()=>({role:'admin'}),useRoute:()=>({query:{workshopCode:'qu_making'}})
  })
  assert.equal(s.form.workshop,'qu_making')
  const part={_id:1,materialDesc:'按钮',totalStock:1,maxStock:4,reorderPoint:2}
  s.setCount(part,'1.1')
  await s.save()
  assert.equal(s.rowError.value.field,'actualStock')
  assert.match(s.rowError.value.message,/非负整数/)
  assert.equal(s.payloads.length,0)
  s.setCount(part,'1')
  await s.save()
  assert.equal(s.saveError.value,'')
  assert.equal(s.payloads[0].inventoryAllList[0].actualStock,1)
})

test('stocktake honours fixed-workshop accounts regardless of incoming query, and admin without a target cannot save', async () => {
  const fixed=countSubject({getUser:()=>({role:'viewer',staffWorkshopCode:'brewing',staffPosition:'employee'}),useRoute:()=>({query:{workshopCode:'qu_making'}})})
  assert.equal(fixed.form.workshop,'brewing')
  fixed.setCount({_id:5,materialDesc:'传感器',totalStock:4,unit:'个'},'4')
  await fixed.save()
  assert.equal(fixed.payloads[0].workshopCode,'brewing')
  const admin=countSubject({getUser:()=>({role:'admin'})})
  assert.equal(admin.form.workshop,'')
  admin.setCount({_id:5,materialDesc:'传感器',totalStock:4,unit:'个'},'4')
  await admin.save()
  assert.match(admin.saveError.value,/盘点车间/)
  assert.deepEqual(admin.payloads,[])
})

test('a recognized Qu difference waits for a manual reason while an equal count can auto-save', async () => {
  const part={_id:1,materialCode:'502004244',materialDesc:'传感器',unit:'个',totalStock:4,maxStock:5,reorderPoint:1}
  for(const counterQuantity of [3,4]){
    const s=countSubject({
      collectParts:async()=>[part],
      recognizeInventoryCard:async()=>({data:{materialCode:part.materialCode,unit:'个',canAutoCount:true,counterQuantity}})
    })
    s.parts.value=[part]
    s.photo.value={}
    await s.recognize()
    if(counterQuantity===3){
      assert.equal(s.draft.get('1').actualStock,'3')
      assert.equal(s.difference(part),-1)
      assert.equal(s.payloads.length,0)
    }else{
      assert.equal(s.draft.size,0)
      assert.equal(s.payloads.length,1)
      assert.equal(s.payloads[0].inventoryAllList[0].differenceReason,'')
    }
  }
})
