<template>
 <div class="record-date-bar">
  <RepairWorkshop v-if="workshops" :workshops="workshops" :scope="scope" @scope="$emit('scope',$event)"/>
  <button type="button" class="record-date-trigger" aria-haspopup="dialog" :aria-expanded="open" @click="open=true">
   <el-icon><Calendar/></el-icon>{{todaySelected?'今天':dateLabel}}<el-icon><ArrowDown/></el-icon>
  </button>
  <el-button v-if="exportable" class="app-export-action" :aria-label="exportLabel" :loading="exporting" @click="$emit('export')">
   <el-icon v-if="!exporting"><Download/></el-icon><span class="mr-export-label">导出</span>
  </el-button>
  <el-drawer v-model="open" title="选择日期" direction="btt" size="auto" append-to-body destroy-on-close class="mr-overlay-panel mr-filter-drawer">
   <div class="record-date-options">
    <button type="button" :aria-pressed="todaySelected" @click="choose('today')">今天</button>
    <button type="button" :aria-pressed="weekSelected" @click="choose('week')">本周</button>
    <template v-if="dateVisible">
     <button type="button" @click="choose('shift',-7)">上一周</button>
     <button type="button" @click="choose('shift',7)">下一周</button>
    </template>
    <label>选择其他周<input type="date" aria-label="选择统计周" @change="choose('date',$event.target.value)"></label>
   </div>
  </el-drawer>
 </div>
</template>
<script setup>
import RepairWorkshop from '../RepairWorkshop.vue'
import {ref} from 'vue'
defineProps({exportLabel:{type:String,default:'导出Excel'},todaySelected:Boolean,weekSelected:Boolean,dateVisible:Boolean,dateLabel:String,workshops:Array,scope:String,exportable:Boolean,exporting:Boolean})
const emit=defineEmits(['today','week','date','shift','export','scope'])
const open=ref(false)
function choose(event,value){
 if(event==='date'&&!value)return
 open.value=false
 emit(event,value)
}
</script>
<style>
.record-date-bar{display:flex;align-items:center;gap:8px;margin:12px 0}
.record-date-bar .record-date-trigger,.record-date-options button,.record-date-options label{
 box-sizing:border-box;height:42px;border:1px solid #dce2ea;background:white;border-radius:8px;
 padding:0 10px;font:500 14px/1.4 system-ui,sans-serif;color:#35475c;white-space:nowrap;cursor:pointer
}
.record-date-bar .record-date-trigger,.record-date-options label{display:flex;align-items:center;justify-content:center;gap:6px}
.record-date-bar .record-date-trigger{flex:1;min-width:0;font-variant-numeric:tabular-nums;padding-inline:4px}
.record-date-bar .record-date-trigger .el-icon:last-child{color:#64748b;font-size:12px}
.record-date-options{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.record-date-options button[aria-pressed=true]{color:#aa263d;border-color:#aa263d;background:#fcf4f6}
.record-date-options label{grid-column:1/-1;position:relative}
.record-date-options input{position:absolute;inset:0;opacity:0;width:100%;height:100%;cursor:pointer}
.record-date-options input::-webkit-calendar-picker-indicator{position:absolute;inset:0;width:100%;height:100%;margin:0;padding:0}
.record-date-options label:focus-within{outline:2px solid #aa263d}
@media(max-width:360px){
 .record-date-bar{gap:4px}
 .record-date-bar :is(.repair-workshop,.repair-fixed-workshop)~.record-date-trigger .el-icon:first-child{display:none}
 .record-date-bar :is(.repair-workshop,.repair-fixed-workshop)~.record-date-trigger{font-size:13px;gap:3px}
}
</style>
