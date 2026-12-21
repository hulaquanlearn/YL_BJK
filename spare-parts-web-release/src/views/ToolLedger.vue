<template>
  <main class="tool-ledger" :class="{ 'is-app': appSurface }">
    <div class="ledger-content">
      <form class="panel ledger-filters" :class="{ 'filter-panel': !appSurface }" aria-label="筛选工具" @submit.prevent="load(1)">
        <div class="filter-field ledger-keyword">
          <label v-if="!appSurface" for="tool-search">关键词</label>
          <el-input id="tool-search" v-model="filters.q" clearable maxlength="180" aria-label="工具名称或型号" placeholder="名称 / 型号" @keydown.enter.prevent="load(1)" @clear="load(1)">
            <template #prefix><el-icon aria-hidden="true"><Search /></el-icon></template>
          </el-input>
        </div>
        <el-button v-if="appSurface" class="tool-search-submit" type="primary" native-type="submit">查询</el-button>
        <div class="filter-field">
          <label v-if="!appSurface" for="tool-section">工段</label>
          <el-select id="tool-section" v-model="filters.section" clearable filterable aria-label="工段" :placeholder="appSurface ? '工段' : '全部工段'" @change="changeSection">
            <el-option v-for="section in sections" :key="section" :label="section" :value="section" />
          </el-select>
        </div>
        <div class="filter-field">
          <label v-if="!appSurface" for="tool-location">放置位置</label>
          <el-select id="tool-location" v-model="filters.location" clearable filterable aria-label="放置位置" :placeholder="appSurface ? '放置位置' : '全部位置'" @change="load(1)">
            <el-option v-for="location in places" :key="location" :label="location" :value="location" />
          </el-select>
        </div>
        <div class="filter-field">
          <label v-if="!appSurface" for="tool-status">台账状态</label>
          <el-select id="tool-status" v-model="filters.status" aria-label="台账状态" @change="changeStatus">
            <el-option label="在用" value="active" />
            <el-option label="待核对" value="review" />
            <el-option v-if="manager" label="已停用" value="inactive" />
            <el-option v-if="manager" label="回收站" value="recycled" />
          </el-select>
        </div>
        <div v-if="!appSurface" class="filter-actions">
          <el-button v-if="hasActiveFilters" text @click="resetFilters">重置</el-button>
          <el-button :loading="loading" native-type="submit">查询</el-button>
        </div>
      </form>

      <section class="ledger-results" :class="{ 'panel table-panel': !appSurface }" aria-label="工具记录">
        <div v-if="!appSurface" class="table-toolbar ledger-toolbar">
          <div><strong>{{ viewingRecycle ? '工具回收站' : '工具明细' }}</strong><span class="result-count" aria-live="polite">共 {{ total }} 条</span></div>
          <div v-if="manager && !viewingRecycle" class="ledger-actions">
            <el-button size="small" aria-label="导入工具" @click="openImport">导入</el-button>
            <el-button size="small" aria-label="导出工具" :disabled="!total || loading || loadError" :loading="exporting" @click="exportLedger">导出</el-button>
            <el-button type="primary" size="small" aria-label="新增工具" @click="editEntry()"><el-icon aria-hidden="true"><Plus /></el-icon>新增</el-button>
          </div>
        </div>
        <p v-else-if="!loadError" class="tool-result-count" aria-live="polite">{{ loading ? '正在查询…' : `共 ${total} 项工具` }}</p>
        <div v-if="manager && !viewingRecycle && (selection.size || selectingAll)" class="ledger-selection">
          <el-checkbox :model-value="pageAllSelected" :indeterminate="pageSomeSelected" :disabled="selectionLocked || !rows.length" aria-label="选择当前页全部" @change="changeSelection(rows, $event)" />
          <span aria-live="polite">已选 {{ selection.size }} 条</span>
          <span v-if="allFilteredSelected">已选全部筛选结果</span>
          <el-button v-else-if="total > rows.length" link type="primary" :disabled="selectionLocked" :loading="selectingAll" @click="selectAllFiltered">选择全部 {{ total }} 条筛选结果</el-button>
          <el-button size="small" type="danger" plain :disabled="selectionLocked" @click="confirmRecycle(selection.values(), false, filteredSelection)">删除所选</el-button>
          <el-button size="small" text @click="clearSelection()">取消选择</el-button>
        </div>
        <el-alert v-if="loadError" title="加载失败，请重试" type="error" :closable="false" show-icon />

        <div v-loading="loading">
          <template v-if="appSurface">
            <el-empty v-if="!rows.length && !loading && !loadError" description="未找到工具" />
            <ul v-if="rows.length" class="tool-cards" aria-label="工具列表">
              <li v-for="row in rows" :key="row.id">
                <button type="button" class="tool-card" aria-haspopup="dialog" @click="openDetail(row)">
                  <span class="tool-card-main">
                    <span class="tool-card-identity">
                      <strong class="tool-card-name">{{ row.name }}</strong>
                      <span v-if="row.model || row.duplicateCandidate" class="tool-card-meta">
                        <span v-if="row.model">{{ row.model }}</span>
                        <span v-if="row.duplicateCandidate" class="tool-card-warning">疑似重复</span>
                      </span>
                    </span>
                    <span class="tool-card-quantity" :class="{ 'needs-review': row.quantity === null }">
                      <span>数量</span>
                      <strong>{{ row.quantity ?? '待核对' }}</strong>
                    </span>
                    <el-icon class="tool-card-arrow" aria-hidden="true"><ArrowRight /></el-icon>
                  </span>
                  <span class="tool-card-location">
                    <span class="tool-card-place"><el-icon aria-hidden="true"><Location /></el-icon><span>{{ row.location }}</span></span>
                    <span class="tool-card-section">{{ row.section }}</span>
                  </span>
                </button>
              </li>
            </ul>
          </template>
          <el-table v-else class="ledger-table" :data="rows" row-key="id" aria-label="工具明细表格" empty-text="未找到工具" scrollbar-always-on :scrollbar-tabindex="0">
            <el-table-column v-if="manager && !viewingRecycle" width="46">
              <template #header>
                <el-checkbox :model-value="pageAllSelected" :indeterminate="pageSomeSelected" :disabled="selectionLocked || !rows.length" aria-label="选择当前页全部" @change="changeSelection(rows, $event)" />
              </template>
              <template #default="{ row }">
                <el-checkbox :model-value="selection.has(row.id)" :disabled="selectionLocked" :aria-label="`选择 ${row.name}`" @change="changeSelection([row], $event)" />
              </template>
            </el-table-column>
            <el-table-column prop="name" label="工具名称" min-width="175">
              <template #default="{ row }">
                <div class="ledger-table-name">
                  <button type="button" class="ledger-name-link" @click="openDetail(row)">{{ row.name }}</button>
                  <el-tag v-if="row.duplicateCandidate" type="warning" size="small">疑似重复</el-tag>
                </div>
              </template>
            </el-table-column>
            <el-table-column prop="model" label="型号" min-width="115" />
            <el-table-column label="数量" width="90" align="center">
              <template #default="{ row }"><el-tag v-if="row.quantity === null" type="warning" size="small">待核对</el-tag><strong v-else class="stock-number">{{ row.quantity }}</strong></template>
            </el-table-column>
            <el-table-column prop="section" label="工段" min-width="105" />
            <el-table-column prop="location" label="放置位置" min-width="165" />
            <el-table-column label="操作" :width="manager ? 124 : 78">
              <template #default="{ row }">
                <div class="ledger-row-actions">
                  <el-button v-if="manager && !row.deletedAt" link type="primary" :disabled="loading || loadError" @click="editEntry(row)">编辑</el-button>
                  <el-button link type="primary" @click="openDetail(row)">详情</el-button>
                  <el-button v-if="manager && row.deletedAt" link type="primary" :disabled="loading || loadError" @click="confirmRecycle([row], true)">恢复</el-button>
                </div>
              </template>
            </el-table-column>
          </el-table>
        </div>

        <nav v-if="!appSurface && total" class="pagination-bar ledger-page-bar" aria-label="工具台账分页">
          <el-pagination :current-page="page" :page-size="pageSize" :total="total" :disabled="loading || selectingAll" :page-sizes="[20, 30, 50, 100]" layout="sizes, prev, pager, next" :pager-count="5" @update:current-page="load($event, appliedFilters)" @update:page-size="changePageSize" />
        </nav>
        <nav v-if="appSurface && total > pageSize" class="ledger-pagination" aria-label="工具台账分页">
          <el-button :disabled="page <= 1 || loading" @click="load(page - 1, appliedFilters)">上一页</el-button>
          <span>{{ page }} / {{ Math.ceil(total / pageSize) }}</span>
          <el-button :disabled="page * pageSize >= total || loading" @click="load(page + 1, appliedFilters)">下一页</el-button>
        </nav>
      </section>
    </div>

    <el-dialog v-model="detailVisible" title="工具详情" width="min(620px, 94vw)" append-to-body>
      <template v-if="detail">
        <div class="ledger-detail-heading">
          <h3>{{ detail.name }}</h3>
          <el-tag :type="detail.deletedAt || !detail.active ? 'info' : 'success'">{{ detail.deletedAt ? '已删除' : detail.active ? '在用' : '已停用' }}</el-tag>
        </div>
        <dl class="ledger-detail-fields">
          <div><dt>工段</dt><dd>{{ detail.section }}</dd></div>
          <div><dt>型号</dt><dd>{{ detail.model || '—' }}</dd></div>
          <div><dt>数量</dt><dd>{{ detail.quantity ?? '待核对' }}</dd></div>
          <div><dt>放置位置</dt><dd>{{ detail.location }}</dd></div>
          <div class="ledger-detail-wide"><dt>备注</dt><dd>{{ detail.notes || '—' }}</dd></div>
        </dl>
        <p v-if="detail.duplicateCandidate"><el-tag type="warning" size="small">疑似重复</el-tag></p>
        <p v-if="detail.deletedAt" class="deleted-at">删除时间 {{ formatDeletedAt(detail.deletedAt) }}</p>
      </template>
      <template #footer v-if="manager && detail">
        <div class="ledger-actions ledger-detail-actions">
          <el-button v-if="detail.deletedAt" type="primary" :disabled="loading || loadError" @click="confirmRecycle([detail], true)">恢复</el-button>
          <el-button v-else type="danger" plain :disabled="loading || loadError" @click="confirmRecycle([detail])">删除</el-button>
        </div>
      </template>
    </el-dialog>

    <el-dialog v-model="recycleVisible" :title="restoring ? '恢复工具' : '删除工具'" width="min(520px, 94vw)" append-to-body
      :close-on-click-modal="!recycleBusy" :close-on-press-escape="!recycleBusy" :show-close="!recycleBusy">
      <p>{{ restoring ? '工具将恢复至删除前的台账状态。' : '所选工具将移入回收站，可从台账状态中的「回收站」恢复。' }}</p>
      <ul class="recycle-items"><li v-for="row in recycleRows.slice(0, 12)" :key="row.id">{{ row.name }} · {{ row.section }} · {{ row.location }}</li></ul>
      <p v-if="recycleRows.length > 12">另有 {{ recycleRows.length - 12 }} 条，共 {{ recycleRows.length }} 条。</p>
      <el-alert v-if="recycleError" :title="recycleError" type="error" :closable="false" />
      <template #footer>
        <el-button :disabled="recycleBusy" @click="recycleVisible = false">取消</el-button>
        <el-button :type="restoring ? 'primary' : 'danger'" :loading="recycleBusy" :disabled="recycleStale" @click="submitRecycle">{{ restoring ? '确认恢复' : `确认删除 ${recycleRows.length} 条` }}</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="editVisible" :title="draft.id ? '编辑工具' : '新增工具'" width="min(540px, 94vw)" :close-on-click-modal="false" :close-on-press-escape="!saving" :show-close="!saving" :before-close="closeEditor">
      <el-form v-if="editVisible" label-position="top" :disabled="saving" @submit.prevent="save">
        <div class="ledger-form-fields">
          <el-form-item label="工段" required><el-input v-model="draft.section" maxlength="80" /></el-form-item>
          <el-form-item label="工具名称" required><el-input v-model="draft.name" maxlength="180" /></el-form-item>
          <el-form-item label="型号"><el-input v-model="draft.model" maxlength="180" /></el-form-item>
          <el-form-item label="数量">
            <el-input-number v-model="draft.quantity" :min="0" :max="999999" :step="1" step-strictly :controls="false" placeholder="留空表示待核对" />
          </el-form-item>
          <el-form-item label="放置位置" required><el-input v-model="draft.location" maxlength="200" /></el-form-item>
          <el-form-item label="台账状态">
            <el-select v-model="draft.active"><el-option label="在用" :value="true" /><el-option label="停用" :value="false" /></el-select>
          </el-form-item>
        </div>
        <el-form-item label="备注"><el-input v-model="draft.notes" type="textarea" maxlength="600" /></el-form-item>
        <el-checkbox v-if="draft.duplicateCandidate" v-model="draft.clearDuplicate">已核对这条疑似重复记录</el-checkbox>
        <el-alert v-if="saveError" :title="saveError" type="error" :closable="false" />
        <div class="dialog-actions"><el-button :disabled="saving" @click="closeEditor()">取消</el-button><el-button type="primary" native-type="submit" :loading="saving">保存</el-button></div>
      </el-form>
    </el-dialog>

    <el-dialog v-model="importVisible" title="导入工具台账" width="min(930px, 94vw)" :close-on-click-modal="!importing" :close-on-press-escape="!importing" :show-close="!importing">
      <label class="file-choice">选择 Excel 台账 <input :key="fileInputKey" type="file" accept=".xlsx" :disabled="importing" @change="selectFile" /></label>
      <el-alert v-if="importError" :title="importError" type="error" :closable="false" />
      <p v-if="importing && !preview" role="status">正在读取台账…</p>
      <template v-if="preview">
        <p class="import-count">读取 {{ preview.rows.length }} 行，{{ preview.errors.length }} 行错误，{{ unknownCount }} 行数量待核对，{{ duplicateCount }} 行疑似重复。</p>
        <el-alert v-if="preview.imported" title="这份文件已经导入" type="info" :closable="false" />
        <ul v-if="preview.errors.length" class="import-errors"><li v-for="(problem, index) in preview.errors" :key="index">{{ problem.sheet }} {{ problem.row ? '第 ' + problem.row + ' 行' : '' }} · {{ problem.message }}</li></ul>
        <el-checkbox v-if="reviewRows.length" v-model="previewWarningsOnly">只看待核对行</el-checkbox>
        <el-table :data="previewWarningsOnly ? reviewRows : preview.rows" height="320" empty-text="没有待核对行">
          <el-table-column label="原表行" width="105"><template #default="{ row }">{{ row.sheet }} · {{ row.row }}</template></el-table-column>
          <el-table-column prop="section" label="工段" min-width="85" />
          <el-table-column prop="name" label="名称" min-width="125" />
          <el-table-column prop="model" label="型号" min-width="100" />
          <el-table-column prop="location" label="放置位置" min-width="160" />
          <el-table-column label="数量" width="115"><template #default="{ row }">{{ row.quantity ?? (row.rawQuantity || '空白') }}</template></el-table-column>
          <el-table-column label="待核对" width="125">
            <template #default="{ row }">{{ [row.quantity === null && '数量', row.duplicateCandidate && '疑似重复'].filter(Boolean).join('、') }}</template>
          </el-table-column>
        </el-table>
        <el-checkbox v-if="reviewRows.length && !preview.imported" v-model="acknowledged">确认保留待核对记录及原始行</el-checkbox>
      </template>
      <template #footer>
        <el-button :disabled="importing" @click="importVisible = false">关闭</el-button>
        <el-button type="primary" :loading="importing && Boolean(preview)" :disabled="!canImport" @click="commitImport">确认入账</el-button>
      </template>
    </el-dialog>

  </main>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { office, saveBlob } from '../api/office'
import { isAppSurface } from '../app/surface.mjs'
import { useAppPullRefresh } from '../app/pull-refresh.mjs'

const api = '/tool-ledger'
const appSurface = isAppSurface()
const pageSize = ref(appSurface ? 20 : 30)
const defaultFilters = { q: '', section: '', location: '', status: 'active' }
const filters = reactive({ ...defaultFilters })
const rows = ref([])
const locations = ref([])
const page = ref(1)
const total = ref(0)
const canManage = ref(false)
const loading = ref(false)
const loadError = ref(false)
const exporting = ref(false)
const manager = computed(() => !appSurface && canManage.value)
const sections = computed(() => [...new Set(locations.value.map(item => item.section))])
const places = computed(() => [...new Set(locations.value.filter(item => !filters.section || item.section === filters.section).map(item => item.location))])
const hasActiveFilters = computed(() => Object.keys(defaultFilters).some(key => filters[key] !== defaultFilters[key]))
const appliedFilters = ref({ ...filters })
const viewingRecycle = computed(() => manager.value && appliedFilters.value.status === 'recycled')
const selection = ref(new Map())
const filteredSelection = ref(null)
const selectingAll = ref(false)
const selectionLocked = computed(() => loading.value || loadError.value || selectingAll.value)
const selectedOnPage = computed(() => rows.value.filter(row => selection.value.has(row.id)).length)
const pageAllSelected = computed(() => selectedOnPage.value > 0 && selectedOnPage.value === rows.value.length)
const pageSomeSelected = computed(() => selectedOnPage.value > 0 && !pageAllSelected.value)
const allFilteredSelected = computed(() => selection.value.size > 0 &&
  (filteredSelection.value ? selection.value.size === filteredSelection.value.revisions.size
    : pageAllSelected.value && rows.value.length === total.value))
let listRequest
let selectionRequest

function filterKey({ q, section, location, status }) {
  return JSON.stringify([q.trim(), section, location, status])
}

function clearSelection() {
  selectionRequest?.abort()
  selectingAll.value = false
  filteredSelection.value = null
  selection.value = new Map()
}

function changeSelection(targets, checked) {
  if (selectionLocked.value) return
  for (const row of targets) {
    if (checked) {
      if (!selection.value.has(row.id)) selection.value.set(row.id, row)
    } else {
      selection.value.delete(row.id)
    }
  }
  if (!selection.value.size) filteredSelection.value = null
}

function matchesCurrentPage(revisions) {
  return revisions.size === total.value && rows.value.every(row => revisions.get(row.id) === row.revision)
}

function invalidateSelection() {
  clearSelection()
  ElMessage.warning('筛选结果已变化，已取消原勾选，请重新选择')
}

async function selectAllFiltered() {
  if (selectionLocked.value || !manager.value || viewingRecycle.value) return
  const { q, section, location, status } = appliedFilters.value
  const params = { q, section, location, status }
  const request = new AbortController()
  selectionRequest = request
  selectingAll.value = true
  try {
    const { data } = await office.get(api + '/selection', { params, signal: request.signal, validationRequest: true })
    if (request.signal.aborted) return
    const revisions = new Map(data.rows.map(row => [row.id, row.revision]))
    if (!matchesCurrentPage(revisions)) {
      invalidateSelection()
      await load(page.value, appliedFilters.value)
      return
    }
    filteredSelection.value = { filters: params, fingerprint: data.fingerprint, revisions }
    selection.value = new Map(data.rows.map(row => [row.id, row]))
  } catch (error) {
    if (!request.signal.aborted) ElMessage.warning(error.response?.data?.msg || '全选失败，请重试')
  } finally {
    if (!request.signal.aborted) selectingAll.value = false
  }
}

async function load(nextPage = page.value, currentFilters = filters) {
  listRequest?.abort()
  const request = new AbortController()
  listRequest = request
  if (filterKey(currentFilters) !== filterKey(appliedFilters.value)) clearSelection()
  loading.value = true
  loadError.value = false
  const params = { ...currentFilters, page: nextPage, size: pageSize.value }
  try {
    const { data } = await office.get(api, { params, signal: request.signal, validationRequest: true })
    if (request.signal.aborted) return
    rows.value = data.rows
    locations.value = data.locations
    total.value = data.total
    page.value = data.page
    canManage.value = data.canManage
    appliedFilters.value = params
    if (filteredSelection.value && !matchesCurrentPage(filteredSelection.value.revisions)) invalidateSelection()
  } catch {
    if (!request.signal.aborted) loadError.value = true
  } finally {
    if (!request.signal.aborted) loading.value = false
  }
}

function changeSection() {
  filters.location = ''
  return load(1)
}
function changeStatus() {
  filters.section = ''
  return changeSection()
}
function resetFilters() {
  Object.assign(filters, defaultFilters)
  return load(1)
}
function changePageSize(size) {
  pageSize.value = size
  return load(1, appliedFilters.value)
}
onMounted(() => {
  window.addEventListener('beforeunload', protectDraft)
  void load()
})
onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', protectDraft)
  listRequest?.abort()
  selectionRequest?.abort()
})
useAppPullRefresh(() => load(page.value, appliedFilters.value))

async function exportLedger() {
  exporting.value = true
  try {
    const blob = await office.get(api + '/export', { params: appliedFilters.value, responseType: 'blob' })
    saveBlob(blob, '原粮车间工具台账.xlsx')
  } catch {
    // The API client displays export errors.
  } finally {
    exporting.value = false
  }
}

const detail = ref(null)
const detailVisible = ref(false)
function openDetail(row) {
  detail.value = row
  detailVisible.value = true
}

const recycleRows = ref([])
const restoring = ref(false)
const recycleVisible = ref(false)
const recycleBusy = ref(false)
const recycleError = ref('')
const recycleStale = ref(false)
const recycleSnapshot = ref(null)
function confirmRecycle(targets, restore = false, snapshot = null) {
  recycleRows.value = [...targets]
  restoring.value = restore
  recycleStale.value = false
  recycleSnapshot.value = snapshot && { filters: snapshot.filters, fingerprint: snapshot.fingerprint }
  recycleError.value = ''
  recycleVisible.value = true
}

async function submitRecycle() {
  if (recycleBusy.value || recycleStale.value || !manager.value) return
  recycleBusy.value = true
  recycleError.value = ''
  const entries = recycleRows.value.map(({ id, revision }) => ({ id, revision }))
  try {
    if (restoring.value) {
      const [{ id, revision }] = entries
      await office.post(`${api}/${id}/restore`, { revision }, { validationRequest: true })
    } else {
      const snapshot = recycleSnapshot.value || undefined
      await office.post(api + '/recycle', { entries, snapshot }, { validationRequest: true })
    }
    recycleVisible.value = detailVisible.value = false
    clearSelection()
    ElMessage.success(restoring.value ? '已恢复工具' : `已将 ${entries.length} 条工具移入回收站`)
    await load(page.value, appliedFilters.value)
  } catch (error) {
    recycleError.value = error.response?.data?.msg || '操作失败，请重试'
    if (error.response?.status === 409) {
      recycleStale.value = true
      clearSelection()
      detailVisible.value = false
      await load(page.value, appliedFilters.value)
    }
  } finally {
    recycleBusy.value = false
  }
}

const editVisible = ref(false)
const draft = ref({})
const saving = ref(false)
const saveError = ref('')
let draftBaseline = '', confirmingDiscard = false

const hasDraftChanges = () => editVisible.value && JSON.stringify(draft.value) !== draftBaseline

async function allowLeaveDraft() {
  if (saving.value || confirmingDiscard) return false
  if (!hasDraftChanges()) return true
  confirmingDiscard = true
  try {
    await ElMessageBox.confirm('放弃修改？', '工具台账', { confirmButtonText: '放弃', cancelButtonText: '继续编辑' })
    return true
  } catch { return false }
  finally { confirmingDiscard = false }
}

async function closeEditor(done = () => { editVisible.value = false }) {
  if (await allowLeaveDraft()) done()
}

function protectDraft(event) {
  if (!saving.value && !hasDraftChanges()) return
  event.preventDefault()
  event.returnValue = ''
}

onBeforeRouteLeave(allowLeaveDraft)

function editEntry(row) {
  if (!manager.value || saving.value) return
  detailVisible.value = false
  draft.value = row
    ? { ...row, active: Boolean(row.active), clearDuplicate: false }
    : { section: filters.section, name: '', model: '', quantity: null, location: filters.location, notes: '', active: true }
  draftBaseline = JSON.stringify(draft.value)
  saveError.value = ''
  editVisible.value = true
}

async function save() {
  if (!manager.value || saving.value) return
  saving.value = true
  saveError.value = ''
  const entry = { ...draft.value, quantity: draft.value.quantity ?? null }
  try {
    if (entry.id) await office.patch(api + '/' + entry.id, entry, { validationRequest: true })
    else await office.post(api, entry, { validationRequest: true })
    editVisible.value = false
    ElMessage.success('工具台账已保存')
    await load(page.value, appliedFilters.value)
  } catch (error) {
    saveError.value = error.response?.data?.msg || '保存失败，请重试'
  } finally {
    saving.value = false
  }
}

const importVisible = ref(false)
const importFile = ref(null)
const fileInputKey = ref(0)
const preview = ref(null)
const previewWarningsOnly = ref(true)
const acknowledged = ref(false)
const importing = ref(false)
const importError = ref('')
const reviewRows = computed(() => preview.value?.rows.filter(row => row.quantity === null || row.duplicateCandidate) || [])
const unknownCount = computed(() => reviewRows.value.filter(row => row.quantity === null).length)
const duplicateCount = computed(() => reviewRows.value.filter(row => row.duplicateCandidate).length)
const canImport = computed(() => preview.value?.rows.length && !preview.value.errors.length
  && !preview.value.imported && !importing.value && (!reviewRows.value.length || acknowledged.value))

function openImport() {
  fileInputKey.value++
  importFile.value = null
  preview.value = null
  importError.value = ''
  importVisible.value = true
}

async function selectFile(event) {
  importFile.value = event.target.files[0]
  preview.value = null
  importError.value = ''
  acknowledged.value = false
  if (!importFile.value) return
  const form = new FormData()
  form.append('file', importFile.value)
  importing.value = true
  try {
    const { data } = await office.post(api + '/import/preview', form, { validationRequest: true })
    preview.value = data
    previewWarningsOnly.value = data.rows.some(row => row.quantity === null || row.duplicateCandidate)
  } catch (error) {
    importError.value = error.response?.data?.msg || '读取台账失败，请重试'
  } finally {
    importing.value = false
  }
}

async function commitImport() {
  if (!canImport.value) return
  const form = new FormData()
  form.append('file', importFile.value)
  form.append('fileHash', preview.value.fileHash)
  form.append('acknowledged', String(acknowledged.value))
  importing.value = true
  importError.value = ''
  try {
    const { data } = await office.post(api + '/import/commit', form, { validationRequest: true })
    importVisible.value = false
    ElMessage.success(data.alreadyImported ? '这份文件已经导入' : `已导入 ${data.rowCount} 条工具记录`)
    await resetFilters()
  } catch (error) {
    importError.value = error.response?.data?.msg || '导入失败，请重试'
  } finally {
    importing.value = false
  }
}

function formatDeletedAt(value) {
  return new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', dateStyle: 'short', timeStyle: 'short' }).format(new Date(value))
}
</script>

<style scoped>
.tool-ledger { color: #273849; }
.ledger-content { display: grid; gap: 14px; }
.ledger-actions, .ledger-pagination { display: flex; align-items: center; gap: 12px; }
.ledger-actions { flex-wrap: wrap; gap: 8px; }
.ledger-results { min-width: 0; }
.ledger-filters { display: grid; grid-template-columns: minmax(160px, 1.5fr) minmax(90px, .8fr) minmax(105px, 1fr) minmax(86px, .65fr) auto; gap: 12px; align-items: end; margin: 0; }
.ledger-filters :deep(.el-select) { width: 100%; }
.filter-actions :deep(.el-button + .el-button) { margin-left: 0; }
.ledger-toolbar { flex-wrap: wrap; gap: 12px; }
.ledger-table-name { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 8px; }
.ledger-name-link { padding: 0; border: 0; background: none; color: inherit; font: inherit; font-weight: 700; text-align: start; overflow-wrap: anywhere; cursor: pointer; }
.ledger-name-link:hover { color: var(--brand); text-decoration: underline; }
.ledger-row-actions, .ledger-selection, .ledger-detail-heading { display: flex; align-items: center; gap: 8px; }
.ledger-row-actions { flex-wrap: nowrap; white-space: nowrap; }
.ledger-row-actions :deep(.el-button + .el-button), .ledger-selection :deep(.el-button + .el-button) { margin-left: 0; }
:global(#app .ledger-row-actions .el-button.is-link) { min-width: 0; padding-inline: 3px; }
.ledger-selection { padding: 8px 20px; font-size: 13px; background: var(--brand-soft); flex-wrap: wrap; }
.ledger-selection :deep(.el-checkbox) { margin-right: 0; }
.ledger-detail-heading { justify-content: space-between; }
.ledger-detail-heading h3 { margin: 0; overflow-wrap: anywhere; }
.ledger-detail-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; padding: 14px; background: var(--surface-muted, #f6f8fa); border-radius: 8px; }
.ledger-detail-fields dt { color: var(--muted); font-size: 12px; }
.ledger-detail-fields dd { margin: 4px 0 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.ledger-detail-wide { grid-column: 1 / -1; }
.ledger-detail-actions { justify-content: flex-end; }
.recycle-items { max-height: 36vh; overflow: auto; overflow-wrap: anywhere; padding-left: 22px; }
.ledger-table :deep(.el-scrollbar__wrap:focus-visible) { outline: 2px solid var(--brand); outline-offset: -2px; }
.ledger-page-bar { align-items: flex-end; }
.deleted-at { color: #4d6172; font-size: 13px; }
.ledger-pagination { justify-content: center; padding-top: 14px; font-variant-numeric: tabular-nums; }
.ledger-form-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 16px; }
.ledger-form-fields :deep(.el-input-number) { width: 100%; }
.dialog-actions { display: flex; justify-content: flex-end; margin-top: 16px; gap: 8px; }
.ledger-actions :deep(.el-button + .el-button), .dialog-actions :deep(.el-button + .el-button) { margin-left: 0; }
.file-choice { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.file-choice input { width: min(330px, 100%); }
.import-errors { max-height: 230px; overflow: auto; padding-left: 24px; }
.is-app .ledger-filters { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; padding: 12px; align-items: stretch; }
.is-app .ledger-keyword { grid-column: span 2; }
.is-app .tool-search-submit { margin: 0; min-height: 44px; }
.tool-result-count { margin: 0 2px 9px; color: #516070; font-size: 13px; font-variant-numeric: tabular-nums; }
.tool-cards { list-style: none; display: grid; gap: 9px; margin: 0; padding: 0; }
.tool-cards li { min-width: 0; }
.tool-card {
  display: block; width: 100%; padding: 0; border: 1px solid #e0e6ee; border-radius: 13px;
  background: #fff; color: #24364a; font: inherit; text-align: start; overflow-wrap: anywhere;
  cursor: pointer; box-shadow: 0 1px 3px #20364d08;
}
.tool-card:focus-visible { outline: 2px solid var(--brand, #be203b); outline-offset: 2px; }
.tool-card:active { background: #f5f8fb; }
.tool-card-main { display: grid; grid-template-columns: minmax(0, 1fr) auto 13px; align-items: center; gap: 10px; padding: 12px 13px; }
.tool-card-identity { min-width: 0; }
.tool-card-name { display: block; font-size: 16px; line-height: 1.4; }
.tool-card-meta { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 8px; margin-top: 4px; color: #526479; font-size: 12px; line-height: 1.45; }
.tool-card-warning { color: #874c07; }
.tool-card-quantity { display: grid; min-width: 50px; min-height: 43px; padding: 4px 6px; align-content: center; justify-items: center; gap: 2px; border-radius: 8px; background: #eff3f8; color: #4b6076; font-size: 11px; line-height: 1.2; white-space: nowrap; }
.tool-card-quantity strong { color: #263e58; font-size: 19px; line-height: 1; font-variant-numeric: tabular-nums; }
.tool-card-quantity.needs-review { background: #fff4e3; color: #805017; }
.tool-card-quantity.needs-review strong { color: #805017; font-size: 13px; }
.tool-card-arrow { color: #8291a4; }
.tool-card-location { display: flex; align-items: baseline; justify-content: space-between; flex-wrap: wrap; gap: 3px 12px; margin: 0 13px; padding: 8px 0; border-top: 1px solid #edf0f5; color: #384c63; font-size: 13px; line-height: 1.45; }
.tool-card-place { display: inline-flex; gap: 5px; min-width: 0; align-items: baseline; }
.tool-card-place .el-icon { flex: none; align-self: flex-start; margin-top: .22em; color: #627c99; }
.tool-card-section { color: #53657a; font-size: 12px; }
@media (max-width: 760px) {
  .ledger-filters { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .ledger-keyword { grid-column: 1 / -1; }
  .ledger-page-bar { align-items: flex-start; }
}
</style>
