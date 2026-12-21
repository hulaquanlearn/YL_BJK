<template>
 <div class="repair-site">
  <MaintenanceLocationFields v-if="structured" v-model:floor="model.floor" v-model:vehicle-no="model.vehicleNo" v-model:station="model.station"
   :type="kind" :context="context" :disabled="disabled" :prefix="prefix" floor-label="维修楼层"/>
  <div class="site-pair" :class="{'area-only':structured&&kind==='agv'}">
   <label v-if="!structured||kind==='electrical'" :for="prefix+'-equipment'"><span>设备或部位<small v-if="structured">选填</small></span>
    <el-autocomplete v-if="recent.length" :id="prefix+'-equipment'" v-model="model.equipmentName" :disabled="disabled"
     :maxlength="limit" placeholder="选择或填写" :fetch-suggestions="suggest" :debounce="100" @select="choose">
     <template #default="{item}"><strong>{{item.value}}</strong><small class="repair-site-location">{{item.location}}</small></template>
    </el-autocomplete>
    <el-input v-else :id="prefix+'-equipment'" v-model="model.equipmentName" :disabled="disabled" :maxlength="limit"/>
   </label>
   <label :for="prefix+'-location'"><span>{{structured?'具体区域':'现场位置'}}<small v-if="structured">选填</small></span>
    <el-input :id="prefix+'-location'" v-model="model.location" :disabled="disabled" :maxlength="structured&&prefix!=='mr'?100:120"/>
   </label>
  </div>
 </div>
</template>
<script setup>
import {computed} from 'vue'
import MaintenanceLocationFields from './MaintenanceLocationFields.vue'
const props=defineProps({model:{type:Object,required:true},context:{type:Object,required:true},kind:String,prefix:String,disabled:Boolean})
const structured=computed(()=>props.model.workshopCode==='qu_making'&&['agv','electrical'].includes(props.kind))
const limit=computed(()=>props.prefix==='mr'?150:120)
const recent=computed(()=>(props.context.recentSites||[]).filter(row=>row.workshopCode===props.model.workshopCode&&row.category===props.kind&&row.equipment.length<=limit.value))
function suggest(text,done){
 const q=text.trim().toLowerCase()
 done(recent.value.filter(row=>(row.equipment+' '+row.location).toLowerCase().includes(q)).slice(0,6).map(row=>({...row,value:row.equipment})))
}
function choose(item){
 if(item.workshopCode!==props.model.workshopCode||item.category!==props.kind)return
 if(!props.model.location)props.model.location=item.location
}
</script>
