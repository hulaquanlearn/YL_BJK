<template>
 <form class="mr-form" @submit.prevent="$emit('save')">
  <div v-if="model.inspectionId" class="mr-inspection-source">来源点检 · {{model.inspectionLocation}}</div>
  <template v-if="mobile&&!model.inspectionId">
   <div class="repair-form-tools">
    <RepairWorkshop :workshops="context.workshops" :scope="model.workshopCode" required :disabled="busy"
     :types="formTypes" :kind="model.type" @kind="changeType" @scope="model.workshopCode=$event;changeWorkshop()"/>
   </div>
  </template>
  <div v-else-if="context.workshops?.length>1&&!model.inspectionId" class="mr-field">
   <label for="mr-workshop">车间</label>
   <el-select id="mr-workshop" placeholder="请先选择车间" v-model="model.workshopCode" :disabled="busy" @change="changeWorkshop">
    <el-option v-for="w in context.workshops" :key="w.code" :label="w.name" :value="w.code"/>
   </el-select>
  </div>
  <template v-if="model.workshopCode">
  <div v-if="!mobile||model.inspectionId" class="mr-type" role="group" aria-label="维修类别"><button v-for="(label,key) in formTypes" :key="key" type="button" :class="{active:model.type===key}" :disabled="busy||Boolean(model.inspectionId)" @click="changeType(key)">{{label}}</button></div>
  <RepairSiteFields :key="model.workshopCode+model.type" :model="model" :kind="model.type" :context="context" :disabled="busy" prefix="mr"/>
  <div v-for="field in fields" :key="field.key" class="mr-field"><div class="mr-reference-field-head">
    <label :for="'mr-'+field.key">{{field.label}}<span class="mr-required" aria-hidden="true">*</span></label>
    <el-button v-if="field.key==='fault'" link type="primary" :disabled="busy||preparingPhotos" @click="referenceOpen=true">查找参考</el-button>
   </div><el-input :id="'mr-'+field.key" v-model="model[field.key]" type="textarea" :rows="2" :maxlength="model[field.key].length>field.max?undefined:field.max" :disabled="busy" :placeholder="field.placeholder" resize="vertical" aria-required="true" :aria-invalid="textError?.key===field.key || undefined" :aria-describedby="textError?.key===field.key ? 'mr-field-error' : undefined" />
    <p v-if="textError?.key===field.key" id="mr-field-error" class="mr-result-error" role="alert">{{error}}</p>
    <p v-if="model[field.key].length>field.max" class="mr-inspection-limit" role="status">已带入点检原文，请精简至 {{field.max}} 字以内</p>
  </div>
  <div v-if="model.references.length" class="mr-reference-tags" aria-label="已关联的参考来源">
   <el-tag v-for="source in model.references" :key="source.kind" :closable="!busy" :disable-transitions="true"
    @close="model.references=model.references.filter(item=>item.kind!==source.kind)">
    {{source.kind==='knowledge'?'故障知识':'历史维修'}} · {{source.title}}
   </el-tag>
  </div>
  <div ref="resultField" class="mr-field">
   <label id="mr-result-label">维修结果<span class="mr-required" aria-hidden="true">*</span></label>
   <el-radio-group v-model="model.result" class="mr-results" aria-labelledby="mr-result-label" aria-required="true"
    :aria-invalid="resultError || undefined" :aria-describedby="resultError ? 'mr-result-error' : undefined" :disabled="busy">
    <el-radio-button v-for="(label,key) in results" :key="key" :value="key">{{label}}</el-radio-button>
   </el-radio-group>
   <p v-if="resultError" id="mr-result-error" class="mr-result-error" role="alert">{{error}}</p>
  </div>
  <div class="mr-field">
   <label>现场照片 <span>{{photos.length}} / 4</span></label>
   <div class="mr-photos">
    <div v-for="(photo,index) in photos" :key="photo.url" class="mr-photo">
     <el-image :src="photo.url" :preview-src-list="photos.map(p=>p.url)" :initial-index="index" fit="cover" preview-teleported />
     <button type="button" :aria-label="'移除照片'+(index+1)" :disabled="busy||preparingPhotos" @click="$emit('remove-photo',index)"><el-icon><Close/></el-icon></button>
    </div>
    <template v-if="photos.length<4">
     <label v-if="mobile" class="mr-add-photo">
      <el-icon><Camera/></el-icon><span>拍照</span>
      <input type="file" accept="image/jpeg" capture="environment" aria-label="拍照" :disabled="busy||preparingPhotos" @change="$emit('add-photos',$event)" />
     </label>
     <label class="mr-add-photo">
      <el-icon><Picture/></el-icon><span>{{ mobile?'相册':'上传照片' }}</span>
      <input type="file" accept="image/jpeg,image/png,image/webp" multiple :aria-label="mobile?'从相册选':'上传照片'" :disabled="busy||preparingPhotos" @change="$emit('add-photos',$event)" />
     </label>
    </template>
   </div>
   <p v-if="preparingPhotos" role="status">正在处理照片…</p>
  </div>
  <div v-if="otherPeople.length || model.coRepairerIds.length" class="mr-field mr-people"><label for="mr-people">共同维修人</label><el-select id="mr-people" v-model="model.coRepairerIds" multiple :filterable="false" placeholder="仅本人" aria-label="共同维修人" :disabled="busy"><el-option v-for="p in otherPeople" :key="p.id" :label="p.name" :value="p.id" /></el-select></div>
  <el-alert v-if="error && error!==maintenanceResultRequiredMessage && !isTextError" :title="error" type="error" :closable="false"/>
  <div class="mr-save"><el-button native-type="submit" type="primary" :loading="busy" :disabled="preparingPhotos">保存记录</el-button></div>
  </template>
 </form>
 <MaintenanceReferencePicker :allow-knowledge="isQu&&context.canUseKnowledge" v-model="referenceOpen" :model="model" :mobile="mobile" />
</template>
<script setup>
import {computed,ref,watch} from 'vue'
import RepairWorkshop from '../RepairWorkshop.vue'
import RepairSiteFields from './RepairSiteFields.vue'
import MaintenanceReferencePicker from './MaintenanceReferencePicker.vue'
import {Picture} from '@element-plus/icons-vue'
import {maintenanceTypes as types,maintenanceResults as results,maintenanceResultRequiredMessage} from '../../utils/maintenance-records.mjs'
const props=defineProps({model:{type:Object,required:true},context:{type:Object,required:true},photos:{type:Array,default:()=>[]},busy:Boolean,preparingPhotos:Boolean,mobile:Boolean,error:String})
defineEmits(['save','add-photos','remove-photo'])
const referenceOpen=ref(false)
const resultField=ref(null)
const resultError=computed(()=>props.error===maintenanceResultRequiredMessage&&!Object.hasOwn(results,props.model.result))
watch(resultError, invalid=>{if(invalid)resultField.value?.querySelector('input[type="radio"]')?.focus()}, {flush:'post'})
const isQu=computed(()=>!props.model.workshopCode||props.model.workshopCode==='qu_making')
const formTypes=computed(()=>Object.fromEntries((props.context.workshops?.find(w=>w.code===props.model.workshopCode)?.manualKinds||(isQu.value?['agv','electrical']:['mechanical','electrical','other'])).map(k=>[k,types[k]])))
function changeWorkshop(){Object.assign(props.model,{type:Object.keys(formTypes.value)[0],floor:isQu.value?1:'',location:'',vehicleNo:'',equipmentName:'',station:'',coRepairerIds:[],references:[]})}
const otherPeople=computed(()=>props.context.people.filter(p=>p.id!==props.context.userId&&(!p.workshopCode||p.workshopCode===props.model.workshopCode)))
const fields=[{key:'fault',label:'故障现象',placeholder:'异常表现或报警信息',max:2000},{key:'cause',label:'故障原因',placeholder:'未查明可填“待查”',max:2000},{key:'action',label:'维修处理',placeholder:'处理措施及试运行情况',max:4000}]
const errorField=computed(()=>fields.find(field=>props.error==='请填写'+field.label))
const isTextError=computed(()=>Boolean(errorField.value))
const textError=computed(()=>errorField.value&&!props.model[errorField.value.key]?.trim()?errorField.value:null)
watch(textError, field=>{if(field)document.getElementById('mr-'+field.key)?.focus()}, {flush:'post'})
function changeType(type){if(type===props.model.type)return;props.model.type=type;props.model.references=[];props.model.vehicleNo='';props.model.station='';props.model.equipmentName=''}
</script>
<style>
.mr-inspection-source{padding:8px 10px;border-radius:8px;background:#f3f6f9;color:#41546a;overflow-wrap:anywhere}
.mr-inspection-limit{margin:4px 0 0;color:#965026;font-size:13px}
.mr-result-error{margin:4px 0 0;color:#9c2137;font-size:14px}
</style>
