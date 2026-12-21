<template>
 <div class="mr-location-row">
  <label :for="prefix+'-floor'">楼层</label>
  <el-select :id="prefix+'-floor'" :model-value="floor" :aria-label="floorLabel" :disabled="disabled" @update:model-value="emit('update:floor',$event)">
   <el-option v-for="option in context.floors" :key="option" :label="option+'楼'" :value="option"/>
  </el-select>
  <template v-if="type==='agv'">
   <label :for="prefix+'-vehicle'">车号</label>
   <el-input :id="prefix+'-vehicle'" :model-value="vehicleNo" aria-label="AGV车号" inputmode="numeric"
    maxlength="2" placeholder="1—57" :disabled="disabled" @update:model-value="updateVehicle"/>
   <span class="mr-family">{{family||'—'}}</span>
  </template>
  <template v-else-if="showStation">
   <label :for="prefix+'-station'">工作站</label>
   <el-select :id="prefix+'-station'" :model-value="station" aria-label="工作站" placeholder="请选择" :disabled="disabled" @update:model-value="emit('update:station',$event)">
    <el-option v-for="option in context.stations" :key="option.code" :label="option.label" :value="option.code"/>
   </el-select>
  </template>
 </div>
</template>

<script setup>
import { computed } from 'vue'

const props=defineProps({showStation:{type:Boolean,default:true},
 type:{type:String,required:true},
 context:{type:Object,required:true},
 prefix:{type:String,required:true},
 floorLabel:{type:String,required:true},
 floor:{type:[Number,String],default:''},
 vehicleNo:{type:[Number,String],default:''},
 station:{type:String,default:''},
 disabled:Boolean
})
const emit=defineEmits(['update:floor','update:vehicleNo','update:station'])
const family=computed(()=>props.context.vehicles?.find(vehicle=>vehicle.number===Number(props.vehicleNo))?.family||'')

function updateVehicle(value){
 emit('update:vehicleNo',String(value).replace(/\D/g,'').slice(0,2))
}
</script>
