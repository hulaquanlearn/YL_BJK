<template>
 <section class="stock-record-manager" :aria-label="kindTitle">
   <h3 v-if="isBusinessRecord" class="stock-record-heading">{{ kindTitle }}</h3>
   <div class="stock-record-controls">
   <slot name="navigation" />
   <form class="stock-record-filters" @submit.prevent="search">
    <label>
     <select v-model="workshopCode" aria-label="车间" :disabled="deleting" @change="search">
      <option value="">全部车间</option>
      <option v-for="workshop in workshops" :key="workshop.code" :value="workshop.code">{{ workshop.name }}</option>
     </select>
    </label>
    <label class="stock-record-keyword">
     <input v-model="keyword" type="search" maxlength="160" aria-label="关键词" :placeholder="searchPlaceholder" :disabled="deleting" />
    </label>
    <el-button native-type="submit" type="primary" :loading="listLoading" :disabled="disabled">查询</el-button>
   </form>
   </div>
   <p v-if="notice" class="stock-record-success" role="status">{{ notice }}</p>
   <el-alert v-if="listError" :title="listError" type="error" :closable="false" />
   <div v-if="!listLoading && (rows.length || selectedIds.size)" class="stock-record-toolbar stock-record-list-toolbar">
    <span role="status">共 <strong>{{ quantity(total) }}</strong> 条<template v-if="selectedIds.size"> · 已选 <strong>{{ quantity(selectedIds.size) }}</strong> 条</template><small v-if="selectedIds.size>=batchLimit && selectedIds.size<total"> · 已达每批上限</small></span>
    <div class="stock-record-list-actions">
     <el-button v-if="isMovement && total>rows.length && selectedIds.size!==total" text :loading="selectingAll" :disabled="listLocked" @click="selectAllFiltered">{{ selectingAll ? '正在全选…' : `全选 ${quantity(total)} 条筛选结果` }}</el-button>
     <template v-if="selectedIds.size">
     <el-button text :disabled="disabled || inReview" @click="clearSelection">取消选择</el-button>
     <el-button type="danger" :disabled="listLocked" @click="reviewBatch">{{ actionLabel }}所选（{{ quantity(selectedIds.size) }}）</el-button>
     </template>
    </div>
   </div>
   <p v-if="listLoading" class="stock-record-empty" role="status">正在读取记录…</p>
   <template v-else-if="rows.length">
    <div class="stock-record-table-wrap" role="region" aria-label="库存业务记录" tabindex="0">
     <table class="web-plain-table stock-record-list" :class="{'stock-movement-list':isMovement}">
      <thead><tr>
       <th scope="col" class="stock-record-select"><input type="checkbox" :aria-label="pageCheckboxLabel" :checked="allPageSelected" :indeterminate.prop="somePageSelected" :disabled="!pageEligibleIds.length || listLocked || selectedIds.size>=batchLimit && !selectedOnPage" @change="togglePage" /></th>
       <th scope="col">{{ isBusinessRecord ? (kind==='inventory_orders' ? '盘点单' : '模型') : '备件' }}</th><th scope="col" class="stock-record-location">{{ isBusinessRecord ? '车间' : '车间 / 库位' }}</th><th scope="col" class="stock-record-change">{{ isBusinessRecord ? '记录信息' : isMovement ? '出入库明细' : '库存' }}</th><th scope="col" class="stock-record-state">状态</th><th scope="col" class="stock-record-actions">操作</th>
      </tr></thead>
      <tbody><tr v-for="row in rows" :key="row.id" :class="{'is-selected':selectedIds.has(String(row.id))}">
       <td class="stock-record-select"><input type="checkbox" :aria-label="`选择${row.materialDesc || '备件'}记录 ${row.id}`" :checked="selectedIds.has(String(row.id))" :disabled="listLocked || !selectedIds.has(String(row.id)) && (!isEligible(row) || selectedIds.size>=batchLimit)" @change="toggleRow(row,$event.target.checked)" /></td>
       <td><strong class="stock-record-name">{{ row.materialDesc || '未命名备件' }}</strong><small class="stock-record-identifiers"><template v-if="!isBusinessRecord">{{ row.materialCode || '无物料编码' }} · </template>记录 {{ row.id }}</small></td>
       <td>{{ row.workshopName || '—' }}<small v-if="recordLocation(row)">{{ recordLocation(row) }}</small></td>
       <td v-if="isBusinessRecord">
        {{ kind==='inventory_orders' ? row.recordDate : formatTime(row.recordDate) }}<template v-if="row.actorName"> · {{ row.actorName }}</template>
        <small v-if="row.itemCount!=null">{{ row.itemCount }} 条明细</small>
        <small v-if="row.note" class="stock-record-review-note" :title="row.note">{{ row.note }}</small>
       </td>
       <td v-else-if="isMovement">
        <div class="stock-record-movement"><span class="stock-record-tag" :data-movement="row.movementType">{{ movementLabel(row.movementType) }}</span><strong>{{ quantity(row.quantity) }} {{ row.unit }}</strong></div>
        <small class="stock-record-identifiers">{{ formatTime(row.createdAt) }}<template v-if="row.operatorName"> · {{ row.operatorName }}</template></small>
        <small v-if="row.movementReason">{{ row.movementReason }}</small>
       </td>
       <td v-else-if="isMaster && row.activeInventoryCount!==1 && row.stock==null">{{ row.activeInventoryCount || 0 }} 个库位<small v-if="row.nonzeroInventoryCount">{{ row.nonzeroInventoryCount }} 个有库存</small></td>
       <td v-else>{{ quantity(row.stock) }} <template v-if="row.stock!=null">{{ row.unit }}</template></td>
       <td><span class="stock-record-status" :data-status="row.status">{{ statusLabel(row.status) }}</span><small v-if="row.reason">{{ row.reason }}</small></td>
       <td><el-button v-if="isEligible(row)" link type="danger" :disabled="listLocked" :aria-label="`${actionLabel}${row.materialDesc || ''}记录 ${row.id}`" @click="reviewRecord(row)">{{ actionLabel }}</el-button><span v-else class="stock-record-protected">不可删除</span></td>
      </tr></tbody>
     </table>
    </div>
    <el-pagination v-if="total>pageSize" :current-page="page" :page-size="pageSize" :total="total" :pager-count="5"
     :disabled="listLocked" layout="prev,pager,next" @current-change="load" />
   </template>
   <p v-else-if="!listError" class="stock-record-empty">{{ isBusinessRecord && !applied.keyword && !applied.workshopCode ? `暂无${kindTitle}` : '没有符合条件的记录' }}</p>
 </section>
 <el-dialog v-if="inReview" :model-value="true" :title="`${actionLabel}${kindTitle}记录`" class="stock-record-review-dialog" width="min(980px, 94vw)" align-center append-to-body
  :before-close="requestClose" :show-close="!deleting" :close-on-click-modal="false" :close-on-press-escape="!deleting">
  <section class="stock-record-review" aria-label="删除影响">
   <header>
    <div v-if="selected"><h3 ref="reviewHeading" tabindex="-1">{{ selected.materialDesc || '未命名备件' }}</h3><p>{{ [selected.materialCode,selected.workshopName,recordLocation(selected),`记录 ${selected.id}`].filter(Boolean).join(' · ') }}</p></div>
    <h3 v-else ref="reviewHeading" tabindex="-1">核对 {{ reviewedIds.length }} 条记录</h3>
   </header>
   <dl v-if="isMovement && selected" class="stock-record-facts">
    <div><dt>原流水</dt><dd>{{ movementLabel(selected.movementType) }} {{ quantity(selected.quantity) }} {{ selected.unit }}</dd></div>
    <div><dt>原流水库存</dt><dd>{{ quantity(selected.beforeQuantity) }} → {{ quantity(selected.afterQuantity) }}</dd></div>
    <div><dt>发生时间</dt><dd>{{ formatTime(selected.createdAt) }}</dd></div>
    <div v-if="selected.movementReason"><dt>原流水原因</dt><dd>{{ selected.movementReason }}</dd></div>
   </dl>
   <p v-if="previewLoading" role="status">正在核对删除影响…</p>
   <el-alert v-if="reviewError" :title="reviewError" type="error" :closable="false" />
   <template v-if="preview">
    <dl v-if="selected || preview.affectedCount!=null" class="stock-record-facts">
     <div v-if="preview.affectedCount!=null"><dt>涉及记录</dt><dd>{{ quantity(preview.affectedCount) }} 条</dd></div>
    </dl>
    <template v-if="reviewedIds.length">
     <h4>记录核对结果</h4>
     <ul class="stock-record-review-items">
      <li v-for="item in visibleReviewItems" :key="item.id">
       <div><strong>{{ item.materialDesc || '备件记录' }}</strong><small>{{ [item.materialCode,item.workshopName,'记录 '+item.id].filter(Boolean).join(' · ') }}</small></div>
       <span :class="{'stock-record-protected': !item.canDelete}">{{ item.canDelete ? `可${actionLabel}` : item.reason || `不能${actionLabel}` }}</span>
      </li>
     </ul>
     <el-pagination v-if="reviewedItems.length>pageSize" v-model:current-page="reviewPage" :page-size="pageSize" :total="reviewedItems.length" :disabled="deleting" layout="prev,pager,next" />
    </template>
     <template v-if="isMaster && reviewedEffects.length">
      <h4>涉及记录与库位</h4>
      <div class="stock-record-table-wrap" role="region" aria-label="各库位变化" tabindex="0">
       <table class="web-plain-table stock-effect-table">
        <thead><tr><th scope="col">备件 / 库位</th><th scope="col">当前库存</th><th scope="col">删除影响</th></tr></thead>
        <tbody><tr v-for="effect in reviewedEffects" :key="effect.key">
         <td><strong>{{ effect.materialDesc || effect.materialCode || '库存记录' }}</strong><small>{{ [effect.materialCode,effect.workshopName,recordLocation(effect),effect.reference].filter(Boolean).join(' · ') }}</small></td>
         <td v-if="effect.kind==='parts'">备件主档</td>
         <td v-else>{{ quantity(effect.inventoryBefore) }} <template v-if="effect.inventoryBefore!=null">{{ effect.unit }}</template></td>
         <td>{{ effect.kind==='parts' ? '回收备件' : '回收关联库存' }}</td>
        </tr></tbody>
       </table>
      </div>
    </template>
    <el-alert v-if="!reviewCanDelete" :title="preview.reason || (reviewedIds.length ? '包含不能删除的记录，整批尚未提交' : '当前记录不能删除')" type="warning" :closable="false" />
    <form v-else id="stock-record-delete-form" class="stock-record-delete" @submit.prevent="deleteRecord">
     <p v-if="preview.reason">{{ preview.reason }}</p>
     <p v-if="isMovement">所选流水将移入回收记录，备件、库位和现存数量保持原样。</p>
     <p v-else-if="kind==='inventory_orders'">盘点单、明细和照片一起移入回收，已经入账的库存调整继续有效。</p>
     <p v-else-if="kind==='model_reviews'">所选记录退出核对历史，当前核对结论与模型绑定继续有效。</p>
     <p v-else-if="isMaster">所选备件及上表全部关联库存将一并移出在用台账。原数量、历史出入库流水和盘点记录保留供追溯。</p>
     <label>{{ actionLabel }}原因
      <textarea v-model="reason" minlength="2" maxlength="300" rows="3" required :disabled="deleting" placeholder="填写 2–300 个字符" />
     </label>
    </form>
   </template>
   <el-button v-else-if="reviewError && !previewLoading" :disabled="disabled" @click="retryReview">重新核对</el-button>
  </section>
  <template #footer>
   <div class="stock-record-toolbar">
    <el-button text :disabled="deleting" @click="clearReview">取消</el-button>
    <el-button v-if="blockedIds.length" type="primary" :disabled="disabled || deleting" @click="removeBlocked">移除受阻记录并重新核对</el-button>
    <el-button v-else-if="reviewCanDelete" type="danger" native-type="submit" form="stock-record-delete-form" :disabled="!validReason || disabled" :loading="deleting">{{ reviewedIds.length ? `确认${actionLabel} ${reviewedIds.length} 条记录` : `确认${actionLabel}此条记录` }}</el-button>
   </div>
  </template>
 </el-dialog>
</template>

<script setup>
import {computed,nextTick,onBeforeUnmount,onMounted,ref,watch} from 'vue'
import {onBeforeRouteLeave} from 'vue-router'
import {office} from '../api/office'
import {getToken,isAdmin} from '../auth'

const props=defineProps({kind:{type:String,required:true},sessionToken:{type:String,required:true},disabled:Boolean})
const emit=defineEmits(['close','changed','submitting'])
const titles={parts:'备件台账',stock_movements:'出入库流水',inventory_orders:'盘点单与明细',model_reviews:'模型核对记录'}
const kindTitle=computed(()=>titles[props.kind] || '')
const isMaster=computed(()=>props.kind==='parts')
const isMovement=computed(()=>props.kind==='stock_movements')
const isBusinessRecord=computed(()=>['inventory_orders','model_reviews'].includes(props.kind))
const actionLabel=computed(()=>isMovement.value?'清理':isBusinessRecord.value?'回收':'删除')
const searchPlaceholder=computed(()=>({inventory_orders:'盘点单号、盘点人或记录编号',model_reviews:'模型名称、核对人或记录编号'})[props.kind] || '物料编码、名称或记录编号')
const workshops=[{code:'raw_grain',name:'原粮车间'},{code:'qu_making',name:'制曲车间'},{code:'brewing',name:'酿酒车间'}]
const pageSize=20
const batchLimit=computed(()=>isMovement.value ? 10000 : 200)
const rows=ref([]),total=ref(0),page=ref(1),workshopCode=ref(''),keyword=ref('')
const applied=ref({workshopCode:'',keyword:''})
const dirtyFilters=computed(()=>workshopCode.value!==applied.value.workshopCode || keyword.value.trim()!==applied.value.keyword)
const listLoading=ref(false),selectingAll=ref(false),listError=ref(''),notice=ref('')
const selected=ref(null),preview=ref(null),previewLoading=ref(false),reviewError=ref(''),reviewHeading=ref(null)
const selections=ref(new Map()),reviewedIds=ref([]),reviewPage=ref(1)
const selectedIds=computed(()=>new Set(selections.value.keys()))
const reason=ref(''),deleting=ref(false)
const inReview=computed(()=>Boolean(selected.value || reviewedIds.value.length))
const isEligible=row=>row.canDelete===true && row.id!=null
const pageEligibleIds=computed(()=>rows.value.filter(isEligible).map(row=>String(row.id)))
const selectedOnPage=computed(()=>pageEligibleIds.value.filter(id=>selectedIds.value.has(id)).length)
const allPageSelected=computed(()=>selectedOnPage.value>0 && selectedOnPage.value===pageEligibleIds.value.length)
const somePageSelected=computed(()=>selectedOnPage.value>0 && !allPageSelected.value)
const clearPageOnToggle=computed(()=>allPageSelected.value || selectedIds.value.size>=batchLimit.value && selectedOnPage.value>0)
const pageCheckboxLabel=computed(()=>clearPageOnToggle.value ? '取消本页选择' : '选择本页可删除记录')
const listLocked=computed(()=>props.disabled || dirtyFilters.value || listLoading.value || selectingAll.value || inReview.value || deleting.value)
const blockedIds=computed(()=>reviewedIds.value.length && preview.value ? preview.value.items.filter(item=>item.canDelete!==true).map(item=>String(item.id)) : [])
const reviewCanDelete=computed(()=>preview.value?.canDelete===true && !blockedIds.value.length)
const reviewedItems=computed(()=>(preview.value?.items || []).map(item=>({...selections.value.get(String(item.id)),...item})))
const visibleReviewItems=computed(()=>reviewedItems.value.slice((reviewPage.value-1)*pageSize,reviewPage.value*pageSize))
const reviewedEffects=computed(()=>{
 const inventoryItems=new Map(reviewedItems.value.filter(item=>item.inventoryId!=null).map(item=>[String(item.inventoryId),item]))
 return (preview.value?.effects || []).map(effect=>{
  const id=effect.inventoryId ?? effect.id
  const record={...inventoryItems.get(String(id)),...effect}
  const isPart=effect.kind==='parts'
  return {...record,key:`${isPart?'part':'inventory'}-${id}`,reference:`${isPart?'备件编号':'库存编号'} ${id}`,workshopName:record.workshopName || workshops.find(workshop=>workshop.code===record.workshopCode)?.name}
 })
})
const validReason=computed(()=>reason.value.trim().length>=2 && reason.value.trim().length<=300)

const decimalParts=value=>String(value ?? '').match(/^(-?)([0-9]+)(?:\.([0-9]+))?$/)
function quantity(value){
 const parts=decimalParts(value)
 if(!parts)return '—'
 const [,sign,integer,decimal='']=parts
 const fraction=decimal.replace(/0+$/,'')
 return sign+integer.replace(/\B(?=(\d{3})+(?!\d))/g,',')+(fraction ? '.'+fraction : '')
}
const formatTime=value=>value ? new Date(value).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}) : '—'
const movementLabel=type=>({in:'入库',out:'出库',inventory_adjustment:'库存调整',adjust:'库存调整',initial:'初始建账',reversal:'冲回'})[type] || '其他流水'
const statusLabel=status=>({active:'有效',voided:'已作废',reversal:'冲回记录',approved:'通过',needs_fix:'需修正',pending:'待核对'})[status] || status || '—'
const recordLocation=row=>[row.warehouseArea,row.locationNote || row.locationCode].filter(value=>String(value ?? '').trim()!=='').join(' / ')
const basePath=()=>`/data-management/stock-records/${props.kind}`
const recordPath=id=>`${basePath()}/${encodeURIComponent(id)}`
function sameIds(left,right){
 const ids=new Set(left)
 return left.length===right.length && new Set(right).size===right.length && right.every(id=>ids.has(id))
}
const errorText=(error,fallback)=>error.response?.data?.msg || fallback
const config=()=>({expectedSessionToken:props.sessionToken,validationRequest:true})
const reviewOptions=()=>isMovement.value?{movementAction:'archive'}:isMaster.value?{includeAssociatedStock:true}:{}

let listRequest,previewRequest,selectionRequest,disposed=false
const ownsSession=()=>Boolean(props.sessionToken) && props.sessionToken===getToken() && isAdmin()
const canOperate=()=>!disposed && !props.disabled && ownsSession() && Object.hasOwn(titles,props.kind)

function clearSelection(){
 selectionRequest?.abort()
 selectionRequest=null
 selectingAll.value=false
 selections.value=new Map()
}

async function selectAllFiltered(){
 if(!isMovement.value || !total.value || !canOperate() || listLocked.value)return
 const request=new AbortController()
 selectionRequest=request
 selectingAll.value=true
 notice.value=listError.value=''
 try{
  const {workshopCode,keyword}=applied.value
  const {data}=await office.get(basePath(),{...config(),signal:request.signal,params:{workshopCode,keyword,selection:'1'}})
  if(selectionRequest!==request || !canOperate())return
  const next=new Map(data.items.map(row=>[String(row.id),row]))
  if(next.size!==total.value || !pageEligibleIds.value.every(id=>next.has(id))){
   selections.value=new Map()
   await load(page.value)
   if(selectionRequest===request && canOperate() && !listError.value)listError.value='筛选结果已变化，请重新全选'
   return
  }
  selections.value=next
 }catch(error){
  if(selectionRequest===request && canOperate())listError.value=errorText(error,'全选失败，请重试')
 }finally{
  if(selectionRequest===request){selectionRequest=null;selectingAll.value=false}
 }
}

function toggleRow(row,checked){
 if(!canOperate() || listLocked.value || !rows.value.includes(row))return
 const id=String(row.id),next=new Map(selections.value)
 if(checked){
  if(!isEligible(row) || next.size>=batchLimit.value)return
  next.set(id,row)
 }else next.delete(id)
 selections.value=next
}

function togglePage(){
 if(!canOperate() || listLocked.value)return
 const next=new Map(selections.value)
 if(clearPageOnToggle.value){
  for(const id of pageEligibleIds.value)next.delete(id)
 }else{
  for(const row of rows.value.filter(isEligible)){
   if(next.size>=batchLimit.value)break
   next.set(String(row.id),row)
  }
 }
 selections.value=next
}

function clearReview(){
 previewRequest?.abort()
 previewRequest=null
 selected.value=null
 reviewedIds.value=[]
 reviewPage.value=1
 preview.value=null
 previewLoading.value=false
 reviewError.value=''
 reason.value=''
}

function invalidatePanel(){
 listRequest?.abort()
 listRequest=null
 clearReview()
 clearSelection()
}

function closePanel(){
 invalidatePanel()
 emit('close')
}

function requestClose(){if(!deleting.value)clearReview()}
function sessionChanged(){if(!ownsSession())closePanel()}

watch([workshopCode,keyword],()=>{clearReview();clearSelection()},{flush:'sync'})
watch(()=>props.disabled,disabled=>{if(disabled)closePanel()},{flush:'sync'})
watch(()=>props.kind,()=>{invalidatePanel();if(canOperate())void load(1)},{flush:'sync'})

async function load(nextPage=1){
 if(!canOperate() || dirtyFilters.value)return
 clearReview()
 listRequest?.abort()
 const request=new AbortController()
 listRequest=request
 listLoading.value=true
 listError.value=''
 rows.value=[]
 try{
  const params={...applied.value,page:nextPage,pageSize,...(isMaster.value?{includeAssociatedStock:1}:{})}
  const {data}=await office.get(basePath(),{...config(),signal:request.signal,params})
  if(listRequest!==request || !canOperate())return
  const lastPage=Math.max(1,Math.ceil(data.total/pageSize))
  if(nextPage>lastPage)return await load(lastPage)
  rows.value=data.items
  total.value=data.total
  page.value=data.page
 }catch(error){
  if(listRequest===request && canOperate())listError.value=errorText(error,'读取记录失败，请重新查询')
 }finally{if(listRequest===request){listRequest=null;listLoading.value=false}}
}

function search(){
 if(deleting.value || !canOperate())return
 clearSelection()
 notice.value=''
 applied.value={workshopCode:workshopCode.value,keyword:keyword.value.trim()}
 return load(1)
}

function reviewRecord(row){
 if(!row || selectingAll.value || deleting.value || listLoading.value || !canOperate() || dirtyFilters.value || !rows.value.some(item=>String(item.id)===String(row.id)&&isEligible(item)))return
 clearReview()
 notice.value=''
 selected.value=row
 return requestPreview(`${recordPath(row.id)}/delete-preview`,reviewOptions())
}

function reviewBatch(){
 if(selectingAll.value || deleting.value || listLoading.value || !canOperate() || dirtyFilters.value || !selectedIds.value.size)return
 clearReview()
 notice.value=''
 reviewedIds.value=[...selectedIds.value]
 return requestPreview(`${basePath()}/batch/preview`,{ids:[...reviewedIds.value],...reviewOptions()})
}

function retryReview(){return reviewedIds.value.length ? reviewBatch() : reviewRecord(selected.value)}

function removeBlocked(){
 if(deleting.value || !canOperate() || !blockedIds.value.length)return
 const blocked=new Set(blockedIds.value)
 selections.value=new Map([...selections.value].filter(([id])=>!blocked.has(id)))
 if(selectedIds.value.size)return reviewBatch()
 clearReview()
 notice.value='已移除受阻记录，当前未选择其他记录'
}

async function requestPreview(url,body){
 nextTick(()=>reviewHeading.value?.focus())
 const request=new AbortController()
 previewRequest=request
 previewLoading.value=true
 try{
  const {data}=await office.post(url,body,{...config(),signal:request.signal})
  if(previewRequest!==request || !canOperate())return
  if(isMovement.value && data.movementAction!=='archive'){
   reviewError.value='流水清理方式未确认，请刷新页面后再操作'
   return
  }
  if(isBusinessRecord.value && data.archiveAction!=='archive'){
   reviewError.value='未收到记录回收核对结果'
   return
  }
  if(body.ids && (!Array.isArray(data.items) || !sameIds(body.ids,data.items.map(item=>String(item.id))))){
   reviewError.value='核对结果与选择的记录不一致，请重新核对'
   return
  }
  if(data.canDelete && isMaster.value && (!Array.isArray(data.effects) || data.effects.length!==data.affectedCount)){
   reviewError.value='未收到完整的备件和关联库存明细，请重新核对'
   return
  }
  if(data.canDelete && (typeof data.reviewToken!=='string' || !data.reviewToken)){
   reviewError.value='未收到有效的删除核对结果，请重新核对'
   return
  }
  preview.value=data
 }catch(error){
  if(previewRequest===request && canOperate())reviewError.value=errorText(error,'核对失败，请重新核对')
 }finally{if(previewRequest===request){previewRequest=null;previewLoading.value=false}}
}

async function deleteRecord(){
 const row=selected.value,ids=[...reviewedIds.value],review=preview.value
 if(deleting.value || !canOperate() || dirtyFilters.value || !inReview.value || !reviewCanDelete.value || !review.reviewToken || !validReason.value)return
 if(ids.length && !sameIds(ids,[...selectedIds.value]))return
 const requestKind=props.kind
 const payload={reviewToken:review.reviewToken,reason:reason.value.trim()}
 deleting.value=true
 emit('submitting',true)
 try{
  const result=ids.length
   ? await office.post(`${basePath()}/batch/delete`,{...payload,ids},config())
   : await office.delete(recordPath(row.id),{...config(),data:payload})
  if(!canOperate() || props.kind!==requestKind)return
  const deletedIds=new Set(ids.length ? ids : [String(row.id)])
  selections.value=new Map([...selections.value].filter(([id])=>!deletedIds.has(id)))
  notice.value=result.msg || `已处理 ${result.data?.deletedCount ?? (ids.length || 1)} 条记录`
  emit('changed')
  await load(page.value)
 }catch(error){
  if(!canOperate() || props.kind!==requestKind)return
  await load(page.value)
  if(canOperate())listError.value=errorText(error,'操作结果未确认，请重新查询并核对记录状态')
 }finally{deleting.value=false;emit('submitting',false)}
}

onBeforeRouteLeave(()=>{
 if(deleting.value)return false
 closePanel()
})
onMounted(()=>{
 window.addEventListener('auth-changed',sessionChanged)
 if(canOperate())void load()
 else closePanel()
})
onBeforeUnmount(()=>{
 disposed=true
 window.removeEventListener('auth-changed',sessionChanged)
 invalidatePanel()
})
</script>

<style scoped>
:global(.el-dialog.stock-record-review-dialog){display:flex;flex-direction:column;max-height:calc(100vh - 40px);max-height:calc(100dvh - 40px);overflow:hidden}
:global(.stock-record-review-dialog .el-dialog__body){flex:1;min-height:0;overflow:auto;overscroll-behavior:contain}
:global(.stock-record-review-dialog .el-dialog__footer){flex:none;border-top:1px solid #e4ebf0}
.stock-record-manager{min-width:0}
.stock-record-heading{margin:0 0 10px;font-size:16px}
.stock-record-controls{display:flex;align-items:center;flex-wrap:wrap;gap:8px 16px;margin-bottom:8px}
.stock-record-filters{display:flex;gap:8px;align-items:center;flex-wrap:wrap;flex:1 1 420px;min-width:0}
.stock-record-filters label,.stock-record-delete label{display:grid;gap:5px;color:#33485c;font-size:12px;font-weight:600}
.stock-record-filters .stock-record-keyword{flex:1 1 190px;min-width:0}
.stock-record-filters input[type=search],.stock-record-filters select,.stock-record-delete textarea{width:100%;min-height:36px;border:1px solid #d9e1e8;border-radius:7px;padding:7px 10px;background:#fff;color:#263e52;font:inherit;font-weight:400}
.stock-record-filters :is(input[type=search],select){font-size:13px}
.stock-record-filters > .el-button{height:36px;flex:none}
.stock-record-select input{width:16px;height:16px;margin:0;accent-color:var(--el-color-primary)}
.stock-record-list .stock-record-select{width:38px;text-align:center;padding-inline:4px}
.stock-record-select input{vertical-align:middle}
.stock-record-select input:disabled{cursor:not-allowed}
.stock-record-table-wrap{max-width:100%;overflow:auto;margin:12px 0}
.stock-record-table-wrap table{width:100%;min-width:640px;margin:0}
.stock-record-table-wrap td,.stock-record-table-wrap th{vertical-align:top;padding:8px 10px}
.stock-record-table-wrap td small{display:block;margin-top:3px;color:#566b7b;overflow-wrap:anywhere}
.stock-effect-table td:first-child{width:33%}
.stock-record-table-wrap th:last-child,.stock-record-table-wrap td:last-child{text-align:right;white-space:nowrap}
.stock-record-manager .stock-record-table-wrap{border:1px solid #e3e8ec;border-radius:8px;margin:6px 0 12px}
.stock-record-list.stock-movement-list{min-width:740px}
.stock-record-list thead th{background:#f4f6f8;vertical-align:middle}
.stock-record-list tbody tr:nth-child(even) td{background:#fafbfc}
.stock-record-list tbody tr:hover td{background:#f1f5f8}
.stock-record-list tbody tr.is-selected td{background:#fcf0f1}
.stock-record-list tbody tr:last-child td{border-bottom:0}
.stock-record-list .stock-record-location{width:18%}
.stock-record-list .stock-record-change{width:15%}
.stock-movement-list .stock-record-change{width:25%}
.stock-record-list .stock-record-state{width:20%}
.stock-movement-list .stock-record-state{width:13%}
.stock-record-list .stock-record-actions{width:80px}
.stock-record-name{font-weight:650}
.stock-record-review-note{display:-webkit-box!important;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.stock-record-identifiers,.stock-record-movement,.stock-record-list-toolbar{font-variant-numeric:tabular-nums}
.stock-record-movement{display:flex;gap:5px 8px;flex-wrap:wrap;align-items:center}
.stock-record-tag{display:inline-block;padding:1px 6px;border-radius:4px;background:#ecf0f4;color:#40576c;font-size:11px;font-weight:650;white-space:nowrap}
.stock-record-tag[data-movement=in]{background:#e8f4ee;color:#246549}
.stock-record-tag[data-movement=out]{background:#eaf1fa;color:#305a81}
.stock-record-status{font-weight:550}
.stock-record-status[data-status=active]{color:#246549}
.stock-record-status[data-status=voided]{color:#805512}
.stock-record-list .stock-record-protected{font-size:12px}
.stock-record-list :deep(.el-button.is-link){--el-button-text-color:#a42537}
.stock-record-table-wrap:focus-visible,.stock-record-filters :is(input,select):focus-visible,.stock-record-delete textarea:focus-visible{outline:2px solid #087f83;outline-offset:1px}
.stock-record-review header{display:flex;gap:12px;justify-content:space-between;align-items:start;overflow-wrap:anywhere}
.stock-record-review header h3{margin:0;color:#243b50;font-size:18px}
.stock-record-review header p,.stock-record-review p{margin:6px 0 12px;color:#526b80;line-height:1.5}
.stock-record-review .el-alert,.stock-record-review>.el-button{margin-bottom:12px}
.stock-record-facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(138px,1fr));gap:1px;background:#e4ebf0;border:1px solid #e4ebf0;border-radius:8px;overflow:hidden;margin:12px 0}
.stock-record-facts>div{padding:9px 12px;background:#f7f9fb}
.stock-record-facts dt{color:#526b80;font-size:12px}.stock-record-facts dd{margin:3px 0 0;color:#243b50;font-variant-numeric:tabular-nums}
.stock-record-delete{display:grid;gap:10px}.stock-record-delete p{margin:0}
.stock-record-toolbar{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;text-align:left;color:#33485c}
.stock-record-list-toolbar{min-height:32px;justify-content:flex-start;gap:4px 12px;font-size:13px}
.stock-record-list-actions{display:flex;flex-wrap:wrap;gap:4px}
.stock-record-list-actions :deep(.el-button){margin:0;padding-inline:8px}
.stock-record-toolbar small,.stock-record-protected,.stock-record-review-items small{color:#526b80}
.stock-record-review h4{margin:14px 0 6px;font-size:14px;color:#243b50}
.stock-record-review-items{list-style:none;margin:0;padding:0;border-top:1px solid #e4ebf0}
.stock-record-review-items li{display:grid;grid-template-columns:minmax(0,1fr) minmax(110px,1fr);gap:12px;padding:7px 0;border-bottom:1px solid #edf1f5;overflow-wrap:anywhere}
.stock-record-review-items small{display:block;margin-top:3px}
.stock-record-success{color:#176c49}.stock-record-empty{padding:12px;text-align:center;color:#526b80}
@media(max-width:640px){
 .stock-record-filters .stock-record-keyword{flex-basis:145px}
 .stock-record-list tr > :last-child{position:sticky;right:0;box-shadow:-1px 0 #e4ebf0}
 .stock-record-list tbody tr > :last-child{background:#fff}
}
</style>
