<template>
  <div class="check-page icm-page" :class="{'icm-compact':compact}">
    <AppInventoryOrders v-if="compact" :query="query" :rows="records" :total="orderTotal" :loading="loading" :error="loadError" :is-admin="isAdmin" :has-filters="hasOrderFilters" :workshops="workshopOptions" @status="setStatus" @date="setDate" @workshop="setWorkshop" @reset="resetFilters" :refresh="load" @detail="viewDetail" @page="setPage">
      <template v-if="canUseQuOrders" #monthExport>
        <button type="button" class="icm-mobile-export" :disabled="Boolean(exporting)" aria-label="导出制曲月表" title="导出制曲月表" @click="openMonthExport">
          <el-icon aria-hidden="true"><Download /></el-icon><span>导出</span>
        </button>
      </template>
    </AppInventoryOrders>
    <template v-else>
      <section class="icm-filters" aria-label="筛选盘点记录">
        <label class="icm-field"><span>盘点日期</span><el-date-picker v-model="query.date" type="date" value-format="YYYY-MM-DD" placeholder="全部日期" clearable aria-label="筛选盘点日期" @change="searchOrders" /></label>
        <label v-if="isAdmin" class="icm-field"><span>车间</span><el-select v-model="query.workshopCode" clearable placeholder="全部车间" aria-label="筛选盘点车间" @change="searchOrders"><el-option v-for="item in workshopOptions" :key="item.code" :label="item.name" :value="item.code" /></el-select></label>
        <label class="icm-field"><span>记录状态</span><el-select v-model="query.status" placeholder="全部状态" clearable aria-label="筛选记录状态" @change="searchOrders"><el-option label="已完成" value="已完成" /><el-option label="历史未生效" value="历史未生效" /></el-select></label>
        <div class="icm-filter-actions">
          <el-button v-if="hasOrderFilters" text @click="resetFilters">重置</el-button>
          <el-button :loading="loading" type="primary" @click="searchOrders">查询</el-button>
        </div>
      </section>
      <section class="icm-records" aria-label="盘点记录">
        <div class="icm-list-heading">
          <div class="icm-list-label">
            <strong>盘点记录</strong>
            <span aria-live="polite">{{ loading ? '读取中…' : loadError ? '读取失败' : `共 ${orderTotal} 条` }}</span>
          </div>
          <el-dropdown v-if="showQuRecordActions" class="icm-record-actions" trigger="click" @command="runQuRecordAction">
            <el-button>盘点操作<el-icon class="el-icon--right" aria-hidden="true"><ArrowDown /></el-icon></el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item v-if="canRecord" command="record">填写实盘</el-dropdown-item>
                <el-dropdown-item command="month" :disabled="Boolean(exporting)">导出月表</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
        <el-alert v-if="loadError" :title="loadError" type="error" :closable="false" show-icon><el-button text @click="load">重试</el-button></el-alert>
        <el-table :data="records" v-loading="loading" row-key="_id" :empty-text="loadError ? '未取得记录，请重试' : hasOrderFilters ? '没有符合筛选条件的记录' : '暂无盘点记录'" class="icm-table web-data-table">
          <el-table-column prop="inventoryDate" label="盘点日期" min-width="114" class-name="table-date" />
          <el-table-column label="车间" min-width="108"><template #default="{row}">{{ workshopName(row.workshopCode) }}</template></el-table-column>
          <el-table-column prop="inventoryUser" label="盘点人" show-overflow-tooltip min-width="96" />
          <el-table-column label="盘点项" align="right" min-width="80"><template #default="{row}">{{ row.count.rows.length }} 项</template></el-table-column>
          <el-table-column label="账实核对" min-width="170"><template #default="{row}"><div class="icm-results"><span v-if="row.gains" class="icm-gain">盘盈 {{ row.gains }} 项</span><span v-if="row.losses" class="icm-loss">盘亏 {{ row.losses }} 项</span><span v-if="row.count.unverifiedCount" class="icm-pending">待核实 {{ row.count.unverifiedCount }} 项</span><span v-if="!row.count.rows.length" class="icm-muted">未记录明细</span><span v-else-if="!row.count.differenceCount&&!row.count.unverifiedCount" class="icm-normal">账实一致</span></div></template></el-table-column>
          <el-table-column label="状态" min-width="110" align="center"><template #default="{row}"><el-tag :type="completed(row)?'success':'info'" size="small">{{ statusLabel(row) }}</el-tag></template></el-table-column>
          <el-table-column label="盘点单号" min-width="182" class-name="table-code">
            <template #default="{row}">
              <button type="button" class="icm-order-link" :aria-label="`查看${row.inventoryNo || row.inventoryDate}盘点明细`" @click="viewDetail(row)">
                {{ row.inventoryNo || '查看盘点明细' }}
              </button>
            </template>
          </el-table-column>
        </el-table>
        <div v-if="orderTotal" class="icm-pagination"><el-pagination v-model:current-page="query.page" v-model:page-size="query.pageSize" :total="orderTotal" :page-sizes="[20,50,100]" layout="sizes, prev, pager, next" @current-change="load" @size-change="searchOrders" /></div>
      </section>
    </template>

    <el-dialog v-model="detailVisible" class="icm-detail-dialog" :class="{'icm-detail-compact':compact}" title="盘点明细" :width="quDetail ? 'min(1200px, 94vw)' : 'min(1000px, 94vw)'" :close-on-click-modal="false" align-center @close="closeDetail">
      <p v-if="detailLoading" class="icm-detail-message" role="status">正在读取盘点明细…</p>
      <el-alert v-else-if="detailError" :title="detailError" type="error" :closable="false"><el-button @click="viewDetail(detailTarget)">重试</el-button></el-alert>
      <template v-else-if="detail">
        <header class="icm-detail-heading"><strong>{{ detail.inventoryNo || '盘点记录' }}</strong><el-tag :type="completed(detail)?'success':'info'">{{ statusLabel(detail) }}</el-tag><router-link v-if="detail.hasAdjustmentMovements && detail.inventoryNo && detail.workshopCode" :to="movementLink(detail)">查看调整流水</router-link></header>
        <dl class="icm-detail-meta"><div><dt>日期</dt><dd>{{ detail.inventoryDate || '未记录' }}</dd></div><div><dt>车间</dt><dd>{{ workshopName(detail.workshopCode) }}</dd></div><div><dt>盘点人</dt><dd>{{ detail.inventoryUser || '未记录' }}</dd></div><div><dt>记录时间</dt><dd>{{ formatTime(detail.createTime) }}</dd></div></dl>
        <p v-if="detail.inventoryRemark&&detail.inventoryRemark!=='无说明'" class="icm-remark">{{ detail.inventoryRemark }}</p>
        <div class="icm-detail-summary"><strong>共 {{ detailCount.rows.length }} 项</strong><span v-if="detailGains" class="icm-gain">盘盈 {{ detailGains }} 项</span><span v-if="detailLosses" class="icm-loss">盘亏 {{ detailLosses }} 项</span><span v-if="detailCount.unverifiedCount" class="icm-pending">待核实 {{ detailCount.unverifiedCount }} 项</span><span v-if="detailCount.rows.length&&!detailCount.differenceCount&&!detailCount.unverifiedCount" class="icm-normal">账实一致</span></div>
        <div class="icm-detail-tools"><el-input v-model="detailKeyword" clearable placeholder="编码或名称" aria-label="查找盘点明细" /><el-checkbox v-model="differencesOnly">仅看差异及待核实</el-checkbox></div>
        <p v-if="detailCount.unverifiedCount" class="icm-verification-note">待核实项缺少有效账面或实盘数量，不计为账实一致。</p>
        <div v-if="compact" class="icm-item-list" aria-label="盘点备件明细">
          <article v-for="(item,index) in visibleDetailItems" :key="`${inventoryCountItemId(item.row)}-${index}`" class="icm-item">
            <header><strong>{{ itemName(item.row) }}</strong><span :class="resultClass(item)">{{ resultLabel(item) }}</span></header>
            <p>{{ item.row.materialCode || '编码未记录' }}<span v-if="itemLocation(item.row)"> · {{ itemLocation(item.row) }}</span></p>
            <dl>
              <div><dt>账面</dt><dd>{{ quantityText(item.snapshot,item.unit) }}</dd></div>
              <div><dt>实盘</dt><dd>{{ quantityText(item.actual,item.unit) }}</dd></div>
              <div><dt>{{ quDetail ? '差异数' : '差额' }}</dt><dd :class="resultClass(item)">{{ deltaText(item) }}</dd></div>
              <template v-if="quDetail">
                <div><dt>最高储备</dt><dd>{{ quantityText(item.row.maxStock ?? null,item.unit) }}</dd></div>
                <div><dt>订购值</dt><dd>{{ quantityText(item.row.reorderPoint ?? null,item.unit) }}</dd></div>
                <div v-if="item.row.differenceReason || item.status==='difference'" class="icm-difference-reason"><dt>差异原因</dt><dd>{{ item.row.differenceReason || '未记录' }}</dd></div>
              </template>
            </dl>
            <el-button v-if="hasPhoto(item.row)" link type="primary" @click="viewPhoto(item.row)">查看照片</el-button>
          </article>
          <el-empty v-if="!filteredDetailItems.length" :description="detailCount.rows.length?'没有符合条件的明细':'此记录未保存盘点明细'" />
        </div>
        <el-table v-else :data="visibleDetailItems" max-height="420" border :empty-text="detailCount.rows.length?'没有符合条件的明细':'此记录未保存盘点明细'" class="icm-detail-table web-data-table">
          <el-table-column label="编码" min-width="122" class-name="table-code"><template #default="{row}">{{ row.row.materialCode || '未记录' }}</template></el-table-column>
          <el-table-column label="名称 / 库位" min-width="206"><template #default="{row}"><div class="icm-part-name"><strong>{{ itemName(row.row) }}</strong><small v-if="itemLocation(row.row)">{{ itemLocation(row.row) }}</small></div></template></el-table-column>
          <el-table-column label="盘点时账面" align="right" width="106"><template #default="{row}">{{ quantityText(row.snapshot,row.unit) }}</template></el-table-column>
          <el-table-column label="实盘" align="right" width="96"><template #default="{row}">{{ quantityText(row.actual,row.unit) }}</template></el-table-column>
          <el-table-column :label="quDetail ? '差异数' : '差额'" align="right" width="96"><template #default="{row}"><span :class="resultClass(row)">{{ deltaText(row) }}</span></template></el-table-column>
          <el-table-column v-if="quDetail" label="最高储备" align="right" width="100"><template #default="{row}">{{ quantityText(row.row.maxStock ?? null,row.unit) }}</template></el-table-column>
          <el-table-column v-if="quDetail" label="订购值" align="right" width="92"><template #default="{row}">{{ quantityText(row.row.reorderPoint ?? null,row.unit) }}</template></el-table-column>
          <el-table-column v-if="quDetail" label="差异原因" min-width="164"><template #default="{row}"><span class="icm-reason-text">{{ row.row.differenceReason || (row.status==='difference' ? '未记录' : '—') }}</span></template></el-table-column>
          <el-table-column label="结果" width="92" align="center"><template #default="{row}"><span :class="resultClass(row)">{{ resultLabel(row) }}</span></template></el-table-column>
          <el-table-column v-if="photoIds.size" label="照片" width="90" align="center"><template #default="{row}">
            <el-button v-if="hasPhoto(row.row)" link type="primary" @click="viewPhoto(row.row)">查看</el-button>
          </template></el-table-column>
        </el-table>
        <el-button v-if="filteredDetailItems.length>detailItemLimit" class="icm-show-more" @click="detailItemLimit+=60">继续显示（剩余 {{ filteredDetailItems.length-detailItemLimit }} 项）</el-button>
      </template>
      <template #footer>
        <el-button v-if="quDetail && detailCount.rows.length" :loading="exporting==='order'" :disabled="exporting==='month'" class="app-export-action" aria-label="导出盘点明细 Excel" @click="exportDetail"><el-icon v-if="exporting!=='order'"><Download /></el-icon>{{compact?'导出':'导出 Excel'}}</el-button>
        <el-button @click="detailVisible=false">关闭</el-button>
      </template>
    </el-dialog>
    <el-dialog v-model="photoVisible" title="盘点照片" width="min(660px, 94vw)" append-to-body @close="closePhoto">
      <p v-if="photoLoading" role="status">正在读取照片…</p>
      <el-alert v-else-if="photoError" :title="photoError" type="error" :closable="false" />
      <img v-else-if="photoUrl" :src="photoUrl" alt="盘点照片" style="display:block;max-width:100%;max-height:65vh;margin:auto;object-fit:contain" />
    </el-dialog>

    <el-dialog v-model="monthlyOpen" title="导出制曲月表" width="min(380px, 94vw)" :close-on-click-modal="false" align-center @close="cancelExport('month')">
      <label class="icm-field icm-export-month">
        <span>盘点月份</span>
        <el-date-picker v-model="exportMonth" type="month" value-format="YYYY-MM" format="YYYY年MM月" :clearable="false" :disabled="exporting==='month'" aria-label="选择盘点月份" />
      </label>
      <p class="icm-export-note">同一备件以当月最近一次已完成的盘点为准。</p>
      <template #footer>
        <el-button @click="monthlyOpen=false">取消</el-button>
        <el-button type="primary" :disabled="!exportMonth || exporting==='order'" :loading="exporting==='month'" @click="exportMonthly">导出 Excel</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, onBeforeUnmount, nextTick, reactive, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { ArrowDown, Download } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import AppInventoryOrders from '../app/AppInventoryOrders.vue'
import { isAppSurface } from '../app/surface.mjs'
import { useAppPullRefresh } from '../app/pull-refresh.mjs'
import { getInventoryOrder, getInventoryOrders } from '../api'
import { canReadFeature } from '../utils/feature-access.mjs'
import { getInventoryCountPhoto } from '../api/inventory-count-photos'
import { exportInventoryOrder, exportInventoryOrderMonth } from '../api-inventory-count-export.js'
import { getToken, getUser, userWorkshopCode } from '../auth'
import { boundedPage, createListViewState, listViewFingerprint } from '../utils/list-view-state.mjs'
import { inventoryCountSummary, inventoryCountItemId } from '../utils/inventory-count.mjs'
import { downloadRecordWorkbook, maintenanceDay } from '../utils/maintenance-records.mjs'

const route=useRoute(),router=useRouter(),currentUser=getUser(),initialToken=getToken()
const isAdmin=currentUser?.role==='admin'
const canRecord=canReadFeature(currentUser,'/inventory-count')
const canUseQuOrders=isAdmin||userWorkshopCode()==='qu_making'
const quEntry={path:'/inventory-count',query:{workshopCode:'qu_making'}}
const media=window.matchMedia('(max-width:760px)'),small=ref(media.matches)
const compact=computed(()=>isAppSurface()||small.value)
const workshopOptions=[{code:'raw_grain',name:'原粮车间'},{code:'qu_making',name:'制曲车间'},{code:'brewing',name:'酿酒车间'}]
const validStatus=value=>['已完成','历史未生效'].includes(value)?value:''
const validWorkshop=value=>workshopOptions.some(item=>item.code===value)?value:''
const linkedOrderNo = typeof route.query.orderNo === 'string' ? route.query.orderNo.trim().slice(0,100) : ''
const query=reactive({status:validStatus(route.query.status),workshopCode:isAdmin?validWorkshop(route.query.workshopCode):userWorkshopCode(),orderNo:linkedOrderNo,date:'',page:1,pageSize:20})
let openLinkedOrder = Boolean(linkedOrderNo)
const viewState=createListViewState({view:'check',user:currentUser,scope:{...route.query},queryKeys:Object.keys(query)})
const restoredState=viewState.read()
if(restoredState){const saved=restoredState.query;Object.assign(query,{status:validStatus(saved.status),workshopCode:isAdmin?validWorkshop(saved.workshopCode):userWorkshopCode(),date:typeof saved.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(saved.date)?saved.date:'',page:boundedPage(saved.page),pageSize:[20,50,100].includes(saved.pageSize)?saved.pageSize:20})}
let restoreScroll=restoredState?.scrollTop??null,orderRequest=0,detailRequest=0,disposed=false
const active=()=>!disposed&&getToken()===initialToken&&listViewFingerprint(getUser())===listViewFingerprint(currentUser)
const loading=ref(false),loadError=ref(''),list=ref([]),orderTotal=ref(0)
const hasOrderFilters=computed(()=>Boolean(query.status||query.date||query.orderNo||query.workshopCode!==(isAdmin?'':userWorkshopCode())))
const showQuRecordActions=computed(()=>canUseQuOrders&&query.workshopCode==='qu_making')
const records=computed(()=>list.value.map(row=>{const count=inventoryCountSummary(row);return {...row,count,gains:count.rows.filter(item=>item.status==='difference'&&item.actual>item.snapshot).length,losses:count.rows.filter(item=>item.status==='difference'&&item.actual<item.snapshot).length}}))
const detailVisible=ref(false),detail=ref(null),detailLoading=ref(false),detailError=ref(''),detailTarget=ref(null)
const photoVisible=ref(false),photoUrl=ref(''),photoLoading=ref(false),photoError=ref('')
const photoIds=computed(()=>new Set(detail.value?.photoInventoryIds || []))
const hasPhoto=row=>photoIds.value.has(String(inventoryCountItemId(row)))
let photoRequest
function closePhoto() {
  photoRequest?.abort()
  photoRequest=undefined
  if(photoUrl.value) URL.revokeObjectURL(photoUrl.value)
  photoUrl.value=photoError.value=''
  photoLoading.value=photoVisible.value=false
}
async function viewPhoto(row) {
  const id=detail.value?._id
  if(!id || !hasPhoto(row))return
  closePhoto()
  const request=new AbortController()
  photoRequest=request
  photoLoading.value=photoVisible.value=true
  try {
    const image=await getInventoryCountPhoto(id,inventoryCountItemId(row),request.signal)
    if(photoRequest===request)photoUrl.value=URL.createObjectURL(image)
  } catch {
    if(photoRequest===request)photoError.value='照片无法读取'
  } finally {
    if(photoRequest===request)photoLoading.value=false
  }
}
const quDetail=computed(()=>detail.value?.workshopCode==='qu_making')
const monthlyOpen=ref(false),exportMonth=ref(''),exporting=ref('')
let exportController
const detailKeyword=ref(''),differencesOnly=ref(false),detailItemLimit=ref(60)
const detailCount=computed(()=>inventoryCountSummary(detail.value))
const detailGains=computed(()=>detailCount.value.rows.filter(item=>item.status==='difference'&&item.actual>item.snapshot).length)
const detailLosses=computed(()=>detailCount.value.rows.filter(item=>item.status==='difference'&&item.actual<item.snapshot).length)
const filteredDetailItems=computed(()=>{const keyword=detailKeyword.value.trim().toLowerCase();return detailCount.value.rows.filter(item=>(!differencesOnly.value||item.status!=='normal')&&(!keyword||`${item.row.materialCode||''} ${itemName(item.row)}`.toLowerCase().includes(keyword)))})
const visibleDetailItems=computed(()=>filteredDetailItems.value.slice(0,detailItemLimit.value))
watch([detailKeyword,differencesOnly],()=>{detailItemLimit.value=60})
function completed(row){return ['已完成','已通过'].includes(row.approveStatus)}
function statusLabel(row){return completed(row)?'已完成':'历史未生效'}
function workshopName(code){return workshopOptions.find(item=>item.code===code)?.name||code||'未记录车间'}
function formatTime(value){return value?String(value).replace('T',' ').slice(0,16):'未记录'}
function itemName(row){return row.partName||row.materialDesc||`库存记录 ${row.partId||row.inventoryId||'未编号'}`}
function itemLocation(row){
  if ((row.workshopCode || detail.value?.workshopCode) === 'qu_making') return String(row.locationNote ?? '').trim()
  return [row.warehouseAreaName,row.locationCode||(row.shelf!=null?`${row.shelf}号架${row.layer!=null?` ${row.layer}层`:''}`:'')].filter(Boolean).join(' · ')
}
function quantityText(value,unit){return value===null?'未记录':`${value}${unit?' '+unit:''}`}
function deltaText(item){if(item.status==='unverified')return '待核实';const delta=item.status==='normal'?0:Number((item.actual-item.snapshot).toFixed(9));return `${delta>0?'+':''}${delta}${item.unit?' '+item.unit:''}`}
function resultLabel(item){return item.status==='unverified'?'待核实':item.status==='normal'?'一致':item.actual>item.snapshot?'盘盈':'盘亏'}
function resultClass(item){return item.status==='unverified'?'icm-pending':item.status==='normal'?'icm-normal':item.actual>item.snapshot?'icm-gain':'icm-loss'}
function searchOrders(){query.page=1;restoreScroll=null;return load()}
function setStatus(value){query.status=validStatus(value);return searchOrders()}
function setDate(value){query.date=value||'';return searchOrders()}
function setWorkshop(value){query.workshopCode=isAdmin?validWorkshop(value):userWorkshopCode();return searchOrders()}
function setPage(value){query.page=boundedPage(value);return load()}
function resetFilters(){openLinkedOrder=false;Object.assign(query,{status:'',date:'',orderNo:'',workshopCode:isAdmin?'':userWorkshopCode()});router.replace({query:{}});return searchOrders()}
function movementLink(order) {
  return { path:'/movements', query:{ scope:'1', workshopCode:order.workshopCode, type:'inventory_adjustment', orderNo:order.inventoryNo } }
}
function runQuRecordAction(action){
  if(!showQuRecordActions.value)return
  if(action==='record'&&canRecord)return router.push(quEntry)
  if(action==='month')openMonthExport()
}
function openMonthExport(){
  if(!active()||!canUseQuOrders)return
  exportMonth.value=(query.date||maintenanceDay().from).slice(0,7)
  monthlyOpen.value=true
}
async function exportWorkbook(kind,request,filename){
  if(!active()||exporting.value)return false
  const controller=new AbortController()
  exportController=controller;exporting.value=kind
  try{
    const blob=await request(controller.signal)
    if(!active()||controller.signal.aborted)return false
    downloadRecordWorkbook(blob,filename)
    return true
  }catch(error){
    if(active()&&!controller.signal.aborted)ElMessage.error(error.message||'盘点清单导出失败，请重试。')
    return false
  }finally{
    exportController=null;exporting.value=''
  }
}
function cancelExport(kind){if(exporting.value===kind)exportController?.abort()}
function exportDetail(){
  if(!quDetail.value||!detail.value?._id)return
  const { _id }=detail.value
  return exportWorkbook('order',signal=>exportInventoryOrder(_id,signal),`制曲盘库清单-${_id}.xlsx`)
}
async function exportMonthly(){
  const month=exportMonth.value
  if(!canUseQuOrders||!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(month))return
  if(await exportWorkbook('month',signal=>exportInventoryOrderMonth(month,signal),`制曲盘库清单-${month}.xlsx`))monthlyOpen.value=false
}
async function load(){
  if(!active())return
  const request=++orderRequest
  loading.value=true;loadError.value='';list.value=[]
  try{
    const result=await getInventoryOrders({...query,workshopCode:isAdmin?query.workshopCode:userWorkshopCode()})
    if(!active()||request!==orderRequest)return
    list.value=Array.isArray(result.data)?result.data:[];orderTotal.value=Number(result.total)||0
    const lastPage=Math.max(1,Math.ceil(orderTotal.value/query.pageSize))
    if(query.page>lastPage){query.page=lastPage;return load()}
    if(!list.value.length&&orderTotal.value>0)loadError.value='记录数量与列表暂未同步，请重试。'
    if (openLinkedOrder && orderTotal.value === 1 && list.value[0]?.inventoryNo === query.orderNo) {
      openLinkedOrder = false
      void viewDetail(list.value[0])
    }
    if(restoreScroll!==null){await nextTick();if(active()&&request===orderRequest){window.scrollTo(0,restoreScroll);restoreScroll=null}}
  }catch(error){if(active()&&request===orderRequest){list.value=[];orderTotal.value=0;loadError.value=error.response?.data?.msg||'盘点记录读取失败，请重试。'}}
  finally{if(request===orderRequest)loading.value=false}
}
async function viewDetail(row){
  if(!row?._id||!active())return
  const request=++detailRequest
  detailTarget.value=row;detail.value=null;detailError.value='';detailLoading.value=true;detailKeyword.value='';differencesOnly.value=false;detailItemLimit.value=60;detailVisible.value=true
  try{const result=await getInventoryOrder(row._id);if(active()&&request===detailRequest){if(!result.data)throw Error('empty detail');detail.value=result.data}}
  catch(error){if(active()&&request===detailRequest)detailError.value=error.response?.data?.msg||'盘点明细读取失败，请重试。'}
  finally{if(request===detailRequest)detailLoading.value=false}
}
function closeDetail(){cancelExport('order');closePhoto();detailRequest++;detail.value=null;detailLoading.value=false;detailError.value=''}
function rememberView(){if(active())viewState.save({query:{...query},scrollTop:window.scrollY})}
function resize(){small.value=media.matches}
function sessionChanged(){if(active())return;closePhoto();disposed=true;orderRequest++;detailRequest++;exportController?.abort();list.value=[];orderTotal.value=0;detail.value=null;detailTarget.value=null;detailVisible.value=false;monthlyOpen.value=false;router.replace('/portal')}
onBeforeRouteLeave(()=>{rememberView()})
useAppPullRefresh(load,{blocked:()=>loading.value||detailVisible.value||exporting.value})
onMounted(()=>{media.addEventListener('change',resize);window.addEventListener('auth-changed',sessionChanged);void load()})
onBeforeUnmount(()=>{closePhoto();rememberView();disposed=true;orderRequest++;detailRequest++;exportController?.abort();media.removeEventListener('change',resize);window.removeEventListener('auth-changed',sessionChanged)})
</script>

<style scoped>
.icm-order-link{max-width:100%;padding:0;border:0;background:none;color:var(--el-color-primary);font:inherit;white-space:normal;overflow-wrap:anywhere;text-align:left;text-decoration:underline;text-underline-offset:3px;cursor:pointer}
.icm-order-link:hover{color:var(--el-color-primary-dark-2)}
.icm-order-link:focus-visible{outline:2px solid currentColor;outline-offset:2px}
.icm-page{--icm-control-height:38px}
.icm-filter-actions{margin-inline-start:auto}
.icm-list-heading{flex-wrap:wrap}
.icm-list-label{display:flex;align-items:center;gap:10px}
.icm-list-label>span{color:#758396;font-size:13px}
.icm-record-actions{margin-inline-start:auto}
.icm-filters :deep(.el-date-editor.el-input){--el-input-height:var(--icm-control-height)}
.icm-filters :deep(.el-button),.icm-record-actions :deep(.el-button){height:var(--icm-control-height)}
.icm-mobile-export{display:inline-flex;align-items:center;justify-content:center;gap:5px;min-width:44px;min-height:44px;padding:0 6px;background:none;border:0;border-radius:5px;color:#96314a;font:inherit;font-size:13px;font-weight:650;cursor:pointer}
.icm-mobile-export:focus-visible{outline:2px solid #a82f48;outline-offset:2px}
.icm-mobile-export:disabled{opacity:.55;cursor:default}
.icm-difference-reason{grid-column:1/-1}.icm-reason-text,.icm-difference-reason dd{white-space:pre-wrap;overflow-wrap:anywhere}
.icm-export-note{margin:12px 0 0;color:#617183;font-size:13px;line-height:1.5}
.icm-page{color:#23364a;min-width:0}.icm-filters{display:flex;align-items:flex-end;flex-wrap:wrap;gap:12px 18px;padding:16px 18px;margin-bottom:16px;background:#fff;border:1px solid #e3e8ee;border-radius:10px}.icm-field{display:flex;flex-direction:column;gap:7px;width:180px;font-size:13px;color:#617183}.icm-field:first-child{width:200px}.icm-field :deep(.el-select),.icm-field :deep(.el-date-editor){width:100%;min-width:0}.icm-filter-actions{display:flex;align-items:center;gap:8px}.icm-filter-actions :deep(.el-button){margin:0}.icm-records{overflow:hidden;border:1px solid #e3e8ee;border-radius:10px;background:#fff}.icm-list-heading{display:flex;align-items:center;gap:10px;padding:16px 18px;border-bottom:1px solid #e9edf2}.icm-list-heading strong{font-size:15px}.icm-records>.el-alert{border-radius:0}.icm-table{width:100%}.icm-results{display:flex;gap:4px 12px;flex-wrap:wrap;font-size:13px}.icm-normal{color:#24734d}.icm-gain{color:#9b631c}.icm-loss{color:#b03043}.icm-pending{color:#946019}.icm-muted{color:#758396}.icm-pagination{display:flex;justify-content:flex-end;padding:16px;overflow:auto}.icm-detail-message{padding:24px 0;color:#758396}.icm-detail-heading{display:flex;align-items:center;justify-content:space-between;gap:12px}.icm-detail-heading>strong{font-size:16px;overflow-wrap:anywhere;min-width:0}.icm-detail-heading>.el-tag{flex:none}.icm-detail-meta{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin:18px 0;padding:14px;background:#f6f8fa;border-radius:8px}.icm-detail-meta dt{font-size:12px;color:#758396}.icm-detail-meta dd{margin:6px 0 0;font-size:14px;overflow-wrap:anywhere;color:#23364a}.icm-remark{margin:0 0 16px;color:#617183;font-size:13px;line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere}.icm-detail-summary{display:flex;align-items:center;flex-wrap:wrap;gap:8px 16px;font-size:13px;margin:16px 0 12px}.icm-detail-tools{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin-bottom:12px}.icm-detail-tools>.el-input{width:230px}.icm-verification-note{font-size:12px;color:#946019;line-height:1.5}.icm-part-name{display:flex;flex-direction:column;gap:4px;line-height:1.5;overflow-wrap:anywhere}.icm-part-name strong{font-weight:500}.icm-part-name small{color:#758396;font-size:12px}.icm-show-more{display:block;margin:14px auto 0}.icm-item-list{display:grid;gap:10px}.icm-item{border:1px solid #e3e8ee;border-radius:9px;padding:12px}.icm-item>header{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;font-size:14px;line-height:1.5}.icm-item>header strong{min-width:0;overflow-wrap:anywhere}.icm-item>header>span{flex:none;font-size:12px}.icm-item>p{margin:6px 0 0;font-size:12px;color:#758396;overflow-wrap:anywhere}.icm-item dl{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:12px 0 0;padding-top:10px;border-top:1px solid #edf0f3}.icm-item dt{font-size:11px;color:#758396}.icm-item dd{margin:5px 0 0;font-size:14px;overflow-wrap:anywhere}.icm-detail-compact .icm-detail-meta{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.icm-detail-compact .icm-detail-tools{gap:4px}.icm-detail-compact .icm-detail-tools>.el-input{width:100%}:global(.icm-detail-dialog .el-dialog__body){max-height:68vh;max-height:68dvh;overflow:auto;overscroll-behavior:contain}:global(.icm-detail-compact){max-width:94vw!important;border-radius:12px!important}
.icm-field.icm-export-month{width:100%}
</style>
