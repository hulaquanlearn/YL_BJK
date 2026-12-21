<template>
 <div class="mr-query-top mr-app-date-bar" :class="{'mr-app-date-range':dateVisible}">
  <div class="mr-mobile-range" role="group" aria-label="记录日期范围">
   <button type="button" :aria-pressed="todaySelected" @click="$emit('today')">今天</button>
   <button type="button" :aria-pressed="weekSelected" @click="$emit('week')">本周</button>
  </div>
  <div v-if="dateVisible" class="mr-week-control">
   <el-button text aria-label="上一周" @click="$emit('shift',-7)"><el-icon><ArrowLeft/></el-icon></el-button>
   <label class="mr-week-label">
    <span>{{dateLabel}}</span><el-icon><Calendar/></el-icon>
    <input type="date" aria-label="选择统计周" :value="from" @change="$emit('date',$event.target.value)">
   </label>
   <el-button text aria-label="下一周" @click="$emit('shift',7)"><el-icon><ArrowRight/></el-icon></el-button>
  </div>
  <el-button v-if="exportable" class="mr-export" :aria-label="exportLabel" :loading="exporting" @click="$emit('export')">
   <el-icon><Download/></el-icon><span class="mr-export-label">导出</span>
  </el-button>
 </div>
</template>

<script setup>
defineProps({exportLabel:{type:String,default:'导出Excel'},todaySelected:Boolean,weekSelected:Boolean,dateVisible:Boolean,dateLabel:String,from:String,exportable:Boolean,exporting:Boolean})
defineEmits(['today','week','date','shift','export'])
</script>

<style>
.mr-mobile .mr-app-date-bar{gap:6px;flex-wrap:nowrap}
.mr-app-date-bar .mr-mobile-range{flex:none}
.mr-app-date-range .mr-mobile-range button{padding-inline:8px}
.mr-mobile .mr-app-date-range .mr-week-control{flex:0 1 auto;min-width:0;margin-inline:auto}
.mr-mobile .mr-app-date-range .mr-week-control>.el-button{width:26px;min-width:26px;height:36px;padding:0}
.mr-mobile .mr-app-date-range .mr-week-label{min-width:0;padding-inline:1px;font-size:12px}
.mr-app-date-bar .mr-export{flex:none;height:38px;min-width:38px;margin:0 0 0 auto;padding:0 10px;gap:5px}
@media(max-width:365px){
 .mr-app-date-range .mr-week-label>.el-icon{display:none}
 .mr-app-date-range .mr-export-label{display:none}
}
</style>
