<template>
 <el-dialog :model-value="true" :title="entry.title" class="knowledge-detail-dialog"
  width="min(720px,calc(100vw - 28px))" append-to-body align-center
  :show-close="!saving" :close-on-press-escape="!saving" :close-on-click-modal="false" @close="$emit('close')">
  <form id="knowledge-fault-edit" class="knowledge-fault-form" @submit.prevent="save">
   <template v-if="structured">
    <fieldset v-for="(row,index) in pairs" :key="index">
     <legend>原因 {{index+1}}</legend>
     <label><span>故障原因</span><el-input v-model="row.text" maxlength="300" :disabled="saving"/></label>
     <label><span>维修措施</span><el-input v-model="row.action" type="textarea" :rows="2" :disabled="saving"/></label>
    </fieldset>
    <el-button plain class="knowledge-add-cause" :disabled="saving" @click="pairs.push({text:'',action:''})">增加原因</el-button>
    <label v-if="content.otherMeasures.length"><span>补充排查</span><el-input v-model="other" type="textarea" :rows="2" :disabled="saving"/></label>
   </template>
   <template v-else-if="base || !cases.length">
    <label><span>故障原因</span><el-input v-model="cause" type="textarea" :rows="3" maxlength="4000" :disabled="saving"/></label>
    <label><span>维修措施</span><el-input v-model="action" type="textarea" :rows="4" maxlength="20000" :disabled="saving"/></label>
   </template>
   <fieldset v-for="(item,index) in cases" :key="'case'+index">
    <legend>现场案例 {{index+1}}</legend>
    <p class="knowledge-edit-symptom">{{item.fault.join('；')}}</p>
    <label><span>故障原因</span><el-input v-model="item.cause" type="textarea" :rows="2" :disabled="saving"/></label>
    <label><span>维修措施</span><el-input v-model="item.action" type="textarea" :rows="3" :disabled="saving"/></label>
   </fieldset>
   <el-alert v-if="error" type="error" :title="error" :closable="false"/>
  </form>
  <template #footer><el-button type="primary" native-type="submit" form="knowledge-fault-edit" :loading="saving">保存修订</el-button></template>
 </el-dialog>
</template>

<script setup>
import { ref, onBeforeUnmount } from 'vue'
import { ElMessage } from 'element-plus'
import { faultKnowledgeContent, faultLines, repairCases, repairCaseText } from '../../utils/fault-knowledge-content.mjs'
import { knowledgeFaultApi } from '../../api/knowledge-fault'

const props=defineProps({entry:{type:Object,required:true}})
const emit=defineEmits(['close','saved'])
const {base,cases:originalCases}=repairCases(props.entry.solution)
const content=faultKnowledgeContent({fault:props.entry.faultSymptom,cause:props.entry.faultCause,action:base})
const structured=content.declared
const pairs=ref(content.causes.map(item=>({text:item.text,action:item.measures.join('\n')})))
const other=ref(content.otherMeasures.join('\n'))
const cause=ref(props.entry.faultCause||'')
const action=ref(base)
const cases=ref(originalCases.map(item=>({fault:item.fault,cause:item.cause.join('\n'),action:item.action.join('\n')})))
const saving=ref(false),error=ref('')
let disposed=false
onBeforeUnmount(()=>{disposed=true})

async function save() {
 if(saving.value) return
 error.value=''
 const nextCases=cases.value.map(item=>({...item,cause:faultLines(item.cause),action:faultLines(item.action)}))
 if(nextCases.some(item=>!item.cause.length||!item.action.length)){
  error.value='请填写每个现场案例的故障原因和维修措施'
  return
 }
 let nextCause=cause.value.trim(), nextBase=action.value.trim()
 if(structured){
  const rows=pairs.value.filter(item=>item.text.trim()||item.action.trim())
  const names=rows.map(item=>item.text.trim())
  if(names.some(name=>!name||/[\r\n]/.test(name))||new Set(names).size!==names.length){
   error.value='请填写各组故障原因，每个原因只保留一组'
   return
  }
  nextCause=names.join('\n')
  const sections=rows.filter(item=>item.action.trim()).map(item=>`### 原因：${item.text.trim()}\n${faultLines(item.action).map(text=>'- '+text).join('\n')}`)
  if(other.value.trim()) sections.push('### 补充排查\n'+faultLines(other.value).map(text=>'- '+text).join('\n'))
  nextBase=sections.join('\n\n')
 }
 if(!base&&nextCases.length) nextCause=[...new Set(nextCases.flatMap(item=>item.cause))].join('\n')
 const solution=[nextBase,...nextCases.map(repairCaseText)].filter(Boolean).join('\n\n')
 if(!nextCause||!solution||nextCause.length>4000||solution.length>20000){
  error.value='请填写有效的故障原因和维修措施，并核对内容长度'
  return
 }
 saving.value=true
 try{
  const result=await knowledgeFaultApi.update(props.entry.id,{revisionNo:props.entry.revisionNo,faultCause:nextCause,solution})
  if(!disposed){ElMessage.success('故障知识已更新');emit('saved',result)}
 }catch(e){if(!disposed)error.value=e.message}
 finally{saving.value=false}
}
</script>

<style scoped>
.knowledge-fault-form,.knowledge-fault-form fieldset,.knowledge-fault-form label{display:grid;gap:8px;min-width:0}
.knowledge-fault-form{gap:14px}
.knowledge-fault-form fieldset{margin:0;padding:10px 12px 12px;border:1px solid #e0e7ec;border-radius:8px}
.knowledge-fault-form label>span,.knowledge-fault-form legend{font-weight:600;color:#34465a}
.knowledge-edit-symptom{margin:0 0 4px;color:#526478;overflow-wrap:anywhere}
.knowledge-add-cause{justify-self:start}
</style>
