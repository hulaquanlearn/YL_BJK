<template>
  <main ref="screenEl" class="statistics-page" :class="{ 'is-fullscreen': fullscreen }" v-loading="loading">
    <section class="stats-panel scope-panel" aria-label="统计筛选条件">
      <div v-if="canSwitchStockWorkshop" class="scope-switch" role="group" aria-label="筛选车间">
        <button v-for="item in workshopOptions" :key="item.code" type="button" :aria-pressed="workshopCode === item.code" @click="selectWorkshop(item.code)">{{ item.name }}</button>
      </div>
      <strong v-else>{{ workshopName(workshopCode) }}</strong>
      <div class="scope-filters">
        <el-select v-if="usesArea && (scope.warehouseAreaName || (workshopCode && areas.length))" v-model="scope.warehouseAreaName" clearable filterable placeholder="全部货区" aria-label="筛选货区" @change="changeFilters">
          <el-option v-for="area in areas" :key="area" :label="area" :value="area"/>
        </el-select>
        <el-select v-if="partTypes.length || scope.partType" v-model="scope.partType" clearable placeholder="全部备件类型" aria-label="筛选备件类型" @change="changeFilters">
          <el-option v-for="type in partTypes" :key="type" :label="typeName(type)" :value="type"/>
        </el-select>
      </div>
      <div class="heading-actions">
        <el-button v-if="hasFilters" text @click="resetScope">重置筛选</el-button>
        <el-button text :aria-label="fullscreen ? '退出全屏' : '全屏查看'" :title="fullscreen ? '退出全屏' : '全屏查看'" @click="toggleFullscreen"><el-icon><FullScreen /></el-icon></el-button>
      </div>
      <div v-if="inheritedScope" class="inherited-scope">
        <span>沿用筛选 · {{ inheritedScope }}</span><el-button link @click="clearInheritedScope">清除</el-button>
      </div>
    </section>

    <el-alert v-if="loadError" :title="loadError" type="error" :closable="false" show-icon><el-button link type="danger" @click="load()">重试</el-button></el-alert>

    <template v-if="data">
      <section class="stats-panel workshop-panel" :aria-label="workshopCode ? '车间库存' : '三车间库存对比'">
        <header class="panel-header">
          <h2>{{ workshopCode ? workshopName(workshopCode) + '库存' : '三车间库存对比' }}</h2>
          <span>{{ formatNumber(data.summary.inventoryRecords) }} 条库存记录 · {{ formatNumber(data.summary.materialCategoryCount) }} 种备件</span>
        </header>
        <div v-if="!workshopCode" class="workshop-grid">
          <button v-for="row in workshopRows" :key="row.code" class="workshop-card" type="button" @click="selectWorkshop(row.code)">
            <span class="workshop-card-title"><strong>{{ row.name }}</strong><el-icon><ArrowRight /></el-icon></span>
            <span class="workshop-count"><b>{{ formatNumber(row.inventoryRecords) }}</b><small> 库存记录</small></span>
            <span class="workshop-risks">
              <span>达到订购点 <strong>{{ formatNumber(row.lowStock) }}</strong></span>
              <span>零库存 <strong>{{ formatNumber(row.zeroStock) }}</strong></span>
            </span>
          </button>
        </div>
        <div v-else class="stock-metrics">
          <div><span>达到订购点</span><strong>{{ formatNumber(data.summary.lowStock) }}</strong></div>
          <div><span>零库存</span><strong>{{ formatNumber(data.summary.zeroStock) }}</strong></div>
          <div><span>未设订购点</span><strong>{{ formatNumber(data.summary.missingReorderPoint) }}</strong></div>
          <div><span>在库数量</span><strong class="unit-total">{{ quantities(data.unitTotals) }}</strong></div>
        </div>
      </section>

      <div class="stats-content">
        <section class="stats-panel risk-panel" aria-labelledby="stats-risk-heading">
          <header class="panel-header">
            <h2 id="stats-risk-heading">库存待处理</h2>
            <el-button link type="primary" @click="goScoped('/replenishment')">补货清单 <el-icon><ArrowRight /></el-icon></el-button>
          </header>
          <div class="risk-switch" role="group" aria-label="库存待处理类型">
            <button v-for="item in riskOptions" :key="item.key" type="button" :title="item.description" :aria-pressed="riskKind === item.key" @click="selectRisk(item.key)">
              {{ item.label }} <strong>{{ formatNumber(data.summary[item.count]) }}</strong>
            </button>
          </div>
          <el-alert v-if="riskError" title="库存明细读取失败" type="error" :closable="false"><el-button link @click="loadRisk()">重试</el-button></el-alert>
          <el-table v-loading="riskLoading" class="web-data-table risk-table" :data="riskRows" row-key="_id" :empty-text="riskError ? '请重试读取明细' : '当前范围暂无符合条件的记录'">
            <el-table-column label="备件" min-width="185">
              <template #default="{ row }">
                <button type="button" class="record-link" @click="openRecord(row)"><strong>{{ row.materialDesc || row.materialCode }}</strong><small>{{ row.materialCode }}</small></button>
              </template>
            </el-table-column>
            <el-table-column :label="workshopCode ? '存放位置' : '车间 / 存放位置'" min-width="155">
              <template #default="{ row }">
                <strong v-if="!workshopCode" class="record-workshop">{{ row.workshopName || workshopName(row.workshopCode) }}</strong>
                <span class="record-location">{{ locationOf(row) }}</span>
              </template>
            </el-table-column>
            <el-table-column label="当前库存" width="94" align="right"><template #default="{ row }"><strong :class="{ 'zero-quantity': Number(row.totalStock) <= 0 }">{{ quantity(row.totalStock, row.unit) }}</strong></template></el-table-column>
            <el-table-column label="订购点" width="86" align="right"><template #default="{ row }">{{ row.reorderPoint == null ? '未设置' : quantity(row.reorderPoint, row.unit) }}</template></el-table-column>
          </el-table>
          <div v-if="riskRows.length" class="stats-pagination">
            <span>共 {{ formatNumber(riskTotal) }} 条</span>
            <el-pagination v-if="riskTotal > riskPageSize" v-model:current-page="riskPage" :page-size="riskPageSize" :total="riskTotal" layout="prev, pager, next" :pager-count="5" @current-change="loadRisk()" />
          </div>
        </section>

        <section class="stats-panel activity-panel" aria-labelledby="stats-activity-heading">
          <header class="panel-header">
            <h2 id="stats-activity-heading">库存流水</h2>
            <el-segmented v-model="days" :options="periodOptions" aria-label="流水统计周期" @change="load()"/>
          </header>
          <div class="activity-metrics">
            <button v-for="item in activityMetrics" :key="item.label" type="button" :class="item.tone" :disabled="!item.type || !item.count" @click="goScoped('/movements', item.type)"><span>{{ item.label }}</span><strong>{{ formatNumber(item.count) }}</strong></button>
          </div>
          <div v-if="hasTransfers" ref="trendEl" class="stats-trend" role="img" :aria-label="trendLabel"></div>
          <div v-else class="activity-empty">无入库或出库记录</div>
          <p v-if="otherMovements" class="other-movements">其他库存操作 {{ formatNumber(otherMovements) }} 次</p>
          <footer class="activity-footer"><el-button link type="primary" @click="goScoped('/movements')">查看流水 <el-icon><ArrowRight /></el-icon></el-button></footer>
        </section>
      </div>

      <details v-if="breakdownRows.length" class="stats-panel stock-breakdown">
        <summary><strong>库存结构</strong></summary>
        <el-table :data="breakdownRows" :span-method="breakdownCellSpan" class="web-data-table" max-height="420">
          <el-table-column v-if="!workshopCode" prop="workshopName" label="车间" min-width="100"/>
          <el-table-column v-if="usesArea" label="货区" min-width="120"><template #default="{ row }">{{ row.warehouseAreaName || '—' }}</template></el-table-column>
          <el-table-column label="备件类型" min-width="125"><template #default="{ row }"><button type="button" class="record-link type-link" @click="showTypeDetails(row)">{{ typeName(row.partType) }}</button></template></el-table-column>
          <el-table-column prop="partTypes" label="种类" align="right" width="72"/>
          <el-table-column label="库存数量" min-width="180" align="right"><template #default="{ row }">{{ quantities(row.unitTotals) }}</template></el-table-column>
          <el-table-column label="已知库存价值" min-width="126" align="right"><template #default="{ row }">{{ row.missingPrice === row.inventoryRecords ? '—' : formatMoney(row.totalValue) }}</template></el-table-column>
        </el-table>
      </details>
    </template>

    <el-dialog v-model="detailsVisible" :title="detailsTitle" width="min(1080px,94vw)" align-center :append-to-body="!fullscreen">
      <el-alert v-if="detailsError" title="库存明细读取失败" type="error" :closable="false"><el-button link @click="loadDetails">重试</el-button></el-alert>
      <el-table v-loading="detailsLoading" :data="detailRows" class="web-data-table" max-height="55vh">
        <el-table-column label="备件" min-width="200"><template #default="{ row }"><button type="button" class="record-link" @click="openRecord(row)"><strong>{{ row.materialDesc }}</strong><small>{{ row.materialCode }}</small></button></template></el-table-column>
        <el-table-column label="存放位置" min-width="130"><template #default="{ row }">{{ locationOf(row) }}</template></el-table-column>
        <el-table-column label="数量" width="90" align="right"><template #default="{ row }">{{ quantity(row.totalStock, row.unit) }}</template></el-table-column>
        <el-table-column label="不含税单价" width="112" align="right"><template #default="{ row }">{{ showPartPrice(row) ? formatMoney(row.price) : '—' }}</template></el-table-column>
        <el-table-column label="库存价值" width="120" align="right"><template #default="{ row }">{{ showPartPrice(row) ? formatMoney(Number(row.price) * Number(row.totalStock)) : '—' }}</template></el-table-column>
      </el-table>
      <div v-if="detailsTotal" class="stats-pagination"><span>共 {{ formatNumber(detailsTotal) }} 条</span><el-pagination v-if="detailsTotal > 20" v-model:current-page="detailsPage" :page-size="20" :total="detailsTotal" layout="prev, pager, next" :pager-count="5" @current-change="loadDetails"/></div>
    </el-dialog>
  </main>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import * as echarts from 'echarts/core'
import { BarChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { getStats, getFilters, getParts } from '../api'
import { canReadAllStockWorkshops, inventoryRouteQuery, inventoryScope, stockReadScope } from '../utils/inventory-scope.mjs'
import { showPartPrice, textPartLocation, usesTextPartLocation } from '../utils/inventory-presentation.mjs'
import { useVisiblePageRefresh } from '../utils/visible-page-refresh.mjs'
import { isAppSurface } from '../app/surface.mjs'
import { getUser } from '../auth'

echarts.use([BarChart, GridComponent, TooltipComponent, CanvasRenderer])

const route = useRoute()
const router = useRouter()
const stockUser = getUser()
const canSwitchStockWorkshop = canReadAllStockWorkshops(stockUser)
const workshops = [{ code: 'raw_grain', name: '原粮车间' }, { code: 'qu_making', name: '制曲车间' }, { code: 'brewing', name: '酿酒车间' }]
const workshopOptions = [{ code: '', name: '全部车间' }, ...workshops]
const workshopName = code => workshops.find(item => item.code === code)?.name || '当前车间'
const routeScope = inventoryScope(route.query)
const { workshopCode: initialWorkshop, ...initialFilters } = stockReadScope(stockUser, {
  ...routeScope,
  workshopCode: workshops.some(item => item.code === routeScope.workshopCode) ? routeScope.workshopCode : ''
})
const workshopCode = ref(initialWorkshop)
const usesArea = computed(() => !usesTextPartLocation(workshopCode.value))
const scope = reactive(initialFilters)
if (!usesArea.value) scope.warehouseAreaName = ''
const areas = ref([])
const partTypes = ref([])
const inheritedScope = computed(() => [
  scope.searchKeyword,
  ({ zero: '零库存', low: '低库存', normal: '库存正常', unconfigured: '有库存未设订购点' })[scope.stockStatus],
  scope.lowStock && '达到订购点'
].filter(Boolean).join(' · '))

const periodOptions = [7, 30, 90].map(value => ({ label: `${value} 天`, value }))
const initialDays = Number(route.query.days)
const days = ref([7, 30, 90].includes(initialDays) ? initialDays : 30)
const hasFilters = computed(() => Boolean((canSwitchStockWorkshop && workshopCode.value) || Object.values(scope).some(Boolean) || days.value !== 30))
const screenEl = ref(null)
const fullscreen = ref(false)
const data = ref(null)
const loading = ref(false)
const loadError = ref('')
const trendEl = ref(null)
let loadToken = 0
let chart
let observer

const riskPageSize = 6
const riskOptions = [
  { key: 'replenish', label: '达到订购点', count: 'lowStock', query: { lowStock: '1' }, description: '当前库存低于或等于订购点，含已设订购点的零库存。' },
  { key: 'zero', label: '零库存', count: 'zeroStock', query: { stockStatus: 'zero' }, description: '含零库存及负库存。' },
  { key: 'unconfigured', label: '有库存未设订购点', count: 'unconfiguredStock', query: { stockStatus: 'unconfigured' } }
]
const riskKind = ref('replenish')
const activeRisk = computed(() => riskOptions.find(item => item.key === riskKind.value))
const riskRows = ref([])
const riskPage = ref(1)
const riskTotal = ref(0)
const riskLoading = ref(false)
const riskError = ref(false)
let riskToken = 0

const detailsVisible = ref(false)
const detailsTitle = ref('')
const detailsLoading = ref(false)
const detailsError = ref(false)
const detailRows = ref([])
const detailsTotal = ref(0)
const detailsPage = ref(1)
const detailsScope = ref({})
let detailToken = 0

const workshopRows = computed(() => workshops.map(workshop => {
  const areas = (data.value?.scopeBreakdown || []).filter(area => area.workshopCode === workshop.code)
  return {
    ...workshop,
    inventoryRecords: areas.reduce((total, area) => total + area.inventoryRecords, 0),
    lowStock: areas.reduce((total, area) => total + area.lowStock, 0),
    zeroStock: areas.reduce((total, area) => total + area.zeroStock, 0)
  }
}))
const breakdownRows = computed(() => (data.value?.scopeBreakdown || []).flatMap(area => area.typeSummaries.map(type => ({
  ...type, workshopCode: area.workshopCode, workshopName: area.workshopName, warehouseAreaName: area.warehouseAreaName
}))))
const breakdownWorkshopSpans = computed(() => {
  const rows = breakdownRows.value
  const spans = Array(rows.length).fill(0)
  for (let start = 0; start < rows.length;) {
    let end = start + 1
    while (end < rows.length && rows[end].workshopCode === rows[start].workshopCode) end++
    spans[start] = end - start
    start = end
  }
  return spans
})
function breakdownCellSpan({ column, rowIndex }) {
  if (column.property === 'workshopName') {
    const rowspan = breakdownWorkshopSpans.value[rowIndex]
    return [rowspan, rowspan ? 1 : 0]
  }
}
const movement = computed(() => data.value?.movementSummary || {})
const loadedDays = computed(() => data.value?.movementPeriodDays || days.value)
const hasTransfers = computed(() => Boolean(movement.value.inbound || movement.value.outbound))
const hasMovementBreakdown = computed(() => movement.value.inventoryAdjustment != null && movement.value.initial != null)
const otherMovements = computed(() => hasMovementBreakdown.value ? Math.max(0, movement.value.adjustment - movement.value.inventoryAdjustment - movement.value.initial) : 0)
const activityMetrics = computed(() => [
  { label: '入库', tone: 'incoming', type: 'in', count: movement.value.inbound },
  { label: '出库', tone: 'outgoing', type: 'out', count: movement.value.outbound },
  ...(hasMovementBreakdown.value ? [
    { label: '盘点调整', type: 'inventory_adjustment', count: movement.value.inventoryAdjustment },
    { label: '初始建账', type: 'initial', count: movement.value.initial }
  ] : [{ label: '盘点、建账及其他', count: movement.value.adjustment }])
])
const trendLabel = computed(() => `近 ${loadedDays.value} 天入库 ${movement.value.inbound} 次，出库 ${movement.value.outbound} 次`)
const formatNumber = value => Number(value || 0).toLocaleString('zh-CN', { maximumFractionDigits: 4 })
const formatMoney = value => Number(value || 0).toLocaleString('zh-CN', { style: 'currency', currency: 'CNY' })
const quantity = (value, unit) => [formatNumber(value), unit].filter(Boolean).join(' ')
const quantities = (items = []) => items.map(item => quantity(item.total, item.unit)).join('、') || '—'
const typeName = type => type === '未填写' ? '未分类' : type
const currentScope = () => ({ ...scope, workshopCode: workshopCode.value })

function locationOf(row) {
  const workshop = row.workshopCode || workshopCode.value
  if (usesTextPartLocation(workshop)) return textPartLocation(row) || '未记录位置'
  return [...new Set([row.warehouseAreaName, row.locationCode || row.locationNote].filter(Boolean))].join(' · ') || '未记录位置'
}

function openRecord(row) {
  router.push({
    path: '/inventory',
    query: inventoryRouteQuery({ workshopCode: row.workshopCode || workshopCode.value }, {
      inventoryId: String(row._id || row.inventoryId),
      searchKeyword: row.materialCode
    })
  })
}

function goScoped(path, type) {
  const extra = {}
  if (path === '/movements') {
    const trend = data.value.movementTrend
    extra.dateFrom = trend[0]?.date
    extra.dateTo = trend[trend.length - 1]?.date
    extra.activeOnly = '1'
    extra.effectiveOnly = '1'
    extra.type = type
  }
  router.push({ path, query: inventoryRouteQuery(currentScope(), extra) })
}

function updateRoute() {
  return router.replace({ query: inventoryRouteQuery(currentScope(), { days: days.value === 30 ? '' : days.value }) })
}
function selectWorkshop(code) {
  if (code === workshopCode.value) return
  workshopCode.value = code
  scope.warehouseAreaName = ''
  areas.value = []
  partTypes.value = []
  changeFilters()
}
function clearInheritedScope() {
  Object.assign(scope, { searchKeyword: '', stockStatus: '', lowStock: '' })
  changeFilters()
}
function resetScope() {
  if (canSwitchStockWorkshop) workshopCode.value = ''
  Object.keys(scope).forEach(key => { scope[key] = '' })
  days.value = 30
  changeFilters()
}
function changeFilters() {
  riskPage.value = 1
  data.value = null
  riskToken++
  riskRows.value = []
  load()
}

function selectRisk(kind) {
  riskKind.value = kind
  riskPage.value = 1
  loadRisk()
}
async function loadRisk({ background = false } = {}) {
  const token = ++riskToken
  riskLoading.value = !background
  riskError.value = false
  const filter = activeRisk.value.query
  // A status inherited from another screen remains part of the statistics scope.
  const impossibleStatus = filter.stockStatus && scope.stockStatus && filter.stockStatus !== scope.stockStatus
  try {
    const result = impossibleStatus ? { data: [], total: 0 } : await getParts({
      ...currentScope(), ...filter, sort: 'stockAsc', page: riskPage.value, pageSize: riskPageSize
    }, { silentError: true })
    if (token !== riskToken) return
    riskRows.value = result.data || []
    riskTotal.value = result.total || 0
    const lastPage = Math.max(1, Math.ceil(riskTotal.value / riskPageSize))
    if (riskPage.value > lastPage) {
      riskPage.value = lastPage
      await loadRisk({ background })
    }
  } catch {
    if (token === riskToken) {
      riskRows.value = []
      riskError.value = true
    }
  } finally {
    if (token === riskToken) riskLoading.value = false
  }
}

function showTypeDetails(row) {
  const warehouseAreaName = usesTextPartLocation(row.workshopCode) ? '' : row.warehouseAreaName
  detailsTitle.value = [row.workshopName, warehouseAreaName, typeName(row.partType)].filter(Boolean).join(' · ')
  detailsScope.value = { ...scope, workshopCode: row.workshopCode, warehouseAreaName, partType: row.partType }
  detailsPage.value = 1
  detailsTotal.value = 0
  detailRows.value = []
  detailsVisible.value = true
  loadDetails()
}
async function loadDetails() {
  const token = ++detailToken
  detailsLoading.value = true
  detailsError.value = false
  try {
    const result = await getParts({ ...detailsScope.value, page: detailsPage.value, pageSize: 20 }, { silentError: true })
    if (token !== detailToken) return
    detailRows.value = result.data || []
    detailsTotal.value = result.total || 0
  } catch {
    if (token === detailToken) {
      detailRows.value = []
      detailsError.value = true
    }
  } finally {
    if (token === detailToken) detailsLoading.value = false
  }
}

function drawTrend() {
  if (!trendEl.value) return
  chart ||= echarts.init(trendEl.value)
  const rows = data.value.movementTrend
  chart.setOption({
    animation: false,
    color: ['#168366', '#be3245'],
    tooltip: { trigger: 'axis', confine: true, valueFormatter: value => `${value} 次` },
    grid: { left: 32, right: 14, top: 12, bottom: 30 },
    xAxis: { type: 'category', data: rows.map(item => item.date.slice(5)), axisTick: { show: false }, axisLabel: { hideOverlap: true, color: '#556171' } },
    yAxis: { type: 'value', minInterval: 1, splitNumber: 3, axisLabel: { color: '#556171' }, splitLine: { lineStyle: { color: '#e9edf1' } } },
    series: [
      { name: '入库', type: 'bar', barMaxWidth: 12, data: rows.map(item => item.in) },
      { name: '出库', type: 'bar', barMaxWidth: 12, data: rows.map(item => item.out) }
    ]
  })
}
watch(trendEl, element => {
  observer?.disconnect()
  chart?.dispose()
  chart = null
  if (!element) return
  drawTrend()
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(() => chart?.resize())
    observer.observe(element)
  }
}, { flush: 'post' })

async function toggleFullscreen() {
  try {
    if (fullscreen.value) await document.exitFullscreen()
    else await screenEl.value.requestFullscreen()
  } catch {
    ElMessage.warning('当前浏览器无法进入全屏')
  }
}
function fullscreenChanged() {
  fullscreen.value = document.fullscreenElement === screenEl.value
}

async function load({ background = false } = {}) {
  const token = ++loadToken
  if (!background) {
    loading.value = true
    loadError.value = ''
    updateRoute()
  }
  try {
    const options = { silentError: true }
    const [result, filters] = await Promise.all([
      getStats({ ...scope, workshopCode: workshopCode.value, days: days.value }, options),
      getFilters({ workshopCode: workshopCode.value }, options)
    ])
    if (token !== loadToken || (background && detailsVisible.value)) return
    if (!result.data?.summary) throw new Error('统计接口未返回完整数据')
    const trendChanged = JSON.stringify(data.value?.movementTrend) !== JSON.stringify(result.data.movementTrend)
    if (!background || JSON.stringify(data.value) !== JSON.stringify({ ...result.data, generatedAt: data.value?.generatedAt })) data.value = result.data
    const nextAreas = filters.data?.areas || []
    const nextTypes = filters.data?.partTypes || []
    if (!background || JSON.stringify(areas.value) !== JSON.stringify(nextAreas)) areas.value = nextAreas
    if (!background || JSON.stringify(partTypes.value) !== JSON.stringify(nextTypes)) partTypes.value = nextTypes
    loadError.value = ''
    await nextTick()
    if (token !== loadToken) return
    if (trendChanged) drawTrend()
    await loadRisk({ background })
  } catch {
    if (token === loadToken) loadError.value = data.value ? '统计刷新失败，当前显示上次读取的数据。' : '统计加载失败，请重试。'
  } finally {
    if (token === loadToken) loading.value = false
  }
}
useVisiblePageRefresh(() => load({ background: true }), {
  enabled: !isAppSurface(),
  canRefresh: () => !loading.value && !riskLoading.value && !detailsVisible.value,
  intervalMs: 15000
})
onMounted(() => {
  document.addEventListener('fullscreenchange', fullscreenChanged)
  load()
})
onBeforeUnmount(() => {
  loadToken++
  riskToken++
  detailToken++
  document.removeEventListener('fullscreenchange', fullscreenChanged)
  observer?.disconnect()
  chart?.dispose()
})
</script>

<style scoped>
.statistics-page{--stats-ink:#172331;--stats-muted:#546171;--stats-line:#e1e5e9;--stats-accent:#b92239;display:grid;gap:14px;align-content:start;min-width:0;padding:18px 20px 24px;color:var(--stats-ink);background:#f4f5f7}
.statistics-page.is-fullscreen{height:100%;overflow:auto}
.panel-header,.workshop-card-title,.workshop-risks,.activity-footer,.stats-pagination{display:flex;justify-content:space-between;align-items:center;gap:12px}
.panel-header>span,.stats-pagination,.other-movements{margin:0;color:var(--stats-muted);font-size:12px}
.heading-actions,.scope-filters,.risk-switch,.scope-switch{display:flex;gap:7px;align-items:center;flex-wrap:wrap}
.stats-panel{min-width:0;border:1px solid var(--stats-line);border-radius:12px;background:white;overflow:hidden}
.scope-panel{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;padding:12px 15px}
.heading-actions{margin-left:auto}
.scope-filters .el-select{width:175px}
.scope-switch button,.risk-switch button{padding:7px 11px;border:1px solid transparent;border-radius:7px;background:#f3f5f7;color:#384758;font:inherit;font-size:13px;cursor:pointer}
.scope-switch button[aria-pressed=true],.risk-switch button[aria-pressed=true]{border-color:#ebc3ca;background:#fff2f4;color:#a91e35;font-weight:700}
.inherited-scope{display:flex;align-items:center;gap:10px;width:100%;color:var(--stats-muted);font-size:12px}
.panel-header{min-height:50px;padding:12px 15px}
.panel-header h2{margin:0;font-size:16px;line-height:1.25}
.workshop-grid,.stock-metrics,.activity-metrics{display:grid;gap:10px;padding:0 15px 14px;grid-template-columns:repeat(3,minmax(0,1fr))}
.workshop-card,.stock-metrics>div,.activity-metrics>button{min-width:0;padding:11px 13px;border:1px solid var(--stats-line);border-radius:9px;background:#fafbfc;color:inherit;text-align:left;font:inherit}
.workshop-card{cursor:pointer}
.workshop-card:hover{border-color:#d4a9b2;background:#fffafa}
.workshop-card-title{color:#263548;font-size:14px}
.workshop-count{display:flex;align-items:baseline;gap:6px;margin:5px 0 8px}
.workshop-count b,.stock-metrics strong,.activity-metrics strong{font-size:25px;line-height:1.15;font-variant-numeric:tabular-nums}
.workshop-count small,.workshop-risks,.stock-metrics span,.activity-metrics span{color:var(--stats-muted);font-size:12px}
.workshop-risks{justify-content:flex-start;gap:8px 18px;flex-wrap:wrap}
.workshop-risks strong,.zero-quantity{color:var(--stats-accent)}
.stock-metrics{grid-template-columns:repeat(4,minmax(0,1fr))}
.stock-metrics>div,.activity-metrics>button{display:grid;gap:4px}
.activity-metrics>button:not(:disabled){cursor:pointer}
.activity-metrics>button:not(:disabled):hover{border-color:currentColor}
.stock-metrics .unit-total{font-size:14px;line-height:1.45;overflow-wrap:anywhere}
.stats-content{display:grid;grid-template-columns:minmax(0, 2fr) minmax(305px, 1fr);align-items:start;gap:14px}
.risk-switch{padding:0 15px 12px}
.risk-switch strong{padding-left:4px;font-variant-numeric:tabular-nums}
.risk-table :deep(.el-table__cell){padding:7px 0}
.record-link{display:grid;gap:3px;width:100%;padding:0;border:0;background:none;color:#22384d;text-align:left;cursor:pointer;font:inherit}
.record-link:hover,.type-link{color:var(--stats-accent)}
.record-link strong{display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-height:1.4;overflow-wrap:anywhere}
.record-link small,.record-location{color:var(--stats-muted);font-size:12px}
.record-workshop,.record-location{display:block}
.record-workshop{font-size:12px;font-weight:650}
.stats-pagination{min-height:44px;padding:6px 15px;flex-wrap:wrap}
.activity-metrics{grid-template-columns:repeat(2,minmax(0,1fr));padding-bottom:8px}
.activity-metrics .incoming{background:#edf8f3;border-color:#d6eae1;color:#12664e}
.activity-metrics .outgoing{background:#fff2f4;border-color:#f0dbe1;color:#a92238}
.activity-metrics strong{font-size:22px}
.activity-panel{align-self:stretch;display:flex;flex-direction:column}
.activity-empty{display:grid;place-items:center;flex:1;min-height:75px;padding:12px 15px;color:var(--stats-muted);text-align:center;font-size:13px}
.stats-trend{flex:1 0 155px;margin:2px 10px 0}
.activity-footer{justify-content:flex-end;border-top:1px solid var(--stats-line);padding:8px 15px}
.other-movements{padding:5px 15px 9px}
.activity-panel :deep(.el-segmented){--el-segmented-item-selected-bg-color:#b92239;--el-segmented-item-selected-color:#fff}
.stock-breakdown summary{padding:14px 15px;cursor:pointer}
.statistics-page button:focus-visible,.stock-breakdown summary:focus-visible{outline:2px solid #377bbb;outline-offset:2px}
@media(max-width:1050px){.stats-content{grid-template-columns:1fr}.activity-metrics{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media(max-width:620px){.statistics-page{padding:12px 10px;gap:10px}.scope-panel{padding:10px}.scope-filters{width:100%}.scope-filters .el-select{width:auto;flex:1;min-width:120px}.scope-switch{gap:4px}.scope-switch button{padding:7px 8px;font-size:12px}.panel-header{flex-wrap:wrap;row-gap:7px}.workshop-grid{grid-template-columns:1fr;gap:7px}.workshop-card{display:grid;grid-template-columns:1fr auto;gap:5px 10px}.workshop-card-title{justify-content:flex-start;gap:5px}.workshop-count{margin:0}.workshop-count b{font-size:20px}.workshop-risks{grid-column:1/-1}.stock-metrics,.activity-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.risk-switch button{padding:6px 7px;font-size:12px}}
</style>
