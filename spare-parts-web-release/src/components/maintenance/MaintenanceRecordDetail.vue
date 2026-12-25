<template>
 <el-dialog v-model="f.detailVisible" :title="r?.title || '维修记录'" width="min(640px,calc(100vw - 32px))" class="mr-overlay-panel mr-detail-dialog" align-center :close-on-click-modal="false" :before-close="f.requestCloseDetail" @closed="f.closeDetail">
  <template #header="{titleId}">
   <div class="mr-detail-title">
    <h2 :id="titleId">{{r?.title || '维修记录'}}</h2>
    <span v-if="r" class="mr-status" :class="'mr-result-'+r.result">{{results[r.result]}}</span>
   </div>
  </template>
  <div v-loading="f.detailLoading" class="mr-detail-body">
   <el-alert v-if="f.detailError" :title="f.detailError" type="warning" :closable="false"/>
   <template v-if="r">
    <header class="mr-detail-hero">
     <p class="mr-detail-meta">{{types[r.type]}}<i>·</i>{{location(r)}}<i>·</i>{{r.repairDate}}</p>
     <p v-if="r.sourceOrderId" class="mr-detail-meta">
      <router-link v-if="r.canOpenOrder" :to="{path:'/repair-orders',query:{order:r.sourceOrderId}}">查看来源工单 #{{r.sourceOrderId}}</router-link>
      <span v-else>来源工单 #{{r.sourceOrderId}}</span>
     </p>
     <p class="mr-detail-people"><span>维修人员</span>{{r.people.map(p=>p.name).join('、')}}</p>
     <el-button v-if="f.context?.canWrite" link type="primary" @click="$emit('standard',r)">编写作业标准</el-button>
     <el-button v-if="r.inspectionId" link type="primary"
      @click="$router.push({path:'/professional-inspection',query:{issueId:r.inspectionId}})">查看来源点检</el-button>
    </header>
    <p v-if="!r.sourceOrderId&&!r.hasInspectionSource" class="mr-detail-meta">手动添加</p>
    <section v-if="cloneOpen" class="mr-followup is-editing">
     <h3 ref="cloneHeading" tabindex="-1">照此新建</h3>
     <p>选中要带入的内容。请重新选择本次位置、结果和共同维修人。</p>
     <div class="mr-record-actions">
      <el-checkbox v-for="[key,label] in fields" :key="key" v-model="cloneFields" :value="key">{{label}}</el-checkbox>
     </div>
     <div class="mr-record-actions">
      <el-button @click="cloneOpen=false">取消</el-button>
      <el-button type="primary" @click="f.cloneRecord(cloneFields)">添加维修记录</el-button>
     </div>
    </section>
    <form v-if="f.correction" class="mr-followup is-editing" aria-label="更正本条" @submit.prevent="f.submitCorrection">
     <h3>更正本条</h3>
     <div v-for="[key,label,max] in fields" :key="key" class="mr-correction-field">
      <label :for="'mr-correct-'+key">{{label}}</label>
      <el-input :id="'mr-correct-'+key" v-model="f.correction[key]" type="textarea" :rows="2" :maxlength="max" :disabled="f.correcting"/>
     </div>
     <div class="mr-correction-field">
      <label for="mr-correct-note">更正说明</label>
      <el-input id="mr-correct-note" v-model="f.correction.note" type="textarea" :rows="2" maxlength="500" :disabled="f.correcting"/>
     </div>
     <el-alert v-if="f.correctionError" :title="f.correctionError" type="error" :closable="false"/>
     <div class="mr-completion-actions">
      <el-button :disabled="f.correcting" @click="f.cancelCorrection">取消</el-button>
      <el-button type="primary" native-type="submit" :loading="f.correcting">保存更正</el-button>
     </div>
    </form>
    <section v-else class="mr-detail-process" aria-label="维修经过">
     <template v-for="[key,label] in fields" :key="key"><article v-if="r[key]"><h3>{{label}}</h3><p>{{r[key]}}</p></article></template>
    </section>
    <section v-if="r.completion" class="mr-completion-receipt"><h3>修复确认</h3><p>{{r.completion.note}}</p><small>{{r.completion.actorName}} · {{formatTime(r.completion.completedAt)}}</small></section>
    <section v-if="r.photos.length" class="mr-detail-evidence"><h3>现场照片 <span>{{r.photos.length}} 张</span></h3><div class="mr-evidence-grid"><el-image v-for="(p,index) in r.photos" :key="p.id" :src="f.photoUrls[p.id]" :preview-src-list="r.photos.map(p=>f.photoUrls[p.id]||'')" :initial-index="index" fit="cover" preview-teleported :alt="'维修现场照片'+(index+1)"><template #error><span>照片加载中或加载失败</span></template></el-image></div></section>
    <section v-if="r.references?.length" class="mr-detail-evidence">
     <h3>参考来源</h3>
     <details v-for="source in r.references" :key="source.kind" class="mr-reference-source">
      <summary>{{source.title}} · <small>{{sourceMeta(source)}}</small></summary>
      <MaintenanceReferenceText :source="source" />
     </details>
    </section>
    <section v-if="r.corrections?.length" class="mr-detail-evidence">
     <h3>更正记录 <span>{{r.corrections.length}} 次</span></h3>
     <details v-for="entry in r.corrections" :key="entry.revision" class="mr-correction-history">
      <summary>{{entry.actorName}} · <small>{{formatTime(entry.correctedAt)}}</small></summary>
      <p>{{entry.note}}</p>
      <template v-for="[key,label] in fields" :key="key">
       <template v-if="entry.changes[key]">
        <h4>{{label}}</h4>
        <dl><dt>修改前</dt><dd>{{entry.changes[key].before}}</dd><dt>修改后</dt><dd>{{entry.changes[key].after}}</dd></dl>
       </template>
      </template>
     </details>
    </section>
    <p class="mr-detail-attribution">{{r.actorName}} 填报<span v-if="r.createdAt"> · {{formatTime(r.createdAt)}}</span></p>
    <section v-if="r.result==='temporary'&&f.completionOpen&&!f.correction&&!cloneOpen" class="mr-followup is-editing">
     <form @submit.prevent="f.completeRepair"><h3>确认已修复</h3><label for="mr-completion-note">补充最终处理措施和验证结果</label><el-input id="mr-completion-note" v-model="f.completionNote" type="textarea" :rows="3" maxlength="2000" show-word-limit :disabled="f.completing" placeholder="例如：已更换损坏接头，连续试运行无报警。"/><el-alert v-if="f.completionError" :title="f.completionError" type="error" :closable="false"/><div class="mr-completion-actions"><el-button :disabled="f.completing" @click="f.completionOpen=false">稍后处理</el-button><el-button type="primary" native-type="submit" :loading="f.completing">提交修复确认</el-button></div></form>
    </section>
   </template>
   <el-empty v-else-if="!f.detailLoading" description="暂时无法读取维修详情" :image-size="60"/>
  </div>
  <template v-if="showActions" #footer>
   <div class="mr-detail-actions">
    <el-button v-if="f.context?.canDelete" type="danger" plain :loading="f.deleting" @click="f.removeRecord">删除记录</el-button>
    <el-button v-if="f.context?.canWrite&&!(r.workshopCode==='qu_making'&&r.type==='other')" :disabled="f.deleting" @click="openClone">照此新建</el-button>
    <el-button v-if="r.canCorrect" :disabled="f.deleting" @click="openCorrection">更正本条</el-button>
    <el-button v-if="canComplete" type="primary" :disabled="f.deleting" @click="openCompletion">确认已修复</el-button>
   </div>
  </template>
 </el-dialog>
</template>
<script setup>
import {computed,nextTick,ref,watch} from 'vue'
import MaintenanceReferenceText from './MaintenanceReferenceText.vue'
import {maintenanceTypes as types,maintenanceResults as results,maintenanceLocation as location,maintenanceTextFields as fields,maintenanceSourceMeta as sourceMeta} from '../../utils/maintenance-records.mjs'
defineEmits(['standard'])
const props=defineProps({f:{type:Object,required:true}})
const r=computed(()=>props.f.detail)
async function openCompletion(){props.f.completionOpen=true;await nextTick();document.getElementById('mr-completion-note')?.focus()}
const cloneOpen=ref(false),cloneFields=ref([]),cloneHeading=ref(null)
const canComplete=computed(()=>r.value?.result==='temporary'&&r.value.canComplete)
const showActions=computed(()=>Boolean(r.value&&!props.f.correction&&!props.f.completionOpen&&!cloneOpen.value&&
 (props.f.context?.canDelete||props.f.context?.canWrite||r.value.canCorrect||canComplete.value)))
watch(()=>props.f.detailVisible,()=>{cloneOpen.value=false})
async function openClone(){
 cloneFields.value=fields.map(([key])=>key);cloneOpen.value=true
 await nextTick();cloneHeading.value?.focus()
}
async function openCorrection(){props.f.startCorrection();await nextTick();document.getElementById('mr-correct-fault')?.focus()}
function formatTime(value){const d=new Date(value);return Number.isNaN(d.getTime())?'':d.toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})}
</script>
<style src="./maintenance-detail.css"></style>
