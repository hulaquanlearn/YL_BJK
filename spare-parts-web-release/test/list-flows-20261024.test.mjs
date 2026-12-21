import { canReadFeature } from '../src/utils/feature-access.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import { collectParts } from '../src/utils/collect-parts.mjs'
import * as inventoryScopes from '../src/utils/inventory-scope.mjs'
import * as inventoryPresentation from '../src/utils/inventory-presentation.mjs'
import * as navigation from '../src/utils/list-view-state.mjs'
import * as inventoryCounting from '../src/utils/inventory-count.mjs'
function subject(view, names, mocks = {}) {
  const saved = [], messages = [], mounted = [], guards = [], scroll = []
  const routeQuery = view === 'InventoryCount' ? { workshopCode: 'raw_grain' } : {}
  const context = {
    isAppSurface:()=>false,useAppPullRefresh(){},navigator:{userAgent:'Mozilla Windows Chrome'},
    console, Promise, Date, Number, JSON, Set, Map, collectParts, ...inventoryScopes, ...inventoryPresentation, ...navigation, ...inventoryCounting,
    ref: value => ({ value }), shallowRef: value => ({ value }), watch(){}, getToken:()=>'test-token', reactive: value => value, computed: get => ({ get value() { return get() } }), nextTick: async () => {},
    onMounted: fn => mounted.push(fn), onBeforeUnmount() {}, onBeforeRouteLeave: fn => guards.push(fn),
    useRoute: () => ({ query: routeQuery }), useRouter: () => ({ push() {}, replace() {} }),
    canReadFeature, getUser: () => ({ id: 1, role: 'admin', displayName: '管理员' }), canEditAnyWorkshop: () => true, userWorkshopCode: () => '',
    window: { matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}}), scrollY: 55, scrollTo: (...args) => scroll.push(args), addEventListener() {}, removeEventListener() {} },
    createListViewState: () => ({ read: () => null, save: value => saved.push(value) }),
    ElMessage: Object.fromEntries(['warning', 'success', 'error', 'info'].map(name => [name, text => messages.push([name, text])])),
    ElMessageBox: { confirm: async () => {}, prompt: async () => ({ value: '' }) },
    getFilters: async () => ({ data: {} }), getParts: async () => ({ data: [], total: 0 }),
    getInventoryOrders: async () => ({ data: [], total: 0 }), getMovementReasons: async () => ({ data: { in: [], out: [] } }),
    ...mocks
  }
  const source = fs.readFileSync(new URL(`../src/views/${view}.vue`, import.meta.url), 'utf8').match(/<script setup>([\s\S]*?)<\/script>/)[1].replace(/^import .+$/gm, '')
  vm.runInNewContext(`${source}\nglobalThis.subject={${names}}`, context)
  return { ...context.subject, saved, messages, mounted, guards, scroll }
}
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b }); return { promise, resolve, reject } }

test('clearing movement dates queries all dates; reason dictionary failure does not prevent the ledger loading', async () => {
  const calls = []
  const s = subject('Movements', 'query,dateRange,search,load,list,loadError,loadReasons,reasonsError', { getStockMovements: async params => { calls.push(params); return { data: [{ id: 1 }], total: 1 } }, getMovementReasons: async () => { throw Error('offline') } })
  s.dateRange.value = null
  await s.search()
  assert.equal(calls[0].dateFrom, undefined); assert.equal(calls[0].dateTo, undefined)
  assert.deepEqual(Array.from(s.dateRange.value), []); assert.equal(s.list.value[0].id, 1)
  await s.loadReasons(); assert.equal(s.reasonsError.value, true)
  assert.equal(s.list.value.length, 1)
  await s.mounted[0](); assert.equal(calls.length, 2)
})
test('movement failures cannot appear as empty success or overwrite a later successful query', async () => {
  const first = deferred(), second = deferred(); let calls = 0
  const s = subject('Movements', 'load,list,total,loadError', { getStockMovements: () => (++calls === 1 ? first : second).promise })
  const old = s.load(), current = s.load(); second.resolve({ data: [{ id: 2 }], total: 1 }); await current
  first.reject(Error('old failed')); await old
  assert.equal(s.list.value[0].id, 2); assert.equal(s.loadError.value, '')
  const failed = subject('Movements', 'load,list,total,loadError', { getStockMovements: async () => { throw Error('offline') } })
  failed.list.value = [{ id: 9 }]; await failed.load(); assert.equal(failed.list.value.length, 0); assert.match(failed.loadError.value, /读取失败/)
})
test('Qu movement scope drops stale warehouse filters and opens the exact stock row', async () => {
  const calls = [], paths = []
  const s = subject('Movements', 'query,load,reset,locateMovement,movementHasLocationLink', {
    useRoute: () => ({ query: { workshopCode: 'qu_making', warehouseAreaName: '旧货区' } }),
    useRouter: () => ({ push: value => paths.push(value) }),
    getStockMovements: async query => { calls.push({ ...query }); return { data: [], total: 0 } }
  })
  await s.load()
  await s.reset()
  assert.deepEqual(calls.map(({workshopCode,warehouseAreaName})=>[workshopCode,warehouseAreaName]), [['qu_making',''],['qu_making','']])
  const rows = [
    {workshopCode:'qu_making',inventoryId:'42',materialCode:'505123456'},
    {workshopCode:'raw_grain',inventoryId:'52',materialCode:'505123456',locationCode:'011101'},
    {workshopCode:'brewing',inventoryId:'63',materialCode:'505123456',locationCode:'021101'}
  ]
  rows.forEach(row => { assert.equal(s.movementHasLocationLink(row),true); s.locateMovement(row) })
  assert.deepEqual(JSON.parse(JSON.stringify(paths)), [
    {path:'/inventory',query:{scope:'1',workshopCode:'qu_making',inventoryId:'42',searchKeyword:'505123456'}},
    {path:'/warehouse-3d',query:{partId:'52',workshopCode:'raw_grain'}},
    {path:'/warehouse-3d',query:{partId:'63',workshopCode:'brewing'}}
  ])
})
test('statistics drill-down ignores the synthetic Qu warehouse and retains a real raw warehouse', async () => {
  const source = fs.readFileSync(new URL('../src/views/Statistics.vue', import.meta.url), 'utf8')
  const method = source.slice(source.indexOf('function showTypeDetails('), source.indexOf('\nasync function loadDetails('))
  const calls = []
  const context = {
    usesTextPartLocation:inventoryPresentation.usesTextPartLocation,
    scope:{warehouseAreaName:'继承货区',searchKeyword:'传感器'},workshopCode:{value:''},
    typeName:type=>type,detailsTitle:{value:''},detailsScope:{value:{}},detailsPage:{value:9},detailsTotal:{value:20},detailRows:{value:[]},detailsVisible:{value:false},
    loadDetails:async()=>calls.push({...context.detailsScope.value})
  }
  vm.runInNewContext(method+'\nthis.open=showTypeDetails',context)
  await context.open({workshopCode:'qu_making',warehouseAreaName:'未指定货区',partType:'易损件'})
  await context.open({workshopCode:'raw_grain',warehouseAreaName:'货架房间',partType:'易损件'})
  assert.deepEqual(calls.map(({workshopCode,warehouseAreaName})=>[workshopCode,warehouseAreaName]),[['qu_making',''],['raw_grain','货架房间']])
  assert.equal(context.detailsPage.value,1)
  assert.match(source,/usesTextPartLocation\(workshop\)\) return textPartLocation\(row\)/)
})
test('statistics quietly refreshes the displayed scope and discards an older response after a filter change', async () => {
  const source = fs.readFileSync(new URL('../src/views/Statistics.vue', import.meta.url), 'utf8')
  const method = source.slice(source.indexOf('async function load('), source.indexOf('\nuseVisiblePageRefresh('))
  const ref = value => ({value})
  const data = {summary:{inventoryRecords:3}, movementTrend:[], scopeBreakdown:[]}
  const requests = [], renders = []
  let respond = async () => ({data:structuredClone(data)})
  const context = {
    data:ref(data), loadToken:0, loading:ref(false), loadError:ref(''), detailsVisible:ref(false),
    scope:{warehouseAreaName:'现有货区'}, days:ref(7), workshopCode:ref('raw_grain'),
    areas:ref(['现有货区']), partTypes:ref([]), usesArea:ref(true),
    getStats:params=>{requests.push(params);return respond()},
    getFilters:async()=>({data:{areas:['现有货区'],partTypes:[]}}),
    nextTick:async()=>{}, updateRoute:()=>{}, loadRisk:async()=>{}, drawTrend:()=>renders.push('trend'),
  }
  vm.runInNewContext(method+'\nthis.update=load',context)
  const summary = data.summary
  const areas = context.areas.value
  await context.update({background:true})
  assert.equal(context.loading.value,false)
  assert.equal(context.data.value.summary,summary)
  assert.equal(context.areas.value,areas)
  assert.deepEqual(renders,[])
  assert.equal(requests.at(-1).workshopCode,'raw_grain')
  assert.equal(requests.at(-1).warehouseAreaName,'现有货区')
  assert.equal(requests.at(-1).days,7)

  let release
  respond = () => new Promise(resolve=>{release=resolve})
  const older = context.update({background:true})
  context.scope.warehouseAreaName = '新货区'
  respond = async () => ({data:{...data,summary:{inventoryRecords:8},movementTrend:[{date:'2026-12-09',in:1}]}})
  await context.update()
  release({data:{...data,summary:{inventoryRecords:20}}})
  await older
  assert.equal(requests.at(-1).warehouseAreaName,'新货区')
  assert.equal(context.data.value.summary.inventoryRecords,8)
  assert.deepEqual(renders,['trend'])
})
test('Qu room preview skips the shelf API while embedded and per-item links use text locations', async () => {
  const source = fs.readFileSync(new URL('../src/views/Warehouse3D.vue', import.meta.url), 'utf8')
  const layout = source.slice(source.indexOf('function openTextInventory('),source.indexOf('\nasync function searchParts('))
  const locate = source.slice(source.indexOf('async function locatePart('),source.indexOf('\nasync function locatePartById('))
  const paths = []
  const context = {
    usesTextPartLocation:inventoryPresentation.usesTextPartLocation,
    inventoryRouteQuery:inventoryScopes.inventoryRouteQuery,
    canSwitchStockWorkshop:inventoryScopes.canReadAllStockWorkshops({ role:'admin' }),
    router:{replace:value=>paths.push(value)},workshopCode:{value:'qu_making'},route:{query:{}},
    embeddedMini:{value:false},loading:{value:true},layoutRequestToken:3,animationFrame:8,
    cancelAnimationFrame:id=>assert.equal(id,8),
    getWarehouseLayout(){assert.fail('Qu must not query the physical shelf layout')}
  }
  vm.runInNewContext(layout+'\n'+locate+'\nthis.open=loadLayout;this.locate=locatePart',context)
  await context.open()
  assert.deepEqual(paths, [])
  assert.equal(context.animationFrame,0)
  assert.equal(context.loading.value,false)
  assert.equal(context.layoutRequestToken,4)

  context.embeddedMini.value=true
  context.route.query.partId='42'
  await context.open()
  context.route.query.partId=['42','43']
  await context.open()
  context.embeddedMini.value=false
  await context.locate({_id:'54',workshopCode:'qu_making'},1)
  assert.deepEqual(JSON.parse(JSON.stringify(paths)), [
    {path:'/inventory',query:{scope:'1',workshopCode:'qu_making',inventoryId:'42'}},
    {path:'/inventory',query:{scope:'1',workshopCode:'qu_making'}},
    {path:'/inventory',query:{scope:'1',workshopCode:'qu_making',inventoryId:'54'}}
  ])
})
test('blank actual inventory counts are blocked before payload creation; explicit zero remains valid', async () => {
  const payloads = []
  const s = subject('InventoryCount', 'draft,save,rowError', {
    document: { getElementById: () => null },
    createInventoryOrder: async payload => payloads.push(payload)
  })
  const part = { _id: 1, materialDesc: '轴承', totalStock: 5, actualStock: null }
  s.draft.set('1',part)
  for (const invalid of [null, undefined, '', ' ', NaN, Infinity, -1]) { part.actualStock = invalid; await s.save() }
  assert.equal(payloads.length, 0)
  assert.equal(s.rowError.value.field, 'actualStock')
  assert.match(s.rowError.value.message, /填 0/)
  part.actualStock = 0; await s.save()
  assert.equal(payloads.length, 1); assert.equal(payloads[0].abnormalList[0].actualStock, 0)
})
test('leaving a dirty count keeps the draft unless discard is confirmed, and ongoing saves block navigation', async () => {
  let allow = false
  const s = subject('InventoryCount','draft,saving',{ ElMessageBox: { confirm: async () => { if (!allow) throw Error('cancel') } } })
  s.draft.set('1',{actualStock:2})
  assert.equal(await s.guards[0](),false); assert.equal(s.draft.size,1)
  allow=true; s.saving.value=true; assert.equal(await s.guards[0](),false)
  s.saving.value=false; assert.equal(await s.guards[0](),true)
})
test('repeated inventory submit clicks cannot create two orders while the first request is pending', async () => {
  const pending = deferred(); let submissions = 0
  const s = subject('InventoryCount','draft,save,saving',{ createInventoryOrder: () => { submissions++; return pending.promise } })
  s.draft.set('1',{_id:1,totalStock:2,actualStock:1})
  const first=s.save(); await s.save()
  assert.equal(submissions,1); assert.equal(s.saving.value,true)
  pending.resolve({success:true}); await first
  assert.equal(s.saving.value,false); assert.equal(s.draft.size,0)
})
test('replenishment restores filters and page but rehydrates selected IDs with current server quantities', async () => {
  const requests = [], selected = []
  const state = { query: { page: 2, pageSize: 50, workshopCode: 'raw_grain', searchKeyword: '轴承' }, selectedIds: ['1', 'removed'], scrollTop: 300 }
  const s = subject('Replenishment', 'query,load,list,selectedRows,tableRef,loadError', {
    createListViewState: () => ({ read: () => state, save() {} }),
    getReplenishment: async params => { requests.push(params); return params.page === 1 ? { data: [{ _id: 1, currentStock: 4, suggestedQuantity: 6 }], total: 1 } : { data: [{ _id: 2, currentStock: 0 }], total: 51 } }
  })
  s.tableRef.value = { clearSelection() {}, toggleRowSelection: row => selected.push(row) }
  await s.load()
  assert.equal(requests[0].page, 2); assert.equal(requests[0].searchKeyword, '轴承'); assert.equal(requests[1].page, 1)
  assert.equal(s.selectedRows.value.length, 1); assert.equal(s.selectedRows.value[0].currentStock, 4); assert.equal(selected[0].suggestedQuantity, 6)
  assert.deepEqual(s.scroll[0], [0, 300]); assert.match(s.messages[0][1], /取消勾选/)
})
test('failed replenishment selection refresh clears stale exports and retains IDs for retry', async () => {
  let succeed = false
  const s = subject('Replenishment', 'load,list,total,selectedRows,loadError', {
    createListViewState: () => ({ read: () => ({ query: {}, selectedIds: ['1'], scrollTop: 0 }), save() {} }),
    getReplenishment: async () => { if (!succeed) throw Error('offline'); return { data: [{ _id: 1, currentStock: 2 }], total: 1 } }
  })
  s.selectedRows.value = [{ _id: 1, currentStock: 10 }]; await s.load()
  assert.equal(s.selectedRows.value.length, 0); assert.equal(s.list.value.length, 0); assert.match(s.loadError.value, /尚未核实/)
  succeed = true; await s.load(); assert.equal(s.selectedRows.value[0].currentStock, 2); assert.equal(s.loadError.value, '')
})
test('a shrinking last page moves back once, and inconsistent empty pages cannot trigger an infinite retry loop', async () => {
  for (const [view, api] of [['Movements', 'getStockMovements'], ['Replenishment', 'getReplenishment'], ['Check', 'getInventoryOrders']]) {
    const requests = []
    const s = subject(view, 'query,load,list,loadError', { [api]: async params => { requests.push(params.page); if (requests.length > 3) throw Error('runaway retry'); return { data: [], total: 21, summary: {} } } })
    s.query.page = 5; s.query.pageSize = 20
    await s.load()
    assert.deepEqual(requests, [5, 2], view); assert.equal(s.query.page, 2, view); assert.match(s.loadError.value, /暂未同步/, view)
  }
})
test('count scope and workshop changes keep drafts when cancelled and clear only on confirmation', async () => {
  let allow=false
  const s=subject('InventoryCount','changeScope,form,draft',{ElMessageBox:{confirm:async()=>{if(!allow)throw Error('cancel')}}})
  s.draft.set('1',{actualStock:.5})
  await s.changeScope('area','一区',{shelves:[]}); assert.equal(s.form.area,''); assert.equal(s.draft.get('1').actualStock,.5)
  allow=true; await s.changeScope('workshop','brewing',{area:'',shelves:[]})
  assert.equal(s.form.workshop,'brewing'); assert.equal(s.draft.size,0)
})
test('switching count workshops invalidates old candidate requests before new scope choices have loaded', async () => {
  const old=deferred(),scope=deferred(); let calls=0
  const s=subject('InventoryCount','loadParts,changeScope,parts,form',{getFilters:()=>scope.promise,getParts:()=>++calls===1?old.promise:Promise.resolve({data:[],total:0})})
  const oldLoad=s.loadParts();const switching=s.changeScope('workshop','brewing',{area:'',shelves:[]})
  old.resolve({data:[{_id:'old'}],total:1});await oldLoad
  assert.equal(s.form.workshop,'brewing');assert.equal(s.parts.value.length,0)
  scope.resolve({data:{}});await switching
  assert.equal(s.parts.value.length,0)
})
test('leaving the count page discards late lookup responses', async () => {
  const lookup=deferred();let dispose
  const s=subject('InventoryCount','loadParts,parts',{onBeforeUnmount:fn=>{dispose=fn},getParts:()=>lookup.promise})
  const pending=s.loadParts(); dispose(); lookup.resolve({data:[{_id:'late'}],total:1}); await pending
  assert.equal(s.parts.value.length,0)
})
test('replenishment checkboxes stay unavailable while fresh quantities are loading or have failed', async () => {
  const pending = deferred()
  const s = subject('Replenishment', 'load,canSelectRow,selectionChanged,selectedRows', { getReplenishment: () => pending.promise })
  assert.equal(s.canSelectRow(), true)
  const loading = s.load(); assert.equal(s.canSelectRow(), false)
  s.selectionChanged([{ _id: 'old', currentStock: 30 }]); assert.equal(s.selectedRows.value.length, 0)
  pending.reject(Error('offline')); await loading; assert.equal(s.canSelectRow(), false)
})
