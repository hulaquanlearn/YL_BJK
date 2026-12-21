<template>
 <el-dialog v-model="visible" class="mr-overlay-panel mr-reference-dialog" :class="{'mr-reference-mobile':mobile}" :align-center="!mobile" :style="viewportStyle"
  :title="selected?.title || '查找参考'" append-to-body width="min(620px,calc(100vw - 32px))" :close-on-click-modal="false" @open-auto-focus="focusPanel">
  <template #header="{titleId}">
   <div class="mr-reference-header">
    <button v-if="selected||assistOpen" type="button" class="mr-reference-icon" :aria-label="assistOpen?'返回参考':'返回结果'" @click="assistOpen?closeAssist():back()">
     <el-icon><ArrowLeft/></el-icon>
    </button>
    <h2 :id="titleId" ref="panelTitle" tabindex="-1">{{ assistOpen?(assistCause?'核对故障原因':'AI 辅助判断'):selected?.title || '查找参考' }}</h2>
   </div>
  </template>

  <section v-if="assistOpen" class="mr-reference-detail mr-assistant">
   <form class="mr-assistant-form" @submit.prevent="assess">
    <p v-if="assistCause" class="mr-assistant-cause">{{assistCause}}</p>
    <el-input id="mr-assistant-fault" v-model="assistFault" type="textarea" :rows="3" maxlength="2000" :disabled="assistBusy"
     :aria-label="assistPlaceholder" :placeholder="assistPlaceholder"/>
    <div class="mr-assistant-actions">
     <el-button v-if="assistTurns.length" text :disabled="assistBusy" @click="resetAssistConversation">新对话</el-button>
     <el-button type="primary" native-type="submit" :loading="assistBusy" :disabled="!canAssess">{{assistTurns.length?'发送':assistCause?'用 DeepSeek 核对':'用 DeepSeek 分析'}}</el-button>
    </div>
   </form>
   <p v-if="assistError" class="mr-assistant-error" role="alert">{{assistError}}</p>
   <div v-if="assistTurns.length" class="mr-assistant-conversation" aria-live="polite">
   <article v-for="(turn,index) in assistTurns" :key="index" class="mr-assistant-turn">
    <p class="mr-assistant-question">{{turn.question}}</p>
    <MaintenanceAiAnswer :text="turn.answer"/>
    <section v-if="turn.evidence?.length" class="mr-assistant-sources">
     <h3>参考资料</h3>
     <router-link v-for="source in turn.evidence" :key="source.sourceType+'-'+source.sourceId" :to="source.url">
      <span>{{source.title}}</span><el-icon aria-hidden="true"><ArrowRight/></el-icon>
     </router-link>
    </section>
   </article>
   </div>
  </section>

  <div v-show="!selected&&!assistOpen" class="mr-reference-results">
   <form class="mr-reference-search" role="search" @submit.prevent="submitSearch">
    <el-icon aria-hidden="true"><Search/></el-icon>
    <input v-model="keyword" type="search" aria-label="报警码或关键词" placeholder="报警码或关键词"
     maxlength="200" enterkeyhint="search" autocomplete="off">
    <button v-if="keyword" type="button" class="mr-reference-icon" aria-label="清空关键词" @click="clearSearch"><el-icon><Close/></el-icon></button>
    <button type="submit" class="mr-reference-search-button">搜索</button>
   </form>
   <div class="mr-reference-tabs" role="group" aria-label="参考来源">
    <button v-for="[key,label] in kinds" :key="key" type="button" :aria-pressed="kind===key" @click="switchKind(key)">{{label}}</button>
    <button type="button" v-if="allowKnowledge" class="mr-reference-link mr-assistant-entry" @click="openAssist()">AI 辅助判断</button>
   </div>
   <div v-if="scopeLabel||broaden||(faultKeyword&&!keyword)" class="mr-reference-scope">
    <span>{{scopeLabel}}</span>
    <button v-if="broaden" type="button" class="mr-reference-link" @click="expandScope">{{broaden.label}}</button>
    <button v-if="faultKeyword && !keyword" type="button" class="mr-reference-link mr-reference-use-fault" @click="searchFault">用已填现象</button>
   </div>
   <div ref="resultList" class="mr-reference-list" :aria-busy="loading">
    <div v-if="error && !items.length" class="mr-reference-message" role="status">
     <span>{{error}}</span><button type="button" class="mr-reference-link" @click="search(1)">重试</button>
    </div>
    <p v-else-if="loading && !items.length" class="mr-reference-message" role="status">查询中…</p>
    <p v-else-if="queried && !items.length" class="mr-reference-message" role="status">未找到匹配</p>
    <button v-for="item in rows" :key="item.source.id" type="button" class="mr-reference-choice" @click="select(item.source,$event)">
     <span class="mr-reference-row-text">
      <strong>{{item.label}}</strong>
      <small v-if="item.meta">{{item.meta}}</small>
     </span>
     <el-icon aria-hidden="true"><ArrowRight/></el-icon>
    </button>
    <button v-if="hasMore" type="button" class="mr-reference-more mr-reference-link" :disabled="loading" @click="search(page+1)">
     {{loading?'加载中…':error?'重试加载':'更多结果'}}
    </button>
   </div>
  </div>

  <template v-if="selected&&!assistOpen">
   <section class="mr-reference-detail">
    <p v-if="selected.kind==='history'" class="mr-reference-detail-meta">{{sourceMeta(selected)}}</p>
    <details v-if="equipmentInfo.vehicles.length" class="mr-reference-vehicles">
     <summary>涉及车号（{{equipmentInfo.vehicles.length}}）</summary>
     <p>{{equipmentInfo.vehicles.join('、')}}</p>
    </details>
    <MaintenanceReferenceText :source="selected" :selectable="chooseCause" :selected="selectedCause" pick-symptoms :symptom="selectedSymptom"
     :selected-case="selectedCase" ask-causes @choose="selectCause" @choose-symptom="selectSymptom" @choose-case="selectCase" @ask-cause="openAssist"/>
   </section>
   <div class="mr-reference-footer">
    <template v-if="pending">
     <p role="status"><template v-if="pending.changed.length">替换已填的{{pending.changed.map(key=>fieldLabels[key]).join('、')}}？</template>{{pending.review}}</p>
     <div class="mr-reference-footer-actions">
      <el-button @click="pending=null">取消</el-button>
      <el-button type="primary" @click="confirmApply">{{pending.changed.length?'确认替换':'确认带入'}}</el-button>
     </div>
    </template>
    <div v-else class="mr-reference-footer-actions">
     <div class="mr-reference-fields" aria-label="带入字段">
      <label v-for="key in availableFields" :key="key"><input v-model="fields" type="checkbox" :value="key">{{fieldLabels[key]}}</label>
      <el-button v-if="allowKnowledge" link type="primary" @click="openAssist()">AI 辅助判断</el-button>
     </div>
     <el-button type="primary" @click="apply">{{fields.length?'关联并带入':'仅关联'}}</el-button>
    </div>
    <p v-if="applyError" role="alert">{{applyError}}</p>
   </div>
  </template>
 </el-dialog>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { getToken } from '../../auth'
import { maintenanceApi } from '../../api-maintenance-records'
import { maintenanceSourceMeta as sourceMeta, maintenanceStationName } from '../../utils/maintenance-records.mjs'
import { referenceFieldValues, referenceRow } from '../../utils/maintenance-reference-display.mjs'
import {equipmentSummary,faultKnowledgeContent} from '../../utils/fault-knowledge-content.mjs'
import MaintenanceReferenceText from './MaintenanceReferenceText.vue'
import MaintenanceAiAnswer from './MaintenanceAiAnswer.vue'

const props=defineProps({allowKnowledge:{type:Boolean,default:true},model:{type:Object,required:true},modelValue:Boolean,mobile:Boolean})
const emit=defineEmits(['update:modelValue'])
const visible=computed({get:()=>props.modelValue,set:value=>emit('update:modelValue',value)})
const kinds=computed(()=>[...(props.allowKnowledge?[['knowledge','故障知识']]:[]),['history','历史维修']])
const fieldLabels={fault:'故障现象',cause:'故障原因',action:'维修处理'}
const kind=ref('knowledge'), scope=ref('current'), keyword=ref(''), submittedKeyword=ref('')
const items=ref([]), selected=ref(null), fields=ref([]), pending=ref(null), applyError=ref('')
const selectedCause=ref(-1),selectedSymptom=ref(-1),selectedCase=ref(-1)
const page=ref(1), hasMore=ref(false), queried=ref(false), error=ref(''), loading=ref(false)
const panelTitle=ref(null), resultList=ref(null), viewportStyle=ref({})
const assistOpen=ref(false),assistCause=ref(''),assistFault=ref(''),assistBusy=ref(false),assistError=ref(''),assistTurns=ref([])
const assistPlaceholder=computed(()=>assistTurns.value.length?'输入要追问的问题':assistCause.value?'补充现场现象或要核对的问题（选填）':'输入故障现象或报警码')
const canAssess=computed(()=>Boolean(assistFault.value.trim()||assistCause.value&&!assistTurns.value.length))
let controller, session, returnFocus, applied=false
let assistController

const equipment=computed(()=>{
 const {type,vehicleNo,station,equipmentName}=props.model
 const number=Number(vehicleNo)
 return type==='agv'
  ? {type,vehicleNo: number>=1 && number<=57 ? number : undefined}
  : {type,station:station||undefined,equipmentName:equipmentName?.trim()||undefined}
})
const contextKey=computed(()=>JSON.stringify([props.model.requestId,equipment.value]))
const onlyVehicleFamily=computed(()=>equipment.value.type==='agv'&&Boolean(equipment.value.vehicleNo))
const currentLabel=computed(()=>{
 const {type,vehicleNo,station,equipmentName}=equipment.value
 if(type==='agv') return vehicleNo ? (kind.value==='history'?'本车记录':'同车型知识') : ''
 return kind.value==='history' ? [maintenanceStationName(station),equipmentName].filter(Boolean).join(' · ') : (equipmentName||maintenanceStationName(station)||'')
})
const relatedLabel=computed(()=>{
 const {type,vehicleNo,station,equipmentName}=equipment.value
 if(kind.value==='knowledge') return currentLabel.value ? (type==='agv'?'AGV 知识':'电气知识') : ''
 if(type==='agv') return vehicleNo ? '同车型' : ''
 return station && equipmentName ? '同工作站' : ''
})
const scopeLabel=computed(()=>scope.value==='current'?currentLabel.value:scope.value==='related'
 ? relatedLabel.value : kind.value==='history'&&equipment.value.type==='electrical'?'全部电气维修':'')
const broaden=computed(()=>{
 if(onlyVehicleFamily.value||scope.value==='all') return null
 if(scope.value==='current' && relatedLabel.value) return {scope:'related',label:'看'+relatedLabel.value}
 return {scope:'all',label:'查看全部'}
})
const initialScope=()=>onlyVehicleFamily.value&&kind.value==='history'?'related':currentLabel.value?'current':'all'
const rows=computed(()=>items.value.map(source=>({source,...referenceRow(source)})))
const faultKeyword=computed(()=>props.model.fault?.trim().slice(0,200)||'')
const knowledgeContent=computed(()=>selected.value?.kind==='knowledge'?faultKnowledgeContent(selected.value):null)
const chooseCause=computed(()=>Boolean(knowledgeContent.value?.causes.length &&
 (knowledgeContent.value.declared || knowledgeContent.value.causes.length>1)))
const selectedValues=computed(()=>{
 const content=knowledgeContent.value
 if(!content) return selected.value?referenceFieldValues(selected.value):{}
 const repairCase=content.cases?.[selectedCase.value]
 if(repairCase) return referenceFieldValues(Object.fromEntries(Object.entries(repairCase).map(([key,lines])=>[key,lines.join('\n')])))
 const fault=content.symptoms[selectedSymptom.value]
 if(chooseCause.value){
  if(selectedCause.value===content.causes.length) return referenceFieldValues({fault,action:content.otherMeasures.join('\n')})
  const cause=content.causes[selectedCause.value]
  return referenceFieldValues({fault,cause:cause?.text,action:cause?.measures.join('\n')})
 }
 return referenceFieldValues({fault,cause:content.causes[0]?.text,action:content.otherMeasures.join('\n')})
})
const availableFields=computed(()=>Object.keys(fieldLabels).filter(key=>selectedValues.value[key]?.trim()))
const equipmentInfo=computed(()=>equipmentSummary(selected.value?.kind==='knowledge'?selected.value.equipmentName:''))
function selectCause(index){
 if(selectedCase.value>=0) fields.value=[]
 selectedCase.value=-1
 selectedCause.value=selectedCause.value===index?-1:index
 fields.value=[...fields.value.filter(key=>key==='fault'),...availableFields.value.filter(key=>key!=='fault')]
 pending.value=null
}
function selectSymptom(index){
 if(selectedCase.value>=0) fields.value=[]
 selectedCase.value=-1
 selectedSymptom.value=selectedSymptom.value===index?-1:index
 fields.value=fields.value.filter(key=>key!=='fault')
 if(selectedSymptom.value>=0) fields.value.unshift('fault')
 pending.value=null
}
function selectCase(index){
 selectedCase.value=selectedCase.value===index?-1:index
 selectedCause.value=-1
 selectedSymptom.value=-1
 fields.value=selectedCase.value<0?[]:availableFields.value
 pending.value=null
}
const active=()=>visible.value && session===getToken() && !applied

function focusPanel(event){
 event?.preventDefault?.()
 panelTitle.value?.focus({preventScroll:true})
}

function measureViewport(){
 const viewport=window.visualViewport
 if(!viewport || !props.mobile) return
 viewportStyle.value={
  '--mr-viewport-height':viewport.height+'px',
  '--mr-viewport-bottom':Math.max(0,window.innerHeight-viewport.height-viewport.offsetTop)+'px'
 }
}
function observeViewport(){
 measureViewport()
 window.visualViewport?.addEventListener('resize',measureViewport)
 window.visualViewport?.addEventListener('scroll',measureViewport)
}
function stopViewport(){
 window.visualViewport?.removeEventListener('resize',measureViewport)
 window.visualViewport?.removeEventListener('scroll',measureViewport)
}
function resetDetail(){
 selected.value=null
 selectedCause.value=-1
 selectedSymptom.value=-1
 selectedCase.value=-1
 fields.value=[]
 pending.value=null
 applyError.value=''
}

watch(visible,open=>{
 controller?.abort()
 closeAssist()
 if(!open){stopViewport();resetDetail();return}
 session=getToken()
 applied=false
 kind.value=props.allowKnowledge?'knowledge':'history'
 scope.value=initialScope()
 keyword.value=''
 submittedKeyword.value=''
 resetDetail()
 observeViewport()
 void search(1,true)
},{flush:'sync'})

watch(contextKey,()=>{
 if(!active()) return
 closeAssist()
 resetDetail()
 scope.value=initialScope()
 void search(1,true)
},{flush:'sync'})

watch(fields,()=>{applyError.value=''})
onBeforeUnmount(()=>{controller?.abort();closeAssist();applied=true;stopViewport()})

function openAssist(cause=''){
 if(!active())return
 assistCause.value=cause
 assistFault.value=props.model.fault?.trim()||(cause?'':submittedKeyword.value)||''
 assistOpen.value=true
 void nextTick(focusPanel)
}
function closeAssist(){
 assistController?.abort()
 assistController=undefined
 assistOpen.value=false
 assistCause.value=''
 assistFault.value=''
 assistBusy.value=false
 assistError.value=''
 assistTurns.value=[]
}
function resetAssistConversation(){
 assistTurns.value=[]
 assistError.value=''
 assistFault.value=''
}
async function assess(){
 if(!active()||!assistOpen.value||assistBusy.value||!canAssess.value)return
 const signal=new AbortController(),key=contextKey.value
 assistController=signal
 assistBusy.value=true
 assistError.value=''
 const fault=assistFault.value.trim()
 const question=fault||'核对所选原因与对应措施'
 const history=assistTurns.value.filter(turn=>!turn.degraded&&!turn.restricted&&turn.answer)
  .slice(-5).flatMap(turn=>[{role:'user',content:turn.question},{role:'assistant',content:turn.answer}])
 const reference=selected.value?.kind==='knowledge'
  ? {id:selected.value.id,revision:selected.value.revision,...(assistCause.value?{cause:assistCause.value}:{})}
  : undefined
 try{
  const result=await maintenanceApi.assess({...equipment.value,reference,fault},signal.signal,history)
  if(active()&&contextKey.value===key&&assistController===signal){
   assistTurns.value=[...assistTurns.value,{...result,question}].slice(-20)
   if(!result.degraded&&!result.restricted&&result.answer)assistFault.value=''
  }
 }catch(e){if(active()&&assistController===signal&&!signal.signal.aborted)assistError.value=e.message}
 finally{if(assistController===signal)assistBusy.value=false}
}

async function search(nextPage,automatic=false){
 controller?.abort()
 const request=new AbortController()
 controller=request
 const key=contextKey.value
 if(nextPage===1){
  items.value=[]
  page.value=1
  hasMore.value=false
  if(resultList.value) resultList.value.scrollTop=0
 }
 error.value=''
 queried.value=true
 loading.value=true
 const scopes=[scope.value]
 if(automatic && !onlyVehicleFamily.value && scope.value!=='all'){
  if(scope.value==='current' && relatedLabel.value) scopes.push('related')
  scopes.push('all')
 }
 try{
  for(const [index,current] of scopes.entries()){
   scope.value=current
   const result=await maintenanceApi.references({
    ...equipment.value,workshopCode:props.model.workshopCode,kind:kind.value,scope:current,q:submittedKeyword.value,page:nextPage
   },request.signal)
   if(!active()||controller!==request||request.signal.aborted||key!==contextKey.value) return
   if(!result.items.length && index<scopes.length-1) continue
   if(nextPage===1) items.value=result.items
   else{
    const seen=new Set(items.value.map(item=>item.id))
    items.value=[...items.value,...result.items.filter(item=>!seen.has(item.id))]
   }
   page.value=nextPage
   hasMore.value=result.hasMore
   break
  }
 }catch{
  if(active()&&controller===request&&!request.signal.aborted) error.value='查询失败'
 }finally{
  if(controller===request) loading.value=false
 }
}

function submitSearch(event){
 event?.currentTarget?.querySelector('input')?.blur()
 submittedKeyword.value=keyword.value.trim()
 if(!currentLabel.value) scope.value='all'
 void search(1,true)
}
function clearSearch(){
 keyword.value=''
 submitSearch()
}
function searchFault(){
 keyword.value=faultKeyword.value
 submitSearch()
}
function switchKind(value){
 if(kind.value===value) return
 kind.value=value
 scope.value=initialScope()
 submitSearch()
}
function expandScope(){
 if(!broaden.value) return
 scope.value=broaden.value.scope
 void search(1)
}
async function select(source,event){
 if(!active()) return
 returnFocus=event.currentTarget
 selected.value=source
 selectedCause.value=-1
 selectedSymptom.value=-1
 selectedCase.value=-1
 fields.value=[]
 pending.value=null
 applyError.value=''
 await nextTick()
 focusPanel()
}
async function back(){
 resetDetail()
 await nextTick()
 returnFocus?.focus({preventScroll:true})
}

function apply(){
 const source=selected.value
 if(!active()||!source||pending.value) return
 const values={...selectedValues.value}
 const keys=fields.value.filter(key=>availableFields.value.includes(key))
 const before=Object.fromEntries(keys.map(key=>[key,props.model[key]]))
 const changed=keys.filter(key=>before[key]?.trim() && before[key]!==values[key])
 let review=''
 if(keys.includes('cause') && !keys.includes('action') && before.cause!==values.cause && props.model.action?.trim()){
  before.action=props.model.action
  review='请核对已填的维修处理与新原因是否匹配。'
 }
 if(keys.includes('action') && !keys.includes('cause') && before.action!==values.action && props.model.cause?.trim()){
  before.cause=props.model.cause
  review='请核对已填的故障原因与新措施是否匹配。'
 }
 const selection={source,keys,before,values,changed,review,key:contextKey.value,fault:props.model.fault}
 if(changed.length || review) pending.value=selection
 else commit(selection)
}
function confirmApply(){
 const selection=pending.value
 if(!selection) return
 pending.value=null
 commit(selection)
}
function commit({source,keys,before,values,key,fault}){
 if(!active() || selected.value!==source || contextKey.value!==key) return
 if(props.model.fault!==fault || Object.entries(before).some(([field,value])=>props.model[field]!==value)){
  applyError.value='表单内容有更新，请重新确认'
  return
 }
 applied=true
 for(const field of keys) props.model[field]=values[field]
 props.model.references=[...props.model.references.filter(item=>item.kind!==source.kind),source]
 visible.value=false
}
</script>
