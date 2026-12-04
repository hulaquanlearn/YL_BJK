<template>
 <el-dialog :model-value="true" title="维修知识审核" class="knowledge-detail-dialog"
  width="min(940px,calc(100vw - 28px))" append-to-body align-center
  :show-close="!saving" :close-on-press-escape="!saving" :close-on-click-modal="false" @close="$emit('close')">
  <div ref="reviewSurface" @touchstart.passive="startPull" @touchmove="movePull" @touchend="endPull" @touchcancel="cancelPull">
  <div v-if="appSurface" class="app-pull-status" :class="{'is-refreshing':pull.refreshing}" :style="{height:pull.distance+'px'}" role="status" aria-live="polite">
   <span v-if="pull.distance"><el-icon v-if="pull.refreshing" class="is-loading"><Refresh /></el-icon><span v-else aria-hidden="true">↓</span>{{pull.refreshing?'正在刷新…':pull.ready?'松开刷新':'下拉刷新'}}</span>
  </div>
  <nav class="review-tabs" aria-label="审核状态">
   <el-radio-group :model-value="state" :disabled="saving" @update:model-value="switchState">
    <el-radio-button value="pending">待审核{{pending ? ' '+pending : ''}}</el-radio-button>
    <el-radio-button value="reviewed">已归类</el-radio-button>
   </el-radio-group>
  </nav>
  <div v-if="published" class="review-outcome" role="status">
   <strong>{{outcomeLabels[published.decision]}}</strong>
   <el-button link type="primary" @click="$emit('view',published)">查看知识</el-button>
  </div>
  <el-alert v-if="error" type="error" :title="error" :closable="false"/>
  <el-alert v-if="queueError" type="error" :title="queueError" :closable="false">
   <el-button text :disabled="reviewRefresh.blocked()" @click="load">重试</el-button>
  </el-alert>
  <div v-loading="loading" class="review-body">
   <el-empty v-if="!item&&!loading&&!error&&!queueError" :image-size="60" :description="state==='pending'?'没有待审核的维修案例':'暂无已归类案例'"/>
   <template v-if="item">
    <div class="review-select">
     <label for="knowledge-case-record">维修案例</label>
     <el-select id="knowledge-case-record" :model-value="item.id" :disabled="saving" @update:model-value="select">
      <el-option v-for="row in items" :key="row.id" :value="row.id" :label="queueLabel(row)"/>
     </el-select>
    </div>
    <p class="review-source">{{sourceName(item.sources[0])}}<template v-if="item.sourceCount>1"> · {{item.sourceCount}} 条同类维修</template></p>
    <details v-if="item.sourceCount>1" class="review-source-list">
     <summary>来源记录</summary>
     <ul><li v-for="source in item.sources" :key="source.id">{{sourceName(source)}}</li></ul>
    </details>
    <el-radio-group v-if="state==='pending'" v-model="publishMode" aria-label="发布方式" :disabled="saving" @change="error=''">
     <el-radio-button value="existing" :disabled="!item.candidates.length">补充已有知识</el-radio-button>
     <el-radio-button value="new">新建故障知识</el-radio-button>
    </el-radio-group>
    <div v-if="state==='pending'&&publishMode==='existing'" class="review-select">
     <label for="knowledge-case-target">发布到</label>
     <el-select id="knowledge-case-target" v-model="targetId" :disabled="saving">
      <el-option v-for="entry in item.candidates" :key="entry.id" :value="entry.id" :label="entry.title"/>
     </el-select>
    </div>
    <label v-if="state==='pending'&&publishMode==='new'" class="review-title-input">
     <span>知识标题</span><el-input v-model="title" maxlength="200" :disabled="saving"/>
    </label>
    <div v-if="state==='reviewed'" class="review-outcome">
     <strong>{{outcomeLabels[item.state]}}</strong>
     <el-button v-if="item.target" link type="primary" @click="$emit('view',item.target)">{{item.target.title}}</el-button>
    </div>
    <table class="review-comparison" :class="{'has-target':target}">
     <thead><tr><th scope="col">对比项</th><th scope="col">本次维修</th><th v-if="target" scope="col">已有知识</th></tr></thead>
     <tbody>
      <tr v-for="([key,label],index) in comparisonFields" :key="key">
       <th scope="row">{{label}}<small v-if="target" :class="{matches:target.same[index]}">{{target.same[index]?'相同':'有差异'}}</small></th>
       <td>{{item.fields[key].join('\n')}}</td>
       <td v-if="target">{{target.fields[key].join('\n')||'—'}}</td>
      </tr>
     </tbody>
    </table>
    <el-pagination v-if="total>12" small layout="prev,pager,next" :page-size="12" :total="total" :current-page="page"
     :disabled="saving" @current-change="changePage"/>
   </template>
  </div>
  </div>
  <template v-if="item&&state==='pending'" #footer>
   <div class="review-actions">
    <el-button text :disabled="loading||saving" @click="decide('dismiss')">忽略</el-button>
    <div class="review-publish">
     <el-button v-if="target" :disabled="loading||saving" @click="decide('link')">标为重复</el-button>
     <el-button type="primary" :disabled="loading||(publishMode==='existing'?!target:!title.trim())" :loading="saving"
      @click="decide(publishMode==='existing'?'merge':'publish')">{{publishMode==='existing'?'补充到已有知识':'发布新知识'}}</el-button>
    </div>
   </div>
  </template>
 </el-dialog>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { knowledgeFaultApi } from '../../api/knowledge-fault'
import { isAppSurface } from '../../app/surface.mjs'
import { useAppPullGesture } from '../../app/pull-refresh.mjs'

const emit=defineEmits(['close','view','updated'])
const state=ref('pending'), page=ref(1), items=ref([]), total=ref(0), pending=ref(0)
const item=ref(null), targetId=ref(''), title=ref(''), loading=ref(false), saving=ref(false), error=ref('')
const queueError=ref('')
const publishMode=ref('new'),published=ref(null)
const appSurface=isAppSurface(),reviewSurface=ref(null)
let initialChoice=''
const choice=()=>JSON.stringify([publishMode.value,targetId.value,title.value])
const reviewRefresh=shallowRef({
 refresh:load,blocked:()=>loading.value||saving.value||Boolean(item.value&&state.value==='pending'&&choice()!==initialChoice)
})
const {pull,startPull,movePull,endPull,cancelPull}=useAppPullGesture({
 root:reviewSurface,enabled:ref(appSurface),resetKey:()=>state.value,activeRefresh:reviewRefresh
})
const comparisonFields=[['fault','故障现象'],['cause','故障原因'],['action','维修措施']]
const outcomeLabels={matched:'已自动匹配', link:'已归为重复', merge:'已补充案例', publish:'已发布', dismiss:'已忽略'}
const target=computed(()=>state.value==='pending'&&publishMode.value==='existing'?item.value?.candidates.find(entry=>entry.id===targetId.value):null)
let request=0
let disposed=false
onMounted(load)
onBeforeUnmount(()=>{disposed=true;request++})

function sourceName(source){
 return [source.repairDate,source.vehicleNo?`${source.vehicleNo}号车`:source.station,source.floor?`${source.floor}楼`:'',`维修 #${source.id}`].filter(Boolean).join(' · ')
}
function queueLabel(row){
 return `${row.equipment} · ${row.fields.fault[0].slice(0,48)}`
}
function select(id){
 item.value=items.value.find(row=>row.id===id)||null
 const candidates=item.value?.candidates||[]
 const suggested=candidates.find(entry=>entry.exact||entry.same[0])||candidates.find(entry=>entry.linked)
 targetId.value=suggested?.id||candidates[0]?.id||''
 publishMode.value=suggested?'existing':'new'
 title.value=item.value?`${item.value.equipment} - ${item.value.fields.fault[0]}`.slice(0,200):''
 initialChoice=choice()
 error.value=''
}
function switchState(value){state.value=value;page.value=1;item.value=null;published.value=null;void load()}
function changePage(value){page.value=value;void load()}
async function load(){
 const seq=++request
 loading.value=true
 error.value=''
 queueError.value=''
 try{
  const result=await knowledgeFaultApi.queue({state:state.value,page:page.value})
  if(seq!==request)return
  items.value=result.items
  total.value=result.total
  pending.value=result.pending
  if(!items.value.length&&page.value>1){page.value--;return load()}
  select(items.value.find(row=>row.id===item.value?.id)?.id||items.value[0]?.id)
 }catch(e){if(seq===request)queueError.value=e.message}
 finally{if(seq===request)loading.value=false}
}
async function decide(decision){
 if(!item.value||saving.value||loading.value)return
 saving.value=true
 error.value=''
 try{
  const row=item.value, entry=target.value
  if(decision==='dismiss'||decision==='link'){
   const message=decision==='dismiss'?'忽略这组维修案例？':'确认这条案例与所选知识是同一个处理经验？'
   const confirmed=await ElMessageBox.confirm(message,'维修知识审核',{type:'warning',confirmButtonText:'确认',cancelButtonText:'取消'}).then(()=>true,()=>false)
   if(!confirmed||disposed)return
  }
  const result=await knowledgeFaultApi.decide(row.id,{fingerprint:row.fingerprint,decision,
   ...(decision==='publish'?{title:title.value.trim()}:entry?{entryId:entry.id,revision:entry.revision}:{})})
  if(disposed)return
  ElMessage.success(outcomeLabels[result.decision]||'已处理')
  if(result.entryId){
   if(result.decision==='publish')published.value={id:result.entryId,title:title.value.trim(),decision:result.decision}
   emit('updated')
  }
  await load()
 }catch(e){if(!disposed)error.value=e.message}
 finally{saving.value=false}
}
</script>

<style scoped>
.review-tabs,.review-actions,.review-publish,.review-outcome{display:flex;align-items:center;gap:8px}
.review-tabs,.review-actions{justify-content:space-between;margin-bottom:8px}
.review-actions{margin-bottom:0}
.review-actions .el-button{margin:0}
.review-body{display:grid;gap:10px;min-height:100px;padding:4px 0}
.review-select,.review-title-input{display:grid;grid-template-columns:70px minmax(0,1fr);align-items:center;gap:8px}
.review-source,.review-source-list{margin:0;color:#627085}
.review-source-list ul{margin:4px 0}
.review-comparison{width:100%;table-layout:fixed;border-collapse:collapse;text-align:left;font-size:14px}
.review-comparison th,.review-comparison td{padding:8px;border-bottom:1px solid #e4eaf0;vertical-align:top}
.review-comparison td{overflow-wrap:anywhere;white-space:pre-wrap}
.review-comparison thead{background:#f3f6f8}
.review-comparison th:first-child{width:88px}
.review-comparison small{display:block;width:fit-content;margin-top:4px;color:#8d441e;background:#f9eee7;border-radius:4px;padding:1px 5px}
.review-comparison small.matches{color:#18734c;background:#eaf6ef}
@media(max-width:500px){
.review-comparison th:first-child{width:64px}
 .review-comparison th,.review-comparison td{padding:6px 4px;font-size:13px}
 .review-publish{flex-wrap:wrap;justify-content:flex-end}
}
</style>
