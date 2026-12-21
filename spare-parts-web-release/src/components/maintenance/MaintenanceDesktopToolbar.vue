<template>
  <DesktopRecordToolbar :week-label="weekLabel" :from="f.query.from" :types="filterTypes" :selected-type="f.query.type||'all'" type-label="筛选维修类别"
   @shift-week="f.shiftWeek" @select-week="f.selectWeek" @select-type="selectType">
   <template #filters>
    <div class="record-toolbar-filters">
     <button type="button" class="record-filter-toggle" aria-label="切换维修记录范围" :disabled="f.loading" @click="toggleScope">{{f.query.mine==='true'?'我参与的':'全部记录'}} ⇄</button>
     <form class="record-toolbar-search" @submit.prevent="f.load(true)">
      <el-input v-model="f.query.q" maxlength="100" aria-label="搜索故障、设备或人员" placeholder="故障 / 设备 / 人员" clearable @clear="f.load(true)">
       <template #prefix><button class="record-search-icon" type="submit" aria-label="搜索记录"><el-icon><Search/></el-icon></button></template>
      </el-input>
     </form>
     <el-popover :visible="filtersOpen" trigger="click" role="group" placement="bottom-end" :width="344"
      :popper-style="{maxWidth:'calc(100vw - 24px)'}" :show-arrow="false" :persistent="false"
      @update:visible="setFilterVisibility" @after-enter="focusFilters">
      <template #reference>
       <button ref="filterTrigger" type="button" class="record-filter-toggle" :class="{'is-active':filtersActive}" aria-controls="mr-desktop-record-filters"
        :aria-expanded="filtersOpen" aria-haspopup="dialog" @keydown.esc="onFilterEscape">
        <el-icon><Filter/></el-icon>筛选<span v-if="filtersActive" class="record-filter-dot" aria-label="已启用筛选"></span>
       </button>
      </template>
      <form id="mr-desktop-record-filters" ref="filterForm" class="desktop-filter-form" role="dialog" aria-label="筛选维修记录"
       @submit.prevent="applyFilters" @keydown.esc="onFilterEscape">
       <div class="desktop-filter-field desktop-filter-scope"><span>记录范围</span>
        <el-select v-model="filterDraft.mine" aria-label="维修记录范围" :teleported="false">
         <el-option label="我参与的" value="true"/><el-option label="全部记录" value="false"/>
        </el-select>
       </div>
       <div v-if="f.context.floors?.length&&(!f.query.workshopCode||f.query.workshopCode==='qu_making')" class="desktop-filter-field"><span>楼层</span>
        <el-select v-model="filterDraft.floor" aria-label="筛选楼层" :teleported="false" :empty-values="['']" value-on-clear="" clearable placeholder="全部楼层">
         <el-option v-for="floor in f.context.floors" :key="floor" :label="floor+'楼'" :value="floor"/>
        </el-select>
       </div>
       <div class="desktop-filter-field"><span>结果</span>
        <el-select v-model="filterDraft.result" aria-label="筛选结果" :teleported="false" :empty-values="['']" value-on-clear="" clearable placeholder="全部结果">
         <el-option v-for="(label,key) in results" :key="key" :label="label" :value="key"/>
        </el-select>
       </div>
       <div class="record-filter-actions desktop-filter-scope">
        <el-button text @click="resetFilters">重置</el-button>
        <el-button @click="closeFilters">取消</el-button>
        <el-button type="primary" native-type="submit">应用筛选</el-button>
       </div>
      </form>
     </el-popover>
    </div>
   </template>
   <template #actions>
    <el-button v-if="allowExport" :loading="f.exporting" aria-label="导出维修记录" aria-haspopup="dialog" @click="$emit('choose')"><el-icon><Download/></el-icon><span>导出</span></el-button>
    <el-popover v-if="f.workload?.length&&!f.loading" trigger="click" placement="bottom-end" :width="280" title="人员工作量">
     <template #reference><el-button>人员工作量</el-button></template>
     <p>按当前筛选统计，每人每条记录计一次</p>
     <div class="mr-workload"><div v-for="p in f.workload" :key="p.id"><span>{{p.name}}</span><strong>{{p.repairs}} 次</strong></div></div>
    </el-popover>
   </template>
  </DesktopRecordToolbar>
  <el-dialog v-if="allowExport" v-model="exportOpen" align-center class="mr-overlay-panel mr-padded-overlay" title="导出 Excel" width="min(420px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!f.exporting" :show-close="!f.exporting">
   <form class="desktop-export" @submit.prevent="submitExport">
    <p>导出范围 · {{f.query.mine==='true'?'我参与的':'全部记录'}} · {{filterTypes[f.query.type||'all']}}<span v-if="f.query.q"> · {{f.query.q}}</span></p>
    <div class="desktop-export-dates">
     <label>开始日期<input v-model="exportFrom" type="date" required :max="exportTo || undefined" :disabled="f.exporting" @input="exportError = ''" /></label>
     <label>结束日期<input v-model="exportTo" type="date" required :min="exportFrom || undefined" :disabled="f.exporting" @input="exportError = ''" /></label>
    </div>
    <p v-if="exportError" class="desktop-export-error" role="alert">{{ exportError }}</p>
    <div class="desktop-export-actions">
     <el-button :disabled="f.exporting" @click="exportOpen = false">取消</el-button>
     <el-button type="primary" native-type="submit" :loading="f.exporting">导出</el-button>
    </div>
   </form>
  </el-dialog>
</template>
<script setup>
import { computed, reactive, ref } from 'vue'
import {maintenanceResults as results} from '../../utils/maintenance-records.mjs'
import DesktopRecordToolbar from './DesktopRecordToolbar.vue'

defineEmits(['choose'])
defineExpose({openExport})
const props = defineProps({f:{type:Object,required:true},weekLabel:{type:String,required:true},allowExport:Boolean})
const exportOpen = ref(false)
const exportFrom = ref('')
const exportTo = ref('')
const exportError = ref('')
const filterTypes = computed(()=>({all:'全部',...Object.fromEntries(Object.entries(props.f.context.types).map(([key,label])=>[key,label.replace(/维修$/,'')]))}))
const defaultFilters = {mine:'true',floor:'',result:''}
const filtersOpen = ref(false)
const filterTrigger = ref(null)
const filterForm = ref(null)
const filterDraft = reactive({...defaultFilters})
const filtersActive = computed(() => {
  const { mine, floor, result } = props.f.query
  return mine !== defaultFilters.mine || Boolean(floor || result)
})

function setFilterVisibility(open) {
  if (open && !filtersOpen.value) {
    const { mine, floor, result } = props.f.query
    Object.assign(filterDraft, { mine, floor, result })
  }
  filtersOpen.value = open
}

function closeFilters() {
  filtersOpen.value = false
  filterTrigger.value?.focus()
}

function onFilterEscape(event) {
  if (!filtersOpen.value) return
  event.preventDefault()
  event.stopPropagation()
  closeFilters()
}

function focusFilters() {
  if (filtersOpen.value) filterForm.value?.querySelector('[role="combobox"]')?.focus()
}

function resetFilters() {
  Object.assign(filterDraft, defaultFilters)
}

function applyFilters() {
  Object.assign(props.f.query, filterDraft)
  closeFilters()
  props.f.load(true)
}

function toggleScope() {
  filtersOpen.value = false
  props.f.query.mine = props.f.query.mine === 'true' ? 'false' : 'true'
  props.f.load(true)
}

function selectType(type) {
  props.f.query.type = type === 'all' ? '' : type
  props.f.load(true)
}

function openExport() {
  exportFrom.value = props.f.query.from
  exportTo.value = props.f.query.to
  exportError.value = ''
  exportOpen.value = true
}

async function submitExport() {
  if (props.f.exporting) return
  exportError.value = ''
  const from = exportFrom.value
  const to = exportTo.value
  if (Date.parse(to) - Date.parse(from) > 366 * 86400000) {
    exportError.value = '日期范围须在一年以内'
    return
  }
  if (await props.f.exportRecords({ from, to })) {
    exportOpen.value = false
  } else {
    exportError.value = props.f.error
  }
}
</script>
<style scoped>
.desktop-filter-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;color:#334257;--el-color-primary:#6059ac;--el-color-primary-light-3:#8b86c4;--el-color-primary-dark-2:#4c4690}
.desktop-filter-field{display:grid;gap:6px;min-width:0;font-size:14px;font-weight:600}
.desktop-filter-scope{grid-column:1 / -1}
.desktop-export-dates{display:flex;flex-wrap:wrap;gap:12px}
.desktop-export-dates label{display:grid;flex:1;gap:6px;min-width:136px}
.desktop-export-dates input{min-width:0;height:36px;padding:0 8px;font:inherit;color:inherit;border:1px solid #dce2e9;border-radius:6px;background:#fff}
.desktop-export-actions{display:flex;justify-content:flex-end;margin-top:20px}
.desktop-export-error{margin:10px 0 0;color:#ad3146}
</style>
