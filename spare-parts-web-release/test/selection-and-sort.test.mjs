import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { collectFilteredParts } from '../src/utils/selection.mjs'
test('select all traverses filtered pages and excludes records without write access',async()=>{
  const rows=Array.from({length:536},(_,i)=>({_id:String(i),workshopCode:i%2?'raw_grain':'qu_making'})),calls=[]
  const selected=await collectFilteredParts(async query=>{calls.push(query);return {total:536,data:rows.slice((query.page-1)*query.pageSize,query.page*query.pageSize)}},{searchKeyword:'轴承',stockStatus:'normal'},row=>row.workshopCode==='raw_grain')
  assert.equal(calls.length,3);assert.equal(selected.length,268);assert.ok(calls.every(q=>q.searchKeyword==='轴承'&&q.stockStatus==='normal'))
})
test('cancelled or incomplete selections are never returned as a complete result',async()=>{
  assert.equal(await collectFilteredParts(async()=>({total:1,data:[{_id:1}]}),{},()=>true,()=>false),null)
  await assert.rejects(collectFilteredParts(async()=>({total:500,data:[{_id:1}]}),{},()=>true),/不完整/)
  await assert.rejects(collectFilteredParts(async()=>({total:1,data:[{_id:1},{_id:2}]}),{},()=>true),/已变化/)
})

const inventory = readFileSync(new URL('../src/views/Inventory.vue', import.meta.url), 'utf8')
const selectionScript = inventory.slice(inventory.indexOf('const selectedRows ='), inventory.indexOf('const deleteVisible ='))
const clearScript = inventory.slice(inventory.indexOf('function clearSelection('), inventory.indexOf('async function openBatchDelete('))

function inventorySelection({ rows, canEditWorkshop = () => true, beforeFetch = async () => {} }) {
  const ref = value => ({ value })
  const context = {
    ref, computed: read => ({ get value() { return read() } }), collectFilteredParts, canEditWorkshop,
    list: ref(rows.slice(0, 2)), total: ref(rows.length), loading: ref(false), loadError: ref(''), deleteChecking: ref(false),
    query: { page: 1, pageSize: 2, workshopCode: 'raw_grain', searchKeyword: '' },
    viewAlive: true, initialViewToken: 'test', getToken: () => 'test',
    getParts: async ({ page, pageSize }) => {
      await beforeFetch()
      return { data: rows.slice((page - 1) * pageSize, page * pageSize), total: rows.length }
    },
    ElMessage: { warning: assert.fail, info() {} }
  }
  vm.runInNewContext(selectionScript + clearScript + `
    appliedSelectionScope.value = selectionScope.value
    this.selection = { selectedIds, pageAllSelected, pageSomeSelected, pageSelectionDisabled,
      allFilteredSelected, hasReadOnlyResults, changeSelection, toggleCurrentPage, selectAllFiltered, clearSelection }
  `, context)
  return { ...context, ...context.selection }
}

test('mixed, checked and unchecked states are based on selectable rows on the current page', () => {
  const rows = [1, 2, 3, 4].map(_id => ({ _id }))
  const s = inventorySelection({ rows })
  assert.equal(inventory.match(/:model-value="pageAllSelected" :indeterminate="pageSomeSelected"/g)?.length, 2)
  s.changeSelection([rows[0]], true)
  assert.equal(s.pageSomeSelected.value, true)
  s.toggleCurrentPage(true)
  assert.equal(s.pageAllSelected.value, true)
  assert.equal(s.allFilteredSelected.value, false)
  s.query.page = 2
  s.list.value = rows.slice(2)
  assert.equal(s.pageAllSelected.value, false)
  assert.equal(s.pageSomeSelected.value, false)
  s.toggleCurrentPage(true)
  assert.equal(s.allFilteredSelected.value, false)
  s.toggleCurrentPage(false)
  assert.deepEqual([...s.selectedIds.value], ['1', '2'])
})

test('mobile and desktop keyword controls submit a draft separately from pagination', () => {
  assert.equal(inventory.match(/v-model="searchKeywordDraft"[^>]*@keyup\.enter="search"/g)?.length, 2)
  assert.match(inventory, /<el-pagination[\s\S]*?@current-change="load"[\s\S]*?@size-change="changePageSize"/)
})

test('all filtered selection excludes read-only rows and blocks changing selections while loading', async () => {
  const rows = [1, 2, 3, 4].map((_id, index) => ({ _id, workshopCode: index % 2 ? 'brewing' : 'raw_grain' }))
  let finishFetch
  const waitForFetch = new Promise(resolve => { finishFetch = resolve })
  const s = inventorySelection({ rows, canEditWorkshop: code => code === 'raw_grain', beforeFetch: () => waitForFetch })
  s.toggleCurrentPage(true)
  assert.equal(s.pageAllSelected.value, true)
  assert.deepEqual([...s.selectedIds.value], ['1'])
  const request = s.selectAllFiltered()
  assert.equal(s.pageSelectionDisabled.value, true)
  s.toggleCurrentPage(false)
  assert.deepEqual([...s.selectedIds.value], ['1'])
  finishFetch()
  await request
  assert.deepEqual([...s.selectedIds.value], ['1', '3'])
  assert.equal(s.allFilteredSelected.value, true)
  assert.equal(s.hasReadOnlyResults.value, true)
  s.toggleCurrentPage(false)
  assert.deepEqual([...s.selectedIds.value], ['3'])
  assert.equal(s.allFilteredSelected.value, false)
  s.toggleCurrentPage(true)
  assert.equal(s.allFilteredSelected.value, true)
  s.query.searchKeyword = '新筛选'
  assert.equal(s.pageSelectionDisabled.value, true)
})
