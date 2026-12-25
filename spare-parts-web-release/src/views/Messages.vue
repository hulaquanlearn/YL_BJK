<template>
  <section class="inbox-panel" :class="{'repair-inbox':mobile}" aria-label="消息中心">
    <header v-if="mobile&&!android" class="working-nav">
      <router-link to="/portal" aria-label="返回工作台"><el-icon><ArrowLeft/></el-icon></router-link>
      <h1>消息中心</h1>
    </header>
    <div class="inbox-tools">
      <button v-for="(label,i) in ['全部','未读']" :key="label" :aria-pressed="tab===i" @click="select(i)">{{label}}<b v-if="i&&count">{{count}}</b></button>
      <button v-if="canAccept" :aria-pressed="tab===2" @click="select(2)">待接单<b v-if="pendingCount">{{pendingCount}}</b></button>
      <button v-if="!mobile" class="read-all" :disabled="busy||loading||!Object.keys(through).length" @click="read({through})"><el-icon><Select /></el-icon>全部已读</button>
    </div>
    <template v-if="tab===2">
      <button v-for="row in pendingRows" :key="row.id" class="inbox-ticket" :class="{urgent:row.priority==='urgent'}"
        @click="router.push({path:'/repair-orders',query:{order:String(row.id),from:'pending',tab:'working'}})">
        <span class="inbox-equipment"><strong>{{row.equipment}}</strong><em v-if="row.priority==='urgent'">紧急</em><time>{{workTime(row.created_at)}}</time></span>
        <span class="inbox-location"><el-icon><Location/></el-icon>{{row.workshopName}} · {{row.location}}</span>
        <span class="inbox-fault">{{row.description}}</span>
        <span class="inbox-reporter"><span>报修人　{{row.creator_name}}</span><span>查看工单<el-icon><ArrowRight/></el-icon></span></span>
      </button>
      <div v-if="pendingError" class="empty" role="alert">{{pendingError}} <el-button text @click="loadPending()">重试</el-button></div>
      <p v-else-if="pendingLoading||loading" class="empty" role="status">加载中…</p>
      <div v-else-if="!pendingRows.length" class="empty"><el-icon><Tools/></el-icon>暂无待接工单</div>
      <button v-else-if="pendingRows.length<pendingCount" class="more" @click="loadPending(true)">加载更多</button>
    </template>
    <template v-else>
    <button v-if="mobile&&count" class="read-all" :disabled="busy||loading||!Object.keys(through).length" @click="read({through})"><el-icon><Select /></el-icon>全部已读</button>
    <div v-if="error" class="empty" role="alert">{{error}} <el-button text @click="load()">重试</el-button></div>
    <div v-else-if="!loading&&!items.length" class="empty"><el-icon><Bell /></el-icon>{{tab?'没有未读消息':'暂无消息'}}</div>
    <button v-for="m in items" :key="m.source+m.id" class="inbox-row" :class="{fresh:!m.read_at}" :disabled="busy" @click="visit(m)">
      <span class="symbol" :class="m.source"><el-icon><Tools v-if="m.source==='repair'"/><User v-else/></el-icon><i v-if="!m.read_at" aria-label="未读"></i></span>
      <span class="copy">
        <span class="headline"><strong>{{titles[m.event_kind]}}<em v-if="m.priority==='urgent'">紧急</em></strong><time>{{stamp(m.created_at)}}</time></span>
        <template v-if="m.source==='repair'">
          <span class="topic">{{m.equipment}} · {{m.location}}</span>
          <small>#{{m.order_id}}　{{m.actor_name}}{{actions[m.event_kind]}}{{m.closed_at&&m.event_kind!=='finished'?' · 已完成':''}}</small>
        </template>
        <span v-else class="topic">管理员更新了{{m.event_kind==='role_updated'?'所在角色':'你的账号'}}的功能权限或入口。</span>
      </span>
      <el-icon v-if="m.source==='repair'"><ArrowRight /></el-icon>
    </button>
    <p v-if="loading" class="empty" role="status">加载中…</p>
    <button v-else-if="more&&!error" class="more" @click="load(true)">加载更多</button>
    </template>
  </section>
</template>
<script setup>
import {ref,onMounted,onBeforeUnmount} from 'vue'
import {useRouter} from 'vue-router'
import {ElMessage} from 'element-plus'
import {messages} from '../api-messages'
import {request} from '../api-repair-orders'
import {workTime} from '../app/working-orders.mjs'
import {isAppSurface} from '../app/surface.mjs'
import '../app/app-working.css'
import {getToken} from '../auth'
import {useAppPullRefresh} from '../app/pull-refresh.mjs'

const router=useRouter()
const mobile=isAppSurface(),android=/DigitalWorkbenchAndroid\//.test(navigator.userAgent)
const canAccept=ref(false),pendingRows=ref([]),pendingCount=ref(0),pendingLoading=ref(false),pendingError=ref('')
let pendingSeq=0,pendingPage=0,returnToPending=mobile&&history.state?.repairPending
function clearPending(){
  ++pendingSeq
  canAccept.value=false;pendingRows.value=[];pendingCount.value=0;pendingError.value='';pendingLoading.value=false
  if(tab.value===2)tab.value=0
}
async function loadPending(append=false){
  if(!canAccept.value)return
  const n=++pendingSeq,page=append?pendingPage+1:1
  pendingLoading.value=true;pendingError.value=''
  try{
    // Mine includes assignments still awaiting me after a teammate accepts.
    const data=await request('/?filter=mine&page='+page)
    if(n!==pendingSeq)return
    pendingRows.value=append?[...pendingRows.value,...data.items]:data.items
    pendingCount.value=data.total;pendingPage=page
  }catch(e){if(n===pendingSeq){pendingError.value=e.message;pendingRows.value=[];pendingCount.value=0}}
  finally{if(n===pendingSeq)pendingLoading.value=false}
}
const titles={assigned:'新维修工单',accepted:'已接单',finished:'已完工',access_updated:'账号权限更新',role_updated:'角色权限更新'}
const actions={assigned:'派单',accepted:'接单',finished:'完工'}
const stamp=s=>new Date(s.replace(' ','T')+'Z').toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})
const tab=ref(0),items=ref([]),through=ref({}),count=ref(0),more=ref(false),loading=ref(false),busy=ref(false),error=ref('')
let seq=0,cursor={},active=true,owner=getToken()
async function load(append=false){
  const n=++seq
  loading.value=true;error.value=''
  try{
    const data=await messages({unread:tab.value===1?'1':'0',...append?cursor:{}})
    if(n!==seq)return
    if(!append){
      through.value={...data.systemId?{system:data.systemId}:{},...data.canMarkRepair&&data.notice?{repair:data.notice.id}:{}}
      if(mobile&&data.canMarkRepair){
        canAccept.value=true
        if(returnToPending)tab.value=2
        returnToPending=false
        loadPending()
      }else clearPending()
    }
    items.value=append?[...items.value,...data.items]:data.items
    count.value=data.unread;cursor=data.next;more.value=data.more
  }catch(e){if(n===seq){error.value=e.message;items.value=[];through.value={};clearPending()}}
  finally{if(n===seq)loading.value=false}
}
function select(i){
  if(busy.value||tab.value===i)return
  tab.value=i;items.value=[]
  if(i===2)loadPending()
  else load()
}
async function read(payload){
  if(busy.value)return
  busy.value=true
  try{await messages({},payload)}
  catch(e){if(active)ElMessage.error(e.message)}
  finally{busy.value=false;if(active)load()}
}
function visit(m){
  if(m.source==='repair'){
    router.push({path:'/repair-orders',query:{order:String(m.order_id),message:String(m.id)}})
  }else if(!m.read_at)read({source:m.source,id:m.id})
}
function sync(){
  if(!window.__workbenchInbox||owner!==getToken()){
    ++seq;owner=getToken();items.value=[];through.value={};count.value=0;more.value=false;loading.value=false
    clearPending()
  }
  if(window.__workbenchInbox&&!busy.value)load()
}
useAppPullRefresh(()=>load(),{blocked:()=>busy.value})
onMounted(()=>{
  window.dispatchEvent(new Event('workbench-message-opened'))
  window.addEventListener('workbench-message-summary',sync)
  load()
})
onBeforeUnmount(()=>{active=false;seq++;pendingSeq++;window.removeEventListener('workbench-message-summary',sync)})
</script>
<style src="../app/repair-inbox.css"></style>
<style scoped>
.inbox-panel{max-width:850px;margin:0 auto;border-radius:14px;background:#fff;border:1px solid #e6e9ef;padding:0 24px;min-width:0}
.inbox-panel button{font:inherit;color:inherit;cursor:pointer;background:transparent;border:0}
.inbox-tools,.inbox-tools button,.inbox-row,.headline{display:flex;align-items:center;gap:14px}
.inbox-tools,.inbox-row{border-bottom:1px solid #edf0f4}
.inbox-tools button{padding:16px 3px;gap:5px;color:#677386;font-size:15px;border-bottom:3px solid transparent}
.inbox-tools [aria-pressed=true]{color:#a31e38;border-color:currentColor;font-weight:700}
.inbox-tools .read-all{margin-left:auto;font-size:14px;color:#a31e38}
.inbox-panel button:disabled{opacity:.55;cursor:default}
.inbox-panel .inbox-row{padding:18px 4px;width:100%;text-align:left;border-bottom:1px solid #edf0f4;color:#657186;font-size:14px}
.inbox-panel .inbox-row:hover{background:#fafbfd}
.inbox-panel .inbox-row:last-child{border-bottom:0}
.symbol{position:relative;align-self:flex-start;flex:none;width:42px;height:42px;border-radius:13px;display:grid;place-items:center;font-size:21px;background:#edf3ff;color:#366195}
.symbol.repair{color:#a72039;background:#fff0f2}
.symbol i[aria-label]{position:absolute;right:-1px;top:-1px;background:#c0213b;box-shadow:0 0 0 2px white;border-radius:50%;width:9px;height:9px}
.copy{min-width:0;flex:1;line-height:1.5}.headline{justify-content:space-between;gap:5px;flex-wrap:wrap}
.headline strong{font-size:15px;color:#455268;font-weight:500}.fresh .headline strong{color:#182337;font-weight:700}
.headline em{color:#bf2038;font:600 12px system-ui;margin-left:7px}.topic{display:block;margin:4px 0;color:#44526a;overflow-wrap:anywhere}
.headline time,.copy small{font-size:12px;color:#6b7789;overflow-wrap:anywhere}
.empty,.inbox-panel .more{color:#697589;padding:48px 0;text-align:center;font-size:14px;display:grid;gap:14px;justify-items:center}
.empty .el-icon{font-size:32px;color:#9ba7b8}.inbox-panel .more{width:100%;padding:16px;color:#9a2134}
@media(max-width:760px){.inbox-panel{padding:0 12px}.inbox-panel .inbox-row{gap:9px;padding:15px 0}.symbol{width:34px;height:34px;font-size:18px}.inbox-row>.el-icon{display:none}}
</style>
