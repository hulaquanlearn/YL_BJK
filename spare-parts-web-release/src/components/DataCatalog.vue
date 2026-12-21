<template>
 <section class="data-catalog" aria-label="项目数据管理">
  <p v-if="busy&&!data" role="status">正在读取项目数据…</p>
  <el-alert v-if="error" :title="error" type="error" :closable="false"><el-button text :disabled="busy||committing||selectionDisabled" @click="load">重新读取</el-button></el-alert>
  <div v-if="data" class="data-catalog-layout">
   <aside class="data-navigation" aria-label="数据分类导航">
    <nav class="data-function-groups" aria-label="按功能查看数据">
     <button v-for="group in functionalGroups" :key="group.id" type="button" :class="{active:activeGroup?.id===group.id}" :aria-pressed="activeGroup?.id===group.id" :disabled="busy||committing||selectionDisabled" @click="selectGroup(group)">{{ group.title }}</button>
    </nav>
    <nav v-if="activeGroup" :key="activeGroup.id" class="data-categories" :aria-label="activeGroup.title+'数据分类'">
     <button v-for="item in activeGroup.items" :key="item.id" type="button" :class="{active:selected===item.id}" :aria-pressed="selected===item.id" :disabled="busy||committing||selectionDisabled" @click="select(item.id)">
      <span>{{ item.id==='fire_records' ? '按月管理' : item.title }}</span>
      <small v-if="item.id!=='fire_records'">
       <template v-if="!['database','inventory_records'].includes(item.id)">{{ item.id==='ai_logs' ? item.items?.[0]?.fileCount || 0 : item.count }} {{ item.id==='ai_logs' ? '条' : item.unit || '项' }} · </template>{{ fileSize(item.bytes) }}<template v-if="item.id==='database'"> · 受保护</template>
      </small>
     </button>
    </nav>
   </aside>
   <section v-if="selected==='database'" class="data-detail"><h3>业务数据库</h3><p>{{data.storageNote}}</p><p>整库包含库存、盘点、点检和账号的关联数据，清空会破坏业务关系与历史追溯。请在具体分类选择可清理的记录。</p><details><summary>查看数据表占用（估算）</summary><ul class="database-list"><li v-for="table in data.database.tables" :key="table.name"><span>{{table.name}}</span><span>约 {{table.rowCount}} 行 · {{fileSize(table.bytes)}}</span></li></ul></details></section>
   <section v-else-if="selected==='inventory_records' && stockItems.length && stockSessionToken" class="data-detail">
    <StockRecordManagement :key="stockItem.recordKind" :kind="stockItem.recordKind" :session-token="stockSessionToken" :disabled="selectionDisabled" @close="stockSessionToken=''" @changed="load" @submitting="committing=$event">
     <template #navigation>
      <nav class="stock-categories" aria-label="选择要清理的台账">
       <button v-for="item in stockItems" :key="item.recordKind" type="button" :class="{active:stockItem.recordKind===item.recordKind}" :aria-pressed="stockItem.recordKind===item.recordKind" :disabled="committing||selectionDisabled" @click="stockKind=item.recordKind">{{item.title}}</button>
      </nav>
     </template>
    </StockRecordManagement>
   </section>
   <section v-else-if="recordCategories.has(selected) && stockSessionToken" class="data-detail">
    <StockRecordManagement :key="selected" :kind="selected" :session-token="stockSessionToken" :disabled="selectionDisabled" @close="stockSessionToken=''" @changed="load" @submitting="committing=$event" />
   </section>
   <section v-else-if="selected==='fire_photos' && category" class="data-detail fire-photo-summary" aria-label="消防照片">
    <div><strong>照片随月份回收</strong><p>已提交照片与当月点检、异常一起回收。次月 8 日起，系统永久清除到期记录和照片，包括已回收的内容。待提交照片可由上传人撤回。</p></div>
    <el-button link type="primary" :disabled="busy||committing||selectionDisabled" @click="select('fire_records')">前往按月管理</el-button>
   </section>
   <section v-else-if="category && stockSessionToken" class="data-detail">
    <CatalogCleanup :key="category.id" :category="category" :session-token="stockSessionToken" :disabled="selectionDisabled"
     @changed="load" @submitting="committing=$event" />
   </section>
  </div>
 </section>
</template>
<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { office } from '../api/office'
import { fileSize } from '../utils/file-display.mjs'
import { groupDataCategories } from '../utils/data-category-groups.mjs'
import { getToken, isAdmin } from '../auth'
import StockRecordManagement from './StockRecordManagement.vue'
import CatalogCleanup from './CatalogCleanup.vue'

const props = defineProps({selectionDisabled:{type:Boolean,default:false}})
const emit = defineEmits(['category','refresh'])
const data = ref(null), busy = ref(false), committing = ref(false), error = ref(''), selected = ref('inventory_records')
const stockKind = ref('parts'), stockSessionToken = ref('')
const stockKinds = ['parts','stock_movements']
const recordCategories = new Set(['inventory_orders','model_reviews'])
let disposed = false, request = 0, knownToken = ''
const categories = computed(()=>{
 const categories=[...(data.value?.categories||[])]
 const fire=categories.find(category=>category.id==='fire_records')
 const equipment=fire?.items.find(item=>item.id==='fire_assets')
 if(equipment)categories.push({
  id:'fire_equipment',title:'消防器材',count:equipment.recordCount,bytes:equipment.bytes,unit:'项',
  items:fire.items.filter(item=>['fire_areas','fire_points','fire_cycle_points','fire_admin_events'].includes(item.id))
 })
 categories.push({id:'database',title:'业务数据库',bytes:data.value?.database?.bytes||0})
 return categories
})
const functionalGroups=computed(()=>groupDataCategories(categories.value))
const activeGroup=computed(()=>functionalGroups.value.find(group=>group.items.some(item=>item.id===selected.value)))
const category=computed(()=>categories.value.find(item=>item.id===selected.value))
const stockItems=computed(()=>category.value?.items?.filter(item=>stockKinds.includes(item.recordKind))||[])
const stockItem=computed(()=>stockItems.value.find(item=>item.recordKind===stockKind.value)||stockItems.value[0])

function select(id){
 if(busy.value||committing.value||props.selectionDisabled)return
 selected.value=id
 emit('category',id)
}
function selectGroup(group){
 if(!group.items.some(item=>item.id===selected.value))select(group.items[0].id)
}

async function load(){
 if(busy.value)return
 const token=getToken()
 if(!token||!isAdmin())return
 busy.value=true
 error.value=''
 const version=++request
 const current=()=>!disposed && request===version && token===getToken() && isAdmin()
 try{
  const result=await office.get('/data-management',{expectedSessionToken:token,validationRequest:true})
  if(!current())return
  data.value=result.data
  stockSessionToken.value=token
  if(!categories.value.some(item=>item.id===selected.value)){
   selected.value=categories.value[0].id
   emit('category',selected.value)
  }
  emit('refresh')
 }catch(cause){
  if(current())error.value=cause.response?.data?.msg||'数据读取失败'
 }finally{
  if(request===version)busy.value=false
 }
}
function sessionChanged(){
 const token=isAdmin()?getToken():''
 if(token===knownToken)return
 knownToken=token
 request++
 busy.value=false
 committing.value=false
 data.value=null
 stockSessionToken.value=''
 if(token)void load()
}
onBeforeRouteLeave(()=>!committing.value)
onMounted(()=>{
 window.addEventListener('auth-changed',sessionChanged)
 sessionChanged()
})
onBeforeUnmount(()=>{
 disposed=true
 window.removeEventListener('auth-changed',sessionChanged)
})
</script>
<style scoped>
.data-catalog { color:#243749; min-width:0; margin-bottom:10px; }
.data-catalog-layout {
 display:grid;
 grid-template-columns:208px minmax(0,1fr);
 align-items:start;
 gap:18px;
}
.data-navigation, .data-detail {
 background:#fff;
 border:1px solid #e0e5e9;
 border-radius:12px;
 min-width:0;
}
.data-navigation { padding:8px; }
.data-function-groups, .data-categories { display:grid; gap:3px; }
.data-categories { border-top:1px solid #e8ecef; margin-top:8px; padding-top:8px; }
.data-navigation button, .stock-categories button {
 border:0;
 background:transparent;
 color:#4b5e6e;
 text-align:left;
 border-radius:7px;
 font:inherit;
 font-size:13px;
 padding:8px 10px;
 min-height:36px;
 cursor:pointer;
}
.data-function-groups button { font-weight:600; }
.data-categories button { display:grid; gap:4px; }
.data-categories small { color:#566b7b; font-size:11px; font-variant-numeric:tabular-nums; }
.data-navigation button:hover:enabled { background:#f4f6f8; }
.data-navigation button.active { color:#85202c; background:#fbf0f1; font-weight:650; }
.data-navigation .data-categories button.active { box-shadow:inset 3px 0 #a71924; }
.data-navigation button:disabled, .stock-categories button:disabled { opacity:.65; cursor:default; }
.data-detail { padding:16px 18px; }
.stock-categories {
 display:inline-flex;
 flex-wrap:wrap;
 gap:3px;
 padding:3px;
 flex:none;
 border:1px solid #e6eaee;
 border-radius:9px;
 background:#f3f5f7;
}
.stock-categories button { min-height:32px; padding:5px 12px; text-align:center; }
.stock-categories button:hover:enabled { color:#243749; }
.stock-categories button.active {
 background:#fff;
 color:#243749;
 font-weight:650;
 box-shadow:0 1px 3px #24374924;
}
.data-catalog button:focus-visible { outline:2px solid #a71924; outline-offset:2px; }
.data-catalog > .el-alert { margin-bottom:12px; }
.data-detail h3 { font-size:17px; margin:0 0 9px; }
.data-detail :is(p,details) { font-size:13px; color:#566b7b; line-height:1.65; }
.data-detail summary { cursor:pointer; }
.database-list { list-style:none; padding:0; }
.database-list li { display:flex; flex-wrap:wrap; justify-content:space-between; gap:8px 16px; overflow-wrap:anywhere; }
.fire-photo-summary { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; font-size:14px; }

@media (max-width:1100px) {
 .data-catalog-layout { grid-template-columns:minmax(0,1fr); gap:12px; }
 .data-function-groups, .data-categories { display:flex; flex-wrap:wrap; }
 .data-categories button { display:flex; flex-wrap:wrap; align-items:center; gap:4px 8px; }
}
@media (max-width:600px) {
 .data-categories { flex-wrap:nowrap; overflow-x:auto; padding-bottom:4px; scrollbar-width:thin; }
 .data-categories button { flex:none; display:grid; text-align:left; }
 .data-categories button:focus-visible { outline-offset:-2px; }
 .data-detail { padding:12px; }
 .stock-categories button { padding-inline:7px; }
}
</style>
