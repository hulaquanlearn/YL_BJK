<template>
  <form id="new-ticket" class="report-fields" @submit.prevent="$emit('submit')">
    <label v-if="context.workshops.length > 1" class="report-row">
      车间
      <select v-model="form.workshopCode" :disabled="busy" aria-label="车间" @change="$emit('workshop')">
        <option disabled value="">请选择车间</option>
        <option v-for="w in context.workshops" :key="w.code" :value="w.code">{{ w.name }}</option>
      </select>
    </label>
    <template v-if="form.workshopCode">
      <div class="report-row">
        <label for="order-location">所在区域</label>
        <select v-if="structured" v-model="form.floor" aria-label="维修楼层" :disabled="busy" class="report-floor">
          <option v-for="n in context.floors" :key="n" :value="n">{{ n }}楼</option>
        </select>
        <input id="order-location" v-model="form.location" :disabled="busy" :maxlength="structured?100:120"
          :placeholder="structured?'具体区域（选填）':'填写所在区域'"/>
      </div>
      <div class="report-row">
        维修类别
        <div class="report-types" role="group" aria-label="维修类别">
          <button v-for="(label,kind) in types" :key="kind" type="button" :disabled="busy"
            :aria-pressed="form.kind===kind" @click="$emit('kind',kind)">{{ label }}</button>
        </div>
      </div>
      <label v-if="structured && form.kind==='agv'" class="report-row">
        车号
        <input aria-label="AGV车号" inputmode="numeric" maxlength="2" placeholder="1–57" :value="form.vehicleNo"
          :disabled="busy" @input="setVehicle"/>
        <span v-if="vehicle" class="report-family">{{ vehicle.family }}</span>
      </label>
      <template v-else>
        <label v-if="structured" class="report-row">
          工作站
          <select v-model="form.station" aria-label="工作站" :disabled="busy">
            <option value="" disabled>请选择工作站</option>
            <option v-for="s in context.stations" :key="s.code" :value="s.code">{{ s.label }}</option>
          </select>
        </label>
        <div class="report-row">
          <label for="order-equipment">设备或部位</label>
          <el-autocomplete v-if="recent.length" id="order-equipment" :key="form.workshopCode+form.kind"
            v-model="form.equipmentName" :disabled="busy" :maxlength="120" placeholder="选择或填写"
            :fetch-suggestions="suggest" :debounce="100" @select="chooseSite">
            <template #default="{item}"><strong>{{ item.value }}</strong><small class="repair-site-location">{{ item.location }}</small></template>
          </el-autocomplete>
          <input v-else id="order-equipment" v-model="form.equipmentName" :disabled="busy" maxlength="120"
            :placeholder="structured?'选填':'填写设备或部位'"/>
        </div>
      </template>
      <section class="report-fault">
        <h3><el-icon><Tickets/></el-icon><label for="order-fault">故障现象</label></h3>
        <textarea id="order-fault" v-model="form.description" :disabled="busy" maxlength="2000"
          rows="3" placeholder="描述故障现象或报警信息"/>
        <div v-if="photos.length" class="report-images">
          <button v-for="(p,i) in photos" :key="p.url" type="button" :disabled="busy"
            :aria-label="'移除照片'+(i+1)" @click="$emit('remove',i)">
            <img :src="p.url" alt="现场照片"/><span>×</span>
          </button>
        </div>
        <div class="report-camera">
          <template v-if="photos.length<4">
            <label><el-icon><Camera/></el-icon>拍照<input type="file" accept="image/jpeg" capture="environment" :disabled="busy" @change="$emit('add',$event)"/></label>
            <label><el-icon><Picture/></el-icon>相册<input type="file" accept="image/jpeg,image/png,image/webp" multiple :disabled="busy" @change="$emit('add',$event)"/></label>
          </template>
          <span>{{ photos.length }}/4</span>
        </div>
      </section>
      <section>
        <h3><el-icon><User/></el-icon>派单信息</h3>
        <div class="report-row" role="group" aria-label="紧急程度">
          紧急程度
          <label v-for="(label,key) in priorities" :key="key" class="report-priority">
            <input v-model="form.priority" type="radio" name="priority" :value="key" :disabled="busy"/>
            <el-icon v-if="form.priority===key"><Check/></el-icon>{{ label }}
          </label>
        </div>
        <p v-if="form.priority==='urgent'" class="report-warning">紧急故障请同时电话联系。</p>
        <button type="button" class="report-row report-people" :disabled="busy||!recipients.length" @click="openPicker">
          接单人
          <span :class="{chosen:selectedNames}">{{ selectedNames || '请选择（可多选）' }}</span><el-icon><ArrowRight/></el-icon>
        </button>
        <p v-if="!recipients.length" class="report-warning">暂无接单人，请联系管理员配置。</p>
      </section>
    </template>
  </form>
  <el-drawer v-model="picking" title="选择接单人" direction="btt" size="75%" append-to-body class="report-picker">
    <el-input v-model="query" clearable placeholder="搜索姓名或岗位" aria-label="搜索接单人"/>
    <div class="report-options">
      <label v-for="p in matches" :key="p.id">
        <input type="checkbox" v-model="picked" :value="p.id" :disabled="picked.length>=10&&!picked.includes(p.id)"/>
        {{ personLabel(p) }}
      </label>
      <p v-if="!matches.length">未找到匹配的接单人</p>
    </div>
    <template #footer><el-button type="primary" @click="form.recipients=picked; picking=false">确定（{{ picked.length }}/10）</el-button></template>
  </el-drawer>
</template>

<script setup>
import {computed,ref} from 'vue'

const props=defineProps({
  form:Object, context:Object, types:Object, priorities:Object, recipients:Array,
  personLabel:Function, photos:Array, busy:Boolean
})
defineEmits(['workshop','kind','submit','add','remove'])
const structured=computed(()=>props.form.workshopCode==='qu_making' && ['agv','electrical'].includes(props.form.kind))
const vehicle=computed(()=>props.context.vehicles?.find(v=>v.number===Number(props.form.vehicleNo)))
function setVehicle(event){
  const digits=event.target.value.replace(/\D/g,'').slice(0,2)
  event.target.value=digits
  props.form.vehicleNo=digits
}
const recent=computed(()=>(props.context.recentSites||[]).filter(item=>
  item.workshopCode===props.form.workshopCode && item.category===props.form.kind && item.equipment.length<=120))
function suggest(text,done){
  const q=text.trim().toLowerCase()
  done(recent.value.filter(item=>(item.equipment+' '+item.location).toLowerCase().includes(q))
    .slice(0,6).map(item=>({...item,value:item.equipment})))
}
function chooseSite(item){
  if(item.workshopCode!==props.form.workshopCode || item.category!==props.form.kind)return
  if(!props.form.location.trim())props.form.location=item.location
}
const picking=ref(false),picked=ref([]),query=ref('')
const selectedNames=computed(()=>props.recipients.filter(p=>props.form.recipients.includes(p.id))
  .map(p=>props.recipients.some(r=>r.id!==p.id && r.name===p.name)?props.personLabel(p):p.name).join('、'))
const matches=computed(()=>props.recipients.filter(p=>props.personLabel(p).includes(query.value.trim())))
function openPicker(){
  picked.value=[...props.form.recipients]
  query.value=''
  picking.value=true
}
</script>
<style src="./app-repair-report.css"></style>
