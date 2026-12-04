<template>
 <div class="maintenance-ai-answer">
  <section v-for="(block,index) in blocks" :key="index">
   <h3 v-if="block.heading">{{block.heading}}</h3>
   <p>{{block.body}}</p>
  </section>
 </div>
</template>

<script setup>
import { computed } from 'vue'
import { maintenanceAnswerBlocks } from '../../utils/maintenance-ai-answer.mjs'

const props=defineProps({text:String})
const blocks=computed(()=>maintenanceAnswerBlocks(props.text))
</script>

<style>
.maintenance-ai-answer{display:grid;gap:12px;color:#344257;font-size:14px;line-height:1.55;overflow-wrap:anywhere}
.maintenance-ai-answer h3,.mr-reference-detail .maintenance-ai-answer h3{margin:0 0 4px;color:#253449;font-size:15px;font-weight:750}
.maintenance-ai-answer p{margin:0;white-space:pre-wrap}
</style>
