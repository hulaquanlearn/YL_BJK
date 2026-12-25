<template>
 <section class="order-desk" :class="{'working-desk':mobile,'report-desk':reportPage,'channel-page':channelPage}" :aria-label="channelPage?'通知渠道':'维修管理'">
  <header v-if="mobile&&!android" class="working-nav">
   <router-link :to="channelPage?'/account?tab=profile':'/portal'" :aria-label="channelPage?'返回个人资料':'返回工作台'"><el-icon><ArrowLeft/></el-icon></router-link>
   <h1>{{channelPage?'通知渠道':'维修管理'}}</h1>
  </header>
  <template v-if="!channelPage">
  <RepairManagementBar :active="stage" :workshops="mobile?undefined:context.workshops" :scope="reportPage?form.workshopCode:scope" @scope="selectScope" :can-write="context.canWrite" @create="createOpen=true"/>
  <el-alert v-if="error" :title="error" type="error" :closable="false"><el-button text @click="init">重试</el-button></el-alert>
  <div v-if="!reportPage||context.canWrite" class="order-tools">
   <RepairWorkshop v-if="mobile" :workshops="context.workshops" :scope="reportPage?form.workshopCode:scope"
    :required="reportPage" :disabled="reportPage&&busy" :types="reportPage?currentTypes:null" :kind="form.kind"
    @scope="chooseWorkshop" @kind="changeKind"/>
   <select v-if="!mobile" v-model="filter" class="hub-scope" aria-label="工单范围" @change="load(true)">
    <option v-for="(label,key) in filters" :key="key" :value="key">{{label}}{{key==='mine'&&pending?' ('+pending+')':''}}</option>
   </select>
   <form v-if="!reportPage" role="search" @submit.prevent="load(true)">
    <el-input v-model="search" clearable maxlength="100" :placeholder="mobile?'搜索工单':'单号、设备、位置、故障'" aria-label="搜索工单" @clear="load(true)">
     <template #suffix><button class="icon-action" type="submit" aria-label="查询"><el-icon><Search/></el-icon></button></template>
    </el-input>
   </form>
   <button v-if="!mobile&&context.canWrite" class="icon-action pref" type="button" title="通知设置" aria-label="通知设置" @click="openSettings"><el-icon><Setting/></el-icon></button>
  </div>
  <template v-if="reportPage">
   <AppRepairReport v-if="context.canWrite" :form="form" :context="context" :priorities="priorities"
    :recipients="recipients" :person-label="personLabel" :photos="photos" :busy="busy"
    @add="add" @remove="remove" @submit="submit"/>
   <footer v-if="context.canWrite&&form.workshopCode" class="report-submit">
    <el-button type="primary" native-type="submit" form="new-ticket" :loading="busy">确认派单</el-button>
   </footer>
  </template>
  <template v-else>
  <div v-if="mobile" class="repair-options" role="group" aria-label="工单范围">
   <button v-for="(label,key) in filters" :key="key" type="button" :aria-pressed="filter===key" @click="filter=key;load(true)">{{label}}</button>
  </div>
  <div v-loading="loading" class="order-list">
   <div v-if="items.length&&!workingList" class="columns-head" aria-hidden="true">
    <span>单号</span><span>设备 / 故障</span><span>位置</span><span>维修人</span><span>登记时间</span><span>状态</span>
   </div>
   <button v-for="row in items" :key="row.id" :class="[workingList?'working-ticket':'ticket',{urgent:row.priority==='urgent'&&!row.closed_at}]" @click="open(row)">
    <template v-if="workingList">
     <span class="working-title">
      <strong>{{row.equipment}}</strong>
      <span v-if="row.priority==='urgent'" class="working-urgent">紧急</span>
      <span v-if="needsMe(row)" class="working-await">待我接单</span>
      <span v-else-if="filter==='submitted'" :class="row.closed_at?'working-taken':'working-await'">{{status(row)}}</span>
      <el-icon><ArrowRight/></el-icon>
     </span>
     <span class="working-location"><el-icon><Location/></el-icon><span>{{context.workshops?.length>1&&!scope?row.workshopName?.replace(/车间$/,'')+' · ':''}}{{row.location}}</span></span>
     <span class="working-description">{{row.description}}</span>
     <span class="working-meta"><span>{{row.state==='pending'?'指派给　'+row.targets.map(t=>t.person).join('、'):'维修人　'+repairers(row)}}</span><time :title="date(row.created_at,true)">{{workTime(row.created_at)}}</time></span>
    </template>
    <template v-else>
    <span class="serial">#{{row.id}}<em v-if="row.priority==='urgent'">紧急</em></span>
    <strong>{{row.equipment}}</strong>
    <span class="fault">{{row.description}}</span>
    <span class="where">{{context.workshops?.length>1&&!scope?(mobile?row.workshopName?.replace(/车间$/,''):row.workshopName)+' · ':''}}{{row.location}}</span>
    <span class="who">{{row.targets.map(t=>t.person).join('、')}}</span>
    <time>{{date(row.created_at)}}</time>
    <span :class="['ticket-state',needsMe(row)?'pending':row.state]">{{status(row)}}</span>
    </template>
   </button>
   <div v-if="!error&&!loading&&!items.length" class="no-orders"><el-icon v-if="!mobile"><DocumentChecked/></el-icon>{{search?'未找到匹配的工单':stage==='working'?'暂无维修中的工单':stage==='done'?'暂无已完成工单':'暂无待接工单'}}</div>
  </div>
  <el-pagination v-if="total>30" :total="total" :current-page="page" :page-size="30" :pager-count="5" layout="prev,pager,next" @current-change="p=>{page=p;load()}"/>
  </template>

  <el-dialog v-if="!mobile" v-model="createOpen" title="故障报修" class="order-modal"
   append-to-body :close-on-click-modal="false" :before-close="discard" destroy-on-close>
   <form id="new-ticket" class="order-form" @submit.prevent="submit">
    <label v-if="context.workshops?.length>1">车间<el-select v-model="form.workshopCode" placeholder="请先选择车间" @change="changeWorkshop">
     <el-option v-for="w in context.workshops" :key="w.code" :label="w.name" :value="w.code"/>
    </el-select></label>
    <template v-if="form.workshopCode">
    <div class="choices">
     <div role="group" aria-label="维修类别"><button v-for="(v,k) in currentTypes" :key="k" type="button" :aria-pressed="form.kind===k" @click="changeKind(k)">{{v}}</button></div>
     <div role="group" aria-label="紧急程度"><button v-for="(v,k) in priorities" :key="k" type="button" :aria-pressed="form.priority===k" @click="form.priority=k">{{v}}</button></div>
    </div>
    <RepairSiteFields :key="form.workshopCode+form.kind" :model="form" :kind="form.kind" :context="context" :disabled="busy" prefix="order"/>
    <label>故障现象<el-input v-model="form.description" type="textarea" :rows="3" maxlength="2000"/></label>
    <label>接单人<el-select v-model="form.recipients" multiple filterable :multiple-limit="10" placeholder="可多选">
     <el-option v-for="p in recipients" :key="p.id" :value="p.id" :label="personLabel(p)"/>
    </el-select></label>
    <p v-if="!recipients.length" class="muted">暂无接单人，请联系管理员配置。</p>
    <div class="evidence">
     <button v-for="(p,i) in photos" :key="p.url" type="button" :disabled="busy" aria-label="移除照片" @click="remove(i)"><img :src="p.url" alt="现场照片"><span>×</span></button>
     <template v-if="photos.length<4">
      <label><el-icon><Picture/></el-icon>添加照片<input type="file" accept="image/jpeg,image/png,image/webp" multiple :disabled="busy" @change="add"/></label>
     </template>
     <span class="muted">{{photos.length}} / 4</span>
    </div>
    <p v-if="form.priority==='urgent'" class="urgent-note">紧急故障请同时电话联系。</p>
    </template>
   </form>
   <template #footer><el-button v-if="form.workshopCode" type="primary" native-type="submit" form="new-ticket" :loading="busy">派单</el-button></template>
  </el-dialog>

  <el-dialog v-model="detailOpen" :title="workingDetail?detailTitle:'工单 #'+(detail?.id||'')"
   :class="workingDetail?'app-repair-report working-detail':'order-modal'" :fullscreen="workingDetail"
   :close-icon="workingDetail?'ArrowLeft':undefined" append-to-body :before-close="closeDetail" @closed="clearImages">
   <template v-if="workingDetail" #header>
    <span class="el-dialog__title">{{detailTitle}}</span><span class="working-id">#{{detail.id}}</span>
   </template>
   <AppWorkingDetail v-if="workingDetail" :key="detail.id" :order="detail" :images="images"
    :created="date(detail.created_at)" :unaccepted="unaccepted" :work-time="workTime" :delivery="delivery"
    :editable="context.canWrite&&detail.canFinish&&!needsMe(detail)" :busy="busy"
    v-model:cause="cause" v-model:note="note"/>
   <div v-else-if="detail" class="order-form">
    <div class="device">
     <div><h3>{{detail.equipment}} <em v-if="detail.priority==='urgent'">紧急</em></h3><p class="muted">{{types[detail.kind]}} · {{detail.workshopName}} · {{detail.location}}</p></div>
     <span :class="['ticket-state',needsMe(detail)?'pending':detail.state]">{{status(detail)}}</span>
    </div>
    <div class="fault-block"><p class="text">{{detail.description}}</p>
     <div v-if="images.length" class="evidence"><el-image v-for="(url,i) in images" :key="url" :src="url" :preview-src-list="images" :initial-index="i" preview-teleported fit="cover"/></div>
     <p class="muted">{{detail.creator_name}} 登记 · {{date(detail.created_at,true)}}</p>
    </div>
    <div>
     <div v-for="t in detail.targets" :key="t.recipient" class="person">
      <span>{{t.person}}{{t.mine?'（我）':''}}</span><span :class="{taken:t.accepted_at}">{{t.accepted_at?date(t.accepted_at)+' 接单':detail.closed_at?'未接单':'待接单'}}</span>
     </div>
     <details v-if="!detail.closed_at&&unaccepted.length" class="receipts">
      <summary>通知回执</summary>
      <p v-for="t in unaccepted" :key="t.recipient">{{t.person}}　{{delivery(t.channel,t.delivery)}}{{t.backup_channel?' · 备用'+delivery(t.backup_channel,t.backup):''}}{{t.mini?' · '+delivery('mini',t.mini):''}}</p>
     </details>
    </div>
    <div v-if="detail.closed_at" class="resolution"><h4>处理结果</h4><p class="text">{{detail.resolution}}</p><p class="muted">{{detail.closer_name}} 完工 · {{date(detail.closed_at,true)}}</p>
     <router-link v-if="detail.recordId" :to="{path:'/maintenance-records',query:{recordId:detail.recordId}}">查看维修记录</router-link>
    </div>
    <template v-else-if="detail.canFinish">
     <label>故障原因（选填）<el-input v-model="cause" type="textarea" :rows="2" maxlength="2000"/></label>
     <label>处理结果<el-input v-model="note" type="textarea" :rows="3" maxlength="2000"/></label>
    </template>
   </div>
   <template #footer v-if="detail&&context.canWrite&&(needsMe(detail)||detail.canFinish)">
    <el-button v-if="needsMe(detail)" type="primary" :loading="busy" @click="act('accept')">确认接单</el-button>
    <el-button v-else type="primary" :loading="busy" @click="act('finish')">完成工单</el-button>
   </template>
  </el-dialog>

  </template>
  <template v-if="channelPage">
   <h2 v-if="android&&!nativeChannelTitle">通知渠道</h2>
   <el-alert v-if="error" :title="error" type="error" :closable="false"><el-button text @click="openSettings">重试</el-button></el-alert>
   <p v-else-if="context.canWrite===false" class="muted">当前账号仅可查看工单。</p>
   <p v-else-if="!settings" class="muted">正在读取通知设置…</p>
  </template>
  <component v-if="!channelPage||settings" :is="channelPage?'div':'el-dialog'" v-model="settings"
   v-bind="channelPage?{}:{title:'通知设置',class:'order-modal',appendToBody:true}">
   <div class="order-form">
    <a v-if="android&&context.native?.includes('hms')" href="workbench-repair://enable">开启华为通知</a>
    <router-link to="/account?tab=profile">管理 QQ 邮箱 <el-icon><ArrowRight /></el-icon></router-link>
    <template v-if="context.available?.length">
     <label>首选渠道<el-select v-model="first" @change="backup=''"><el-option value="" label="不启用"/><el-option v-for="x in context.available" :key="x" :value="x" :label="labels[x]"/></el-select></label>
     <label v-if="first&&context.available.length>1">备用渠道<el-select v-model="backup"><el-option value="" label="不启用"/><el-option v-for="x in context.available.filter(c=>c!==first)" :key="x" :value="x" :label="labels[x]"/></el-select></label>
     <el-button type="primary" :loading="busy" @click="savePref">保存</el-button>
     <el-button v-if="first" :loading="busy" @click="test">30 秒后测试通知</el-button>
    </template>
    <p v-else class="muted">暂无通知渠道，请先绑定 QQ 邮箱。</p>
    <p v-if="context.test" class="muted">上次测试 · {{delivery(context.test.channel,context.test.state)}}</p>
    <el-button v-if="context.available?.some(c=>['hms','harmony'].includes(c))" text @click="unbind">解绑本机</el-button>
   </div>
  </component>
 </section>
</template>
<script setup>
import RepairWorkshop from '../components/RepairWorkshop.vue'
import AppRepairReport from '../app/AppRepairReport.vue'
import AppWorkingDetail from '../app/AppWorkingDetail.vue'
import {needsMe,repairers,workTime} from '../app/working-orders.mjs'
import RepairSiteFields from '../components/maintenance/RepairSiteFields.vue'
import RepairManagementBar from '../components/RepairManagementBar.vue'
import {getUser} from '../auth'
import {canReadFeature,isFeatureEntryVisible} from '../utils/feature-access.mjs'
import {ref,computed,watch,onMounted,onBeforeUnmount} from 'vue'
import {ElMessage,ElMessageBox} from 'element-plus'
import {request} from '../api-repair-orders'
import {useRouter,useRoute,onBeforeRouteLeave} from 'vue-router'
import {messages} from '../api-messages'
import {useAppPullRefresh} from '../app/pull-refresh.mjs'
const router=useRouter(),route=useRoute()
const priorities={normal:'普通',urgent:'紧急'}
import {prepareFieldPhotos} from '../utils/field-photos.mjs'
import {isAppSurface} from '../app/surface.mjs'
const mobile=isAppSurface(),android=/DigitalWorkbenchAndroid\//.test(navigator.userAgent)
const channelPage=computed(()=>mobile&&route.query.settings==='1')
const nativeChannelTitle=Number(navigator.userAgent.match(/DigitalWorkbenchAndroid\/[^\s]*android\.(\d+)/)?.[1])>=44
const user=getUser()
const records=canReadFeature(user,'/maintenance-records')&&isFeatureEntryVisible(user,'/maintenance-records')
const stage=computed(()=>route.query.tab==='done'&&!records?'done':
 route.query.tab==='working'||(mobile&&context.value.canWrite===false)?'working':'pending')
const reportPage=computed(()=>mobile&&!channelPage.value&&stage.value==='pending')
const workingList=computed(()=>mobile&&stage.value==='working')
const filters=computed(()=>stage.value==='pending'?{all:'全部工单',mine:'待我接单',submitted:'我发起的'}:{all:'全部工单',accepted:'我接单的',submitted:'我发起的'})
const labels={wechat:'微信公众号',mini:'小程序订阅',mail:'QQ 邮箱',hms:'华为 Android',harmony:'原生鸿蒙'}
const types={agv:'AGV',mechanical:'机械',electrical:'电气',other:'其他'}
const scope=ref('')
const draft=()=>({workshopCode:'',floor:1,vehicleNo:'',station:'',requestId:crypto.randomUUID(),location:'',equipmentName:'',kind:'',priority:'normal',description:'',recipients:[]})
const form=ref(draft()),context=ref({available:[]}),photos=ref([]),items=ref([]),detail=ref(null),images=ref([])
const filter=ref('all'),search=ref(''),page=ref(1),pending=ref(0),total=ref(0),error=ref(''),note=ref(''),cause=ref('')
const settings=ref(false),first=ref(''),backup=ref(''),busy=ref(false),loading=ref(false),detailOpen=ref(false),createOpen=ref(false)
const status=row=>needsMe(row)?'待我接单':({pending:'待接单',working:'处理中',done:'已完成'})[row.state]
const date=(s,full=false)=>new Date(s.replace(' ','T')+'Z').toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',year:full?'numeric':undefined,month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})
const workingDetail=computed(()=>mobile&&!!detail.value&&!detail.value.closed_at)
const detailTitle=computed(()=>detail.value&&(detail.value.state==='pending'||needsMe(detail.value))?'待接单':'维修中')
const unaccepted=computed(()=>detail.value?.targets.filter(t=>!t.accepted_at)||[])
const currentTypes=computed(()=>{
 const code=form.value.workshopCode
 const kinds=context.value.workshops?.find(w=>w.code===code)?.kinds||(code==='qu_making'?['agv','electrical','other']:['mechanical','electrical','other'])
 return Object.fromEntries(kinds.map(k=>[k,types[k]]))
})
function changeKind(kind){
 if(form.value.kind===kind)return
 Object.assign(form.value,{kind,vehicleNo:'',station:'',equipmentName:'',location:mobile?form.value.location:''})
}
function changeWorkshop(){
 Object.assign(form.value,{kind:'',recipients:[],floor:1,location:''})
 changeKind(Object.keys(currentTypes.value)[0])
}
function chooseWorkshop(code){
 if(!reportPage.value)return selectScope(code)
 form.value.workshopCode=code
 changeWorkshop()
}
function selectScope(code){
 scope.value=code;filter.value='all';search.value=''
 resetForm();load(true)
}
const recipients=computed(()=>(context.value.people||[]).filter(p=>!p.workshopCode||p.workshopCode===form.value.workshopCode))
const positions={maintenance:'车间维修',manufacturer_maintenance:'厂家维修',group_leader:'线长 / 组长',shift_leader:'班长 / 工段长',manager:'车间管理员'}
function personLabel(p){
 const repeated=recipients.value.some(a=>a.id!==p.id&&a.name===p.name&&a.position===p.position)
 return p.name+' · '+positions[p.position]+(repeated?' #'+p.id:'')
}
function delivery(channel,state){
 const text={waiting:'通知排队中',sending:'发送中',submitted:'渠道已受理',failed:'发送失败',unbound:'仅站内',unknown:'结果待核实',expired:'提醒已过期',cancelled:'已取消'}
 return (labels[channel]||'')+' '+(text[state]||'待核实')
}
let seq=0,active=true,timer,photoSeq=0
watch(stage,(_,previous)=>{
 if(channelPage.value)return
 filter.value='all';search.value='';items.value=[];total.value=0
 if(mobile){
  const code=route.query.workshopCode
  scope.value=context.value.workshops?.some(w=>w.code===code)?code:''
  if(previous==='pending'||reportPage.value)resetForm()
 }
 load(true)
})
async function load(reset=false,silent=false){
 if(reset)page.value=1
 const n=++seq
 if(!silent)loading.value=true
 try{
  if(reportPage.value&&!detailOpen.value)return
  const acrossStages=filter.value==='mine'||(workingList.value&&filter.value==='submitted')
  const v=reportPage.value?{items:[],total:0,pending:0}:await request('/?'+new URLSearchParams({filter:filter.value,workshopCode:scope.value,...(acrossStages?{}:{stage:stage.value}),q:search.value.trim(),page:page.value}))
  if(n!==seq)return
  if(!v.items.length&&page.value>1){page.value=Math.max(1,Math.ceil(v.total/30));return load()}
  error.value='';items.value=v.items;total.value=v.total;pending.value=v.pending
  if(detailOpen.value&&detail.value){
   const id=detail.value.id
   const row=v.items.find(o=>o.id===id)||(await request('/?id='+id)).items[0]
   if(n!==seq||!detailOpen.value||detail.value?.id!==id)return
   if(row)detail.value=row
   else detailOpen.value=false
  }
 }catch(e){if(n===seq)error.value=e.message}
 finally{if(n===seq)loading.value=false}
}
async function init(){
 if(channelPage.value)return openSettings()
 try{
  error.value=''
  if(mobile&&route.query.filter==='mine'&&!route.query.order){
   await router.replace({path:'/messages',state:{repairPending:true}})
   return
  }
  context.value=await request('/context')
  const choices=context.value.workshops||[]
  if(choices.length>1&&choices.some(w=>w.code===route.query.workshopCode))scope.value=route.query.workshopCode
  if(!reportDirty())resetForm()
  if(!mobile&&active&&context.value.canWrite&&route.query.report==='1'){
   createOpen.value=true
   await router.replace({path:route.path})
  }
  await load()
  const {order,message}=route.query
  if(!active||!/^([1-9]\d{0,15})$/.test(order||''))return
  const row=(await request('/?id='+order)).items[0]
  if(!active)return
  if(!row)throw Error('工单不存在或无权查看')
  open(row)
  if(context.value.canWrite&&/^[1-9]\d{0,15}$/.test(message||'')){
   messages({},{source:'repair',id:message,order}).catch(()=>{if(active)ElMessage.warning('未能标记已读')})
  }
 }catch(e){error.value=e.message}
}
async function run(fn){
 if(busy.value)return
 busy.value=true
 try{await fn()}catch(e){ElMessage.error(e.message||'操作失败，请核对后重试')}finally{busy.value=false}
}
function remove(i){URL.revokeObjectURL(photos.value.splice(i,1)[0].url)}
function resetForm(){while(photos.value.length)remove(0);form.value={...draft(),workshopCode:context.value.workshops?.length===1?context.value.workshops[0].code:scope.value};if(form.value.workshopCode)changeWorkshop()}
function reportDirty(){
 const b=form.value
 return (createOpen.value||reportPage.value)&&Boolean(b.description||b.location||b.equipmentName||b.vehicleNo||b.station||photos.value.length||b.recipients.length||b.priority==='urgent'||b.floor!==1)
}
async function confirmExit(){
 if(busy.value)return false
 if(!reportDirty()&&!(detailOpen.value&&(note.value.trim()||cause.value.trim())))return true
 try{await ElMessageBox.confirm('放弃未保存的内容？','退出编辑',{confirmButtonText:'放弃',cancelButtonText:'继续填写'});return true}catch{return false}
}
onBeforeRouteLeave(confirmExit)
// A tab switch changes the query on the same route, so the leave guard won't run.
const stopTabGuard=router.beforeEach((to,from)=>{
 if(to.path===from.path&&reportPage.value&&(to.query.tab!==from.query.tab||to.query.settings!==from.query.settings)&&(reportDirty()||busy.value&&!detailOpen.value))return confirmExit()
})
async function closeDetail(close){
 if(!await confirmExit())return
 close()
 if(mobile&&route.query.from==='pending')return router.replace({path:'/messages',state:{repairPending:true}})
 if(mobile&&route.query.message)return router.replace('/messages')
 if(route.query.order)router.replace({path:route.path,query:detail.value?.state==='working'?{tab:'working'}:{}})
}
async function discard(close){
 if(!await confirmExit())return
 resetForm();close()
}
function add(e){
 const files=Array.from(e.target.files);e.target.value=''
 run(async()=>{const ready=await prepareFieldPhotos(files,photos.value,'维修工单',()=>active)
  if(active)photos.value.push(...ready.map(file=>({file,url:URL.createObjectURL(file)})))
 })
}
function submit(){run(async()=>{
 const b=form.value
 if(!context.value.canWrite||!b.workshopCode)throw Error('请先选择车间')
 const structured=b.workshopCode==='qu_making'&&['agv','electrical'].includes(b.kind)
 if(structured){
  if(!b.floor)throw Error('请选择楼层')
  if(b.kind==='agv'&&!context.value.vehicles.some(v=>v.number===Number(b.vehicleNo)))throw Error('请填写1至57的车号')
  if(b.kind==='electrical'&&!b.station)throw Error('请选择工作站')
  if(b.location.length>100)throw Error('所在区域不能超过100字')
 }else if(!b.location.trim()||!b.equipmentName.trim())throw Error(mobile?'请填写所在区域和设备或部位':'请填写设备和现场位置')
 if(!b.description.trim()||!b.recipients.length)throw Error('请填写故障现象并选择接单人')
 const {floor,station,vehicleNo,equipmentName,location,...common}=b
 const site=structured?{site:{floor,vehicleNo,station,equipmentName,area:location}}:{equipment:equipmentName,location}
 const data=new FormData()
 data.append('payload',JSON.stringify({...common,...site,photoCount:photos.value.length}))
 photos.value.forEach(p=>data.append('photos',p.file))
 const saved=await request('/',data)
 if(mobile){
  scope.value=b.workshopCode
  resetForm()
  ElMessage.success({message:'已派单',duration:1200})
  const row=(await request('/?id='+saved.id).catch(()=>null))?.items?.[0]
  if(active&&row)open(row)
  return
 }
 createOpen.value=false;if(scope.value)scope.value=b.workshopCode;resetForm();if(stage.value!=='pending')await router.replace({path:route.path});filter.value='submitted';search.value=''
 ElMessage.success({message:'已派单',duration:1200})
 await load(true)
 const row=items.value.find(x=>String(x.id)===String(saved.id));if(row)open(row)
})}
function clearImages(){photoSeq++;images.value.forEach(URL.revokeObjectURL);images.value=[]}
async function open(row){
 clearImages();const n=photoSeq;detail.value=row;note.value='';cause.value='';detailOpen.value=true
 try{for(let i=0;i<row.photos;i++){
  const blob=await request('/'+row.id+'/photos/'+i,null,true)
  if(n!==photoSeq||!active||!detailOpen.value||detail.value?.id!==row.id)return
  images.value.push(URL.createObjectURL(blob))
 }}catch{ElMessage.error('照片加载失败')}
}
function act(op){run(async()=>{
 if(op==='finish'&&!note.value.trim())throw Error('请填写处理结果')
 await request('/'+detail.value.id+'/'+op,{note:note.value,cause:cause.value})
 detailOpen.value=false;note.value='';cause.value=''
 ElMessage.success({message:op==='finish'?'已完工，维修记录已生成':'已接单',duration:1500})
 if(op==='finish'&&records){
  const row=(await request('/?id='+detail.value.id).catch(()=>null))?.items?.[0]
  if(active){busy.value=false;await router.replace({path:'/maintenance-records',query:{...(row?.recordId?{recordId:row.recordId}:{}),...(scope.value?{workshopCode:scope.value}:{})}})}
  return
 }
 const next=op==='accept'?'working':'done'
 if(mobile)busy.value=false
 filter.value='all';search.value=''
 const changed=stage.value!==next
 await router.replace({path:route.path,query:{tab:next,...(scope.value?{workshopCode:scope.value}:{})}})
 if(!changed)await load(true)
})}
async function openSettings(){
 try{
  if(channelPage.value)error.value=''
  const c=await request('/context')
  if(!active)return
  context.value=c
  if(!c.canWrite){settings.value=false;return}
  first.value=c.available.includes(c.first)?c.first:''
  backup.value=first.value&&c.available.includes(c.backup)?c.backup:''
  settings.value=true
 }catch(e){if(channelPage.value)error.value=e.message;else ElMessage.error(e.message)}
}
function savePref(){run(async()=>{await request('/preferences',{first:first.value,backup:backup.value});if(!channelPage.value)settings.value=false;ElMessage.success('通知设置已保存')})}
function test(){run(async()=>{await request('/test',{channel:first.value});ElMessage.success('请锁屏，约 30 秒后发送测试通知');await openSettings()})}
function unbind(){run(async()=>{await request('/device',{remove:true});await openSettings()})}
function refresh(){
 if(!channelPage.value&&!document.hidden&&!busy.value&&!createOpen.value&&!loading.value)load(false,true)
}
watch(channelPage,()=>{settings.value=false;error.value='';init()})
useAppPullRefresh(()=>load(),{blocked:()=>channelPage.value||reportPage.value||busy.value||createOpen.value||detailOpen.value||settings.value})
onMounted(()=>{
 window.addEventListener('workbench-repair-refresh',refresh)
 if(!mobile&&new URLSearchParams(location.search).get('filter')==='mine')filter.value='mine'
 window.repairDeviceReady=(platform,token)=>channelPage.value&&context.value.canWrite&&run(async()=>{
  await request('/device',{platform,token});await openSettings()
  first.value=platform;if(backup.value===platform)backup.value=''
  ElMessage.success('已绑定本机，请保存首选渠道并测试锁屏通知')
 })
 init();timer=setInterval(refresh,30000)
})
onBeforeUnmount(()=>{
 stopTabGuard()
 window.removeEventListener('workbench-repair-refresh',refresh)
 active=false;clearInterval(timer);delete window.repairDeviceReady;resetForm();clearImages()})
</script>
<style scoped src="./repair-orders.css"></style>
