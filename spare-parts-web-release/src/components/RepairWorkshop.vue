<template>
 <div v-if="required&&workshops?.length>1" class="repair-choice-row" role="group" aria-label="所在车间">
  <label>所在车间</label>
  <div class="repair-choice-values">
   <button v-for="w in workshops" :key="w.code" type="button" :disabled="disabled"
    :class="{chosen:scope===w.code}" :aria-pressed="scope===w.code" @click="$emit('scope',w.code)">{{shortName(w.name)}}</button>
  </div>
 </div>
 <select v-else-if="workshops?.length>1" class="repair-workshop" :aria-label="required?'车间':'筛选车间'"
  :value="scope||''" :disabled="disabled" @change="$emit('scope',$event.target.value)">
  <option v-if="!required" value="">全部</option>
  <option v-for="w in workshops" :key="w.code" :value="w.code">{{shortName(w.name)}}</option>
 </select>
 <span v-else-if="workshops?.length===1" class="repair-fixed-workshop">{{shortName(workshops[0].name)}}</span>
 <div v-if="required&&types" class="repair-choice-row" role="group" aria-label="故障类型">
  <label>故障类型</label>
  <div class="repair-choice-values">
   <button v-for="(label,key) in types" :key="key" type="button" :disabled="disabled"
    :class="{chosen:kind===key}" :aria-pressed="kind===key" @click="$emit('kind',key)">{{label.replace(/维修$/,'')}}</button>
  </div>
 </div>
</template>
<script setup>
defineProps({workshops:Array,scope:String,required:Boolean,disabled:Boolean,types:Object,kind:String})
defineEmits(['scope','kind'])
function shortName(name){return name.replace(/^(原粮|酿酒|制曲)车间$/,'$1')}
</script>
