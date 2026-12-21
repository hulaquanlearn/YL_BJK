<template>
  <section class="catalog-cleanup" :aria-label="isMonth?'按月管理消防点检':category.title">
    <header class="catalog-controls" v-if="!isMonth || canClean">
    <h3 v-if="!isMonth">{{ category.title }}</h3>
    <form v-if="canClean" class="catalog-filters" @submit.prevent="search">
      <template v-if="isWork">
        <label>开始日期<input v-model="from" type="date" required :disabled="busy" /></label>
        <label>结束日期<input v-model="to" type="date" required :disabled="busy" /></label>
      </template>
      <input class="catalog-keyword" v-model="keyword" type="search" maxlength="100" :aria-label="isMonth?'搜索月份':'关键词'" :placeholder="isMonth?'搜索月份':'搜索关键词'" :disabled="busy" />
      <el-button type="primary" native-type="submit" :loading="loading" :disabled="busy || disabled">查询</el-button>
    </form>
    </header>
    <p v-if="kind==='ai_logs'" class="catalog-retention">近 90 天及未完成的调用记录保留。</p>
    <el-alert v-if="error" :title="error" type="error" :closable="false"><el-button text :disabled="locked" @click="reload">重新读取</el-button></el-alert>
    <el-alert v-if="notice" :title="notice" type="success" :closable="false" />
    <ul v-if="failures.length" class="catalog-failures" role="status">
      <li v-for="failure in failures" :key="failure.id">{{ failure.title }} · {{ failure.reason }}</li>
    </ul>
    <div v-if="!loading && visible.length" class="catalog-toolbar">
      <span role="status">共 <strong>{{ total }}</strong> {{ isMonth ? '个月' : '项' }}<template v-if="picked.size"> · 已选 <strong>{{ picked.size }}</strong></template><small v-if="picked.size===batchLimit"> · 已达每批上限</small></span>
      <div v-if="picked.size" class="catalog-batch-actions">
        <el-button text :disabled="locked" @click="clearSelection">取消选择</el-button>
        <el-button v-if="kind==='robot'" :disabled="locked || dirty" @click="perform('analysis')">清除所选分析</el-button>
        <el-button type="danger" :disabled="locked || dirty" @click="perform(kind)">{{ batchLabel }}</el-button>
      </div>
    </div>
    <p v-if="loading" role="status">正在读取记录…</p>
    <template v-else-if="visible.length">
      <div class="catalog-table-wrap" role="region" :aria-label="category.title+'列表'" tabindex="0">
        <table class="web-plain-table catalog-record-table" :class="{'month-table':isMonth,'catalog-with-reasons':hasReasons,'catalog-robot':kind==='robot'}">
          <thead><tr>
            <th v-if="canClean" scope="col" class="catalog-select">
              <input type="checkbox" aria-label="选择本页可清理项目" :checked="allChecked" :indeterminate.prop="someChecked" :disabled="locked || dirty || !pageEligible.length || picked.size===batchLimit && !someChecked && !allChecked" @change="togglePage" />
            </th>
            <template v-if="isMonth"><th scope="col">月份</th><th scope="col">点检</th><th scope="col">异常</th><th scope="col">事件</th><th scope="col">照片</th></template>
            <template v-else><th scope="col">{{ kind==='images' ? '备件' : '资料名称' }}</th><th scope="col" class="catalog-detail-col">{{ kind==='images' ? '大小' : '详情' }}</th></template>
            <th scope="col" class="catalog-action-col">{{ canClean ? hasReasons ? '操作 / 保留原因' : '操作' : '保留原因' }}</th>
          </tr></thead>
          <tbody><tr v-for="item in visible" :key="item.id" :class="{'is-selected':picked.has(item.id)}">
            <td v-if="canClean" class="catalog-select">
              <input v-if="eligible(item)" type="checkbox" :aria-label="`选择 ${item.title}`" :checked="picked.has(item.id)" :disabled="locked || dirty || picked.size===batchLimit && !picked.has(item.id)" @change="toggle(item,$event.target.checked)" />
            </td>
            <td>
              <div class="catalog-item-name">
                <button v-if="kind==='images' && imageSource(item)" type="button" class="catalog-photo" :aria-label="`查看图片 ${item.title}`" @click="photo=item">
                  <el-image :src="imageSource(item)" fit="cover" lazy alt=""><template #error><span>查看</span></template></el-image>
                </button>
                <div><strong>{{ item.title }}</strong><small v-if="item.updatedAt">{{ formatTime(item.updatedAt) }}</small></div>
              </div>
            </td>
            <template v-if="isMonth"><td>{{ item.records }}</td><td>{{ item.issues }}</td><td>{{ item.events }}</td><td>{{ item.photos }}</td></template>
            <td v-else>
              <template v-if="item.bytes!=null">{{ fileSize(item.bytes) }}</template>
              <small v-if="item.detail">{{ item.detail }}</small>
              <small v-else-if="item.recordCount!=null">{{ item.recordCount }} 条记录</small>
            </td>
            <td class="catalog-action-cell" :class="{'catalog-reason':!eligible(item)}">
              <template v-if="eligible(item)">
                <el-button v-if="kind==='robot'" link :disabled="locked || dirty" :aria-label="`清除分析 ${item.title}`" @click="perform('analysis',[item])">清除分析</el-button>
                <el-button link type="danger" :disabled="locked || dirty" :aria-label="`${settings.label} ${item.title}`" @click="perform(kind,[item])">{{ settings.label }}</el-button>
              </template>
              <span v-else>{{ protectionReason(kind,item) }}</span>
            </td>
          </tr></tbody>
        </table>
      </div>
      <el-pagination v-if="total>pageSize" :current-page="page" :page-size="pageSize" :total="total" :disabled="locked || dirty" layout="total,prev,pager,next" @current-change="setPage" />
    </template>
    <p v-else-if="!error && !loading">没有符合条件的数据</p>
    <details v-if="kind==='fire_equipment' && category.items.length" class="catalog-protections">
      <summary>消防台账保留项目</summary>
      <ul><li v-for="item in category.items" :key="item.id"><strong>{{ item.title }}</strong> · {{ protectionReason(kind,item) }}</li></ul>
    </details>
  </section>
  <el-dialog v-if="photo" :model-value="true" :title="photo.title" width="min(760px,94vw)" append-to-body @close="photo=null">
    <el-image class="catalog-full-photo" :src="imageSource(photo)" :alt="photo.title" fit="contain" />
  </el-dialog>
</template>

<script setup>
import { computed, h, onBeforeUnmount, onMounted, ref } from 'vue'
import { ElMessageBox } from 'element-plus'
import { office } from '../api/office'
import { getToken, isAdmin } from '../auth'
import { fileSize } from '../utils/file-display.mjs'
import { actions, fileCleanupKinds, monthCleanupKinds, protectionReason, workCleanupKinds } from '../utils/data-cleanup-policy.mjs'

const props = defineProps({category:{type:Object,required:true},sessionToken:{type:String,required:true},disabled:Boolean})
const emit = defineEmits(['changed','submitting'])
const kind = props.category.id
const settings = actions[kind]
const root = '/data-management'
const isWork = workCleanupKinds.has(kind)
const isMonth = monthCleanupKinds.has(kind)
const isFileCleanup = fileCleanupKinds.has(kind)
const isEquipment = kind === 'fire_equipment'
const isRemote = isWork || isMonth || isFileCleanup || isEquipment
const pageSize = 20
const batchLimit = 200
const batchLabel = {
  ai_logs:'回收所选日期', robot_archives:'回收所选归档', fire_equipment:'退役所选',
  fire_records:'删除所选'
}[kind] || '删除所选'
const beijingDate = offset => new Date(Date.now() + 8*3600000 + offset*86400000).toISOString().slice(0,10)
const page = ref(1), keyword = ref(''), from = ref(beijingDate(-365)), to = ref(beijingDate(0))
const applied = ref({keyword:'',from:from.value,to:to.value})
const rows = ref([]), serverTotal = ref(0), picked = ref(new Map())
const busy = ref(false), loading = ref(false), denied = ref(false), error = ref(''), notice = ref(''), failures = ref([])
const canClean = computed(() => Boolean(settings) && !denied.value)
const eligible = item => canClean.value && !protectionReason(kind,item)
const dirty = computed(() => keyword.value.trim() !== applied.value.keyword ||
  isWork && (from.value !== applied.value.from || to.value !== applied.value.to))
const locked = computed(() => props.disabled || busy.value || loading.value)
const filtered = computed(() => {
  const query = applied.value.keyword.toLowerCase()
  const items = isRemote ? rows.value : props.category.items.map(displayRow)
  return !query || isWork ? items : items.filter(item =>
    [item.title,item.detail,item.id].some(value => String(value ?? '').toLowerCase().includes(query)))
})
const total = computed(() => isWork ? serverTotal.value : filtered.value.length)
const visible = computed(() => isWork ? filtered.value : filtered.value.slice((page.value-1)*pageSize,page.value*pageSize))
const hasReasons = computed(() => visible.value.some(item=>!eligible(item)))
const photo = ref(null)
const imageSource = item => /^\/(?:uploads\/part-images|models)\/(?:[\w-]+\/)*[\w.-]+\.(?:avif|gif|jpe?g|png|webp)$/i.test(item.imageUrl || '') ? item.imageUrl : ''
const pageEligible = computed(() => visible.value.filter(eligible))
const allChecked = computed(() => Boolean(pageEligible.value.length) && pageEligible.value.every(item => picked.value.has(item.id)))
const someChecked = computed(() => !allChecked.value && pageEligible.value.some(item => picked.value.has(item.id)))
let disposed = false, activePreview = null, listRequest
const ownsSession = () => Boolean(props.sessionToken) && props.sessionToken===getToken() && isAdmin()
const active = () => !disposed && !props.disabled && ownsSession()
const options = () => ({expectedSessionToken:props.sessionToken,validationRequest:true})
const textError = (cause,fallback) => cause.response?.data?.msg || fallback
const formatTime = value => new Date(value).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false})
const monthTitle = month => month.slice(0,4)+'年'+Number(month.slice(5))+'月'
const monthCounts = row => `点检 ${row.records} 条 · 异常 ${row.issues} 条 · 事件 ${row.events} 条 · 照片 ${row.photos} 张`
const urlId = row => encodeURIComponent(row.id)

function displayRow(row) {
  const detail = {
    models: Number(row.builtIn) ? '内置模型' : `关联 ${row.referenceCount} 种备件`,
    knowledge: `${row.historyCount} 个历史版本`,
    robot: row.annotationCount == null ? '注释数量不可用' : `${row.annotationCount} 处注释`,
    ai_logs: `共 ${row.recordCount} 条 · 可回收 ${row.eligibleCount} 条`,
    robot_archives: `${row.eligibleCount} 个归档文件`
  }[kind]
  return {...row,id:String(row.id),detail}
}

function workRow(row) {
  const maintenance = kind==='maintenance_records'
  return {
    id:String(row.id),
    title:maintenance ? row.title || '维修记录' : [row.equipment,row.location].filter(Boolean).join(' · ') || '专业点检',
    detail:[row.repairDate || row.inspectionDate,row.actorName,maintenance ? row.fault : row.description,
      row.photoCount!=null ? `照片 ${row.photoCount} 张` : ''].filter(Boolean).join(' · ')
  }
}

function toggle(item,checked) {
  if(locked.value || dirty.value || !eligible(item) || !active())return
  const next = new Map(picked.value)
  if(!checked)next.delete(item.id)
  else if(next.size<batchLimit)next.set(item.id,item)
  picked.value = next
}

function togglePage() {
  if(locked.value || dirty.value || !active())return
  const next = new Map(picked.value)
  const remove = allChecked.value || next.size===batchLimit
  for(const item of pageEligible.value){
    if(remove)next.delete(item.id)
    else if(next.size<batchLimit)next.set(item.id,item)
  }
  picked.value = next
}

function clearSelection(){picked.value = new Map()}

function search(){
  if(!active() || busy.value)return
  if(isWork && (!from.value || !to.value || from.value>to.value || Date.parse(to.value)-Date.parse(from.value)>366*86400000)){
    error.value='请选择起止日期，范围须在一年以内'
    return
  }
  clearSelection()
  error.value=''
  notice.value=''
  failures.value=[]
  applied.value={keyword:keyword.value.trim(),from:from.value,to:to.value}
  return setPage(1)
}

function setPage(value){
  if(isWork)return readRows(value)
  page.value=value
}

async function readRows(nextPage=1){
  if(!active() || !isRemote)return
  listRequest?.abort()
  const request=new AbortController()
  listRequest=request
  loading.value=true
  try{
    const config={...options(),signal:request.signal}
    let items
    if(isWork){
      const {keyword:q,from,to}=applied.value
      const endpoint=kind==='maintenance_records'?'/maintenance-records':'/professional-inspection'
      const {data}=await office.get(endpoint,{...config,params:{q,from,to,page:nextPage,pageSize}})
      if(!active() || request!==listRequest)return
      serverTotal.value=data.total
      const lastPage=Math.max(1,Math.ceil(data.total/pageSize))
      if(nextPage>lastPage)return await readRows(lastPage)
      items=data.items.map(workRow)
    }else if(isMonth){
      const {data}=await office.get(root+'/fire-months',config)
      items=data.map(row=>({
        ...row,id:row.month,title:monthTitle(row.month),
        reason:row.month===beijingDate(0).slice(0,7) && !row.records ? '暂无可删记录' : ''
      }))
    }else if(isEquipment){
      const {data}=await office.get('/fire-inspection/points',config)
      items=data.items.flatMap(point=>point.assets.map(asset=>({
        id:String(asset.id),title:[asset.code,asset.name].filter(Boolean).join(' · '),
        detail:[point.areaName,point.sectionName,point.location || point.name].filter(Boolean).join(' · ')
      })))
    }else{
      const {data}=await office.get(root+'/cleanup-items/'+kind,config)
      items=data.map(displayRow)
    }
    if(!active() || request!==listRequest)return
    denied.value=false
    rows.value=items
    page.value=isWork?nextPage:Math.min(nextPage,Math.max(1,Math.ceil(total.value/pageSize)))
  }catch(cause){
    if(!active() || request!==listRequest)return
    rows.value=[]
    clearSelection()
    denied.value=cause.response?.status===403
    error.value=kind==='professional_inspection' && denied.value
      ? '专业点检保留独立授权，只有获准访问专业点检的系统管理员可以清理记录。'
      : textError(cause,'数据读取失败')
  }finally{
    if(request===listRequest){listRequest=null;loading.value=false}
  }
}

function reload(){
  error.value=''
  clearSelection()
  if(isRemote)return readRows(page.value)
  emit('changed')
}

function confirmation(action,items,impact,extra){
  const {label,effect}=actions[action]
  if(isMonth){
    const single=items.length===1
    return ElMessageBox.confirm(h('div',[
      ...(single ? [h('p',impact(items[0]))] : [h('ul',{style:'max-height:32vh;overflow:auto;padding-left:1.5em'},
        items.map(item=>h('li',{key:item.id},[h('strong',item.title),h('div',impact(item))])))]),
      h('p','如需恢复，请在所选月份的次月 7 日结束前联系运维。北京时间次月 8 日起永久清除，无法恢复。')
    ]),single ? '删除 '+items[0].title : '删除 '+items.length+' 个月份',
    {type:'warning',confirmButtonText:'确认删除',cancelButtonText:'取消',autofocus:false})
  }
  return ElMessageBox.confirm(h('div',[
    h('p',effect),
    ...(extra?[h('p',extra)]:[]),
    h('ul',{style:'max-height:32vh;overflow:auto;padding-left:1.5em;overflow-wrap:anywhere'},
      items.map(item=>h('li',{key:item.id},impact ? `${item.title} · ${impact(item)}` : item.title)))
  ]),`${label} · ${items.length} 项`,{type:'warning',confirmButtonText:label,cancelButtonText:'取消'})
}

async function releasePreview(id){
  if(!id || !ownsSession())return
  try{await office.delete(root+'/cleanup-preview/'+encodeURIComponent(id),options())}
  catch{/* The preview expires if its cancellation cannot reach the service. */}
}

async function executeRows(action,items,previews){
  const failed=[]
  let done=0
  for(const item of items){
    if(!active())break
    const id=urlId(item)
    try{
      if(isMonth){
        await office.post(root+'/fire-months/'+id+'/clear',{revision:previews.get(item.id).revision},{...options(),timeout:300000})
      }else{
        const endpoint={
          analysis:root+'/robot/'+id+'/analysis', robot:'/robot-program/library/'+id, images:'/parts/'+id+'/image',
          models:'/part-models/'+id, knowledge:'/knowledge/'+id, maintenance_records:'/maintenance-records/'+id,
          professional_inspection:'/professional-inspection/'+id
        }[action]
        await office.delete(endpoint,{...options(),data:{
          revision:item.revision,
          ...(action==='images'?{expectedImageUrl:item.imageUrl}:{}),
          ...(action==='models'?{expectedModel:{title:item.title,imageUrl:item.imageUrl,modelUrl:item.modelUrl,updatedAt:item.updatedAt}}:{})
        }})
      }
      done++
    }catch(cause){
      failed.push({id:item.id,title:item.title,reason:textError(cause,'操作结果未确认，请刷新后核对')})
    }
  }
  return {done,failed}
}

async function perform(action,items=[...picked.value.values()]){
  if(locked.value || dirty.value || !active() || !items.length || items.some(item=>!eligible(item)))return
  busy.value=true
  error.value=notice.value=''
  failures.value=[]
  let previewId,submitted=false
  const previews=new Map()
  try{
    let impact,extra
    if(isFileCleanup){
      const {data}=await office.post(root+'/cleanup-preview',{kind,ids:items.map(item=>item.id)},options())
      activePreview=previewId=data.id
      if(!active())return
      const groups=new Map(data.groups?.map(group=>[group.id,group]))
      if(!previewId || groups.size!==items.length || items.some(item=>!groups.has(item.id)))throw new Error('清理预览与所选项目不一致')
      impact=item=>{
        const group=groups.get(item.id)
        const kept=group.recordCount-group.eligibleCount
        return `回收 ${group.eligibleCount} 项${kept ? ` · 保留 ${kept} 项` : ''}`
      }
      extra=`共 ${data.itemCount} 个文件，${fileSize(data.totalBytes)}。回收后仍占用磁盘空间。`
    }else if(isMonth){
      for(const item of items){
        if(!active())return
        const {data}=await office.post(root+'/fire-months/'+urlId(item)+'/preview',{},options())
        previews.set(item.id,data)
      }
      impact=item=>{
        const {counts}=previews.get(item.id)
        return monthCounts(counts)+(counts.cycles?' · 同时移除该月份':' · 保留该月点检范围')
      }
    }
    if(!active())return
    try{await confirmation(action,items,impact,extra)}catch{return}
    if(!active())return
    submitted=true
    emit('submitting',true)
    if(isFileCleanup){
      const {data}=await office.post(root+'/cleanup',{previewId},options())
      if(!active())return
      notice.value=`已回收 ${data.itemCount} 个文件（${fileSize(data.recycledBytes)}）`
    }else if(isEquipment){
      const {data}=await office.post('/fire-inspection/ledger/batch-delete',{assetIds:items.map(item=>item.id)},options())
      if(!active())return
      notice.value=`已退役 ${data.deleted} 件器材`
    }else{
      const {done,failed}=await executeRows(action,items,previews)
      if(!active())return
      failures.value=failed
      if(done)notice.value=isMonth ? `已回收 ${done} 个月份的数据` : `已${actions[action].label} ${done} 项`
      if(failed.length)error.value=`有 ${failed.length} 项未确认完成，请查看下方原因`
    }
    clearSelection()
    if(isRemote)await readRows(page.value)
    else page.value=1
    if(active())emit('changed')
  }catch(cause){
    if(active())error.value=textError(cause,cause instanceof Error && !cause.isAxiosError ? cause.message : '操作结果未确认，请刷新后核对')
  }finally{
    if(activePreview===previewId)activePreview=null
    await releasePreview(previewId)
    busy.value=false
    if(submitted)emit('submitting',false)
  }
}

onMounted(()=>{if(isRemote)void readRows()})
onBeforeUnmount(()=>{
  disposed=true
  listRequest?.abort()
  void releasePreview(activePreview)
})
</script>

<style scoped>
.catalog-cleanup h3{margin:0;font-size:16px}
.catalog-controls{display:flex;align-items:center;flex-wrap:wrap;gap:8px 16px;margin-bottom:8px}
.catalog-cleanup p{margin:6px 0;color:#526b80;font-size:13px;line-height:1.55}
.catalog-cleanup .el-alert{margin:8px 0}
.catalog-filters,.catalog-toolbar,.catalog-batch-actions{display:flex;align-items:center;flex-wrap:wrap;gap:6px 8px;min-width:0}
.catalog-filters{flex:1 1 400px}
.catalog-toolbar{min-height:30px;gap:4px 12px;font-size:13px;font-variant-numeric:tabular-nums}
.catalog-batch-actions :deep(.el-button){margin:0;padding-inline:8px}
.catalog-filters label{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:550}
.catalog-filters input{min-height:36px;min-width:0;border:1px solid #d9e1e8;border-radius:7px;padding:6px 9px;font:inherit;font-size:13px;color:inherit}
.catalog-filters > .el-button{height:36px}
.catalog-keyword{flex:1 1 160px}
.catalog-table-wrap{border:1px solid #e3e8ec;border-radius:8px;margin:5px 0 10px;overflow:auto}
.catalog-record-table{width:100%;min-width:460px}
.catalog-record-table :is(th,td){padding:8px 10px;vertical-align:middle}
.catalog-record-table tbody tr:last-child td{border-bottom:0}
.catalog-record-table tbody tr:nth-child(even) td{background:#fafbfc}
.catalog-record-table tbody tr:hover td{background:#f1f5f8}
.catalog-record-table tbody tr.is-selected td{background:#fcf0f1}
.catalog-record-table .catalog-detail-col{width:20%}
.catalog-record-table .catalog-action-col{width:105px;text-align:right}
.catalog-robot .catalog-action-col{width:156px}
.catalog-with-reasons .catalog-action-col{width:28%}
.catalog-record-table .catalog-action-cell{text-align:right}
.catalog-record-table .catalog-reason{font-size:12px;color:#526b80}
.catalog-record-table :deep(.el-button.is-link:not(.is-disabled).el-button--danger){color:#a42537}
.catalog-record-table td small{display:block;color:#526b80;white-space:normal;margin-top:3px}
.catalog-record-table .catalog-select{width:38px;text-align:center;padding-inline:4px}
.catalog-select input{width:16px;height:16px;margin:0;vertical-align:middle;accent-color:var(--el-color-primary)}
.catalog-item-name{display:flex;align-items:center;gap:10px}
.catalog-item-name > div{min-width:0}
.catalog-photo{flex:none;display:grid;place-items:center;width:46px;height:46px;border:1px solid #e0e5e9;border-radius:6px;padding:0;overflow:hidden;background:#f4f6f8;color:#40576c;font:inherit;cursor:zoom-in}
.catalog-photo :deep(.el-image){display:grid;place-items:center;width:100%;height:100%}
.catalog-photo:focus-visible,.catalog-table-wrap:focus-visible{outline:2px solid #a71924;outline-offset:2px}
.catalog-full-photo{display:block;max-height:72vh}
.catalog-failures{color:#962437}
.catalog-protections{margin-top:12px}
@media(max-width:640px){
  .catalog-record-table th,.catalog-record-table td{padding-inline:6px;overflow-wrap:anywhere}
  .catalog-record-table .catalog-select{width:32px}
  .catalog-record-table .catalog-action-col{width:86px}
  .catalog-with-reasons .catalog-action-col,.catalog-robot .catalog-action-col{width:28%}
  .month-table{min-width:450px}
}
</style>
