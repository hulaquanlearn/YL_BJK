<template>
 <el-dialog v-model="visible" append-to-body align-center destroy-on-close class="std-panel"
  :title="title" :width="mode==='pick'?'min(410px,94vw)':'min(850px,96vw)'"
  :before-close="close" :close-on-click-modal="false" :show-close="!busy">
  <div v-if="mode==='pick'" class="std-pick">
   <button @click="visible=false;$emit('excel')"><b>Excel</b>维修台账</button>
   <button @click="library"><b>Word</b>维修作业标准</button>
  </div>
  <template v-else-if="mode==='list'">
   <form class="std-line" @submit.prevent="search(0)">
    <input v-model="q" type="search" maxlength="100" placeholder="文件名或编号" aria-label="搜索作业标准">
    <el-button :disabled="busy" native-type="submit">查询</el-button>
    <el-button v-if="f.context.canWrite" type="primary" :disabled="busy" @click="start()">新建标准</el-button>
   </form>
   <p v-if="!items.length&&!busy&&!error" class="std-empty">{{q?'没有匹配的标准':'暂无作业标准'}}</p>
   <div v-for="item in items" :key="item.id" class="std-file">
    <button :disabled="busy" class="std-name" @click="open(item)">
     <strong>{{item.filename}}.docx</strong>
     <small>{{[workshop(item.workshopCode),item.code,item.operation].filter(Boolean).join(' · ')}}</small>
    </button>
    <el-button link type="primary" :disabled="busy" @click="open(item)">{{item.canEdit?'编辑':'查看'}}</el-button>
    <el-button link class="app-export-action" :disabled="busy" @click="download(item)"><el-icon class="std-export-icon"><Download/></el-icon>导出</el-button>
   </div>
   <div v-if="offset||more" class="std-actions">
    <el-button :disabled="!offset||busy" @click="search(offset-20)">上一页</el-button>
    <el-button :disabled="!more||busy" @click="search(offset+20)">下一页</el-button>
   </div>
  </template>
  <template v-else-if="doc">
   <details class="std-help">
    <summary>编写要求 · 12 项</summary>
    <div v-for="[label,body] in rules" :key="label"><strong>{{label}}</strong><p>{{body}}</p></div>
   </details>
   <fieldset :disabled="!doc.canEdit||busy" @input="changed">
    <div class="std-grid">
     <label>所属车间<select v-model="doc.workshopCode" :disabled="!!doc.id||!!doc.recordId" @change="changed">
      <option disabled value="">请选择车间</option><option v-for="w in f.context.workshops" :key="w.code" :value="w.code">{{w.name}}</option>
     </select></label>
     <label>作业主体<input v-model="doc.unit" maxlength="80" placeholder="作业单位或部门"></label>
     <label>设备名称 / 类型<input v-model="doc.equipment" maxlength="80" placeholder="与设备台账一致"></label>
     <label class="std-wide">文件名（.docx）<input v-model="doc.filename" maxlength="115" :placeholder="suggested"></label>
     <label>文件编号<input v-model="doc.code" maxlength="80" placeholder="品控中心赋号，修订仅改年份"></label>
     <label>发布日期<input v-model="doc.published" type="date" title="审批完成日期"></label>
     <label>实施日期<input v-model="doc.effective" type="date" :min="doc.published"></label>
     <label class="std-wide">作业名称<input v-model="doc.operation" maxlength="180" placeholder="设备型号和具体作业内容"></label>
     <label v-for="[key,label,hint] in names" :key="key">{{label}}<input v-model="doc[key]" maxlength="80" :placeholder="hint"></label>
    </div>
    <h3>作业前准备</h3>
    <div class="std-grid std-pairs">
     <label v-for="[key,label,hint] in prep" :key="key">{{label}}<textarea v-model="doc[key]" rows="2" maxlength="4000" :placeholder="hint"/></label>
    </div>
    <div class="std-grid std-labor">
     <label>作业人数<input v-model.number="doc.people" type="number" min="1" max="9999" step="1"></label>
     <label>每人小时数<input v-model.number="doc.hours" type="number" min="0.01" max="9999" step="0.01"></label>
     <label>工时定额<output>{{labor}}</output></label>
    </div>
    <h3>作业内容和要求</h3>
    <section v-for="(step,i) in doc.steps" :key="i" class="std-step">
     <div class="std-line">
      <strong>工序 {{i+1}}</strong>
      <template v-if="doc.canEdit">
       <button :disabled="i===0" @click="move(i,-1)">上移</button>
       <button :disabled="i===doc.steps.length-1" @click="move(i,1)">下移</button>
       <button :disabled="doc.steps.length===1" @click="doc.steps.splice(i,1);changed()">移除</button>
      </template>
     </div>
     <input v-model="step.name" maxlength="120" :aria-label="'作业工序'+(i+1)" placeholder="工序名称，只写动作，不写数据">
     <div class="std-grid std-pairs">
      <label>作业方法 / 要点<textarea v-model="step.method" maxlength="4000" rows="4" placeholder="工具规格、操作手法与顺序、量化完成标准"/></label>
      <label>技术标准与安全注意事项<textarea v-model="step.safety" maxlength="4000" rows="4" placeholder="标准依据、具体危险、防护措施与禁止事项"/></label>
     </div>
     <div class="std-images">
      <figure v-for="(photo,j) in step.photos" :key="j">
       <img :src="photo" :alt="'图示'+(j+1)">
       <button v-if="doc.canEdit" @click="step.photos.splice(j,1);changed()">移除</button>
      </figure>
      <label v-if="doc.canEdit&&step.photos.length<4" class="std-upload">添加图示
       <input type="file" accept="image/jpeg,image/png,image/webp" multiple @change="addPhotos(step,$event)">
      </label>
      <template v-if="doc.canEdit&&step.photos.length<4&&sourcePhotos.length">
       <span>现场照片</span>
       <button v-for="photo in sourcePhotos" :key="photo.id" @click="includePhoto(step,photo)">
        <img :src="f.photoUrls[photo.id]" alt="选用现场照片">
       </button>
      </template>
     </div>
    </section>
    <el-button v-if="doc.canEdit" plain type="primary" :disabled="doc.steps.length>=50" @click="doc.steps.push(blankStep());changed()">添加工序</el-button>
    <h3>维修验收要求</h3>
    <textarea v-model="doc.acceptance" aria-label="维修验收要求" rows="3" maxlength="4000" placeholder="维修后应达到的效果、工完料净场地清及无油污残留"/>
   </fieldset>
  </template>
  <template #footer v-if="mode!=='pick'">
   <p v-if="error" class="std-err" role="alert">{{error}}</p>
   <div v-if="discard" class="std-actions">
    <span>放弃未保存的修改？</span>
    <el-button @click="discard=null">继续编辑</el-button><el-button type="danger" @click="discard()">放弃</el-button>
   </div>
   <div v-else-if="mode==='edit'" class="std-actions">
    <el-button :disabled="busy" @click="leave(library)">标准列表</el-button>
    <el-button v-if="doc.canEdit" :disabled="busy||(!dirty&&!!doc.id)" @click="save(false)">{{doc.id&&!dirty?'已保存':'保存'}}</el-button>
    <el-button type="primary" :loading="busy" @click="save(true)">{{dirty||!doc.id?'保存并导出':'导出 Word'}}</el-button>
   </div>
  </template>
 </el-dialog>
</template>
<script setup>
import {ref,computed} from 'vue'
import {maintenanceApi as api} from '../../api-maintenance-records'
import {downloadRecordWorkbook} from '../../utils/maintenance-records.mjs'
import {prepareFieldPhotos} from '../../utils/field-photos.mjs'
const props=defineProps({f:{type:Object,required:true}})
defineEmits(['excel'])
const visible=ref(false),mode=ref('pick'),busy=ref(false),error=ref(''),dirty=ref(false),discard=ref(null)
const items=ref([]),rules=ref([]),offset=ref(0),more=ref(false),q=ref(''),doc=ref(null),sourcePhotos=ref([])
const title=computed(()=>mode.value==='pick'?'导出维修记录':mode.value==='list'?'维修作业标准':doc.value?.id?doc.value.canEdit?'编辑作业标准':'查看作业标准':'新建作业标准')
const suggested=computed(()=>(doc.value.unit||'')+(doc.value.equipment||'')+'维修作业标准')
const labor=computed(()=>doc.value.people>0&&doc.value.hours>0?Math.round(doc.value.people*doc.value.hours*100)/100+' 人工时':'—')
const names=[['writer','编制','主要起草人'],['reviewer','审核','部门经理'],['approver','批准','中心负责人']]
const prep=[['conditions','作业条件','设备状态、隔离条件及所需作业资质'],['protection','个人防护要求','具体防护用品'],['parts','物料备件','备件、耗材的规格与数量'],['tools','维修工具','专用工具及具体规格']]
const workshop=code=>props.f.context.workshops.find(w=>w.code===code)?.name
const scope=()=>props.f.query.workshopCode||(props.f.context.workshops.length===1?props.f.context.workshops[0].code:'')
const blankStep=()=>({name:'',method:'',safety:'',photos:[]})
function changed(){dirty.value=true;error.value='';discard.value=null}
function leave(action){
 if(busy.value)return
 const done=()=>{dirty.value=false;discard.value=null;doc.value=null;sourcePhotos.value=[];action()}
 if(dirty.value)discard.value=done
 else done()
}
function close(done){leave(()=>{mode.value='pick';done()})}
async function run(fn){
 if(busy.value)return
 error.value='';busy.value=true
 try{await fn()}catch(e){error.value=e.message||'操作失败'}finally{busy.value=false}
}
function choose(){mode.value='pick';visible.value=true;error.value=''}
function library(){mode.value='list';q.value='';items.value=[];search(0)}
function search(next){
 return run(async()=>{
  const data=await api.standards({workshopCode:scope(),q:q.value,offset:next})
  rules.value=data.rules;items.value=data.items;offset.value=next;more.value=data.more
 })
}
function start(record){
 const equipment=record?.type==='agv'?({潜伏车:'潜伏式AGV',平衡重:'平衡重式AGV'}[record.vehicleFamily]||record.vehicleFamily||record.title):record?.equipmentName||''
 const step=blankStep()
 step.method=record?.action||''
 doc.value={canEdit:true,workshopCode:record?.workshopCode||scope(),recordId:record?.id,unit:'',equipment,filename:'',steps:[step]}
 sourcePhotos.value=record?.photos||[]
 mode.value='edit';dirty.value=false;error.value=''
}
function fromRecord(record){
 start(record);visible.value=true
 if(!rules.value.length)search(0)
}
function open(item){
 run(async()=>{doc.value=await api.standard(item.id);mode.value='edit';dirty.value=false;sourcePhotos.value=[]})
}
function move(i,n){
 const steps=doc.value.steps
 steps.splice(i+n,0,steps.splice(i,1)[0]);changed()
}
async function embed(step,files){
 if(step.photos.length+files.length>4)throw Error('每道工序最多 4 张图示')
 const pictures=await prepareFieldPhotos(files,[],'standard')
 for(const file of pictures){
  const data=await new Promise((resolve,reject)=>{
   const reader=new FileReader()
   reader.onload=()=>resolve(reader.result)
   reader.onerror=()=>reject(Error('无法读取图示'))
   reader.readAsDataURL(file)
  })
  if(JSON.stringify(doc.value).length+data.length>9*1024*1024)throw Error('图示总量过大，请压缩图片')
  step.photos.push(data);changed()
 }
}
function addPhotos(step,event){
 const files=Array.from(event.target.files);event.target.value=''
 run(()=>embed(step,files))
}
function includePhoto(step,photo){run(async()=>embed(step,[await api.photo(photo.url)]))}
async function exportWord(item){downloadRecordWorkbook(await api.exportStandard(item),item.filename+'.docx')}
function download(item){run(()=>exportWord(item))}
function save(exporting){
 run(async()=>{
  if(doc.value.canEdit&&(dirty.value||!doc.value.id)){
   if(!doc.value.workshopCode)throw Error('请选择车间')
   doc.value=await api.saveStandard(doc.value)
   dirty.value=false
  }
  if(exporting)await exportWord(doc.value)
 })
}
defineExpose({choose,fromRecord,visible})
</script>
<style>
.std-panel.el-dialog{display:flex;flex-direction:column;max-height:91dvh;padding:0;border-radius:16px;overflow:hidden;--ink:#203550;--accent:#1664bd;color:var(--ink);font-size:14px;text-align:left}
.std-panel .el-dialog__header{padding:18px 48px 16px 22px;border-bottom:1px solid #e6ebf1;margin:0}
.std-panel .el-dialog__title{font-size:18px;font-weight:650;color:var(--ink)}
.std-panel .el-dialog__body{padding:18px 22px;overflow:auto;overscroll-behavior:contain;color:var(--ink)}
.std-panel .el-dialog__footer{padding:12px 22px;border-top:1px solid #e6ebf1}
.std-panel .el-dialog__footer:empty{display:none}
.std-panel fieldset{margin:0;border:0;padding:0;min-width:0}
.std-panel h3{font-size:16px;font-weight:650;margin:24px 0 14px;padding-top:18px;border-top:1px solid #e6ebf1}
.std-panel input,.std-panel textarea,.std-panel select,.std-panel output{display:block;box-sizing:border-box;width:100%;min-width:0;min-height:38px;border:1px solid #ced9e6;border-radius:7px;background:white;padding:8px 10px;font-family:inherit;font-size:14px;font-weight:400;line-height:1.5;color:#1f344b;resize:vertical;text-align:left}
.std-panel input:focus,.std-panel textarea:focus,.std-panel select:focus{outline:2px solid #c1defb;border-color:var(--accent)}
.std-panel output,.std-panel :is(textarea,input,select):disabled{background:#f6f9fc;opacity:1}
.std-panel output{color:var(--accent);font-weight:600}
.std-panel button:not(.el-button,.el-dialog__headerbtn){cursor:pointer;background:none;border:0;color:var(--accent);font:inherit;padding:4px 0}
.std-panel button:disabled{opacity:.5;cursor:default}
.std-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
.std-grid label{display:grid;gap:6px;min-width:0;font-size:14px;line-height:1.5;font-weight:550}
.std-wide{grid-column:1/-1}
.std-pairs{grid-template-columns:repeat(2,minmax(0,1fr))}
.std-labor,.std-images,.std-step .std-pairs{margin-top:14px}
.std-panel .std-step{border-radius:10px;padding:14px;background:#f4f7fb;margin-bottom:12px}
.std-line,.std-file,.std-actions,.std-images{display:flex;align-items:center;gap:12px}
.std-line strong,.std-actions>:first-child{margin-right:auto}
.std-step .std-line{margin-bottom:8px}
.std-panel .el-button+.el-button{margin:0}
.std-images{flex-wrap:wrap;color:#657992}
.std-images figure{margin:0;text-align:center}
.std-images img{display:block;width:76px;height:56px;object-fit:contain;background:white;border-radius:6px}
.std-upload{position:relative;border:1px dashed #83abdc;padding:10px 14px;border-radius:7px;color:var(--accent)}
.std-upload input{position:absolute;inset:0;opacity:0;cursor:pointer}
.std-help{margin-bottom:16px;font-size:14px;line-height:1.6}
.std-help summary{cursor:pointer;color:var(--accent);font-weight:600}
.std-help div{margin-top:12px}
.std-help p{white-space:pre-line;margin:4px 0 0;color:#526782}
.std-file{padding:14px 0;border-bottom:1px solid #e6ebf1}
.std-panel .std-name{min-width:0;flex:1;text-align:left;overflow-wrap:anywhere}
.std-name strong{color:var(--ink);font-weight:600;font-size:15px}
.std-name small{display:block;color:#64768e;margin-top:6px;font-size:13px}
.std-empty{padding:32px 0;text-align:center;color:#64768e}
.std-err{color:#b4323e;text-align:left;margin:0 0 8px;line-height:1.5}
.std-pick{display:grid;gap:10px}
.std-panel .std-pick button:not(.el-button){display:flex;align-items:center;gap:15px;text-align:left;padding:14px;border-radius:9px;border:1px solid #dfe8f2;color:var(--ink);font-size:15px;font-weight:550}
.std-panel .std-pick button:hover{background:#f4f8fd;border-color:#acc9eb}
.std-pick b{padding:6px 0;width:60px;color:#1465b9;background:#eaf3ff;border-radius:6px;font-size:14px;text-align:center}
.std-pick button:first-child b{color:#14775c;background:#e6f6ef}
@media(max-width:620px){
.std-panel.el-dialog{max-height:92dvh}
.std-panel .el-dialog__body,.std-panel .el-dialog__footer,.std-panel .el-dialog__header{padding:14px}
.std-grid:not(.std-labor){grid-template-columns:minmax(0,1fr)}
.std-panel .std-step{padding:10px}
.std-labor,.std-line,.std-actions,.std-file{gap:7px}
.std-actions{flex-wrap:wrap;justify-content:flex-end}
.std-panel .el-button{padding:8px 10px}
.std-panel .el-button.is-link{padding:4px}
.std-panel input,.std-panel textarea,.std-panel select{font-size:16px;padding:8px}
.std-panel .std-labor label{font-size:13px}
}
</style>
