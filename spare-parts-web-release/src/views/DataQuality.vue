<template>
  <div class="quality-page">
    <el-alert v-if="loadError" :title="loadError" type="error" show-icon :closable="false" class="scope-notice">
      <el-button size="small" @click="load">重试</el-button>
    </el-alert>
    <div v-if="inheritedScopeLabel" class="scope-notice"><span>沿用筛选范围：{{ inheritedScopeLabel }}</span><el-button link type="primary" @click="clearInheritedScope">清除附加范围</el-button></div>

    <section class="quality-metrics">
      <article><span>质量得分</span><strong>{{ summary.total ? `${summary.qualityRate}%` : '—' }}</strong><small>{{ summary.total ? '无异常库存记录占比' : '当前范围暂无库存记录' }}</small></article>
      <article class="is-good"><span>完整记录</span><strong>{{ summary.healthy }}</strong></article>
      <article class="is-alert"><span>受影响记录</span><strong>{{ summary.affected }}</strong><small>一条记录可能有多个问题</small></article>
      <article class="is-total"><span>检查总量</span><strong>{{ summary.total }}</strong></article>
    </section>

    <section class="panel issue-overview">
      <header><div><strong>问题分布</strong><span>占当前有效库存记录的比例</span></div><button type="button" :class="{active:!query.issueType}" @click="selectIssue('')">全部问题</button></header>
      <div class="issue-grid">
        <button v-for="item in summary.issueGroups" :key="item.key" type="button" :class="[`is-${item.severity}`,{active:query.issueType===item.key}]" @click="selectIssue(item.key)">
          <span>{{ qualityIssueLabel(item, query.workshopCode) }}</span><strong>{{ item.count }}</strong><small>{{ item.rate }}%</small>
        </button>
      </div>
    </section>

    <section class="panel quality-filter">
      <div class="filter-field"><label>搜索备件</label><el-input v-model="query.searchKeyword" clearable :placeholder="usesTextPartLocation(query.workshopCode) ? '编码、名称或存放位置' : '编码、名称、规格或库位'" @keyup.enter="search" @clear="search"><template #prefix><el-icon><Search /></el-icon></template></el-input></div>
      <div class="filter-field"><label>所属车间</label><el-select v-model="query.workshopCode" v-if="canSwitchStockWorkshop" clearable placeholder="全部车间" style="width:100%" @change="workshopChanged"><el-option v-for="item in workshops" :key="item.code" :label="item.name" :value="item.code" /></el-select><strong v-else>{{ workshops.find(item => item.code === query.workshopCode)?.name }}</strong></div>
      <div class="filter-actions"><el-button v-if="query.workshopCode || query.searchKeyword || query.warehouseAreaName || query.partType || query.stockStatus || query.lowStock || query.issueType" text @click="reset">重置</el-button><el-button :loading="loading" @click="search">查询</el-button></div>
    </section>

    <section class="panel table-panel">
      <div class="table-toolbar"><div><strong>{{ activeIssueLabel }}</strong><span class="result-count">共 {{ total }} 条</span></div></div>
      <div class="phone-records" v-loading="loading" aria-label="数据检查问题列表">
        <article v-for="row in list" :key="row._id" class="phone-record"><header><strong>{{ row.materialDesc }}</strong><el-button v-write="canEditWorkshop(row.workshopCode)" v-if="canRepair(row) && $showControl(true)" type="primary" plain @click="openFix(row)">修复</el-button><router-link v-else :to="inventoryLink(row)">库存详情</router-link></header><p>{{ [row.materialCode, row.spec].filter(Boolean).join(' · ') }}</p><div class="issue-tags"><el-tag v-for="issue in row.issueDetails" :key="issue.key" :type="issue.severity==='critical'?'danger':issue.severity==='high'?'warning':'info'">{{ qualityIssueLabel(issue, row.workshopCode) }}</el-tag></div><dl><div><dt>当前库存</dt><dd>{{ row.totalStock }} {{ row.unit || '未标单位' }}</dd></div><div><dt>订购点 / 最高</dt><dd>{{ row.reorderPoint ?? '-' }} / {{ row.maxStock ?? '-' }}</dd></div></dl><p><template v-if="qualityLocation(row)">{{ qualityLocation(row) }} · </template>最近盘点 {{ row.lastInventoryDate || '从未盘点' }}</p></article><el-empty v-if="!loading&&!loadError&&!list.length" description="当前筛选下没有数据质量问题"/>
      </div>
      <el-table class="phone-replaced-table web-data-table" :data="list" v-loading="loading" row-key="_id" empty-text="当前筛选下没有数据质量问题">
        <el-table-column label="物料" min-width="224"><template #default="{row}"><div class="material-cell"><strong>{{ row.materialDesc }}</strong><span>{{ [row.materialCode, row.spec].filter(Boolean).join(' · ') }}</span></div></template></el-table-column>
        <el-table-column label="问题" min-width="212"><template #default="{row}"><div class="issue-tags"><el-tag v-for="issue in row.issueDetails" :key="issue.key" :type="issue.severity==='critical'?'danger':issue.severity==='high'?'warning':'info'" effect="light" round>{{ qualityIssueLabel(issue, row.workshopCode) }}</el-tag></div></template></el-table-column>
        <el-table-column label="库存 / 配置" width="156" align="right"><template #default="{row}"><div class="config-copy"><strong>{{ row.totalStock }} {{ row.unit || '未标单位' }}</strong><span>订购点 {{ row.reorderPoint ?? '-' }} · 最高 {{ row.maxStock ?? '-' }}</span></div></template></el-table-column>
        <el-table-column :label="usesTextPartLocation(query.workshopCode) ? '存放位置' : '库位'" min-width="140"><template #default="{row}">{{ qualityLocation(row) || '—' }}</template></el-table-column>
        <el-table-column label="最近盘点" width="116" class-name="table-date"><template #default="{row}">{{ row.lastInventoryDate || '从未盘点' }}</template></el-table-column>
        <el-table-column label="操作" align="right" width="78"><template #default="{row}"><el-button v-write="canEditWorkshop(row.workshopCode)" v-if="canRepair(row) && $showControl(true)" link type="primary" @click="openFix(row)">修复</el-button><router-link v-else class="quality-note" :to="inventoryLink(row)">库存详情</router-link></template></el-table-column>
      </el-table>
      <div class="pagination-bar"><el-pagination v-model:current-page="query.page" v-model:page-size="query.pageSize" :total="total" :page-sizes="[20,50,100]" layout="sizes, prev, pager, next" @current-change="load" @size-change="search" /></div>
    </section>

    <el-dialog v-model="fixVisible" title="修复备件配置" :width="fixFields.includes('location') ? 'min(720px,94vw)' : 'min(480px,94vw)'" :close-on-click-modal="!saving" :close-on-press-escape="!saving" :show-close="!saving" destroy-on-close>
      <template v-if="fixPart">
        <div class="fix-head"><strong>{{ fixPart.materialDesc }}</strong><span>{{ fixPart.materialCode }}</span></div>
        <el-form label-position="top" :disabled="saving" @submit.prevent="saveFix">
          <div class="form-grid">
            <el-form-item v-if="fixFields.includes('unit')" label="单位"><el-input v-model="fixForm.unit" placeholder="例如：个、套、米" /></el-form-item>
            <el-form-item v-if="fixFields.includes('price')" label="不含税单价（元）"><el-input-number v-model="fixForm.price" :min="0" :precision="4" controls-position="right" style="width:100%" /></el-form-item>
            <el-form-item v-if="fixFields.includes('reorderPoint')" label="订购点"><el-input-number v-model="fixForm.reorderPoint" :min="0" controls-position="right" style="width:100%" /></el-form-item>
            <el-form-item v-if="fixFields.includes('maxStock')" label="最高储备"><el-input-number v-model="fixForm.maxStock" :min="0" controls-position="right" style="width:100%" /></el-form-item>
            <el-form-item v-if="fixFields.includes('locationCode') && !fixFields.includes('location')" label="六位库位码"><el-input v-model="fixForm.locationCode" maxlength="6" /></el-form-item>
          </div>
          <template v-if="fixFields.includes('location')">
          <el-divider content-position="left">{{ usesTextPartLocation(fixPart.workshopCode) ? '存放位置' : '库位配置' }}</el-divider>
          <el-segmented v-if="!usesTextPartLocation(fixPart.workshopCode)" v-model="fixForm.locationType" :options="[{label:'标准货架',value:'shelf'},{label:'文字位置',value:'free_text'}]" block />
          <div v-if="!usesTextPartLocation(fixPart.workshopCode) && fixForm.locationType==='shelf'" class="form-grid location-grid">
            <el-form-item label="货架号"><el-input-number v-model="fixForm.shelf" :min="1" :max="99" style="width:100%" /></el-form-item>
            <el-form-item label="方位"><el-select v-model="fixForm.position" style="width:100%"><el-option label="东侧" :value="1" /><el-option label="西侧" :value="2" /></el-select></el-form-item>
            <el-form-item label="层数"><el-input-number v-model="fixForm.layer" :min="1" :max="4" style="width:100%" /></el-form-item>
            <el-form-item label="货位"><el-input-number v-model="fixForm.location" :min="1" :max="99" style="width:100%" /></el-form-item>
            <el-form-item label="六位库位码" class="span-two"><el-input v-model="fixForm.locationCode" maxlength="6" placeholder="例如：011101" /></el-form-item>
          </div>
          <el-form-item v-else label="位置说明" style="margin-top:16px"><el-input v-model="fixForm.locationNote" type="textarea" :rows="3" placeholder="例如：库房北墙厂家备件区" /></el-form-item>
          </template>
        </el-form>
      </template>
      <template #footer><el-button :disabled="saving" @click="fixVisible=false">取消</el-button><el-button v-write type="primary" :loading="saving" :disabled="!fixFields.length" @click="saveFix">保存</el-button></template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { useRoute } from 'vue-router'
import { getDataQuality, updatePartConfig } from '../api'
import { canEditWorkshop, getToken, getUser } from '../auth'
import { textPartLocation, usesTextPartLocation } from '../utils/inventory-presentation.mjs'
import { canReadAllStockWorkshops, defaultInventoryWorkshop, inventoryRouteQuery, inventoryScope, stockReadScope } from '../utils/inventory-scope.mjs'

const route=useRoute()
const loadError=ref('')
let loadToken=0
const loading=ref(false), saving=ref(false), list=ref([]), total=ref(0), fixVisible=ref(false), fixPart=ref(null)
const summary=ref({qualityRate:100,healthy:0,affected:0,total:0,issueGroups:[]})
const workshops=[{code:'raw_grain',name:'原粮车间'},{code:'qu_making',name:'制曲车间'},{code:'brewing',name:'酿酒车间'}]
const stockUser=getUser()
const canSwitchStockWorkshop=canReadAllStockWorkshops(stockUser)
const accountWorkshop=defaultInventoryWorkshop(stockUser)
function qualityScope(routeQuery) {
  const scope=stockReadScope(stockUser,inventoryScope(routeQuery))
  if (!routeQuery.scope && !('workshopCode' in routeQuery) && usesTextPartLocation(accountWorkshop)) scope.workshopCode=accountWorkshop
  if (usesTextPartLocation(scope.workshopCode)) scope.warehouseAreaName=''
  return scope
}
const query=reactive({page:1,pageSize:20,...qualityScope(route.query),issueType:typeof route.query.issue==='string'?route.query.issue:''})
const fixForm=reactive({unit:'',price:null,reorderPoint:null,maxStock:null,locationType:'shelf',locationNote:'',locationCode:'',shelf:null,position:null,layer:null,location:null})
const issueFields = { missing_unit:'unit', missing_price:'price', missing_reorder_point:'reorderPoint', missing_max_stock:'maxStock', missing_location:'location', invalid_location_code:'locationCode' }
const fieldsFor = row => [...new Set((row?.issueDetails || []).filter(issue => !query.issueType || issue.key === query.issueType).map(issue => issueFields[issue.key]).filter(Boolean))]
const fixFields = computed(() => fieldsFor(fixPart.value))
const canRepair = row => canEditWorkshop(row.workshopCode) && fieldsFor(row).length > 0
const inventoryLink = row => ({ path:'/inventory', query:inventoryRouteQuery({workshopCode:row.workshopCode}, {inventoryId:String(row._id),searchKeyword:row.materialCode}) })
const activeIssueLabel=computed(()=>qualityIssueLabel(summary.value.issueGroups.find(item=>item.key===query.issueType),query.workshopCode)||'全部数据问题')
function qualityIssueLabel(issue, workshopCode) {
  return usesTextPartLocation(workshopCode) && issue?.key === 'missing_location' ? '存放位置待登记' : issue?.label
}
function qualityLocation(row) {
  if (usesTextPartLocation(row.workshopCode)) return textPartLocation(row)
  return row.locationCode || [row.shelf && `${row.shelf}号架`, row.layer && `${row.layer}层`].filter(Boolean).join(' · ') || '库位未设置'
}
const inheritedScopeLabel=computed(()=>[
  query.warehouseAreaName && `货区：${query.warehouseAreaName}`,
  query.partType && `类型：${query.partType}`,
  query.stockStatus && `状态：${{zero:'零库存',low:'低库存',normal:'库存正常',unconfigured:'订购点未配置（正库存）'}[query.stockStatus]||query.stockStatus}`,
  ['1','true'].includes(query.lowStock) && '需补充（已配置订购点，含零库存）'
].filter(Boolean).join(' · '))

async function load(){const token=++loadToken;loading.value=true;loadError.value='';try{const result=await getDataQuality({...query});if(token!==loadToken)return;list.value=result.data||[];total.value=Number(result.total)||0;summary.value=result.summary||summary.value;if(query.page>1&&!list.value.length&&total.value>0){query.page=Math.max(1,Math.ceil(total.value/query.pageSize));return load()}}catch(error){if(token===loadToken){list.value=[];total.value=0;summary.value={qualityRate:0,healthy:0,affected:0,total:0,issueGroups:[]};loadError.value=error?.message||'数据检查失败，请重试'}}finally{if(token===loadToken)loading.value=false}}
function search(){query.page=1;load()}
function reset(){Object.assign(query,{page:1,...qualityScope({}),issueType:''});load()}
function workshopChanged(){query.warehouseAreaName='';search()}
function clearInheritedScope(){Object.assign(query,{warehouseAreaName:'',partType:'',stockStatus:'',lowStock:''});search()}
function selectIssue(key){query.issueType=key;search()}
function openFix(row){if(!canRepair(row))return;fixPart.value=row;Object.assign(fixForm,{unit:row.unit||'',price:row.price==null?null:Number(row.price),reorderPoint:row.reorderPoint==null?null:Number(row.reorderPoint),maxStock:row.maxStock==null?null:Number(row.maxStock),locationType:usesTextPartLocation(row.workshopCode)?'free_text':row.locationType||'shelf',locationNote:row.locationNote||'',locationCode:row.locationCode||'',shelf:row.shelf==null?null:Number(row.shelf),position:row.position==null?null:Number(row.position),layer:row.layer==null?null:Number(row.layer),location:row.location==null?null:Number(row.location)});fixVisible.value=true}
async function saveFix(){
 const part=fixPart.value
 if (!part || saving.value || !canRepair(part)) return
 const fields = fixFields.value.filter(field => field !== 'location')
 const payload = Object.fromEntries(fields.map(field => [field, fixForm[field]]))
 if (fields.some(field => !['locationCode'].includes(field) && (payload[field] == null || payload[field] === ''))) {
   return ElMessage.warning('请填写要修复的字段')
 }
 if (fixFields.value.includes('location')) {
   const { locationType, locationNote, locationCode, shelf, position, layer, location } = fixForm
   if (locationType === 'free_text' && !locationNote.trim()) return ElMessage.warning('请填写存放位置')
   if (locationType === 'shelf' && [shelf, position, layer, location].some(value => value == null)) return ElMessage.warning('请填写完整库位')
   Object.assign(payload, locationType === 'free_text'
     ? { locationType, locationNote, locationCode: '', shelf:null, position:null, layer:null, location:null }
     : { locationType, locationNote:null, locationCode, shelf, position, layer, location })
 }
 if (payload.locationCode && !/^\d{6}$/.test(payload.locationCode)) return ElMessage.warning('库位码需为六位数字')
 const token=getToken()
 saving.value=true
 try{
   await updatePartConfig(part._id,{partial:true,...payload})
   if(getToken()!==token)return
   ElMessage.success('配置已保存');fixVisible.value=false;await load()
 }catch{/* API 错误由统一提示显示，保留表单。 */}
 finally{saving.value=false}
}
onMounted(load)
watch(()=>route.query,()=>{Object.assign(query,{page:1,...qualityScope(route.query),issueType:typeof route.query.issue==='string'?route.query.issue:''});load()})
</script>

<style scoped>
.quality-metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:13px;margin-bottom:16px}.quality-metrics article{padding:18px 20px;border:1px solid #e3e7ed;border-left:4px solid #315d62;border-radius:16px;background:#fff;box-shadow:0 8px 22px #1720330a}.quality-metrics .is-good{border-left-color:#169873}.quality-metrics .is-alert{border-left-color:#d28b19}.quality-metrics .is-total{border-left-color:#7c65b7}.quality-metrics span,.quality-metrics strong,.quality-metrics small{display:block}.quality-metrics span{color:#657084;font-size:12px;font-weight:800}.quality-metrics strong{margin-top:7px;font-size:27px}.quality-metrics small{margin-top:5px;color:#8c96a7;font-size:12px}.issue-overview{margin-bottom:16px;padding:18px}.issue-overview header{display:flex;align-items:center;justify-content:space-between;gap:16px}.issue-overview header strong,.issue-overview header span{display:block}.issue-overview header span{margin-top:4px;color:#7b8595;font-size:12px}.issue-overview header button{padding:7px 12px;border:1px solid #dfe3e9;border-radius:9px;background:#fff;cursor:pointer}.issue-overview header button.active{color:#fff;border-color:#263b59;background:#263b59}.issue-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:9px;margin-top:15px}.issue-grid button{display:grid;grid-template-columns:1fr auto;gap:3px 10px;padding:12px;border:1px solid #e4e7ec;border-radius:11px;color:#424c5d;background:#fafbfc;cursor:pointer;text-align:left}.issue-grid button strong{font-size:18px}.issue-grid button small{grid-column:1/-1;color:#8b94a3}.issue-grid button.active{border-color:#c91f2c;box-shadow:0 0 0 2px #c91f2c14}.issue-grid .is-critical strong,.issue-grid .is-high strong{color:#bd1f2b}.issue-grid .is-medium strong{color:#b26b0c}.quality-filter{display:grid;grid-template-columns:minmax(280px,1.3fr) minmax(200px,.7fr) auto;gap:12px;align-items:end;margin-bottom:16px;padding:18px}.quality-note{color:#7b8595;font-size:12px}.issue-tags{display:flex;gap:5px;flex-wrap:wrap}.config-copy strong,.config-copy span{display:block}.config-copy span{margin-top:4px;color:#7c8798;font-size:12px}.fix-head{padding:14px 16px;margin-bottom:18px;border-radius:12px;background:#f6f8fa}.fix-head strong,.fix-head span{display:block}.fix-head span{margin-top:4px;color:#718096;font-size:12px}.form-grid{display:grid;grid-template-columns:1fr 1fr;gap:0 14px}.location-grid{margin-top:16px}.span-two{grid-column:1/-1}@media(max-width:1050px){.quality-metrics,.issue-grid{grid-template-columns:repeat(2,1fr)}}@media(max-width:680px){.quality-metrics,.issue-grid,.quality-filter,.form-grid{grid-template-columns:1fr}.quality-note{max-width:180px;text-align:right}}
.quality-filter{grid-template-columns:minmax(260px,1.2fr) minmax(150px,.5fr) minmax(190px,.65fr) auto}
.scope-notice{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:16px;padding:10px 14px;border:1px solid #dce5ef;border-radius:10px;background:#f7fafc;color:#546378;font-size:13px}@media(max-width:1000px){.quality-filter{grid-template-columns:1fr 1fr}}@media(max-width:680px){.quality-filter{grid-template-columns:1fr}}
</style>

<style scoped>
.quality-filter{grid-template-columns:minmax(260px,1.2fr) minmax(190px,.65fr) auto}@media(max-width:1000px){.quality-filter{grid-template-columns:1fr 1fr}.quality-filter>.filter-field:first-child{grid-column:1/-1}}@media(max-width:680px){.quality-filter{grid-template-columns:1fr}.quality-filter>.filter-field:first-child{grid-column:auto}}
</style>
