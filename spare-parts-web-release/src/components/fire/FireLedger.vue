<template>
  <section class="panel fire-section" v-loading="f.loading">

    <div v-if="f.permissions.canManage && f.pendingImports.length" class="pending-imports"><div v-for="preview in f.pendingImports" :key="preview.id"><div><strong>待核对台账 · {{ preview.filename }}</strong><small>{{ preview.counts?.rows || 0 }} 行 · {{ preview.counts?.warningCount || 0 }} 项待核实</small></div><el-button plain @click="f.resumeImport(preview.id)">核对导入</el-button></div></div>
    <div class="ledger-tools">
    <form class="fire-filter-row fire-ledger-toolbar" @submit.prevent="f.loadPoints">
      <FireSectionFilter />
      <el-select v-model="f.query.areaId" clearable placeholder="全部区域" aria-label="台账区域"><el-option v-for="area in f.areas" :key="area.id" :label="area.name" :value="area.id" /></el-select>
      <el-select v-model="f.query.type" clearable placeholder="全部器材" aria-label="台账器材类型"><el-option label="灭火器" value="extinguisher" /><el-option label="消防栓" value="hydrant" /></el-select>
      <el-input v-model="f.query.q" placeholder="器材编码、点位或位置" aria-label="搜索器材台账" clearable />
      <el-button native-type="submit">查询</el-button>
    </form>
    <div class="ledger-action-bar">
      <div v-if="canDelete && selected.size" class="ledger-selection" role="group" aria-label="已选器材操作">
        <span role="status">已选 {{ selected.size }} 件</span>
        <el-button link :disabled="deleting" @click="clearSelection">清空</el-button>
        <el-button link type="danger" :loading="deleting" @click="removeSelected">批量删除</el-button>
      </div>
      <div v-if="compact" class="ledger-actions" role="group" aria-label="台账操作">
        <el-button v-if="f.permissions.canManage" type="primary" :disabled="deleting" @click="f.editPoint()">录入器材</el-button>
        <el-dropdown trigger="click" @command="runLedgerAction">
          <el-button aria-label="更多台账操作">更多</el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="print" :disabled="f.printing">打印二维码</el-dropdown-item>
              <el-dropdown-item command="export" :disabled="exporting || !f.permissions.canRead">导出台账</el-dropdown-item>
              <el-dropdown-item v-if="f.permissions.canManage" command="import" :disabled="deleting">导入台账</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </div>
      <div v-else class="ledger-actions" role="group" aria-label="台账操作">
        <el-button :loading="f.printing" @click="f.printLabels">打印二维码</el-button>
        <el-button :loading="exporting" :disabled="!f.permissions.canRead" @click="exportLedger">导出台账</el-button>
        <template v-if="f.permissions.canManage">
          <el-button :disabled="deleting" @click="f.listAction('import')">导入台账</el-button>
          <el-button type="primary" :disabled="deleting" @click="f.editPoint()">录入器材</el-button>
        </template>
      </div>
    </div>
    </div>
    <el-alert v-if="actionError" :title="actionError" type="error" :closable="false" show-icon />
    <el-alert v-if="f.listError" :title="f.listError" type="error" :closable="false" />
    <el-table class="fire-ledger-table web-data-table" :data="rows" :row-key="assetKey" empty-text="暂无器材台账，请核对导入资料或录入器材" stripe>
      <el-table-column v-if="canDelete" :width="compact?42:54" align="center" :fixed="compact?false:'left'">
        <template #header>
          <el-checkbox :model-value="allSelected" :indeterminate="selected.size > 0 && !allSelected" :disabled="deleting || !pageIds.length || pageIds.length > batchLimit"
            aria-label="选择本页全部器材" :title="pageIds.length > batchLimit ? `单次最多删除 ${batchLimit} 件` : undefined" @change="togglePage" />
        </template>
        <template #default="{row}">
          <el-checkbox :model-value="selected.has(assetKey(row))" :disabled="deleting || !isSelectable(row)"
            :aria-label="`选择器材 ${row.asset.code || row.asset.name || assetKey(row)}`" @change="checked => toggleAsset(assetKey(row), checked)" />
        </template>
      </el-table-column>
      <el-table-column label="器材编号" :min-width="compact?100:128" class-name="table-code"><template #default="{row}"><strong>{{ row.asset.code || '—' }}</strong><small v-if="(row.asset.source?.instanceIndex||row.asset.source?.unitIndex)>1" class="table-secondary">序位 {{ row.asset.source.instanceIndex||row.asset.source.unitIndex }}</small><small v-if="compact" class="table-secondary">{{ row.asset.name || f.typeName(row.asset.type) }}</small></template></el-table-column>
      <el-table-column v-if="!compact" label="器材类型" min-width="132"><template #default="{row}">{{ row.asset.name || f.typeName(row.asset.type) }}</template></el-table-column>
      <el-table-column v-if="!compact" label="规格" min-width="120"><template #default="{row}">{{ row.asset.spec || '—' }}</template></el-table-column>
      <el-table-column v-if="!compact" label="工段" min-width="112"><template #default="{row}">{{ row.point.sectionName || '未分工段' }}</template></el-table-column>
      <el-table-column v-if="!compact" label="所属区域" min-width="136"><template #default="{row}">{{ row.point.areaName }}</template></el-table-column>
      <el-table-column label="具体位置" :min-width="compact?140:220"><template #default="{row}">{{ f.location(row.point) || row.point.name }}<small v-if="compact && row.point.areaName" class="table-secondary">{{ row.point.areaName }}</small></template></el-table-column>
      <el-table-column label="操作" :width="canDelete ? (compact ? 112 : 132) : (compact ? 66 : 86)" align="center" :fixed="compact?false:'right'">
        <template #default="{row}">
          <div class="ledger-row-actions">
            <el-button link type="primary" @click="f.openPoint(row.point.id,'assets',row.asset.id)">详情</el-button>
            <el-button v-if="canDelete" link type="danger" :disabled="deleting || !validId(assetKey(row))" @click="removeOne(row)">删除</el-button>
          </div>
        </template>
      </el-table-column>
    </el-table>
    <div class="pagination-bar"><span class="fire-note">{{ f.points.length }} 个点位</span><el-pagination v-if="f.points.length>f.pageSize" v-model:current-page="f.pointPage" :page-size="f.pageSize" :total="f.points.length" layout="prev, pager, next" :pager-count="5" /></div>
  </section>
</template>
<script setup>
import FireSectionFilter from './FireSectionFilter.vue'
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { fireApi } from '../../api-fire-inspection'
import { getToken } from '../../auth'
import { fireMatchedAssets } from '../../utils/fire-inspection.mjs'
import { downloadRecordWorkbook, maintenanceDay } from '../../utils/maintenance-records.mjs'

const f=inject('fireInspection')
const rows=computed(()=>f.displayedPoints.flatMap(point=>fireMatchedAssets(point).map(asset=>({point,asset}))))
const selected = ref(new Set()), exporting = ref(false), deleting = ref(false), actionError = ref('')
const compactViewport = window.matchMedia('(max-width: 1199px)')
const compact = ref(compactViewport.matches)
const syncViewport = () => { compact.value = compactViewport.matches }
defineExpose({ refreshBlocked: computed(() => selected.value.size > 0 || exporting.value || deleting.value) })
const canDelete = computed(() => f.permissions.canManage)
const batchLimit = 10000
let disposed = false, exportController

function assetKey(row) { return Number(row.asset.id) }
function validId(id) { return Number.isSafeInteger(id) && id > 0 }
const pageIds = computed(() => [...new Set(rows.value.map(assetKey).filter(validId))])
const allSelected = computed(() => pageIds.value.length > 0 && pageIds.value.every(id => selected.value.has(id)))
function clearSelection() { selected.value = new Set() }
function isSelectable(row) {
  const id = assetKey(row)
  return validId(id) && (selected.value.has(id) || selected.value.size < batchLimit)
}
function toggleAsset(id, checked) {
  if (deleting.value || !pageIds.value.includes(id)) return
  if (!checked) selected.value.delete(id)
  else if (selected.value.size < batchLimit) selected.value.add(id)
}
function togglePage(checked) {
  if (!deleting.value && pageIds.value.length <= batchLimit) selected.value = new Set(checked ? pageIds.value : [])
}
watch(() => [f.pointPage, f.points, f.query.areaId, f.query.sectionName, f.query.type, f.query.q, canDelete.value], clearSelection)
onMounted(() => compactViewport.addEventListener('change', syncViewport))
onBeforeUnmount(() => {
  compactViewport.removeEventListener('change', syncViewport)
  disposed = true
  exportController?.abort()
})

function runLedgerAction(action) {
  if (action === 'print') return f.printLabels()
  if (action === 'export') return exportLedger()
  if (action === 'import' && f.permissions.canManage && !deleting.value) return f.listAction('import')
}

async function exportLedger() {
  if (exporting.value || !f.permissions.canRead) return
  const token = getToken(), controller = new AbortController()
  const { areaId, sectionName, type, q } = f.query
  exportController = controller
  exporting.value = true
  actionError.value = ''
  const active = () => !disposed && !controller.signal.aborted && token === getToken()
  try {
    const blob = await fireApi.exportLedger({ areaId, sectionName, type, q }, { signal: controller.signal })
    if (active()) downloadRecordWorkbook(blob, `消防器材台账-${maintenanceDay().from}.xlsx`)
  } catch (error) {
    if (active()) actionError.value = error.message || '台账导出失败，请重试'
  } finally {
    exporting.value = false
  }
}

function removeOne(row) {
  const id = assetKey(row)
  if (!validId(id) || !pageIds.value.includes(id)) return
  return removeAssets([id], f.assetTitle(row.asset) || row.asset.code || row.asset.name || String(id))
}

function removeSelected() {
  return removeAssets(pageIds.value.filter(id => selected.value.has(id)))
}

async function removeAssets(assetIds, title) {
  if (deleting.value || !canDelete.value || !assetIds.length) return
  const token = getToken(), originalPoints = f.points
  const message = title ? `确认从台账删除「${title}」？` : `确认从台账删除已选的 ${assetIds.length} 件器材？`
  const active = () => !disposed && token === getToken()
  deleting.value = true
  actionError.value = ''
  try {
    try {
      await ElMessageBox.confirm(message + '保留期内的点检记录仍可查看。', title ? '删除器材' : '批量删除器材', {
        type: 'warning', confirmButtonText: '确认删除', cancelButtonText: '取消'
      })
    } catch { return }
    if (!active() || !canDelete.value || originalPoints !== f.points || (title ? !pageIds.value.includes(assetIds[0]) : !assetIds.every(id => selected.value.has(id)))) return
    const result = await fireApi.deleteLedgerAssets(assetIds)
    if (!active()) return
    clearSelection()
    ElMessage.success(`已删除 ${result.deleted} 件器材`)
    await f.loadPoints()
  } catch (error) {
    if (!active()) return
    actionError.value = error.message || '删除器材失败，请重试'
    if (error.status === 409) {
      clearSelection()
      await f.loadPoints()
    }
  } finally {
    deleting.value = false
  }
}
</script>

<style scoped>
.ledger-row-actions { display: flex; align-items: center; justify-content: center; gap: 12px; white-space: nowrap; }
.ledger-row-actions :deep(.el-button) { margin: 0; padding-inline: 2px; min-width: 0; }
.ledger-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-bottom: 14px; }
.ledger-tools .fire-ledger-toolbar { flex: 1 1 455px; min-width: 0; display: grid; grid-template-columns: repeat(3,minmax(82px,124px)) minmax(110px,1fr) auto; gap: 8px; margin: 0; }
.fire-ledger-toolbar :deep(.el-select), .fire-ledger-toolbar :deep(.el-input) { min-width: 0; width: 100%; }
.ledger-action-bar, .ledger-selection, .ledger-actions { display: flex; align-items: center; gap: 8px; }
.ledger-action-bar, .ledger-actions { flex-wrap: wrap; justify-content: flex-end; }
.ledger-action-bar { margin-inline-start: auto; }
.ledger-selection { padding-inline-end: 10px; border-inline-end: 1px solid var(--el-border-color); color: #52647a; white-space: nowrap; font-variant-numeric: tabular-nums; }
.ledger-selection :deep(.el-button--danger) { --el-color-danger: #a42938; }
@media (max-width: 1199px) {
  .ledger-tools .fire-ledger-toolbar { grid-template-columns: repeat(3,minmax(72px,1fr)) minmax(100px,2fr) auto; }
}
@media (max-width: 740px) {
  .ledger-tools .fire-ledger-toolbar { flex-basis: 100%; }
  .ledger-selection { padding-inline-end: 0; border-inline-end: 0; }
}
@media (max-width: 510px) {
  .ledger-tools .fire-ledger-toolbar { grid-template-columns: repeat(2,minmax(0,1fr)); }
}
.ledger-action-bar :deep(.el-button) { margin-left: 0; }
</style>
