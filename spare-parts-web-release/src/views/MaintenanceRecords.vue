<template>
 <section class="maintenance-page" :class="{'mr-mobile':mobile,'desktop-record-panel':!mobile}">
  <nav v-if="mobile" class="mr-app-nav" aria-label="维修导航">
   <router-link to="/portal" class="mr-app-back" aria-label="返回工作台"><el-icon><ArrowLeft/></el-icon></router-link>
   <div role="tablist" aria-label="维修页面">
    <button type="button" role="tab" :aria-selected="f.mode==='write'" :disabled="!f.context?.canWrite||f.busy||f.preparingPhotos" @click="f.mode='write'">维修上报</button>
    <button type="button" role="tab" :aria-selected="f.mode==='records'" :disabled="!f.context||f.busy||f.preparingPhotos" @click="f.showRecords">我的记录</button>
   </div>
  </nav>
  <el-result v-if="!f.allowed" icon="warning" title="权限不足" sub-title="维修记录仅供制曲车间人员使用"><template #extra><el-button @click="router.push('/portal')">返回工作台</el-button></template></el-result>
  <template v-else>
   <el-alert v-if="f.contextError" :title="f.contextError" type="error" :closable="false"><el-button text @click="f.bootstrap">重试</el-button></el-alert>
   <template v-if="f.context">
    <MaintenanceDesktopToolbar v-if="!mobile" :f="f" :week-label="weekLabel" :allow-export="appExport || (!mobileDevice && !isAppSurface())"/>
    <MaintenanceRecordForm v-if="mobile&&f.mode==='write'&&f.context.canWrite" mobile :model="f.form" :context="f.context" :photos="f.photos" :busy="f.busy" :preparing-photos="f.preparingPhotos" :error="f.formError" @save="f.save" @add-photos="f.addPhotos" @remove-photo="f.removePhoto" />
    <template v-else>
     <template v-if="mobile">
     <RecordDateBar :today-selected="f.recordRange==='today'" :week-selected="f.recordRange==='week'&&isCurrentWeek"
      :date-visible="f.recordRange==='week'" :date-label="weekLabel" :from="f.query.from" :exportable="appExport" :exporting="f.exporting"
      @today="f.selectToday" @week="f.selectWeek(maintenanceDay().from)" @date="f.selectWeek" @shift="f.shiftWeek" @export="f.exportRecords()"/>
     <div class="mr-list-type" role="group" aria-label="筛选维修类别"><button v-for="(label,key) in {all:'全部',...types}" :key="key" type="button" :class="{active:f.query.type===(key==='all'?'':key)}" @click="f.query.type=key==='all'?'':key;f.load(true)">{{label}}</button></div>
     <div v-if="mobile" class="mr-list-summary">
      
      <span class="mr-summary-text" aria-live="polite">{{f.query.mine==='true'?'我参与的':'制曲全部'}}<i>·</i>{{recordRangeLabel}} <strong>{{f.total}}</strong> 条</span>
      <button type="button" aria-controls="mr-mobile-filters" :aria-expanded="filtersOpen" @click="filtersOpen=true"><el-icon><Filter/></el-icon>筛选<span v-if="filtersActive" class="mr-filter-indicator" aria-label="已启用筛选"></span></button>
     </div>
     <MaintenanceMobileFilters v-model="filtersOpen" :f="f"/>
     </template><el-alert v-if="f.error" :title="f.error" type="error" :closable="false" />
     <div v-if="mobile" v-loading="f.loading" class="mr-record-list"><button v-for="r in f.rows" :key="r.id" type="button" class="mr-record-row" :aria-label="'查看'+r.title" @click="f.openDetail(r)"><div class="mr-record-title"><strong>{{r.title}}</strong><span :class="'mr-result-'+r.result">{{results[r.result]}}</span></div><div class="mr-record-meta"><span><b>{{types[r.type]}}</b> · {{location(r)}}</span><time>{{r.repairDate.slice(5)}}</time></div><el-icon><ArrowRight/></el-icon></button></div>
     <el-table v-else v-loading="f.loading" :data="f.rows" stripe class="mr-table web-data-table" @row-click="f.openDetail"><el-table-column prop="repairDate" label="日期" width="112" class-name="table-date"/><el-table-column label="类别" width="72" align="center"><template #default="{row}">{{row.type==='agv'?'AGV':'电气'}}</template></el-table-column><el-table-column prop="title" label="设备" min-width="168"/><el-table-column label="位置" min-width="144"><template #default="{row}">{{location(row)}}</template></el-table-column><el-table-column prop="fault" label="故障现象" show-overflow-tooltip min-width="220"/><el-table-column label="维修人" min-width="112"><template #default="{row}">{{row.people.map(p=>p.name).join('、')}}</template></el-table-column><el-table-column label="结果" width="94" align="center"><template #default="{row}"><span :class="'mr-result-'+row.result">{{results[row.result]}}</span></template></el-table-column><el-table-column label="" width="74" align="right"><template #default="{row}"><el-button text @click.stop="f.openDetail(row)">详情</el-button></template></el-table-column></el-table>
     <p v-if="mobile&&!f.loading&&!f.rows.length&&!f.error" class="mr-empty">{{recordRangeLabel}}暂无维修记录</p>
     <div v-if="!mobile||f.total>f.query.pageSize" :class="mobile?'mr-pagination':'desktop-record-footer'">
      <div v-if="!mobile" class="desktop-record-stats" aria-live="polite">
       <span>维修统计</span>
       <span class="desktop-record-total">合计 <strong>{{f.total}}</strong> 条</span>
       <template v-if="f.counts">
        <span>AGV维修 <strong>{{f.counts.agv}}</strong> 条</span>
        <span>电气维修 <strong>{{f.counts.electrical}}</strong> 条</span>
       </template>
      </div>
      <el-pagination v-if="f.total>f.query.pageSize" v-model:current-page="f.query.page" :page-size="f.query.pageSize" :total="f.total" layout="prev,pager,next" :pager-count="5" @current-change="f.load()"/>
     </div>
    </template>
    <el-dialog v-if="!mobile" v-model="f.formVisible" title="维修上报" width="min(680px,96vw)" :close-on-click-modal="false" :before-close="f.closeForm" destroy-on-close class="mr-overlay-panel mr-padded-overlay mr-form-dialog" align-center><MaintenanceRecordForm :mobile="isAppSurface()" :model="f.form" :context="f.context" :photos="f.photos" :busy="f.busy" :preparing-photos="f.preparingPhotos" :error="f.formError" @save="f.save" @add-photos="f.addPhotos" @remove-photo="f.removePhoto" /></el-dialog>
    <MaintenanceRecordDetail :f="f"/>
   </template>
  </template>
 </section>
</template>
<script setup>
import {computed,reactive,onBeforeUnmount,ref} from 'vue'
import {useRouter} from 'vue-router'
import RecordDateBar from '../components/maintenance/RecordDateBar.vue'
import '../components/maintenance/maintenance-overlays.css'
import MaintenanceDesktopToolbar from '../components/maintenance/MaintenanceDesktopToolbar.vue'
import MaintenanceMobileFilters from '../components/maintenance/MaintenanceMobileFilters.vue'
import MaintenanceRecordDetail from '../components/maintenance/MaintenanceRecordDetail.vue'
import MaintenanceRecordForm from '../components/maintenance/MaintenanceRecordForm.vue'
import {useMaintenanceRecords} from '../utils/maintenance-records-controller.mjs'
import {isAppSurface} from '../app/surface.mjs'
import {useAppPullRefresh} from '../app/pull-refresh.mjs'
import {maintenanceTypes as types,maintenanceResults as results,maintenanceLocation as location,maintenanceDay,maintenanceWeek,isInstalledRecordApp} from '../utils/maintenance-records.mjs'
const router=useRouter(),media=window.matchMedia('(max-width:760px)'),small=ref(media.matches)
const mobileDevice=/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
const mobile=computed(()=>small.value&&isAppSurface())
const appExport=isInstalledRecordApp()
const f=reactive(useMaintenanceRecords({dailyDefault:mobile.value}))
const filtersOpen=ref(false)
const filtersActive=computed(()=>Boolean(f.query.floor||f.query.result||f.query.q))
const isCurrentWeek=computed(()=>f.query.from===maintenanceWeek().from)
const recordRangeLabel=computed(()=>f.recordRange==='today'?'今天':isCurrentWeek.value?'本周':'该周')
const weekLabel=computed(()=>`${f.query.from.slice(5).replace('-','.')}—${f.query.to.slice(5).replace('-','.')}`)
useAppPullRefresh(()=>f.context?f.load():f.bootstrap(),{
 enabled:()=>f.allowed&&Boolean(f.contextError||f.context&&f.mode==='records'),
 blocked:()=>f.loading||f.busy||f.preparingPhotos||f.exporting||f.dirty||f.detailVisible||filtersOpen.value
})
function resize(){small.value=media.matches}media.addEventListener('change',resize);onBeforeUnmount(()=>media.removeEventListener('change',resize))
</script>
<style src="../components/maintenance/maintenance-records.css"></style>
<style src="../components/maintenance/maintenance-references.css"></style>
