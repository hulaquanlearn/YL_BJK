<template>
 <div class="fault-knowledge-content">
  <section v-if="content.symptoms.length">
   <h3>故障现象</h3>
   <ol class="fault-knowledge-list">
    <li v-for="(item,index) in content.symptoms" :key="index">
     <span aria-hidden="true">{{index+1}}、</span>
     <div class="fault-knowledge-pair-title">
      <span>{{item}}</span>
      <button v-if="pickSymptoms" type="button" :aria-label="'选用故障现象 '+item" :aria-pressed="symptom===index"
       @click="$emit('choose-symptom',index)">{{symptom===index?'已选':'选用'}}</button>
     </div>
    </li>
   </ol>
  </section>
  <section v-if="content.causes.length">
   <h3>{{content.declared?'故障原因与维修措施':'故障原因'}}</h3>
   <ol class="fault-knowledge-list fault-knowledge-causes">
    <li v-for="(item,index) in content.causes" :key="index">
     <span aria-hidden="true">{{index+1}}、</span>
     <div class="fault-knowledge-pair">
      <div class="fault-knowledge-pair-title">
       <strong>{{item.text}}</strong>
       <div v-if="selectable||askCauses" class="fault-knowledge-pair-actions">
        <button v-if="askCauses" type="button" :aria-label="'询问故障原因 '+item.text" @click="$emit('ask-cause',item.text)">问 AI</button>
        <button v-if="selectable" type="button" :aria-pressed="selected===index" @click="$emit('choose',index)">{{selected===index?'已选':'选用'}}</button>
       </div>
      </div>
      <ul v-if="item.measures.length"><li v-for="(measure,i) in item.measures" :key="i">{{measure}}</li></ul>
      <p v-else-if="content.declared" class="fault-knowledge-muted">对应措施待核</p>
     </div>
    </li>
   </ol>
  </section>
  <section v-if="content.otherMeasures.length">
   <div class="fault-knowledge-pair-title">
    <h3>{{content.declared?'补充排查':'维修措施'}}</h3>
    <button v-if="selectable" type="button" :aria-pressed="selected===content.causes.length" @click="$emit('choose',content.causes.length)">{{selected===content.causes.length?'已选':'选用'}}</button>
   </div>
   <ol class="fault-knowledge-list">
    <li v-for="(item,index) in content.otherMeasures" :key="index"><span aria-hidden="true">{{index+1}}、</span><span>{{item}}</span></li>
   </ol>
  </section>
  <section v-if="content.cases?.length">
   <h3>现场维修案例</h3>
   <ol class="fault-knowledge-list fault-knowledge-causes">
    <li v-for="(item,index) in content.cases" :key="index">
     <span aria-hidden="true">{{index+1}}、</span>
     <div class="fault-knowledge-pair">
      <div class="fault-knowledge-pair-title">
       <strong>{{item.fault.join('；')}}</strong>
       <div v-if="pickSymptoms||askCauses" class="fault-knowledge-pair-actions">
        <button v-if="askCauses" type="button" :aria-label="'询问故障原因 '+item.cause.join('；')" @click="$emit('ask-cause',item.cause.join('\n'))">问 AI</button>
        <button v-if="pickSymptoms" type="button" :aria-pressed="selectedCase===index"
         @click="$emit('choose-case',index)">{{selectedCase===index?'已选':'选用'}}</button>
       </div>
      </div>
      <dl class="fault-knowledge-case">
       <dt>故障原因</dt><dd>{{item.cause.join('\n')}}</dd>
       <dt>维修措施</dt><dd>{{item.action.join('\n')}}</dd>
      </dl>
     </div>
    </li>
   </ol>
  </section>
 </div>
</template>

<script setup>
defineProps({content:{type:Object,required:true},selectable:Boolean,selected:Number,pickSymptoms:Boolean,symptom:Number,selectedCase:Number,askCauses:Boolean})
defineEmits(['choose','choose-symptom','choose-case','ask-cause'])
</script>

<style>
.fault-knowledge-content{font-size:14px;line-height:1.55;overflow-wrap:anywhere}
.fault-knowledge-content>section{margin:0 0 16px}
.fault-knowledge-content h3{font-size:15px!important;margin:0 0 7px!important;color:#29374a}
.fault-knowledge-list{margin:0;padding:0;list-style:none}
.fault-knowledge-list>li{display:grid;grid-template-columns:auto minmax(0,1fr);gap:2px;margin:0 0 4px}
.fault-knowledge-list>li>span:first-child{color:#58677a;white-space:nowrap}
.fault-knowledge-causes>li{padding:8px 0;border-bottom:1px solid #e7ecf1}
.fault-knowledge-causes>li:last-child{border-bottom:0}
.fault-knowledge-pair-title{display:flex;align-items:flex-start;justify-content:space-between;gap:8px}
.fault-knowledge-pair-title strong{color:#29374a;font-weight:650}
.fault-knowledge-pair-actions{display:flex;flex:none;align-items:center;gap:5px;white-space:nowrap}
.fault-knowledge-pair-title button{flex:none;border:1px solid #dfc5cd;background:#fff;color:#982642;border-radius:7px;padding:4px 8px;min-height:30px;font:inherit;cursor:pointer}
.fault-knowledge-pair-title button[aria-pressed=true]{background:#faedf1;border-color:#a32a43}
.fault-knowledge-pair ul{list-style:disc;margin:4px 0 0;padding:0 0 0 17px}
.fault-knowledge-muted{color:#657486;font-size:13px;margin:3px 0 0}
.fault-knowledge-case{display:grid;grid-template-columns:auto minmax(0,1fr);gap:3px 8px;margin:6px 0 0}
.fault-knowledge-case dt{color:#657486}
.fault-knowledge-case dd{margin:0;white-space:pre-wrap}
</style>
