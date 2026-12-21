<template>
 <el-drawer :model-value="modelValue" title="筛选维修记录" direction="btt" size="auto" class="mr-overlay-panel mr-filter-drawer" append-to-body destroy-on-close @update:model-value="$emit('update:modelValue',$event)">
  <form id="mr-mobile-filters" class="mr-filter-form" @submit.prevent="apply">
   <fieldset class="mr-filter-scope"><legend>记录范围</legend><div><button v-for="(label,value) in scopes" :key="value" type="button" :aria-pressed="draft.mine===value" @click="draft.mine=value">{{label}}</button></div></fieldset>
   <div class="mr-filter-pair">
    <label v-if="f.context.floors?.length&&(!f.query.workshopCode||f.query.workshopCode==='qu_making')">楼层<el-select v-model="draft.floor" aria-label="筛选楼层" placeholder="全部楼层" clearable><el-option v-for="floor in f.context.floors" :key="floor" :label="floor+'楼'" :value="floor"/></el-select></label>
    <label>维修结果<el-select v-model="draft.result" aria-label="筛选结果" placeholder="全部结果" clearable><el-option v-for="(label,key) in results" :key="key" :label="label" :value="key"/></el-select></label>
   </div>
   <label class="mr-filter-search">关键词<el-input v-model="draft.q" aria-label="搜索维修记录" placeholder="搜索故障、设备或人员" clearable maxlength="100"/></label>
  </form>
  <template #footer><div class="mr-filter-footer"><el-button @click="reset">重置</el-button><el-button type="primary" native-type="submit" form="mr-mobile-filters">应用筛选</el-button></div></template>
 </el-drawer>
</template>
<script setup>
import {reactive,watch} from 'vue'
import {maintenanceResults as results} from '../../utils/maintenance-records.mjs'
const props=defineProps({modelValue:Boolean,f:{type:Object,required:true}}),emit=defineEmits(['update:modelValue'])
const scopes={true:'我参与的',false:'全部记录'},draft=reactive({mine:'true',floor:'',result:'',q:''})
watch(()=>props.modelValue,open=>{if(open)for(const key of Object.keys(draft))draft[key]=props.f.query[key]},{immediate:true})
function reset(){Object.assign(draft,{mine:'true',floor:'',result:'',q:''})}
function apply(){Object.assign(props.f.query,{...draft,q:draft.q.trim()});emit('update:modelValue',false);void props.f.load(true)}
</script>
<style src="./maintenance-filters.css"></style>
