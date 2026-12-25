<template>
 <section class="maintenance-page professional-page" :class="{'mr-mobile':app,'professional-app':app,'desktop-record-panel':!app}">
  <nav v-if="app" class="mr-app-nav pi-app-nav" aria-label="专业点检导航">
   <router-link to="/portal" class="mr-app-back" aria-label="返回工作台"><el-icon><ArrowLeft/></el-icon></router-link>
   <strong class="repair-heading">专业点检</strong>
  </nav>
  <div v-if="app" class="pi-app-tabs" role="tablist" aria-label="专业点检页面">
   <button type="button" role="tab" :aria-selected="mode==='write'" :disabled="!context||busy||preparing" @click="mode='write'">点检上报</button>
   <button type="button" role="tab" :aria-selected="mode==='records'" :disabled="!context||busy||preparing" @click="showRecords">我的记录</button>
  </div>
  <el-alert v-if="contextError" :title="contextError" type="error" :closable="false"><el-button text @click="bootstrap">重试</el-button></el-alert>
  <template v-if="context">
   <form v-if="app&&mode==='write'" class="mr-form pi-form" @submit.prevent="save">
    <div class="mr-type pi-type" role="group" aria-label="专业点检类别"><button v-for="(label,key) in context.specialties" :key="key" type="button" :class="{active:form.specialty===key}" :aria-pressed="form.specialty===key" :disabled="busy||preparing" @click="form.specialty=key">{{label}}</button></div>
    <MaintenanceLocationFields v-model:floor="form.floor" v-model:vehicle-no="form.vehicleNo" v-model:station="form.station"
     :type="form.specialty" :context="context" :disabled="busy||preparing" prefix="pi" floor-label="点检楼层"/>
    <div class="mr-field mr-equipment pi-area">
     <label for="pi-area">具体区域 <span>选填</span></label>
     <el-input id="pi-area" v-model="form.area" maxlength="150" :disabled="busy||preparing" placeholder="如东侧通道"/>
    </div>
    <div class="mr-field"><label for="pi-description">问题描述 <span class="pi-required">必填</span></label><el-input id="pi-description" ref="descriptionInput" v-model="form.description" type="textarea" :rows="3" maxlength="4000" aria-required="true" :aria-invalid="descriptionError || undefined" :aria-describedby="descriptionError ? 'pi-description-error' : undefined" :disabled="busy||preparing" placeholder="描述现场发现的问题" resize="vertical"/><p v-if="descriptionError" id="pi-description-error" class="pi-error" role="alert">请填写问题描述</p></div>
    <div class="mr-field pi-photo-field" role="group" aria-labelledby="pi-photos-label" :aria-describedby="photoError ? 'pi-photo-error' : undefined"><label id="pi-photos-label">问题照片 <span class="pi-required">必填</span><span class="pi-field-note">1—4 张，自动压缩，合计不超过 12MB</span></label>
     <div class="mr-photos pi-photos">
      <div v-for="(p,i) in photos" :key="p.url" class="mr-photo"><el-image :src="p.url" :preview-src-list="photos.map(photo=>photo.url)" :initial-index="i" fit="cover" preview-teleported/><button type="button" :aria-label="'移除照片'+(i+1)" :disabled="busy||preparing" @click="removePhoto(i)"><el-icon><Close/></el-icon></button></div>
      <template v-if="photos.length<4">
       <label class="mr-add-photo pi-camera"><el-icon><Camera/></el-icon><span>拍照</span><input ref="photoInput" type="file" accept="image/jpeg" capture="environment" aria-label="拍照" :disabled="busy||preparing" @change="addPhoto"/></label>
       <label class="mr-add-photo pi-album"><el-icon><Picture/></el-icon><span>从相册选</span><input type="file" accept="image/jpeg,image/png,image/webp" multiple aria-label="从相册选" :disabled="busy||preparing" @change="addPhoto"/></label>
      </template>
     </div>
     <p v-if="preparing" class="pi-photo-status" role="status">正在处理照片…</p>
     <p v-if="photoError" id="pi-photo-error" class="pi-error" role="alert">请添加问题照片</p>
    </div>
    <el-alert v-if="formError" :title="formError" type="error" :closable="false"/>
    <div class="mr-save pi-save"><el-button native-type="submit" type="primary" :loading="busy" :disabled="preparing">保存上报</el-button></div>
   </form>
   <template v-else>
    <DesktopRecordToolbar v-if="!app" :week-label="weekLabel" :from="query.from" :types="filterTypes" :selected-type="query.specialty||'all'" type-label="筛选点检类别"
     @shift-week="shiftWeek" @select-week="selectWeek" @select-type="selectType">
     <template #filters>
      <div class="record-toolbar-filters">
       <form class="record-toolbar-search" @submit.prevent="load(true)">
        <el-input v-model="query.q" maxlength="100" aria-label="搜索问题、位置、设备或人员" placeholder="问题 / 位置 / 设备 / 人员" clearable @clear="load(true)">
         <template #prefix><button class="record-search-icon" type="submit" aria-label="搜索点检记录"><el-icon><Search/></el-icon></button></template>
        </el-input>
       </form>
       <el-popover :visible="filtersOpen" trigger="click" role="group" placement="bottom-end" :width="344" popper-class="pi-desktop-filter-popover"
        :popper-style="{maxWidth:'calc(100vw - 24px)'}" :show-arrow="false" :persistent="false"
        @update:visible="setDesktopFilterVisibility" @after-enter="focusDesktopFilters">
        <template #reference>
         <button ref="desktopFilterTrigger" type="button" class="record-filter-toggle" :class="{'is-active':filtersActive}" aria-controls="pi-desktop-record-filters"
          :aria-expanded="filtersOpen" aria-haspopup="dialog" @keydown.esc="onDesktopFilterEscape">
          <el-icon><Filter/></el-icon>筛选<span v-if="filtersActive" class="record-filter-dot" aria-label="已启用筛选"></span>
         </button>
        </template>
        <form id="pi-desktop-record-filters" ref="desktopFilterForm" class="pi-filter-form pi-desktop-filter-form" role="dialog" aria-label="筛选点检记录"
         @submit.prevent="applyFilters" @keydown.esc="onDesktopFilterEscape">
         <fieldset><legend>记录范围</legend><div class="pi-scope"><button type="button" :aria-pressed="!filterDraft.mine" @click="filterDraft.mine=false">制曲全部</button><button type="button" :aria-pressed="filterDraft.mine" @click="filterDraft.mine=true">本人上报</button></div></fieldset>
         <div class="pi-date-pair"><label>开始日期<input v-model="filterDraft.from" type="date" required :max="filterDraft.to||undefined"/></label><label>结束日期<input v-model="filterDraft.to" type="date" required :min="filterDraft.from||undefined"/></label></div>
         <p v-if="filterError" class="pi-error" role="alert">{{filterError}}</p>
         <div class="record-filter-actions"><el-button text @click="resetFilters">重置</el-button><el-button @click="closeDesktopFilters">取消</el-button><el-button type="primary" native-type="submit">应用筛选</el-button></div>
        </form>
       </el-popover>
      </div>
     </template>
     <template #actions><el-button :loading="exporting" aria-label="导出Excel" aria-haspopup="dialog" @click="openExport"><el-icon><Download/></el-icon><span>导出</span></el-button></template>
    </DesktopRecordToolbar>
    <template v-else>
     <RecordDateBar :today-selected="isToday" :week-selected="isCurrentWeek" :date-visible="!isToday"
      :date-label="weekLabel" :exportable="appExport" :exporting="exporting"
      @today="selectToday" @week="selectWeek(today())" @date="selectWeek" @shift="shiftWeek" @export="openExport"/>
     <div class="mr-list-type pi-list-type" role="group" aria-label="筛选点检类别"><button v-for="(label,key) in filterTypes" :key="key" type="button" :class="{active:query.specialty===(key==='all'?'':key)}" :aria-pressed="query.specialty===(key==='all'?'':key)" @click="selectType(key)">{{label}}</button></div>
     <div class="mr-list-summary pi-list-summary"><span class="mr-summary-text" aria-live="polite">{{mine?'本人上报':'制曲全部'}} <strong>{{total}}</strong> 条</span><button type="button" aria-controls="pi-record-filters" :aria-expanded="filtersOpen" @click="openFilters"><el-icon><Filter/></el-icon>筛选<span v-if="filtersActive" class="pi-filter-dot"/></button></div>
    </template>
    <el-alert v-if="error" :title="error" type="error" :closable="false"/>
    <div v-if="app" v-loading="loading" class="mr-record-list pi-records"><button v-for="r in rows" :key="r.id" type="button" class="mr-record-row pi-record-row" :aria-label="'查看'+r.location+'点检问题'" @click="openDetail(r)"><div class="mr-record-title"><strong>{{r.description}}</strong><span class="pi-record-type">{{shortType(r.specialty)}}</span></div><div class="mr-record-meta"><span>{{r.location}}{{r.equipment?' · '+r.equipment:''}} · {{r.actorName}} · {{r.photoCount}}张</span><time>{{r.inspectionDate.slice(5)}}</time></div><el-icon><ArrowRight/></el-icon></button><p v-if="!loading&&!rows.length&&!error" class="mr-empty">{{dateRangeLabel}}暂无上报问题，不能据此判断点检是否完成</p></div>
    <template v-else>
     <el-table v-if="!error" v-loading="loading" :empty-text="loading?'正在加载…':'当前范围暂无上报问题，不能据此判断点检是否完成'" :data="rows" stripe class="mr-table web-data-table pi-table" @row-click="openDetail"><el-table-column prop="inspectionDate" label="日期" width="112" class-name="table-date"/><el-table-column label="类别" width="88" align="center"><template #default="{row}">{{shortType(row.specialty)}}</template></el-table-column><el-table-column prop="location" label="位置" min-width="150"/><el-table-column prop="equipment" label="设备 / 部位" min-width="150"/><el-table-column prop="description" label="问题描述" min-width="240" show-overflow-tooltip/><el-table-column prop="actorName" label="上报人" min-width="100"/><el-table-column prop="photoCount" label="照片" width="64" align="right"/><el-table-column label="" width="74" align="right"><template #default="{row}"><el-button text @click.stop="openDetail(row)">详情</el-button></template></el-table-column></el-table>
     <div v-if="!error&&!loading" class="pi-stats desktop-record-footer" aria-live="polite">
      <span>问题统计</span><span class="desktop-record-total">合计 <strong>{{total}}</strong> 条</span>
      <span v-for="(label,key) in context.specialties" :key="key">{{label}} <strong>{{categoryCount(key)}}</strong> 条</span>
     </div>
    </template>
    <div v-if="total>query.pageSize" class="mr-pagination pi-pagination"><el-pagination v-model:current-page="query.page" :total="total" :page-size="query.pageSize" layout="prev,pager,next" :pager-count="5" @current-change="load()"/></div>
   </template>
  </template>
  <el-drawer v-if="app" v-model="filtersOpen" title="筛选点检记录" direction="btt" size="auto" append-to-body destroy-on-close class="mr-overlay-panel pi-filter-drawer">
   <form id="pi-record-filters" class="pi-filter-form" @submit.prevent="applyFilters">
    <fieldset><legend>记录范围</legend><div class="pi-scope"><button type="button" :aria-pressed="filterDraft.mine" @click="filterDraft.mine=true">本人上报</button><button type="button" :aria-pressed="!filterDraft.mine" @click="filterDraft.mine=false">制曲全部</button></div></fieldset>
    <div class="pi-date-pair"><label>开始日期<input v-model="filterDraft.from" type="date" required :max="filterDraft.to||undefined"/></label><label>结束日期<input v-model="filterDraft.to" type="date" required :min="filterDraft.from||undefined"/></label></div>
    <label class="pi-filter-search">关键词<el-input v-model="filterDraft.q" aria-label="筛选关键词" placeholder="问题、位置、设备或上报人" clearable maxlength="100"/></label><p v-if="filterError" class="pi-error" role="alert">{{filterError}}</p>
   </form>
   <template #footer><div class="pi-filter-footer"><el-button @click="resetFilters">重置</el-button><el-button type="primary" native-type="submit" form="pi-record-filters">应用筛选</el-button></div></template>
  </el-drawer>
  <el-dialog v-model="exportOpen" align-center class="mr-overlay-panel mr-padded-overlay" title="导出 Excel" width="min(420px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!exporting" :show-close="!exporting">
   <form class="pi-export-form" @submit.prevent="submitExport"><div class="pi-date-pair"><label>开始日期<input v-model="exportFrom" type="date" required :max="exportTo||undefined" :disabled="exporting"/></label><label>结束日期<input v-model="exportTo" type="date" required :min="exportFrom||undefined" :disabled="exporting"/></label></div><p class="pi-export-note">按当前筛选条件导出台账和统计。</p><p v-if="exportError" class="pi-error" role="alert">{{exportError}}</p><div class="pi-export-actions"><el-button :disabled="exporting" @click="exportOpen=false">取消</el-button><el-button native-type="submit" type="primary" :loading="exporting">导出</el-button></div></form>
  </el-dialog>
  <el-dialog v-model="detailVisible" :title="detail?.location || '点检记录'" width="min(640px,calc(100vw - 32px))"
   class="mr-overlay-panel mr-padded-overlay pi-detail-dialog" align-center :close-on-click-modal="false" :before-close="requestCloseDetail" @closed="closeDetail" destroy-on-close>
   <div v-loading="detailLoading" class="pi-detail-content">
    <el-alert v-if="detailError" :title="detailError" type="error" :closable="false"/>
    <template v-if="detail">
     <p class="pi-detail-meta">{{detail.inspectionDate}} · {{context?.specialties[detail.specialty]}}<span v-if="detail.equipment"> · {{detail.equipment}}</span></p>
     <section class="pi-detail-problem">
      <h3>问题描述</h3>
      <p>{{detail.description}}</p>
     </section>
     <section v-if="evidence.length || photoLoading" class="pi-evidence">
      <h3>现场照片</h3>
      <div class="pi-evidence-grid">
       <el-image v-for="(url,i) in evidence" :key="url" :src="url" :alt="'点检现场照片'+(i+1)"
        :preview-src-list="evidence" :initial-index="i" fit="cover" preview-teleported/>
      </div>
      <p v-if="photoLoading" class="pi-photo-status">照片加载中…</p>
     </section>
     <p class="pi-detail-meta pi-detail-attribution">{{detail.actorName}}<span v-if="detail.createdAt"> · {{displayTime(detail.createdAt)}}</span></p>
    </template>
   </div>
   <template v-if="detail" #footer>
    <el-button v-if="context?.canDelete" type="danger" plain :loading="deleting" @click="removeRecord">删除记录</el-button>
    <el-button type="primary" :disabled="deleting" @click="openMaintenance(detail)">{{detail.maintenanceRecordId?'查看维修记录':'转维修上报'}}</el-button>
   </template>
  </el-dialog>
 </section>
</template>
<script setup>
import {prepareFieldPhotos} from '../utils/field-photos.mjs'
import {ref,reactive,computed,onMounted,onBeforeUnmount} from 'vue'
import {onBeforeRouteLeave,useRouter} from 'vue-router'
import {ElMessage,ElMessageBox} from 'element-plus'
import DesktopRecordToolbar from '../components/maintenance/DesktopRecordToolbar.vue'
import RecordDateBar from '../components/maintenance/RecordDateBar.vue'
import MaintenanceLocationFields from '../components/maintenance/MaintenanceLocationFields.vue'
import '../components/maintenance/maintenance-overlays.css'
import '../components/maintenance/maintenance-records.css'
import {maintenanceDay,maintenanceWeek as week,shiftMaintenanceWeek,isRepairRecordId,validVehicleNo,isInstalledRecordApp,downloadRecordWorkbook} from '../utils/maintenance-records.mjs'
import {professionalInspectionApi as api} from '../api-professional-inspection'
import {getToken} from '../auth'
import {isAppSurface} from '../app/surface.mjs'
import {useAppPullRefresh} from '../app/pull-refresh.mjs'
const app=isAppSurface(),router=useRouter(),token=getToken(),context=ref(null),contextError=ref(''),mode=ref(app?'write':'records'),photos=ref([]),busy=ref(false),preparing=ref(false),formError=ref(''),error=ref(''),loading=ref(false),exporting=ref(false),rows=ref([]),total=ref(0),groups=ref([]),mine=ref(app)
const descriptionInput=ref(null),photoInput=ref(null),checkedEvidence=ref(false)
const appExport=isInstalledRecordApp()
const today=()=>maintenanceDay().from,requestId=()=>crypto.randomUUID()
const defaultPeriod=()=>app?maintenanceDay():week()
const recordRange=ref(app?'today':'week')
const draft=()=>({requestId:requestId(),workshopCode:'qu_making',specialty:'agv',floor:1,vehicleNo:'',station:'',area:'',description:''}),form=reactive(draft()),query=reactive({...defaultPeriod(),workshopCode:'qu_making',specialty:'',q:'',page:1,pageSize:20})
const descriptionError=computed(()=>checkedEvidence.value&&!form.description.trim())
const photoError=computed(()=>checkedEvidence.value&&!photos.value.length)
const filterTypes={all:'全部',agv:'AGV',electrical:'电气'},weekLabel=computed(()=>`${query.from.slice(5).replace('-','.')}—${query.to.slice(5).replace('-','.')}`),isCurrentWeek=computed(()=>query.from===week().from&&query.to===week().to)
const isToday=computed(()=>recordRange.value==='today')
const dateRangeLabel=computed(()=>isToday.value?'今天':isCurrentWeek.value?'本周':'所选范围')
const filtersOpen=ref(false),filterDraft=reactive({mine:app,...defaultPeriod(),q:''}),filterError=ref('')
const desktopFilterTrigger=ref(null),desktopFilterForm=ref(null)
const filtersActive=computed(()=>Boolean(app&&query.q||recordRange.value==='custom'||mine.value!==app))
const exportOpen=ref(false),exportFrom=ref(''),exportTo=ref(''),exportError=ref('')
const detail=ref(null),detailVisible=ref(false),detailLoading=ref(false),detailError=ref(''),evidence=ref([]),photoLoading=ref(false),deleting=ref(false)
const dirty=computed(()=>Boolean(form.vehicleNo||form.station||form.area.trim()||form.description.trim()||photos.value.length))
let disposed=false,listSeq=0,detailSeq=0,listController,detailController
const active=()=>!disposed&&token===getToken(),params=()=>({...query,mine:String(mine.value)}),shortType=key=>({agv:'AGV',electrical:'电气'}[key]||key),categoryCount=key=>groups.value.filter(g=>g.specialty===key).reduce((n,g)=>n+Number(g.count),0)
function validRange(from,to){if(!/^\d{4}-\d{2}-\d{2}$/.test(from)||!/^\d{4}-\d{2}-\d{2}$/.test(to)||!Number.isFinite(Date.parse(from))||!Number.isFinite(Date.parse(to))||from>to)return '请选择有效的开始和结束日期';if(Date.parse(to)-Date.parse(from)>366*86400000)return '日期范围须在一年以内';return ''}
function selectToday(){recordRange.value='today';Object.assign(query,maintenanceDay());void load(true)}
function showRecords(){mode.value='records';if(isToday.value&&query.from!==today())selectToday()}
function selectWeek(value){if(!value||!Number.isFinite(Date.parse(value)))return;recordRange.value='week';Object.assign(query,week(value));void load(true)}
function shiftWeek(days){selectWeek(shiftMaintenanceWeek(query.from,days).from)}
function displayTime(value){return new Date(value).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false})}
function selectType(key){query.specialty=key==='all'?'':key;void load(true)}
function openFilters(){Object.assign(filterDraft,{mine:mine.value,from:query.from,to:query.to,q:query.q});filterError.value='';filtersOpen.value=true}
function setDesktopFilterVisibility(open){if(open){if(!filtersOpen.value)openFilters()}else filtersOpen.value=false}
function closeDesktopFilters(){if(!filtersOpen.value)return;filtersOpen.value=false;desktopFilterTrigger.value?.focus()}
function onDesktopFilterEscape(event){if(!filtersOpen.value)return;event.preventDefault();event.stopPropagation();closeDesktopFilters()}
function focusDesktopFilters(){if(filtersOpen.value)desktopFilterForm.value?.querySelector('[aria-pressed="true"]')?.focus()}
function resetFilters(){Object.assign(filterDraft,{mine:app,...defaultPeriod(),q:''});filterError.value=''}
function applyFilters(){
 filterError.value=validRange(filterDraft.from,filterDraft.to)
 if(filterError.value)return
 mine.value=filterDraft.mine
 Object.assign(query,{from:filterDraft.from,to:filterDraft.to})
 if(app)query.q=filterDraft.q.trim()
 recordRange.value=app&&query.from===today()&&query.to===query.from?'today':isCurrentWeek.value?'week':'custom'
 if(app)filtersOpen.value=false
 else closeDesktopFilters()
 void load(true)
}
function openExport(){exportFrom.value=query.from;exportTo.value=query.to;exportError.value='';exportOpen.value=true}
async function submitExport(){if(exporting.value)return;exportError.value=validRange(exportFrom.value,exportTo.value);if(exportError.value)return;if(await exportRecords({from:exportFrom.value,to:exportTo.value}))exportOpen.value=false;else exportError.value=error.value}
function releaseInputs(){photos.value.forEach(p=>URL.revokeObjectURL(p.url));photos.value=[]}
function releaseEvidence(){evidence.value.forEach(URL.revokeObjectURL);evidence.value=[]}
async function bootstrap(){contextError.value='';try{const c=await api.context();if(!active())return;if(!c.workshops.some(w=>w.code==='qu_making'))throw Error('专业点检仅供制曲车间维修人员及指定管理员使用');context.value=c;form.workshopCode='qu_making';query.workshopCode='qu_making';const id=router.currentRoute.value.query.issueId;if(isRepairRecordId(id)){mode.value='records';void openDetail({id})}await load()}catch(e){if(active())contextError.value=e.message}}
async function load(reset=false){if(!active())return;if(reset===true)query.page=1;const seq=++listSeq;listController?.abort();const c=new AbortController();listController=c;loading.value=true;error.value='';try{const d=await api.list(params(),c.signal);if(!active()||seq!==listSeq)return;rows.value=d.items;total.value=d.total;groups.value=d.groups}catch(e){if(active()&&seq===listSeq&&!c.signal.aborted){error.value=e.message;rows.value=[];groups.value=[];total.value=0}}finally{if(seq===listSeq)loading.value=false}}
async function addPhoto(event){
 const files=Array.from(event.target.files||[])
 event.target.value=''
 if(!files.length||busy.value||preparing.value||!active())return
 preparing.value=true;formError.value=''
 try{
  const ready=await prepareFieldPhotos(files,photos.value,'点检现场',active)
  if(active())photos.value.push(...ready.map(file=>({file,url:URL.createObjectURL(file)})))
 }catch(e){if(active())formError.value=e.message||'照片处理失败'}
 finally{preparing.value=false}
}
function removePhoto(i){if(busy.value||preparing.value)return;const [p]=photos.value.splice(i,1);if(p)URL.revokeObjectURL(p.url)}
async function save(){
 if(!active()||busy.value||preparing.value)return
 formError.value=''
 if(!context.value.floors.includes(form.floor)){formError.value='请选择楼层';return}
 if(form.specialty==='agv'&&!validVehicleNo(form.vehicleNo)){formError.value='车号只填写1至57之间的数字';return}
 if(form.specialty==='electrical'&&!context.value.stations.some(station=>station.code===form.station)){formError.value='请选择工作站';return}
 checkedEvidence.value=true
 if(descriptionError.value||photoError.value){
  if(descriptionError.value)descriptionInput.value?.focus()
  else photoInput.value?.focus()
  return
 }
 checkedEvidence.value=false
 busy.value=true
 try{
  const {vehicleNo,station,...input}=form
  const device=input.specialty==='agv'?{vehicleNo:Number(vehicleNo)}:{station}
  await api.save({...input,...device},photos.value)
  if(!active())return
  releaseInputs();Object.assign(form,draft());mode.value='records';recordRange.value=app?'today':'week'
  Object.assign(query,{...defaultPeriod(),workshopCode:'qu_making',specialty:'',q:'',page:1})
  mine.value=true;ElMessage.success('点检问题已保存');void load()
 }catch(e){if(active())formError.value='保存结果未确认，内容和照片已保留，请核对后原样重试。'+e.message}
 finally{busy.value=false}
}
function closeDetail(){detailSeq++;detailController?.abort();releaseEvidence();detail.value=null;photoLoading.value=false;detailLoading.value=false}
function requestCloseDetail(done){if(!deleting.value)done()}
async function removeRecord(){
 const record=detail.value;
 if(!record||!context.value?.canDelete||deleting.value)return;
 try{
  await ElMessageBox.confirm('确定删除这条点检记录？删除后将从台账、统计和导出中移除。','删除点检记录',{confirmButtonText:'删除记录',cancelButtonText:'取消',type:'warning',customClass:'mr-overlay-panel'});
 }catch{return}
 if(!active()||detail.value!==record||!detailVisible.value||deleting.value)return;
 deleting.value=true;
 try{
  await api.remove(record.id);
  if(!active())return;
  detailVisible.value=false;
  if(query.page>1&&rows.value.length===1&&rows.value[0].id===record.id)query.page--;
  ElMessage.success('点检记录已删除');
  void load();
 }catch(e){if(active())detailError.value=e.message}
 finally{deleting.value=false}
}
async function openDetail(row){if(deleting.value)return;closeDetail();detailVisible.value=true;detailError.value='';detailLoading.value=true;const seq=detailSeq,c=new AbortController();detailController=c;try{const d=await api.detail(row.id,c.signal);if(!active()||seq!==detailSeq)return;detail.value=d;detailLoading.value=false;photoLoading.value=true;for(const p of d.photos){const blob=await api.photo(p.url,c.signal);if(!active()||seq!==detailSeq)return;evidence.value.push(URL.createObjectURL(blob))}}catch(e){if(active()&&seq===detailSeq&&!c.signal.aborted)detailError.value=e.message+'，可关闭后重试'}finally{if(seq===detailSeq){detailLoading.value=false;photoLoading.value=false}}}
function openMaintenance(issue){
 const query=issue.maintenanceRecordId?{recordId:issue.maintenanceRecordId}:{inspectionId:issue.id}
 void router.push({path:'/maintenance-records',query})
}
async function exportRecords(range={}) {
 if(exporting.value||!active())return false
 exporting.value=true
 error.value=''
 try {
  const filter={...params(),...range}
  const blob=await api.export(filter)
  if(!active())return false
  downloadRecordWorkbook(blob,`专业点检问题台账-${filter.from}-${filter.to}.xlsx`)
  return true
 } catch(e) {
  if(active())error.value=e.message
  return false
 } finally {
  exporting.value=false
 }
}
async function confirmLeave(){if(busy.value||preparing.value||deleting.value)return false;if(!dirty.value)return true;try{await ElMessageBox.confirm('点检内容尚未提交，离开后会清空。','离开专业点检',{confirmButtonText:'放弃并离开',cancelButtonText:'继续填写',type:'warning',customClass:'mr-overlay-panel'});return active()}catch{return false}}
function beforeUnload(e){if(dirty.value||busy.value||preparing.value){e.preventDefault();e.returnValue=''}}
function sessionChanged(){if(token===getToken())return;disposed=true;listController?.abort();closeDetail();releaseInputs();Object.assign(form,draft());rows.value=[];groups.value=[];total.value=0;context.value=null;detailVisible.value=false;filtersOpen.value=false;exportOpen.value=false;router.replace('/portal')}
useAppPullRefresh(()=>context.value?load():bootstrap(),{
 enabled:()=>Boolean(contextError.value||context.value&&mode.value==='records'),
 blocked:()=>loading.value||busy.value||preparing.value||exporting.value||dirty.value||detailVisible.value||filtersOpen.value
})
onBeforeRouteLeave(confirmLeave);onMounted(()=>{window.addEventListener('beforeunload',beforeUnload);window.addEventListener('auth-changed',sessionChanged);void bootstrap()});onBeforeUnmount(()=>{disposed=true;listController?.abort();closeDetail();releaseInputs();window.removeEventListener('beforeunload',beforeUnload);window.removeEventListener('auth-changed',sessionChanged)})
</script>
<style scoped>
:global(body.workbench-android:not(.workbench-android-professional-header) .pi-app-nav .mr-app-back){visibility:hidden}
.pi-app-tabs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));margin:0 -16px 10px;border-bottom:1px solid #e6eaf0}
.pi-app-tabs button{position:relative;min-height:44px;border:0;background:none;color:#526176;font:500 15px/1.4 var(--repair-font,system-ui,sans-serif);opacity:.85;cursor:pointer}
.pi-app-tabs button[aria-selected=true]{color:var(--pi-accent,#aa263d);font-weight:700;opacity:1}
.pi-app-tabs button[aria-selected=true]::after{content:"";position:absolute;bottom:-1px;left:25%;width:50%;height:3px;border-radius:3px;background:var(--pi-accent,#aa263d)}
.pi-app-tabs button:disabled{opacity:.5;cursor:default}
.professional-page{--pi-accent:#aa263d;--el-color-primary:#6059ac;max-width:1520px;margin:0 auto;padding:18px 22px 28px;background:#fff;color:#233044;border-radius:8px;box-sizing:border-box}
.pi-form{max-width:640px;margin:0 auto;--el-color-primary:#aa263d}
.pi-required{color:#962339;font-size:12px}.pi-field-note{margin-left:8px;font-size:12px;font-weight:400;color:#59687a}
.pi-area>label{margin-bottom:0}.pi-area>label span{margin-left:3px;color:#6c788a;font-size:12px;font-weight:400}.pi-area>.el-input{min-width:0}
.pi-type button:focus-visible,.pi-scope button:focus-visible{outline:2px solid var(--pi-accent,#aa263d);outline-offset:-2px}
.pi-photo-status{font-size:12px;color:#758093;margin:8px 0}.pi-save{padding-bottom:6px}
.pi-filter-dot{display:inline-block;width:5px;height:5px;background:#aa263d;border-radius:50%;margin-left:3px;flex:none}
.pi-desktop-filter-form{gap:12px;--el-color-primary:#6059ac;--el-color-primary-light-3:#8b86c4;--el-color-primary-dark-2:#4c4690}
.pi-desktop-filter-form .pi-scope button[aria-pressed=true]{border-color:#bcb7df;background:#f0effa;color:#6059ac}
.pi-stats.desktop-record-footer{justify-content:flex-start;gap:10px 24px;font-size:12px;color:#758093}.pi-stats>span:first-child,.pi-stats strong{color:#536177;font-weight:650}.pi-stats strong{margin-inline:3px}.pi-table{cursor:pointer}
.pi-detail-content{min-height:84px;overflow-wrap:anywhere}
.pi-detail-meta{margin:0 0 14px;color:#657284;font-size:13px;line-height:1.65}
.pi-detail-attribution{margin:16px 0 0;font-size:12px}
.pi-detail-problem h3,.pi-evidence h3{margin:0 0 6px;color:#657284;font-size:13px;font-weight:600}
.pi-detail-problem p{margin:0;white-space:pre-wrap;line-height:1.7;color:#263448}
.pi-evidence{margin-top:16px}
.pi-evidence-grid{display:flex;gap:10px;flex-wrap:wrap}
.pi-evidence-grid .el-image{width:116px;height:100px;border-radius:8px}
.pi-filter-form{max-width:640px;margin:0 auto;display:grid;gap:18px;color:#334257;font-size:14px}.pi-filter-form fieldset{border:0;padding:0;margin:0;min-width:0}.pi-filter-form legend{padding:0;margin-bottom:10px;font-weight:600}.pi-scope{display:grid;grid-template-columns:1fr 1fr;gap:10px}.pi-scope button{height:38px;border:1px solid #e1e5ec;border-radius:6px;background:#f6f7f9;color:#657184;font:inherit;cursor:pointer}.pi-scope button[aria-pressed=true]{background:#fbf0f2;border-color:#e1acb6;color:#aa263d;font-weight:600}
.pi-date-pair{display:flex;flex-wrap:wrap;gap:12px}.pi-date-pair label{display:grid;flex:1;gap:7px;min-width:120px;font-size:14px}.pi-date-pair input{box-sizing:border-box;width:100%;min-width:0;height:36px;padding:0 8px;font:inherit;color:#334257;border:1px solid #dce2e9;border-radius:6px;background:#fff}.pi-filter-search{display:grid;gap:8px;font-weight:600}.pi-filter-search .el-input{font-weight:400}.pi-filter-footer{display:flex;gap:10px;max-width:640px;margin:auto}.pi-filter-footer .el-button{flex:1;margin:0}.pi-filter-footer .el-button--primary{--el-color-primary:#aa263d;--el-color-primary-light-3:#bf6171;--el-color-primary-dark-2:#8c2032}
.pi-export-note{font-size:12px;line-height:1.6;color:#8993a1;margin:14px 0 0}.pi-export-actions{display:flex;justify-content:flex-end;margin-top:20px}.pi-error{margin:0;color:#ad3146;font-size:13px;line-height:1.5}
.professional-app{--el-color-primary:#aa263d;--mr-accent:#aa263d;--mr-gutter:16px;width:100%;padding:0 16px 16px;border-radius:0;font-size:14px}.professional-app .pi-app-nav{margin:0 -16px 0;background:#fff;color:#1a2b3c}
/* Category choices use the same evenly spaced button row as the repair form. */
.professional-app .pi-type{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:0 0 14px;max-width:none;background:none;border:0;border-radius:0;overflow:visible}
.professional-app .pi-type button{min-height:44px;padding:0 6px;border:1px solid #dce2ea;border-radius:9px;background:#fff;color:#526176;font:500 14px/1.4 var(--repair-font,system-ui,sans-serif);box-shadow:none}
.professional-app .pi-type button.active{border-color:#aa263d;background:#fcf1f3;color:#aa263d;font-weight:650;box-shadow:inset 0 0 0 1px #aa263d}.professional-app .pi-form .mr-field{margin-bottom:16px}.professional-app .pi-form :deep(.el-input__wrapper){min-height:36px}.professional-app .pi-form :deep(.el-textarea__inner){padding:9px 11px;line-height:1.6}.professional-app .pi-save .el-button{width:100%;height:40px;font-size:15px}
.professional-app .pi-photos{display:flex;flex-wrap:wrap;gap:10px}.professional-app .pi-photos .mr-photo,.professional-app .pi-photos .mr-add-photo{width:72px;height:72px;box-sizing:border-box;flex:none}.professional-app .pi-photos .mr-photo{position:relative}.professional-app .pi-photos .mr-photo :deep(.el-image){width:100%;height:100%;border-radius:6px}.professional-app .pi-photos .mr-photo>button{position:absolute;top:-5px;right:-5px;display:grid;place-items:center;width:20px;height:20px;padding:0;border:0;border-radius:50%;background:#aa263d;color:#fff}.professional-app .pi-photos .mr-add-photo{position:relative;display:flex;flex-direction:column;gap:4px;align-items:center;justify-content:center;overflow:hidden;border:1px dashed #d7dce4;border-radius:6px;background:#fafbfc;color:#758093;font-size:11px}.professional-app .pi-photos .mr-add-photo>.el-icon{font-size:22px}.professional-app .pi-photos input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}
.professional-app .pi-list-type{max-width:none}.professional-app .pi-list-summary{min-height:38px}.professional-app .pi-record-row{padding-top:12px;padding-bottom:12px}.professional-app .pi-record-row .mr-record-title{gap:8px}.professional-app .pi-record-row .mr-record-title strong{overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:14px}.professional-app .pi-record-type{flex:none;color:#aa263d;font-size:11px;background:#fbf0f2;padding:2px 6px;border-radius:4px}.professional-app .pi-record-row .mr-record-meta{gap:10px}.professional-app .pi-record-row .mr-record-meta>span{overflow:hidden;white-space:nowrap;text-overflow:ellipsis;min-width:0}.professional-app .pi-record-row .mr-record-meta time{flex:none;font-size:11px;color:#8993a1}.professional-app .pi-pagination{justify-content:center}
:global(body.workbench-mobile #app .app-task-page .page-content[data-page="/professional-inspection"]){min-height:100vh;min-height:100dvh;padding:0;background:#fff}
@media(max-width:760px){.pi-stats.desktop-record-footer{gap:8px 16px}.pi-evidence-grid .el-image{width:92px;height:84px}}
</style>
