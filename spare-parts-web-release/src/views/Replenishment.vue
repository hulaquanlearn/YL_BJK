<template>
  <div class="replenishment-page">

    <section class="phone-inventory-filters" aria-label="补货筛选">
      <div class="phone-inventory-search"><el-input v-model="query.searchKeyword" clearable :placeholder="usesArea ? '编码、名称、规格或库位' : '编码、名称或存放位置'" aria-label="搜索补货备件" @keyup.enter="search" @clear="search"/><el-button type="primary" :loading="loading" @click="search">查询</el-button></div>
      <details>
        <summary><el-icon><Filter /></el-icon><span class="inventory-scope-label">查询范围：{{ query.workshopCode ? workshopName(query.workshopCode) : '全部车间' }}</span><small>{{ activeGroupLabel || '筛选补货' }}</small><el-icon><ArrowDown /></el-icon></summary>
        <div class="phone-inventory-filter-grid">
          <el-select v-if="canSwitchStockWorkshop" v-model="query.workshopCode" clearable placeholder="全部车间" aria-label="补货所属车间" @change="workshopChanged"><el-option label="全部车间" value=""/><el-option v-for="item in workshops" :key="item.code" :label="item.name" :value="item.code"/></el-select>
          <el-select v-if="usesArea" v-model="query.warehouseAreaName" clearable filterable placeholder="全部货区" aria-label="补货货区" @change="search"><el-option v-for="area in areas" :key="area" :label="area" :value="area"/></el-select>
          <el-select v-model="query.group" class="replenish-status-select" :empty-values="[null, undefined]" aria-label="补货状态" @change="search">
            <el-option v-for="item in groups" :key="item.key" :label="groupLabel(item)" :value="item.key" />
          </el-select>
          <el-button v-if="(canSwitchStockWorkshop && query.workshopCode) || query.searchKeyword || query.warehouseAreaName || query.group" @click="reset">重置筛选</el-button>
        </div>
      </details>
      <p v-if="query.partType||query.stockStatus||query.lowStock" class="inherited-scope">沿用库存筛选<el-button text size="small" @click="clearInheritedScope">清除范围</el-button></p>
    </section>
    <section class="panel replenish-controls inventory-desktop-filter">
      <div class="replenish-filter" :class="{ 'has-area': usesArea }">
        <div class="filter-field"><label>所属车间</label><el-select v-model="query.workshopCode" v-if="canSwitchStockWorkshop" clearable placeholder="全部车间" style="width:100%" @change="workshopChanged"><el-option label="全部车间" value="" /><el-option v-for="item in workshops" :key="item.code" :label="item.name" :value="item.code" /></el-select><strong v-else>{{ workshopName(query.workshopCode) }}</strong></div>
        <div class="filter-field replenish-search"><label>关键词</label><el-input v-model="query.searchKeyword" clearable :placeholder="usesArea ? '物料编码、名称、规格或库位' : '物料编码、名称或存放位置'" @keyup.enter="search" @clear="search"><template #prefix><el-icon><Search /></el-icon></template></el-input></div>
        <div v-if="usesArea" class="filter-field"><label>货区</label><el-select v-if="usesArea" v-model="query.warehouseAreaName" clearable filterable placeholder="全部货区" style="width:100%" @change="search"><el-option v-for="area in areas" :key="area" :label="area" :value="area" /></el-select></div>
        <div class="filter-field">
          <label>补货状态</label>
          <el-select v-model="query.group" class="replenish-status-select" :empty-values="[null, undefined]" aria-label="补货状态" @change="search">
            <el-option v-for="item in groups" :key="item.key" :label="groupLabel(item)" :value="item.key" />
          </el-select>
        </div>
        <div class="filter-actions"><el-button v-if="query.workshopCode || query.searchKeyword || query.warehouseAreaName || query.partType || query.stockStatus || query.lowStock || query.group" text @click="reset">重置</el-button><el-button :loading="loading" @click="search">查询</el-button></div>
      </div>
      <p v-if="query.partType||query.stockStatus||query.lowStock" class="inherited-scope">沿用库存范围：{{[query.partType,query.stockStatus,query.lowStock?'低库存':''].filter(Boolean).join(' · ')}}<el-button text size="small" @click="clearInheritedScope">清除范围</el-button></p>
    </section>
    <el-alert v-if="loadError" :title="loadError" type="error" :closable="false" show-icon><el-button size="small" @click="load">重试</el-button></el-alert>
    <el-alert v-if="filterError" title="货区读取失败，可重试或使用其他条件查询" type="warning" :closable="false"><el-button size="small" @click="loadFilters">重试货区</el-button></el-alert>

    <section class="panel replenish-table">
      <div class="table-toolbar replenish-record-heading">
        <div><strong>待补货备件</strong><span class="result-count">共 {{ formatNumber(total) }} 条</span></div>
        <div v-if="!nativeAndroid" class="selection-actions">
          <el-button v-if="selectedRows.length" :disabled="loading || exporting || !!loadError" @click="exportList()">导出所选 {{ selectedRows.length }} 条</el-button>
          <el-button :loading="exporting" :disabled="loading || !!loadError || !total" @click="exportList(true)"><el-icon><Download /></el-icon>导出当前筛选</el-button>
        </div>
      </div>
      <div v-if="!loadError && total" class="selection-summary">
        <div class="selection-details">
          <span v-if="Number(summary.amountCount) > 0" class="estimated-total">预计补货 <strong>¥ {{ formatMoney(summary.estimatedAmount) }}</strong></span>
          <span>金额覆盖 {{ formatNumber(summary.amountCount) }}/{{ formatNumber(total) }} 条</span>
          <span v-if="selectedRows.length">已选 {{ selectedRows.length }} 条 · {{ selectedUnitSummary }}</span>
        </div>
      </div>

      <div class="phone-records replenish-records" v-loading="loading" aria-label="补货备件列表">
        <el-checkbox v-if="!nativeAndroid" :disabled="loading||!!loadError||!list.length" :model-value="list.length>0&&list.every(row=>selectedRows.some(item=>item._id===row._id))" :indeterminate="list.some(row=>selectedRows.some(item=>item._id===row._id))&&!list.every(row=>selectedRows.some(item=>item._id===row._id))" @change="value=>list.forEach(row=>tableRef?.toggleRowSelection(row,value))">选择当前页</el-checkbox>
        <article v-for="row in list" :key="row._id" class="phone-record phone-replenish-record">
          <header><el-checkbox v-if="!nativeAndroid" :disabled="!canSelectRow(row)" :aria-label="`选择${row.materialDesc}`" :model-value="selectedRows.some(item=>item._id===row._id)" @change="value=>tableRef?.toggleRowSelection(row,value)"/><strong>{{ row.materialDesc || '未命名备件' }}</strong><el-tag size="small" :type="riskTag(row.riskLevel)">{{riskLabel(row.riskLevel)}}</el-tag></header>
          <p>{{ row.materialCode }}</p><p v-if="row.spec && row.spec!==row.materialDesc">规格：{{ row.spec }}</p>
          <p class="replenish-location">{{ [workshopName(row.workshopCode), locationText(row)].filter(Boolean).join(' · ') }}</p>
          <dl class="replenish-quantities"><div><dt>当前库存</dt><dd class="stock-risk">{{ formatNumber(row.currentStock) }} <small>{{ row.unit || '' }}</small></dd></div><div><dt>建议补货</dt><dd>{{ row.suggestedQuantity == null ? '待配置' : formatNumber(row.suggestedQuantity) }} <small v-if="row.suggestedQuantity!=null">{{row.unit || ''}}</small></dd></div></dl>
          <div class="replenish-basis"><span>订购点 {{row.reorderPoint ?? '未配置'}} · 最高储备 {{row.maxStock ?? '未配置'}}</span><span v-if="showEstimatedAmount(row)">预计金额 ¥ {{formatMoney(row.estimatedAmount)}}</span><el-button v-else-if="canFillPrice(row)" link type="primary" @click="openPrice(row)">补单价</el-button><span v-else>{{ estimatedAmountStatus(row) }}</span></div>
          <footer><el-button link type="primary" @click="openInventory(row)">库存详情</el-button><el-button v-if="!usesTextPartLocation(row.workshopCode)" link type="primary" @click="locate(row)"><el-icon><Location /></el-icon>3D定位</el-button></footer>
        </article><el-empty v-if="!loading&&!loadError&&!list.length" description="当前没有低库存备件" />
      </div>
      <el-table v-if="!nativeAndroid" class="phone-replaced-table web-data-table" ref="tableRef" :data="list" v-loading="loading" row-key="_id" :empty-text="loadError ? '补货清单读取失败，请重试' : '当前没有低库存备件'" @selection-change="selectionChanged">
        <el-table-column v-if="!nativeAndroid" type="selection" reserve-selection :selectable="canSelectRow" width="44" />
        <el-table-column label="风险" align="center" width="80"><template #default="{ row }"><el-tag :type="riskTag(row.riskLevel)" effect="dark" round>{{ riskLabel(row.riskLevel) }}</el-tag></template></el-table-column>
        <el-table-column label="物料" min-width="224"><template #default="{ row }"><div class="material-cell"><strong>{{ row.materialDesc || '未命名备件' }}</strong><span>{{ [row.materialCode, row.spec].filter(Boolean).join(' · ') }}</span></div></template></el-table-column>
        <el-table-column :label="usesArea ? '库位 / 详情' : '库存详情'" min-width="125">
          <template #default="{ row }">
            <button class="location-link" type="button" @click="locate(row)">
              <el-icon v-if="!usesTextPartLocation(row.workshopCode)" aria-hidden="true"><Location /></el-icon>
              <span>{{ usesTextPartLocation(row.workshopCode) ? '库存详情' : row.locationCode || '3D定位' }}</span>
            </button>
            <small v-if="locationText(row)" class="area-copy">{{ locationText(row) }}</small>
          </template>
        </el-table-column>
        <el-table-column label="当前库存" align="right" width="105"><template #default="{ row }"><strong class="stock-risk">{{ row.currentStock }} {{ row.unit || '' }}</strong></template></el-table-column>
        <el-table-column label="订购点 / 最高储备" align="right" width="138"><template #default="{ row }"><span>{{ row.reorderPoint ?? '-' }} / {{ row.maxStock ?? '待配置' }}</span></template></el-table-column>
        <el-table-column label="建议补货" align="right" width="101"><template #default="{ row }"><strong v-if="row.suggestedQuantity !== null" class="suggested-quantity">{{ row.suggestedQuantity }} {{ row.unit || '' }}</strong><el-tag v-else type="info" effect="plain">待配置</el-tag></template></el-table-column>
        <el-table-column label="预计金额" align="right" width="118"><template #default="{ row }">
          <span v-if="showEstimatedAmount(row)">¥ {{ formatMoney(row.estimatedAmount) }}</span>
          <el-button v-else-if="canFillPrice(row)" link type="primary" @click="openPrice(row)">补单价</el-button>
          <span v-else>{{ estimatedAmountStatus(row) }}</span>
        </template></el-table-column>
      </el-table>
      <div class="pagination-bar" :class="{'is-single-page':total<=query.pageSize}"><el-pagination v-model:current-page="query.page" v-model:page-size="query.pageSize" :total="total" :page-sizes="[20,50,100,200]" layout="sizes, prev, pager, next" @current-change="load" @size-change="search" /></div>
    </section>
    <el-dialog v-model="priceVisible" title="补单价" width="min(420px,94vw)" :close-on-click-modal="!savingPrice" :close-on-press-escape="!savingPrice" :show-close="!savingPrice">
      <p v-if="priceRow">{{ priceRow.materialDesc }} · {{ priceRow.materialCode }}</p>
      <el-form label-position="top" @submit.prevent="savePrice">
        <el-form-item label="不含税单价（元）"><el-input-number v-model="price" :min="0" :precision="4" :disabled="savingPrice" /></el-form-item>
      </el-form>
      <template #footer><el-button :disabled="savingPrice" @click="priceVisible = false">取消</el-button><el-button v-write type="primary" :disabled="price == null" :loading="savingPrice" @click="savePrice">保存</el-button></template>
    </el-dialog>
  </div>
</template>

<script setup>
import {isAppSurface} from '../app/surface.mjs'
import {useAppPullRefresh} from '../app/pull-refresh.mjs'
const nativeAndroid=isAppSurface()

import { computed, onMounted, onBeforeUnmount, nextTick, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { getFilters, getReplenishment, updatePartConfig } from '../api'
import { canReadAllStockWorkshops, defaultInventoryWorkshop, inventoryRouteQuery, inventoryScope, stockReadScope } from '../utils/inventory-scope.mjs'
import { canEditWorkshop, getToken, getUser } from '../auth'
import { showPartPrice, textPartLocation, usesTextPartLocation } from '../utils/inventory-presentation.mjs'
import { collectParts } from '../utils/collect-parts.mjs'
import { boundedPage, createListViewState, selectedRowsFromIds } from '../utils/list-view-state.mjs'

const router = useRouter()
const route = useRoute()
const loading = ref(false)
const loadError = ref(''), filterError = ref(false)
const list = ref([])
const total = ref(0)
const areas = ref([])
const selectedRows = ref([])
const tableRef = ref(null)
const exporting = ref(false)
const priceVisible = ref(false), priceRow = ref(null), price = ref(null), savingPrice = ref(false)
const groups = [
  { key: '', label: '全部', metric: 'total' },
  { key: 'zero', label: '零库存', metric: 'zeroStock' },
  { key: 'priced', label: '可估价', metric: 'pricedCount' },
  { key: 'missing_price', label: '待补价', metric: 'missingPrice' },
  { key: 'missing_target', label: '缺最高储备', metric: 'missingTarget' }
]
const summary = ref({})
const workshops = [{ code: 'raw_grain', name: '原粮车间' }, { code: 'qu_making', name: '制曲车间' }, { code: 'brewing', name: '酿酒车间' }]
const stockUser = getUser()
const canSwitchStockWorkshop = canReadAllStockWorkshops(stockUser)
const defaultWorkshop = defaultInventoryWorkshop(stockUser)
const initialScope = stockReadScope(stockUser, { ...inventoryScope(route.query), workshopCode: route.query.scope || 'workshopCode' in route.query ? inventoryScope(route.query).workshopCode : defaultWorkshop })
const query = reactive({ page: 1, pageSize: nativeAndroid?20:100, ...initialScope, group: groups.some(item => item.key === route.query.group) ? route.query.group : '' })
const usesArea = computed(() => !usesTextPartLocation(query.workshopCode))
const activeGroupLabel = computed(() => query.group ? groups.find(item => item.key === query.group)?.label : '')
const viewState = createListViewState({ view: 'replenishment', user: getUser(), scope: { ...route.query }, queryKeys: Object.keys(query) })
const restoredState = route.query.fromPortal==='1' ? null : viewState.read()
if (restoredState) Object.assign(query, stockReadScope(stockUser, restoredState.query), { page: boundedPage(restoredState.query.page), pageSize: [20, 50, 100, 200].includes(Number(restoredState.query.pageSize)) ? Number(restoredState.query.pageSize) : nativeAndroid ? 20 : 100 })
let selectedIds = restoredState?.selectedIds || []
let restoreScroll = restoredState?.scrollTop ?? null
let restoringSelection = false
let requestToken=0,filterToken=0
const selectedUnitSummary = computed(() => {
  const totals = new Map()
  selectedRows.value.forEach(row => {
    if (row.suggestedQuantity === null || row.suggestedQuantity <= 0) return
    const unit = row.unit || '未标单位'
    totals.set(unit, (totals.get(unit) || 0) + Number(row.suggestedQuantity))
  })
  const text = [...totals].map(([unit, value]) => `${value}${unit}`).join('、')
  return text || '暂无可计算数量'
})

function formatNumber(value) { return Number(value || 0).toLocaleString('zh-CN',{maximumFractionDigits:4}) }
function formatMoney(value) { return Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }
function groupLabel({ label, metric }) {
  const count = summary.value[metric]
  return loadError.value || count == null ? label : `${label}（${formatNumber(count)}）`
}
function riskLabel(level) { return level === 'critical' ? '断货' : level === 'high' ? '紧急' : '预警' }
function riskTag(level) { return level === 'critical' ? 'danger' : level === 'high' ? 'warning' : 'info' }
function workshopName(code) { return workshops.find(item=>item.code===code)?.name || '未分车间' }
function openInventory(row) { router.push({path:'/inventory',query:inventoryRouteQuery({workshopCode:row.workshopCode},{inventoryId:row._id,searchKeyword:row.materialCode})}) }
function locationText(row) {
  if (usesTextPartLocation(row.workshopCode)) return textPartLocation(row)
  return [row.warehouseAreaName, row.locationCode || row.locationNote].filter(Boolean).join(' · ')
}
function showEstimatedAmount(row) { return row.estimatedAmount != null && showPartPrice(row) }
function estimatedAmountStatus(row) {
  if (!showPartPrice(row)) return '缺单价'
  return row.maxStock == null ? '缺最高储备' : '—'
}
function canFillPrice(row) { return row.price == null && canEditWorkshop(row.workshopCode) }
function openPrice(row) {
  if (!canFillPrice(row)) return
  priceRow.value = row
  price.value = null
  priceVisible.value = true
}
async function savePrice() {
  if (savingPrice.value || price.value == null || !priceRow.value || !canFillPrice(priceRow.value)) return
  const token = getToken()
  savingPrice.value = true
  try {
    await updatePartConfig(priceRow.value._id, { partial: true, onlyMissingPrice: true, price: price.value })
    if (getToken() !== token) return
    priceVisible.value = false
    ElMessage.success('单价已保存')
    await load()
  } catch (error) {
    if (getToken() === token && error.response?.status === 409) {
      priceVisible.value = false
      await load()
    }
  } finally { savingPrice.value = false }
}
function locate(row) { if (usesTextPartLocation(row.workshopCode)) return openInventory(row); router.push({ path: '/warehouse-3d', query: inventoryRouteQuery({workshopCode:row.workshopCode}, { partId: row._id }) }) }

async function load() {
  const token=++requestToken
  loading.value = true
  try {
    const params = { ...query, warehouseAreaName:usesArea.value ? query.warehouseAreaName : '' }
    const wantedIds = [...selectedIds]
    const result = await getReplenishment(params)
    if(token!==requestToken)return
    // Rehydrate selected IDs from current server rows, including selections on other pages.
    // Saved stock, suggested quantities and export amounts are never reused.
    let freshSelection = []
    if (wantedIds.length) {
      const visibleIds = new Set((result.data || []).map(row => String(row._id)))
      const rows = wantedIds.every(id => visibleIds.has(id)) ? result.data || [] : await collectParts(getReplenishment, params, () => token === requestToken)
      if (token !== requestToken || !rows) return
      freshSelection = selectedRowsFromIds(wantedIds, rows)
    }
    restoringSelection = true
    tableRef.value?.clearSelection()
    list.value = result.data || []
    total.value = Number(result.total) || 0
    summary.value = result.summary || summary.value
    selectedRows.value = freshSelection
    selectedIds = freshSelection.map(row => String(row._id))
    loadError.value = ''
    await nextTick()
    if (token !== requestToken) return
    freshSelection.forEach(row => tableRef.value?.toggleRowSelection(row, true))
    restoringSelection = false
    if (wantedIds.length > selectedIds.length) ElMessage.info('部分已选备件已不在当前补货范围，已按最新数据取消勾选。')
    const lastPage = Math.max(1, Math.ceil(total.value / query.pageSize))
    if (query.page > lastPage) { query.page = lastPage; return load() }
    if (!list.value.length && total.value > 0) loadError.value = '补货数量与明细暂未同步，请重试后核对清单。'
    if (restoreScroll !== null) { window.scrollTo(0, restoreScroll); restoreScroll = null }
  } catch { if (token === requestToken) { restoringSelection = true; tableRef.value?.clearSelection(); list.value = []; selectedRows.value = []; total.value = 0; loadError.value = '补货清单读取失败，当前结果和勾选尚未核实，重试成功后才能导出。' } }
  finally { if(token===requestToken) { restoringSelection = false; loading.value = false } }
}
async function loadFilters() { const token=++filterToken; filterError.value=false; if (!usesArea.value) { areas.value=[]; query.warehouseAreaName=''; return } try { const result = await getFilters({ workshopCode: query.workshopCode });if(token===filterToken) { areas.value = result.data?.areas || []; filterError.value = false } } catch { if(token===filterToken) { areas.value = []; filterError.value = true } } }
function workshopChanged() { query.warehouseAreaName = ''; query.partType=''; search();loadFilters() }
function clearInheritedScope(){Object.assign(query,{partType:'',stockStatus:'',lowStock:''});search()}
function search() { query.page = 1; tableRef.value?.clearSelection(); selectedRows.value=[]; selectedIds=[]; restoreScroll=null; return load() }
function reset() { Object.assign(query, { page: 1, ...inventoryScope(), workshopCode:query.workshopCode, group:'' }); tableRef.value?.clearSelection(); selectedRows.value=[]; selectedIds=[]; restoreScroll=null; loadFilters(); return load() }
function canSelectRow() { return !loading.value && !loadError.value }
function selectionChanged(rows) { if (restoringSelection || loading.value) return; selectedRows.value = rows; selectedIds = rows.map(row => String(row._id)) }
function buildRows(rows) { return rows.map(row => [workshopName(row.workshopCode),row.materialCode,row.materialDesc,row.spec,locationText(row),row.currentStock,row.reorderPoint,row.maxStock,row.suggestedQuantity ?? '待配置',row.unit,showEstimatedAmount(row) ? row.estimatedAmount : '',riskLabel(row.riskLevel)]) }
function csvCell(value) {
  const text = String(value ?? '')
  const safeText = typeof value === 'string' && /^[\s\uFEFF]*[=+\-@]/.test(text) ? `'${text}` : text
  return `"${safeText.replaceAll('"','""')}"`
}
async function exportList(all = false) {
  if (loading.value || loadError.value || exporting.value || !(all ? total.value : selectedRows.value.length)) return
  const revision = requestToken, token = getToken()
  const current = () => revision === requestToken && token === getToken()
  exporting.value = true
  try {
    const rows = all ? await collectParts(getReplenishment, { ...query }, current) : selectedRows.value
    if (!rows?.length || !current()) return
    const header = ['车间','物料编码','物料名称','规格型号','存放位置 / 库位','当前库存','订购点','最高储备','建议补货','单位','预计金额','风险']
    const csv = '\uFEFF' + [header, ...buildRows(rows)].map(row => row.map(csvCell).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `补货清单-${new Date().toISOString().slice(0,10)}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 0)
    ElMessage.success(`已导出 ${rows.length} 条`)
  } catch (error) {
    if (current()) ElMessage.error(error.message || '补货清单导出失败')
  } finally { exporting.value = false }
}
function rememberView() { viewState.save({ query: { ...query }, selectedIds, scrollTop: window.scrollY }) }
onBeforeRouteLeave(rememberView)
useAppPullRefresh(()=>Promise.allSettled([load(),loadFilters()]),{blocked:()=>loading.value})
onMounted(() => Promise.allSettled([load(), loadFilters()]))
onBeforeUnmount(() => { rememberView(); requestToken++; filterToken++ })
</script>

<style scoped>
.replenish-controls{margin-bottom:15px;padding:14px 16px}
.replenish-filter{display:grid;grid-template-columns:minmax(128px,1fr) minmax(210px,2.4fr) minmax(148px,1fr) auto;gap:12px;align-items:end}
.replenish-filter.has-area{grid-template-columns:minmax(128px,1fr) minmax(210px,2.4fr) repeat(2,minmax(148px,1fr)) auto}
.replenish-status-select{width:100%}
.selection-summary{display:flex;align-items:center;justify-content:space-between;gap:20px;padding:0 20px 16px}
.selection-details{display:flex;align-items:center;gap:12px;min-width:0;flex-wrap:wrap}
.selection-details span,.selection-details strong{display:inline-block}
.selection-details .estimated-total{color:#8f1720;font-size:12px;font-weight:800;white-space:nowrap}
.selection-details strong{font-size:14px}
.selection-actions{display:flex;gap:8px;flex-wrap:wrap}
.replenish-table{overflow:hidden}
.location-link{display:inline-flex;align-items:center;gap:5px;padding:0;border:0;color:#1677ff;background:transparent;cursor:pointer;font-size:12px}
.area-copy{display:block;margin-top:4px;color:#8a93a4;font-size:12px}
.stock-risk{color:#c91f2c}
.suggested-quantity{color:#8f1720;font-size:14px}
@media(max-width:1050px){
  .replenish-filter,.replenish-filter.has-area{grid-template-columns:1fr 1fr}
  .replenish-search{grid-column:1/-1}
}
@media(max-width:680px){
  .replenish-filter,.replenish-filter.has-area{grid-template-columns:1fr}
  .replenish-search{grid-column:auto}
  .selection-summary{align-items:stretch;flex-direction:column;padding-inline:12px}
  .selection-details{align-items:flex-start;flex-direction:column;gap:4px}
}
</style>
