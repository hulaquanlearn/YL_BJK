<template>
  <section class="field-spare-count" aria-label="备件盘点">
    <FireCamera v-if="appSurface" ref="camera" :disabled="!form.workshop || saving || recognizing" guide="一次拍一张账务卡，拍清物料号、单位和数字转轮的完整一排。" @capture="captureCard" />
    <FireCamera v-if="appSurface" ref="itemCamera" :disabled="!form.workshop || saving || recognizing" guide="" @capture="captureItemPhoto" />
    <input v-else ref="itemFile" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" hidden @change="captureItemPhoto" />
    <button v-if="appSurface" type="button" class="count-camera" :disabled="!form.workshop || saving || recognizing" @click="camera?.open()"><el-icon><Camera /></el-icon>{{ recognizing ? '识别中…' : '识别账务卡' }}</button>

    <div v-if="photoUrl" class="count-photo-review">
      <header>
        <el-image :src="photoUrl" :preview-src-list="[photoUrl]" preview-teleported fit="cover" alt="本次账务卡照片" />
        <strong>{{ recognizing ? '正在读取照片' : saving ? '正在保存盘点' : '账务卡核对' }}</strong>
        <button v-if="recognizing" type="button" class="count-link" @click="stopRecognition">停止等待</button>
        <button v-else type="button" class="count-link" :disabled="saving" @click="clearPhoto">取消本张</button>
      </header>
      <p v-if="recognitionError" role="alert">{{ recognitionError }}</p>
      <button v-if="recognitionError && !recognizing" type="button" class="count-link" :disabled="saving" @click="recognize">重新识别</button>
      <template v-if="recognition">
        <p v-if="recognition.message">{{ recognition.message }}</p>
        <dl>
          <div v-if="recognition.materialCode"><dt>卡片编码</dt><dd>{{ recognition.materialCode }}</dd></div>
          <div v-if="recognition.materialName"><dt>卡片名称</dt><dd>{{ recognition.materialName }}</dd></div>
          <div v-if="recognition.counterDigits"><dt>转轮显示</dt><dd><strong>{{ recognition.counterDigits }}</strong> {{ recognition.unit }}</dd></div>
          <div v-else-if="recognition.quantityText"><dt>{{ recognition.quantityLabel || '卡片数量' }}</dt><dd>{{ recognition.quantityText }} {{ recognition.unit }}</dd></div>
        </dl>
        <template v-if="matchedPart && validStockCount(suggestedQuantity) && unitsCompatible">
          <p>匹配到 {{ matchedPart.materialDesc }}。现场清点后，确认数量一致再带入。</p>
          <el-button size="small" type="primary" :disabled="saving" @click="applyRecognizedCount">{{ draft.has(partId(matchedPart)) ? '替换为 ' : '确认带入 ' }}{{ suggestedQuantity }} {{ matchedPart.unit || '个' }}</el-button>
        </template>
        <template v-else>
          <p v-if="matchedPart && !unitsCompatible">请核对单位，现场清点后按台账单位填写。</p>
          <p v-else-if="!validStockCount(suggestedQuantity)">没有识别到明确的转轮数或实盘数，请现场清点后填写。</p>
          <p v-else-if="!candidateLoading">当前范围未找到唯一编码，请核对卡片并手工选择备件。</p>
          <button v-if="recognition.materialCode || recognition.materialName" type="button" class="count-link" :disabled="saving" @click="findRecognizedPart">查找此备件</button>
        </template>
      </template>
    </div>
    <p v-else-if="recognitionError" class="count-field-error" role="alert">{{ recognitionError }}</p>

    <form class="count-search" role="search" @submit.prevent="loadParts">
      <input v-model.trim="keyword" type="search" :disabled="!form.workshop || saving" aria-label="搜索备件编码或名称" placeholder="搜索编码或名称" />
      <button type="submit" :disabled="!form.workshop || saving">搜索</button>
      <button type="button" :disabled="saving || recognizing" :aria-label="workshopName ? workshopName+'，盘点范围' : '盘点范围'" :aria-expanded="settingsOpen" aria-controls="field-count-scope" @click="settingsOpen = !settingsOpen">{{ workshopName || '范围' }}</button>
    </form>
    <section v-show="settingsOpen" id="field-count-scope" class="count-scope" aria-label="盘点范围">
      <label v-if="admin">车间
        <select :value="form.workshop" :disabled="saving || recognizing" @change="changeWorkshop($event.target)"><option value="" disabled>请选择目标车间</option><option v-for="workshop in workshops" :key="workshop.code" :value="workshop.code">{{ workshop.name }}</option></select>
      </label>
      <div v-else class="count-scope-workshop"><span>车间</span><strong>{{ workshopName }}</strong></div>
      <label>盘点日期<input v-model="form.date" type="date" :disabled="saving || recognizing" /></label>
      <label v-if="!usesTextPartLocation(form.workshop) && areas.length">货区
        <select :value="form.area" :disabled="saving || recognizing" @change="changeArea($event.target)"><option value="">全部货区</option><option v-for="area in areas" :key="area">{{ area }}</option></select>
      </label>
      <label v-if="!usesTextPartLocation(form.workshop) && shelves.length">货架
        <el-select :model-value="form.shelves" multiple collapse-tags placeholder="全部货架" :disabled="saving || recognizing" @change="changeShelves">
          <el-option v-for="shelf in shelves" :key="shelf" :label="shelf + ' 号架'" :value="shelf" />
        </el-select>
      </label>
      <button v-if="scopeError" type="button" class="count-link count-scope-retry" @click="loadScope">重试货区和货架</button>
    </section>
    <div v-if="candidateError" class="count-field-error" role="alert">{{ candidateError }} <button class="count-link" type="button" @click="loadParts">重试</button></div>
    <p v-else-if="candidateLoading" role="status">正在查找备件…</p>
    <p v-else-if="!displayParts.length" role="status">{{ form.workshop ? '没有找到备件' : admin ? '请选择盘点车间' : '当前账号未分配盘点车间' }}</p>
    <div v-else class="count-field-parts">
      <article v-for="part in displayParts.slice(0, visibleLimit)" :id="'count-part-'+partId(part)" :key="partId(part)" class="count-field-item">
        <h3>{{ part.materialDesc }}</h3>
        <p>{{ part.materialCode }}<template v-if="partLocation(part)"> · {{ partLocation(part) }}</template></p>
        <div v-if="quLedger" class="count-ledger-fields">
          <label>账面数量
            <input type="number" min="0" :max="maximumCount" step="1" inputmode="numeric" data-count-field="bookStock" :disabled="saving" :value="ledgerValue(part, 'bookStock')" :aria-label="part.materialCode + ' 账面数量'" :aria-invalid="hasRowError(part,'bookStock') || undefined" :aria-describedby="errorDescription(part,'bookStock')" @input="setLedgerField(part, 'bookStock', $event.target.value)" />
          </label>
          <label>实盘数量
            <input type="number" min="0" :max="maximumCount" step="1" inputmode="numeric" data-count-field="actualStock" :disabled="saving" :value="ledgerValue(part, 'actualStock')" :aria-label="part.materialCode + ' 实盘数量'" :aria-invalid="hasRowError(part,'actualStock') || undefined" :aria-describedby="errorDescription(part,'actualStock')" placeholder="填写" @input="setCount(part, $event.target.value)" />
          </label>
          <label v-if="difference(part) !== null && difference(part) !== 0" class="count-difference-reason">差异原因
            <textarea rows="2" maxlength="500" required data-count-field="differenceReason" :disabled="saving" :value="ledgerValue(part, 'differenceReason')" :aria-label="part.materialCode + ' 差异原因'" :aria-invalid="hasRowError(part,'differenceReason') || undefined" :aria-describedby="errorDescription(part,'differenceReason')" @input="setLedgerField(part, 'differenceReason', $event.target.value)" />
          </label>
        </div>
        <div v-else class="count-quantity">
          <span class="count-book">账面 <strong>{{ part.totalStock }}</strong> {{ part.unit || '个' }}</span>
          <label><span>实盘</span><input type="number" min="0" step="any" inputmode="decimal" data-count-field="actualStock" :disabled="saving" :value="draft.get(partId(part))?.actualStock ?? ''" :aria-label="part.materialCode + ' 实盘数量'" :aria-invalid="hasRowError(part,'actualStock') || undefined" :aria-describedby="errorDescription(part,'actualStock')" placeholder="填写" @input="setCount(part, $event.target.value)" /><span>{{ part.unit || '个' }}</span></label>
        </div>
        <p v-if="rowError?.id===partId(part) && rowError.field!=='photo'" :id="'count-error-'+partId(part)" class="count-row-error" role="alert">{{ rowError.message }}</p>
        <div v-if="(quLedger && draft.has(partId(part))) || difference(part) !== null" class="count-item-actions">
          <button v-if="quLedger && draft.has(partId(part))" type="button" class="count-link count-clear" aria-label="清空本项填写" :disabled="saving" @click="clearLedgerRow(part)">清空</button>
          <span v-if="difference(part) !== null" :class="{ 'has-difference': difference(part) !== 0 }">{{ difference(part) ? (quLedger ? '差异数 ' : '差异 ') + difference(part) : '账实一致' }}</span>
        </div>
        <div class="count-item-photo">
          <template v-if="itemPhotos.has(partId(part))">
            <el-image :src="itemPhotos.get(partId(part)).url" :preview-src-list="[itemPhotos.get(partId(part)).url]" preview-teleported fit="cover" alt="盘点照片" />
            <span v-if="appSurface" class="count-photo-state" role="status">已拍</span>
            <button type="button" class="count-link" aria-label="移除照片" :disabled="saving || recognizing" @click="removeItemPhoto(partId(part))">移除</button>
          </template>
          <button type="button" class="count-link count-item-camera" data-count-field="photo" :disabled="saving || recognizing" :aria-label="part.materialCode + ' 盘点照片'" :aria-describedby="errorDescription(part,'photo')" @click="takeItemPhoto(part)">
            <el-icon><Camera /></el-icon> {{ itemPhotos.has(partId(part)) ? (appSurface ? '重拍' : '更换') : (appSurface ? '拍照 · 选填' : '加照片') }}
          </button>
        </div>
        <p v-if="hasRowError(part,'photo')" :id="'count-error-'+partId(part)" class="count-row-error" role="alert">{{ rowError.message }}</p>
      </article>
      <el-button v-if="displayParts.length > visibleLimit" size="small" @click="visibleLimit += 40">继续显示（剩余 {{ displayParts.length - visibleLimit }} 项）</el-button>
    </div>

    <footer class="count-field-footer">
      <label v-if="remarkOpen" class="count-remark">
        <span>盘点说明 <small>选填</small></span>
        <input v-model="form.remark" maxlength="500" :disabled="saving || recognizing" placeholder="随下一次盘点保存" />
      </label>
      <p v-if="saveError" class="count-field-error" role="alert">{{ saveError }}</p>
      <div class="count-save-actions">
        <span v-if="saveNotice" role="status">{{ saveNotice }}</span>
        <span v-else>{{ quLedger ? '已编辑' : '已填' }} {{ draft.size }} 项</span>
        <button type="button" class="count-link count-remark-toggle" :aria-expanded="remarkOpen" :disabled="saving || recognizing" @click="remarkOpen = !remarkOpen">{{ remarkOpen ? '收起说明' : form.remark.trim() ? '编辑说明' : '添加说明' }}</button>
        <el-button type="primary" :disabled="!form.workshop || !draft.size || recognizing || candidateLoading" :loading="saving" @click="save">保存盘点</el-button>
      </div>
    </footer>
  </section>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef } from 'vue'
import { onBeforeRouteLeave, useRoute } from 'vue-router'
import { ElMessageBox } from 'element-plus'
import FireCamera from '../components/fire/FireCamera.vue'
import { isAppSurface } from '../app/surface.mjs'
import { useAppPullRefresh } from '../app/pull-refresh.mjs'
import { createInventoryOrder, getFilters, getParts, recognizeInventoryCard } from '../api'
import { uploadInventoryCountPhoto } from '../api/inventory-count-photos'
import { getUser } from '../auth'
import { assignedInventoryWorkshop } from '../utils/inventory-scope.mjs'
import { collectParts } from '../utils/collect-parts.mjs'
import { validStockCount } from '../utils/list-view-state.mjs'
import { textPartLocation, usesTextPartLocation } from '../utils/inventory-presentation.mjs'
import { inventoryQuantitiesDiffer } from '../utils/inventory-count.mjs'

const workshops = [
  { code: 'raw_grain', name: '原粮车间' },
  { code: 'qu_making', name: '制曲车间' },
  { code: 'brewing', name: '酿酒车间' }
]
const user = getUser()
const admin = user?.role === 'admin'
const appSurface = isAppSurface()
const route = useRoute()
const assignedWorkshop = assignedInventoryWorkshop(user)
const isWorkshopCode = value => workshops.some(workshop => workshop.code === value)
const initialWorkshop = admin ? (isWorkshopCode(route.query.workshopCode) ? route.query.workshopCode : '') : assignedWorkshop
const currentDate = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10)
const form = reactive({ workshop: initialWorkshop, area: '', shelves: [], date: currentDate(), remark: '' })
const workshopName = computed(() => workshops.find(row => row.code === form.workshop)?.name || '')
const quLedger = computed(() => form.workshop === 'qu_making')
const maximumCount = 2147483647
const settingsOpen = ref(admin && !initialWorkshop)
const remarkOpen = ref(false)
const keyword = ref('')
const parts = ref([])
const draft = reactive(new Map())
const visibleLimit = ref(40)
const areas = ref([])
const shelfMap = ref({})
const scopeError = ref(false)
const candidateLoading = ref(false)
const candidateError = ref('')
const saving = ref(false)
const saveError = ref('')
const saveNotice = ref('')
const rowError = ref(null)
const reviewPart = ref(null)
const camera = ref(null)
const itemCamera = ref(null)
const itemFile = ref(null)
const itemPhotos = reactive(new Map())
let photoItemId = ''
const photo = shallowRef(null)
const photoUrl = ref('')
const recognition = ref(null)
const recognitionError = ref('')
const recognizing = ref(false)
let abortRecognition
let partRequest = 0
let scopeRequest = 0
let inventoryNo = newInventoryNo()
let photoInventoryNo = ''
const partId = part => String(part._id ?? part.id)
const displayParts = computed(() => reviewPart.value && !parts.value.some(part => partId(part) === partId(reviewPart.value))
  ? [reviewPart.value, ...parts.value] : parts.value)
const hasRowError = (part, field) => rowError.value?.id === partId(part) && rowError.value.field === field
const errorDescription = (part, field) => hasRowError(part, field) ? 'count-error-'+partId(part) : undefined

async function showRowError(item, { field, message }) {
  const id = partId(item)
  reviewPart.value = item
  rowError.value = { id, field, message }
  const index = displayParts.value.findIndex(part => partId(part) === id)
  visibleLimit.value = Math.max(visibleLimit.value, index + 1)
  await nextTick()
  const row = document.getElementById('count-part-'+id)
  const input = row?.querySelector(`[data-count-field="${field}"]`)
  input?.focus({ preventScroll: true })
  row?.scrollIntoView({ block: 'center' })
}
const shelves = computed(() => {
  if (form.workshop === 'qu_making') return []
  const values = form.area ? shelfMap.value[form.area] || [] : Object.values(shelfMap.value).flat()
  return [...new Set(values.map(value => Number.parseInt(value, 10)).filter(value => value > 0))].sort((a, b) => a - b)
})
const matchedPart = computed(() => {
  const code = recognition.value?.materialCode
  if (!code) return null
  const matches = parts.value.filter(part => String(part.materialCode || '').trim() === code)
  return matches.length === 1 ? matches[0] : null
})
const suggestedQuantity = computed(() => recognition.value?.counterQuantity ?? recognition.value?.actualQuantity ?? null)
const unitsCompatible = computed(() => {
  if (!matchedPart.value || !recognition.value) return false
  const cardUnit = recognition.value.unit?.trim()
  if (!cardUnit) return recognition.value.counterQuantity === null
  const normalize = unit => /^m$/i.test(unit) ? '米' : unit
  return normalize(cardUnit) === normalize(matchedPart.value.unit || '个')
})

function newInventoryNo() {
  return 'INV-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8)
}
function ledgerDefaults(part) {
  return { bookStock: part.totalStock, actualStock: '', differenceReason: '' }
}
function ledgerValue(part, field) {
  return draft.get(partId(part))?.[field] ?? ledgerDefaults(part)[field]
}
function clearLedgerRow(part) {
  if (saving.value) return
  draft.delete(partId(part))
  if (rowError.value?.id === partId(part) && rowError.value.field !== 'photo') rowError.value = null
  saveNotice.value = ''
  saveError.value = ''
}
function setLedgerField(part, field, value) {
  if (saving.value) return
  saveNotice.value = ''
  saveError.value = ''
  if (rowError.value?.id === partId(part) && rowError.value.field !== 'photo') rowError.value = null
  draft.set(partId(part), { ...part, ...ledgerDefaults(part), ...draft.get(partId(part)), [field]: value })
}
function setCount(part, value) {
  if (saving.value) return
  if (quLedger.value) { setLedgerField(part, 'actualStock', value); return }
  saveNotice.value = ''
  saveError.value = ''
  if (hasRowError(part, 'actualStock')) rowError.value = null
  if (value === '') draft.delete(partId(part))
  else draft.set(partId(part), { ...part, actualStock: value })
}
function difference(part) {
  const row = draft.get(partId(part))
  if (!row) return null
  if (quLedger.value) {
    const actual = quQuantity(row.actualStock)
    const book = quQuantity(row.bookStock)
    return actual === null || book === null ? null : actual - book
  }
  if (!validStockCount(row.actualStock)) return null
  return Number((Number(row.actualStock) - Number(row.totalStock)).toFixed(4))
}
function quQuantity(value) {
  const quantity = Number(value)
  return value != null && String(value).trim() !== '' && Number.isInteger(quantity) && quantity >= 0 && quantity <= maximumCount ? quantity : null
}
function validateLedgerRow(row) {
  const book = quQuantity(row.bookStock), actual = quQuantity(row.actualStock)
  if (book === null) return { field: 'bookStock', message: '账面数须为非负整数' }
  if (actual === null) return { field: 'actualStock', message: '实盘数须为非负整数' }
  const note = row.differenceReason.trim()
  if (book !== actual && (!note || note.length > 500)) return { field: 'differenceReason', message: '填写差异原因' }
  return null
}
async function loadParts() {
  if (!form.workshop) return
  const request = ++partRequest
  const active = () => request === partRequest
  candidateLoading.value = true
  candidateError.value = ''
  rowError.value = null
  reviewPart.value = null
  visibleLimit.value = 40
  parts.value = []
  const params = { sort: 'name', workshopCode: form.workshop, searchKeyword: keyword.value }
  if (form.area) params.warehouseAreaName = form.area
  const shelfFilter = new Set(form.shelves)
  if (shelfFilter.size === 1) params.shelf = form.shelves[0]
  try {
    const rows = await collectParts(getParts, params, active)
    if (rows && active()) parts.value = shelfFilter.size ? rows.filter(part => shelfFilter.has(Number(part.shelf))) : rows
  } catch {
    if (active()) candidateError.value = '备件读取失败。'
  } finally {
    if (active()) candidateLoading.value = false
  }
}
function partLocation(part) {
  return usesTextPartLocation(part.workshopCode || form.workshop) ? textPartLocation(part) : part.locationCode || part.warehouseAreaName
}
async function loadScope() {
  const request = ++scopeRequest
  scopeError.value = false
  if (!form.workshop || usesTextPartLocation(form.workshop)) {
    areas.value = []
    shelfMap.value = {}
    return
  }
  try {
    const result = await getFilters({ workshopCode: form.workshop })
    if (request !== scopeRequest) return
    areas.value = result.data?.areas || []
    shelfMap.value = result.data?.shelfMap || {}
  } catch {
    if (request === scopeRequest) scopeError.value = true
  }
}

async function changeScope(field, next, extra) {
  if (saving.value || JSON.stringify(next) === JSON.stringify(form[field])) return
  if (field === 'workshop' && (!admin || !isWorkshopCode(next))) return
  if (draft.size || photo.value || itemPhotos.size) {
    try {
      await ElMessageBox.confirm('切换范围会清除本次未保存的填写和照片。', '切换盘点范围', { confirmButtonText: '切换', cancelButtonText: '继续盘点' })
    } catch { return }
  }
  clearPhoto()
  clearItemPhotos()
  draft.clear()
  form[field] = next
  Object.assign(form, extra)
  saveError.value = ''
  saveNotice.value = ''
  inventoryNo = newInventoryNo()
  if (field === 'workshop') {
    areas.value = []
    shelfMap.value = {}
    await Promise.all([loadScope(), loadParts()])
  } else await loadParts()
}
async function changeNativeSelect(input, field, extra) {
  const next = input.value
  input.value = form[field]
  await changeScope(field, next, extra)
  if (input.isConnected) input.value = form[field]
}
const changeWorkshop = input => changeNativeSelect(input, 'workshop', { area: '', shelves: [] })
const changeArea = input => changeNativeSelect(input, 'area', { shelves: [] })
const changeShelves = next => changeScope('shelves', [...next], {})

function stopRecognition() {
  abortRecognition?.abort()
  abortRecognition = undefined
  if (recognizing.value) recognitionError.value = '已停止等待，可继续手工填写或重新识别。'
  recognizing.value = false
}
function clearPhoto() {
  stopRecognition()
  if (photoUrl.value) URL.revokeObjectURL(photoUrl.value)
  photoUrl.value = ''
  photo.value = null
  recognition.value = null
  recognitionError.value = ''
  photoInventoryNo = ''
}
function captureCard(event) {
  const file = event.target?.files?.[0]
  if (!form.workshop || !file || saving.value) return
  clearPhoto()
  if (file.size > 8 * 1024 * 1024) {
    recognitionError.value = '照片超过 8 MB，请靠近卡片重新拍摄。'
    return
  }
  photo.value = file
  photoUrl.value = URL.createObjectURL(file)
  photoInventoryNo = newInventoryNo()
  recognize()
}
function takeItemPhoto(part) {
  if (saving.value || recognizing.value) return
  photoItemId = partId(part)
  if (appSurface) itemCamera.value?.open()
  else itemFile.value?.click()
}
function captureItemPhoto(event) {
  const file = event.target?.files?.[0], id = photoItemId
  photoItemId = ''
  if (event.target) event.target.value = ''
  if (!id || !file || saving.value) return
  if (!file.size || file.size > 8 * 1024 * 1024) {
    const part = displayParts.value.find(item => partId(item) === id)
    if (part) void showRowError(part, { field: 'photo', message: '照片限 8 MB' })
    return
  }
  removeItemPhoto(id)
  itemPhotos.set(id, { file, url: URL.createObjectURL(file), photoId: '' })
  saveError.value = ''
}
function removeItemPhoto(id) {
  const previous = itemPhotos.get(id)
  if (previous) URL.revokeObjectURL(previous.url)
  itemPhotos.delete(id)
  if (rowError.value?.id === id && rowError.value.field === 'photo') rowError.value = null
}
function clearItemPhotos() {
  itemCamera.value?.close()
  photoItemId = ''
  for (const id of itemPhotos.keys()) removeItemPhoto(id)
}
async function recognize() {
  if (!form.workshop || !photo.value || recognizing.value || saving.value) return
  const controller = new AbortController()
  abortRecognition = controller
  recognitionError.value = ''
  recognition.value = null
  recognizing.value = true
  const originalParts = new Map(parts.value.map(part => [partId(part), part]))
  try {
    const response = await recognizeInventoryCard(photo.value, form.workshop, { signal: controller.signal })
    if (abortRecognition !== controller) return
    recognition.value = response.data
    if (recognition.value?.materialCode) await findRecognizedPart()
    if (abortRecognition !== controller) return
    const part = matchedPart.value
    const prior = part && originalParts.get(partId(part))
    const stockChanged = prior && inventoryQuantitiesDiffer(prior.totalStock, part.totalStock)
    const validPhotoCount = quLedger.value
      ? quQuantity(recognition.value?.counterQuantity) !== null
      : validStockCount(recognition.value?.counterQuantity)
    if (part && recognition.value?.canAutoCount && unitsCompatible.value && !stockChanged
      && !draft.has(partId(part)) && validPhotoCount) {
      recognizing.value = false
      if (quLedger.value && inventoryQuantitiesDiffer(part.totalStock, recognition.value.counterQuantity)) {
        setCount(part, String(recognition.value.counterQuantity))
        clearPhoto()
        saveNotice.value = '已带入实盘数量。请核对账面数量并填写差异原因。'
        return
      }
      await saveItems([{ ...part, actualStock: recognition.value.counterQuantity }], photoInventoryNo, true)
    }
  } catch (error) {
    if (abortRecognition === controller) recognitionError.value = error.response?.data?.msg || '照片暂未识别成功。'
  } finally {
    if (abortRecognition === controller) {
      abortRecognition = undefined
      recognizing.value = false
    }
  }
}
function findRecognizedPart() {
  keyword.value = recognition.value?.materialCode || recognition.value?.materialName || ''
  return loadParts()
}
function applyRecognizedCount() {
  if (!matchedPart.value || !unitsCompatible.value || !validStockCount(suggestedQuantity.value)) return
  setCount(matchedPart.value, String(suggestedQuantity.value))
  clearPhoto()
}

async function save() {
  if (saving.value || !draft.size || recognizing.value || candidateLoading.value) return
  await saveItems([...draft.values()], inventoryNo)
}
async function saveItems(items, requestNo, fromPhoto = false) {
  saveError.value = ''
  rowError.value = null
  if (!form.workshop) { saveError.value = '请先确认盘点车间。'; return }
  if (!form.date) { saveError.value = '请选择盘点日期。'; return }
  const useLedger = quLedger.value
  const rows = useLedger ? items.map(item => ({ ...ledgerDefaults(item), ...item })) : items
  for (const item of rows) {
    const issue = useLedger ? validateLedgerRow(item) : validStockCount(item.actualStock) ? null
      : { field: 'actualStock', message: '核对实盘数，无库存填 0' }
    if (issue) {
      await showRowError(item, issue)
      return
    }
  }
  const inventoryAllList = rows.map(item => ({
    partId: partId(item), partName: item.materialDesc, materialCode: item.materialCode,
    snapshotStock: Number(item.totalStock), sysStockNum: Number(item.totalStock),
    actualStock: Number(item.actualStock), sysStockUnit: item.unit || '个',
    warehouseAreaName: item.warehouseAreaName, locationCode: item.locationCode, shelf: item.shelf, layer: item.layer,
    ...(useLedger ? {
      bookStock: Number(item.bookStock),
      differenceReason: Number(item.bookStock) !== Number(item.actualStock) ? item.differenceReason.trim() : ''
    } : {})
  }))
  saving.value = true
  let photoFailed
  try {
    const photos = []
    for (const item of rows) {
      const inventoryId = partId(item)
      const evidence = itemPhotos.get(inventoryId)
      if (!evidence) continue
      if (!evidence.photoId) {
        try {
          const response = await uploadInventoryCountPhoto(inventoryId, evidence.file)
          evidence.photoId = response.data.photoId
        } catch {
          photoFailed = item
          return
        }
      }
      photos.push({ inventoryId, photoId: evidence.photoId })
    }
    await createInventoryOrder({
      inventoryNo: requestNo, inventoryDate: form.date, inventoryRemark: form.remark.trim(), workshopCode: form.workshop,
      filterParams: {
        source: /DigitalWorkbenchAndroid\//.test(navigator.userAgent) ? 'android' : 'web',
        workshopCode: form.workshop, scopeType: form.shelves.length ? 'shelf' : form.area ? 'area' : 'all',
        warehouseAreaName: form.area, shelves: [...form.shelves], ...(useLedger ? { quLedger: true } : {})
      },
      inventoryAllList,
      ...(photos.length ? { photos } : {}),
      abnormalList: inventoryAllList.filter(item => inventoryQuantitiesDiffer(item.sysStockNum, item.actualStock))
    })
    for (const item of rows) removeItemPhoto(partId(item))
    saveNotice.value = fromPhoto
      ? `已盘点 ${items[0].materialCode} · ${items[0].actualStock} ${items[0].unit || '个'}`
      : '已保存 ' + items.length + ' 项'
    if (!fromPhoto) {
      draft.clear()
      inventoryNo = newInventoryNo()
    }
    form.remark = ''
    remarkOpen.value = false
    clearPhoto()
    await loadParts()
  } catch (error) {
    saveError.value = error.response?.data?.msg || '保存暂未确认，请先到盘点管理核对是否已生成记录。'
  } finally {
    saving.value = false
    if (photoFailed) await showRowError(photoFailed, { field: 'photo', message: '上传失败，可重试或移除' })
  }
}

function beforeUnload(event) {
  if (!draft.size && !photo.value && !itemPhotos.size && !form.remark.trim() && !saving.value) return
  event.preventDefault()
  event.returnValue = ''
}
onBeforeRouteLeave(async () => {
  if (saving.value) return false
  if (!draft.size && !photo.value && !itemPhotos.size && !form.remark.trim()) return true
  try {
    await ElMessageBox.confirm('当前盘点尚未保存，离开会丢失本次填写。', '离开盘点', { confirmButtonText: '放弃填写', cancelButtonText: '继续盘点' })
    return true
  } catch { return false }
})
useAppPullRefresh(()=>Promise.all([loadScope(),loadParts()]),{
 blocked:()=>candidateLoading.value||saving.value||recognizing.value||draft.size>0||itemPhotos.size>0||Boolean(photo.value)
})
onMounted(() => {
  window.addEventListener('beforeunload', beforeUnload)
  loadScope()
  loadParts()
})
onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', beforeUnload)
  clearPhoto()
  clearItemPhotos()
  partRequest++
  scopeRequest++
})
</script>

<style scoped>
.field-spare-count{display:grid;gap:12px;max-width:680px;margin:0 auto;color:#21374b}
.count-photo-review header,.count-item-actions,.count-quantity,.count-save-actions{display:flex;align-items:center;justify-content:space-between;gap:8px}
.count-scope,.count-photo-review,.count-field-item{background:#fff;border:1px solid #e2e9ee;border-radius:10px}
.count-scope,.count-photo-review{padding:12px}
.count-scope{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px}
.count-scope label,.count-scope-workshop,.count-remark{display:grid;gap:4px;font-size:12px}
.count-scope-workshop strong{min-height:42px;display:flex;align-items:center;font-size:14px}
.count-scope-retry{grid-column:1/-1;justify-self:start}
.count-remark-toggle{margin-left:auto}
.count-scope input,.count-scope select,.count-search input,.count-quantity input,.count-remark input,.count-ledger-fields input,.count-ledger-fields textarea{min-width:0;width:100%;min-height:42px;padding:7px 9px;border:1px solid #d7e1e9;border-radius:8px;background:white;color:#26394b;font:inherit}
.count-remark input{font-size:16px}
.count-remark small{color:#687c8d;font-weight:400}
.count-camera,.count-search button,.count-link{font:inherit;cursor:pointer}
.count-camera{display:flex;align-items:center;justify-content:center;gap:8px;min-height:48px;border:1px solid #d7e1e9;border-radius:8px;background:white;color:#873044;font-weight:600}
.count-link{padding:6px 2px;min-height:38px;background:none;border:0;color:#a02b44}
.count-search{display:grid;grid-template-columns:minmax(0,1fr) 54px auto;gap:8px}
.count-search button{border:1px solid #d7e1e9;border-radius:8px;background:white;color:#344d61}
.count-search button:last-child{min-width:54px;padding-inline:9px;white-space:nowrap}
.count-search button[aria-expanded="true"]{background:#f9edf0;border-color:#d9a8b4;color:#9e2740}
.count-photo-review header strong{flex:1}
.count-photo-review header :deep(.el-image){width:42px;height:42px;border-radius:6px;cursor:zoom-in}
.count-photo-review dl{display:grid;gap:6px;margin:10px 0;font-size:13px}
.count-photo-review dl div{display:grid;grid-template-columns:72px minmax(0,1fr);gap:8px}
.count-photo-review dt{color:#687c8d}
.count-photo-review dd{margin:0;overflow-wrap:anywhere}
.field-spare-count p{margin:5px 0;font-size:13px;line-height:1.5}
.count-field-parts{display:grid;gap:7px}
.count-field-item{min-width:0;padding:9px 11px}
.count-field-item h3{margin:0;font-size:15px;line-height:1.35;overflow-wrap:anywhere}
.count-field-item p{margin:2px 0 0;color:#63778a;overflow-wrap:anywhere}
.count-quantity{flex-wrap:wrap;gap:0 8px;margin-top:4px;font-size:13px}
.count-book,.count-quantity label>span:last-child{min-width:0;overflow-wrap:anywhere}
.count-quantity label{display:flex;align-items:center;gap:5px;min-width:0;margin-inline-start:auto}
.count-quantity label>span:first-child{flex:none}
.count-quantity input{box-sizing:border-box;flex:none;width:72px;text-align:center;font-size:16px}
.count-ledger-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 12px;padding-top:4px}
.count-ledger-fields label{display:grid;gap:4px;color:#344d61;font-size:13px}
.count-ledger-fields input,.count-ledger-fields textarea{box-sizing:border-box;font-size:16px}
.count-quantity input:focus-visible,.count-ledger-fields input:focus-visible,.count-ledger-fields textarea:focus-visible{outline:2px solid #a52d46;outline-offset:1px}
.count-difference-reason{grid-column:1/-1}
.count-difference-reason textarea{resize:vertical}
.count-item-actions{font-size:12px;color:#287550}
.count-item-photo{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:5px}
.count-item-photo button{min-width:48px;min-height:48px;display:inline-flex;align-items:center;justify-content:center;gap:4px}
.count-item-photo :deep(.el-image){width:48px;height:48px;border-radius:5px;cursor:zoom-in}
.count-item-photo .count-item-camera{margin-inline-start:auto;padding-inline:12px;border:1px solid #e8c7ce;border-radius:8px;background:#fbf4f5}
.count-photo-state{color:#287550;font-size:13px}
.count-item-actions>span:only-child{margin-inline-start:auto}
.count-item-actions .count-clear{margin-inline-end:auto;color:#536b7f}
.count-item-actions .has-difference,.count-field-error{color:#a82945}
.count-field-item .count-row-error{margin-block:6px;color:#a82945}
.count-field-item [aria-invalid="true"]{border-color:#a82945}
.count-field-footer{position:sticky;bottom:0;z-index:2;display:grid;gap:8px;padding:8px 10px;background:#fff;border-top:1px solid #dce5eb;color:#4b6479;font-size:13px}
.count-field-footer p{width:100%}
.count-remark-toggle,.count-save-actions :deep(.el-button){flex:none}
.count-field-footer .count-remark-toggle,#app .count-field-footer :deep(.el-button){min-height:48px}
button:disabled{opacity:.55;cursor:default}
</style>
