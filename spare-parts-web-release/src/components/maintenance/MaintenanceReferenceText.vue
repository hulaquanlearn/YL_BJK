<template>
 <FaultKnowledgeContent v-if="content" :content="content" :selectable="selectable" :selected="selected"
  :pick-symptoms="pickSymptoms" :symptom="symptom" :selected-case="selectedCase" :ask-causes="askCauses" @choose="$emit('choose',$event)"
  @choose-symptom="$emit('choose-symptom',$event)" @choose-case="$emit('choose-case',$event)" @ask-cause="$emit('ask-cause',$event)"/>
 <dl v-else class="mr-reference-text">
  <template v-for="[key, label] in fields" :key="key">
   <template v-if="source[key]"><dt>{{ label }}</dt><dd>{{ source[key] }}</dd></template>
  </template>
  <template v-if="source.completionNote"><dt>后续修复说明</dt><dd>{{ source.completionNote }}</dd></template>
 </dl>
</template>

<script setup>
import {computed} from 'vue'
import FaultKnowledgeContent from '../FaultKnowledgeContent.vue'
import {faultKnowledgeContent} from '../../utils/fault-knowledge-content.mjs'
const props=defineProps({source:{type:Object,required:true},selectable:Boolean,selected:Number,pickSymptoms:Boolean,symptom:Number,selectedCase:Number,askCauses:Boolean})
defineEmits(['choose','choose-symptom','choose-case','ask-cause'])
const content=computed(()=>props.source.kind==='knowledge'?faultKnowledgeContent(props.source):null)
const fields = [
 ['fault', '故障现象'], ['cause', '故障原因'], ['action', '维修处理']
]
</script>
