<template>
 <form class="mr-form" @submit.prevent="$emit('save')">
  <div v-if="model.inspectionId" class="mr-inspection-source">来源点检 · {{model.inspectionLocation}}</div>
  <div class="mr-type" role="group" aria-label="维修类别"><button v-for="(label,key) in types" :key="key" type="button" :class="{active:model.type===key}" :disabled="busy||Boolean(model.inspectionId)" @click="changeType(key)">{{label}}</button></div>
  <MaintenanceLocationFields v-model:floor="model.floor" v-model:vehicle-no="model.vehicleNo" v-model:station="model.station"
   :type="model.type" :context="context" :disabled="busy" prefix="mr" floor-label="维修楼层"/>
  <div v-if="model.type==='electrical'" class="mr-field mr-equipment"><label for="mr-equipment">设备 / 部位（选填）</label><el-input id="mr-equipment" v-model="model.equipmentName" maxlength="150" :disabled="busy" placeholder="填写设备或部位" /></div>
  <div v-for="field in fields" :key="field.key" class="mr-field"><div class="mr-reference-field-head">
    <label :for="'mr-'+field.key">{{field.label}}</label>
    <el-button v-if="field.key==='fault'" link type="primary" :disabled="busy||preparingPhotos" @click="referenceOpen=true">查找参考</el-button>
   </div><el-input :id="'mr-'+field.key" v-model="model[field.key]" type="textarea" :rows="2" :maxlength="model[field.key].length>field.max?undefined:field.max" :disabled="busy" :placeholder="field.placeholder" resize="vertical" />
    <p v-if="model[field.key].length>field.max" class="mr-inspection-limit" role="status">已带入点检原文，请精简至 {{field.max}} 字以内</p>
  </div>
  <div v-if="model.references.length" class="mr-reference-tags" aria-label="已关联的参考来源">
   <el-tag v-for="source in model.references" :key="source.kind" :closable="!busy" :disable-transitions="true"
    @close="model.references=model.references.filter(item=>item.kind!==source.kind)">
    {{source.kind==='knowledge'?'故障知识':'历史维修'}} · {{source.title}}
   </el-tag>
  </div>
  <div class="mr-field"><label>维修结果</label><el-radio-group v-model="model.result" class="mr-results" aria-label="维修结果" :disabled="busy"><el-radio-button v-for="(label,key) in results" :key="key" :value="key">{{label}}</el-radio-button></el-radio-group></div>
  <div class="mr-field">
   <label>现场照片（选填）</label>
   <div class="mr-photos">
    <div v-for="(photo,index) in photos" :key="photo.url" class="mr-photo">
     <el-image :src="photo.url" :preview-src-list="photos.map(p=>p.url)" :initial-index="index" fit="cover" preview-teleported />
     <button type="button" :aria-label="'移除照片'+(index+1)" :disabled="busy||preparingPhotos" @click="$emit('remove-photo',index)"><el-icon><Close/></el-icon></button>
    </div>
    <template v-if="photos.length<4">
     <label v-if="mobile" class="mr-add-photo">
      <el-icon><Camera/></el-icon><span>拍照</span>
      <input type="file" accept="image/jpeg" capture="environment" aria-label="拍照" :disabled="busy||preparingPhotos" @change="$emit('add-photos',$event,true)" />
     </label>
     <label class="mr-add-photo">
      <el-icon><Picture/></el-icon><span>{{ mobile?'从相册选':'上传照片' }}</span>
      <input type="file" accept="image/jpeg,image/png,image/webp" multiple :aria-label="mobile?'从相册选':'上传照片'" :disabled="busy||preparingPhotos" @change="$emit('add-photos',$event)" />
     </label>
    </template>
   </div>
   <p v-if="preparingPhotos" role="status">正在处理照片…</p>
  </div>
  <div class="mr-field mr-people"><label for="mr-people">共同维修人（选填）</label><el-select id="mr-people" v-model="model.coRepairerIds" multiple :filterable="false" placeholder="自己维修" aria-label="共同维修人" :disabled="busy"><el-option v-for="p in otherPeople" :key="p.id" :label="p.name" :value="p.id" /></el-select></div>
  <el-alert v-if="error" :title="error" type="error" :closable="false"/>
  <div class="mr-save"><el-button native-type="submit" type="primary" :loading="busy" :disabled="preparingPhotos">保存上报</el-button></div>
 </form>
 <MaintenanceReferencePicker v-model="referenceOpen" :model="model" :mobile="mobile" />
</template>
<script setup>
import {computed,ref} from 'vue'
import MaintenanceLocationFields from './MaintenanceLocationFields.vue'
import MaintenanceReferencePicker from './MaintenanceReferencePicker.vue'
import {Picture} from '@element-plus/icons-vue'
import {maintenanceTypes as types,maintenanceResults as results} from '../../utils/maintenance-records.mjs'
const props=defineProps({model:{type:Object,required:true},context:{type:Object,required:true},photos:{type:Array,default:()=>[]},busy:Boolean,preparingPhotos:Boolean,mobile:Boolean,error:String})
defineEmits(['save','add-photos','remove-photo'])
const referenceOpen=ref(false)
const otherPeople=computed(()=>props.context.people.filter(p=>p.id!==props.context.userId))
const fields=[{key:'fault',label:'故障现象',placeholder:'填写故障现象',max:2000},{key:'cause',label:'故障原因',placeholder:'填写故障原因，未查明可填“待查”',max:2000},{key:'action',label:'维修处理',placeholder:'填写处理过程和试运行情况',max:4000}]
function changeType(type){if(type===props.model.type)return;props.model.type=type;props.model.vehicleNo='';props.model.station='';props.model.equipmentName=''}
</script>
<style>
.mr-inspection-source{padding:8px 10px;border-radius:8px;background:#f3f6f9;color:#41546a;overflow-wrap:anywhere}
.mr-inspection-limit{margin:4px 0 0;color:#965026;font-size:13px}
</style>
