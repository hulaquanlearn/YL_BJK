<template>
 <section class="maintenance-page" :class="{'mr-mobile':mobile,'desktop-record-panel':!mobile}">
  <nav v-if="mobile" class="mr-app-nav" aria-label="维修导航">
   <button v-if="f.formVisible" type="button" class="mr-app-back" aria-label="返回维修记录" @click="f.closeForm()"><el-icon><ArrowLeft/></el-icon></button>
   <router-link v-else to="/portal" class="mr-app-back" aria-label="返回工作台"><el-icon><ArrowLeft/></el-icon></router-link>
   <strong class="repair-heading">{{f.formVisible?'添加维修记录':'维修管理'}}</strong>
  </nav>
  <RepairManagementBar v-if="!mobile||!f.formVisible" active="records" :mobile-records="mobile" :workshops="f.context?.workshops" :scope="f.query.workshopCode" @scope="f.selectScope" :can-write="f.context?.canWrite" @create="f.startRecord"/>
  <el-result v-if="!f.allowed" icon="warning" title="权限不足" sub-title="请核对账号的车间和维修记录权限"><template #extra><el-button @click="router.push('/portal')">返回工作台</el-button></template></el-result>
  <template v-else>
   <el-alert v-if="f.contextError" :title="f.contextError" type="error" :closable="false"><el-button text @click="f.bootstrap">重试</el-button></el-alert>
   <template v-if="f.context">
    <MaintenanceDesktopToolbar ref="desktopToolbar" @choose="standards.choose()" v-if="!mobile" :f="f" :week-label="weekLabel" :allow-export="appExport || (!mobileDevice && !isAppSurface())"/>
    <MaintenanceRecordForm v-if="mobile&&f.formVisible&&f.context.canWrite" mobile :model="f.form" :context="f.context" :photos="f.photos" :busy="f.busy" :preparing-photos="f.preparingPhotos" :error="f.formError" @save="f.save" @add-photos="f.addPhotos" @remove-photo="f.removePhoto" />
    <template v-else>
     <template v-if="mobile">
     <RecordDateBar export-label="导出维修记录" :workshops="f.context.workshops" :scope="f.query.workshopCode" @scope="f.selectScope"
      :today-selected="f.recordRange==='today'&&f.query.from===maintenanceDay().from" :week-selected="f.recordRange==='week'&&isCurrentWeek"
      :date-visible="f.recordRange==='week'" :date-label="f.recordRange==='today'?f.query.from:weekLabel" :exportable="appExport" :exporting="f.exporting"
      @today="f.selectToday" @week="f.selectWeek(maintenanceDay().from)" @date="f.selectWeek" @shift="f.shiftWeek" @export="standards.choose()"/>
     <div class="mr-list-type" role="group" aria-label="筛选维修类别"><button v-for="(label,key) in {all:'全部',...f.context.types}" :key="key" type="button" :class="{active:f.query.type===(key==='all'?'':key)}" @click="f.query.type=key==='all'?'':key;f.load(true)">{{label.replace(/维修$/,'')}}</button></div>
     <div v-if="mobile" class="mr-list-summary">
      
      <span class="mr-summary-text" aria-live="polite">{{f.query.mine==='true'?'我参与的':'全部记录'}} <strong v-if="!f.loading&&!f.listError">{{f.total}} 条</strong></span>
      <button type="button" aria-controls="mr-mobile-filters" :aria-expanded="filtersOpen" @click="filtersOpen=true"><el-icon><Filter/></el-icon>筛选<span v-if="filtersActive" class="mr-filter-indicator" aria-label="已启用筛选"></span></button>
     </div>
     <MaintenanceMobileFilters v-model="filtersOpen" :f="f"/>
     </template><el-alert v-if="f.error" :title="f.error" type="error" :closable="false" />
     <el-alert v-if="f.listError" title="维修记录未能加载" type="error" :closable="false">{{f.listError}} <el-button text @click="f.load()">重试</el-button></el-alert>
     <div v-if="mobile" v-loading="f.loading" class="mr-record-list"><button v-for="r in f.rows" :key="r.id" type="button" class="mr-record-row" :aria-label="'查看'+r.title" @click="f.openDetail(r)"><div class="mr-record-title"><strong>{{r.title}}</strong><span :class="'mr-result-'+r.result">{{results[r.result]}}</span></div><p v-if="r.fault" class="mr-list-fault">{{r.fault}}</p><div class="mr-record-meta"><span><b>{{origin(r)}}</b> {{types[r.type]?.replace(/维修$/,'')}} · {{listLocation(r)}}</span><time v-if="f.recordRange!=='today'">{{r.repairDate.slice(5)}}</time></div><el-icon><ArrowRight/></el-icon></button></div>
     <el-table v-else-if="!f.listError" v-loading="f.loading" :empty-text="f.loading?'正在加载…':emptyMessage" :data="f.rows" stripe class="mr-table web-data-table" @row-click="f.openDetail"><el-table-column prop="repairDate" label="日期" width="112" class-name="table-date"/><el-table-column label="来源" width="80" align="center"><template #default="{row}">{{origin(row)}}</template></el-table-column><el-table-column label="类别" width="72" align="center"><template #default="{row}">{{types[row.type]?.replace(/维修$/,'')}}</template></el-table-column><el-table-column prop="title" label="设备" min-width="168"/><el-table-column label="位置" min-width="144"><template #default="{row}">{{location(row)}}</template></el-table-column><el-table-column prop="fault" label="故障现象" show-overflow-tooltip min-width="220"/><el-table-column label="维修人" min-width="112"><template #default="{row}">{{row.people.map(p=>p.name).join('、')}}</template></el-table-column><el-table-column label="结果" width="94" align="center"><template #default="{row}"><span :class="'mr-result-'+row.result">{{results[row.result]}}</span></template></el-table-column><el-table-column label="" width="74" align="right"><template #default="{row}"><el-button text @click.stop="f.openDetail(row)">详情</el-button></template></el-table-column></el-table>
     <p v-if="mobile&&!f.loading&&!f.rows.length&&!f.error&&!f.listError" class="mr-empty">{{emptyMessage}}</p>
     <el-button v-if="!mobile&&!f.loading&&!f.rows.length&&!f.listError&&hasConditions" link type="primary" @click="f.clearSearch">清除搜索与类别等筛选</el-button>
     <div v-if="!f.listError&&!f.loading&&(!mobile||f.total>f.query.pageSize)" :class="mobile?'mr-pagination':'desktop-record-footer'">
      <div v-if="!mobile" class="desktop-record-stats" aria-live="polite">
       <span>{{hasConditions?'筛选结果':'维修统计'}} · {{f.query.mine==='true'?'我参与的':'全部记录'}}</span>
       <span class="desktop-record-total">合计 <strong>{{f.total}}</strong> 条</span>
       <template v-if="f.counts">
        <span v-for="(label,key) in f.context.types" :key="key">{{label}} <strong>{{f.counts[key]||0}}</strong> 条</span>
       </template>
      </div>
      <el-pagination v-if="f.total>f.query.pageSize" v-model:current-page="f.query.page" :page-size="f.query.pageSize" :total="f.total" layout="prev,pager,next" :pager-count="5" @current-change="f.load()"/>
     </div>
     <div v-if="mobile&&f.context.canWrite" class="mr-add-space">
      <button v-if="!filtersOpen&&!f.detailVisible&&!standards?.visible" class="mr-add-record" type="button" aria-label="添加维修记录" @click="f.startRecord"></button>
     </div>
    </template>
    <el-dialog v-if="!mobile" v-model="f.formVisible" title="添加维修记录" width="min(680px,96vw)" :close-on-click-modal="false" :before-close="f.closeForm" destroy-on-close class="mr-overlay-panel mr-padded-overlay mr-form-dialog" align-center><MaintenanceRecordForm :mobile="isAppSurface()" :model="f.form" :context="f.context" :photos="f.photos" :busy="f.busy" :preparing-photos="f.preparingPhotos" :error="f.formError" @save="f.save" @add-photos="f.addPhotos" @remove-photo="f.removePhoto" /></el-dialog>
    <MaintenanceRecordDetail :f="f" @standard="standards.fromRecord($event)"/>
    <MaintenanceStandards ref="standards" :f="f" @excel="mobile?f.exportRecords():desktopToolbar.openExport()"/>
   </template>
  </template>
 </section>
</template>
<script setup>
import MaintenanceStandards from '../components/maintenance/MaintenanceStandards.vue'
import RepairManagementBar from '../components/RepairManagementBar.vue'
import {computed,reactive,onBeforeUnmount,ref} from 'vue'
import {useRouter} from 'vue-router'
import RecordDateBar from '../components/maintenance/RecordDateBar.vue'
import '../components/maintenance/maintenance-overlays.css'
import '../components/maintenance/maintenance-records.css'
import MaintenanceDesktopToolbar from '../components/maintenance/MaintenanceDesktopToolbar.vue'
import MaintenanceMobileFilters from '../components/maintenance/MaintenanceMobileFilters.vue'
import MaintenanceRecordDetail from '../components/maintenance/MaintenanceRecordDetail.vue'
import MaintenanceRecordForm from '../components/maintenance/MaintenanceRecordForm.vue'
import {useMaintenanceRecords} from '../utils/maintenance-records-controller.mjs'
import {isAppSurface} from '../app/surface.mjs'
import {useAppPullRefresh} from '../app/pull-refresh.mjs'
import {maintenanceTypes as types,maintenanceResults as results,maintenanceLocation as location,maintenanceDay,maintenanceWeek,isInstalledRecordApp} from '../utils/maintenance-records.mjs'
const desktopToolbar=ref(null),standards=ref(null)
const router=useRouter(),media=window.matchMedia('(max-width:760px)'),small=ref(media.matches)
const mobileDevice=/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
const mobile=computed(()=>small.value&&isAppSurface())
const appExport=isInstalledRecordApp()
const f=reactive(useMaintenanceRecords({dailyDefault:mobile.value,includeWorkload:!mobile.value}))
const listLocation=row=>{
 const name=row.workshopName?.replace(/车间$/,'')
 return location({...row,workshopName:f.context.workshops?.length>1&&!f.query.workshopCode?name:''})||name
}
const origin=row=>row.sourceOrderId?'工单':row.hasInspectionSource?'点检':'手动添加'
const filtersOpen=ref(false)
const filtersActive=computed(()=>Boolean(f.query.floor||f.query.result||f.query.q))
const hasConditions=computed(()=>Boolean(filtersActive.value||f.query.type||f.query.station||f.query.vehicleNo))
const emptyMessage=computed(()=>hasConditions.value?'当前条件未找到维修记录':recordRangeLabel.value+(f.query.mine==='true'?'暂无我参与的维修记录':'暂无维修记录'))
const isCurrentWeek=computed(()=>f.query.from===maintenanceWeek().from)
const recordRangeLabel=computed(()=>f.recordRange==='today'?(f.query.from===maintenanceDay().from?'今天':f.query.from):isCurrentWeek.value?'本周':'该周')
const weekLabel=computed(()=>`${f.query.from.slice(5).replace('-','.')}—${f.query.to.slice(5).replace('-','.')}`)
useAppPullRefresh(()=>f.context?f.load():f.bootstrap(),{
 enabled:()=>f.allowed&&Boolean(f.contextError||f.context&&f.mode==='records'),
 blocked:()=>f.loading||f.busy||f.preparingPhotos||f.exporting||f.dirty||f.detailVisible||filtersOpen.value||standards.value?.visible
})
function resize(){small.value=media.matches}media.addEventListener('change',resize);onBeforeUnmount(()=>media.removeEventListener('change',resize))
</script>
<style src="../components/maintenance/maintenance-references.css"></style>
