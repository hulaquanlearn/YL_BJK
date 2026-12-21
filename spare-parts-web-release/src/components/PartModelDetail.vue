<template>
<section v-if="canReadDocuments || showVisual" class="part-model-detail">
  <router-link v-if="canReadDocuments" class="part-document-link" :to="documentsRoute">查找备件资料 <span>说明书 · 尺寸图 · 接线图</span></router-link>
  <component v-if="showVisual" :open="collapsible ? visualOpen : undefined" :is="collapsible ? 'details' : 'div'" :class="{'part-visual-details':collapsible}" @toggle="visualOpen=$event.target.open">
  <summary v-if="collapsible">{{ suppressEmptyVisual && !modelUrl ? '实物照片' : '模型与照片' }}</summary>
  <template v-if="!collapsible || visualOpen">
  <label v-if="variants.length" class="part-variant-choice">规格参考<select v-model="variantId"><option value="">当前绑定模型</option><option v-for="item in variants" :key="item.id" :value="item.id">{{item.model}} · {{item.quality}}</option></select></label>
  <div class="visual-grid">
    <section v-if="!suppressEmptyVisual || modelUrl" class="model-pane">
      <div v-if="modelUrl" class="model-evidence">
        <strong>{{ evidence.label }}</strong><span>{{ evidence.limit }}</span>
        <details v-if="evidence.basis"><summary>查看资料来源</summary>{{ evidence.basis }}</details>
      </div>
      <ModelPreview v-if="modelUrl" :model-url="modelUrl" :title="part?.categoryModelName || ''" :front-rotation-y="Number(part?.categoryFrontRotationY) || 0" :initial-angle="0.55" :height="compact ? '240px' : 'var(--part-preview-height, 430px)'" :object-only="compact" :scroll-friendly="!compact" :allow-unreviewed="true" />
      <div v-else class="visual-empty">{{ part?.categoryModelName ? '绑定模型待生成' : '此备件尚未绑定模型' }}</div>
      <details v-if="selectedVariant" class="reference-evidence"><summary>参考模型 · 查看资料范围</summary><p>{{selectedVariant.model}} · {{selectedVariant.quality}}</p><p>{{selectedVariant.confirmedDimensionsMm}}</p><p>{{selectedVariant.evidenceNote}}</p><p v-if="selectedVariant.unknown?.length">未核实：{{selectedVariant.unknown.join('、')}}</p></details>
      
      <p v-if="modelUrl && !compact">{{ part?.modelQuality || '外观示意' }}；未核实厂家尺寸的模型不用于安装校核。</p>
    </section>
    <section v-if="photoUrl" class="photo-pane">
      <h3>实物照片</h3>
      <p v-if="photoFailed" role="status">实物照片暂不可用</p>
      <button v-else ref="photoButton" type="button" class="part-photo" aria-label="查看备件实物照片" @click="photoOpen=true">
        <img :src="photoUrl" alt="" @error="photoFailed=true">
      </button>
      <el-image-viewer v-if="photoOpen" teleported :url-list="[photoUrl]" @close="closePhoto" />
    </section>
  </div>
  </template>
  </component>
</section>
</template>
<script setup>
import {computed,defineAsyncComponent,nextTick,ref,watch} from 'vue'
import {modelEvidence} from '../utils/model-evidence.mjs'
import {modelReview} from '../utils/model-observation.mjs'
import {displayedPartModel,partPhotoUrl,partModelStatus} from '../utils/bound-part-model.mjs'
import {partDocumentsRoute} from '../utils/spare-documents.mjs'
import {partModelVariants} from '../utils/part-model-variants.mjs'
import {getUser} from '../auth'
const ModelPreview=defineAsyncComponent(()=>import('./ModelPreview.vue'))
const props=defineProps({part:Object,compact:Boolean,collapsible:Boolean,inventoryReturn:String,suppressEmptyVisual:Boolean,initiallyOpen:Boolean,hideDocumentLink:Boolean})
const documentsRoute=computed(()=>props.hideDocumentLink ? undefined : partDocumentsRoute(props.part,getUser(),props.inventoryReturn))
const canReadDocuments=computed(()=>Boolean(documentsRoute.value))
const visualOpen=ref(props.initiallyOpen)
const variants=computed(()=>props.suppressEmptyVisual && !displayedPartModel(props.part) ? [] : partModelVariants(props.part))
const variantId=ref('')
const selectedVariant=computed(()=>variants.value.find(item=>item.id===variantId.value))
const modelUrl=computed(()=>selectedVariant.value?.url || displayedPartModel(props.part))
const evidence=computed(()=>modelEvidence(modelReview(modelUrl.value),partModelStatus(props.part),selectedVariant.value))
const photoUrl=computed(()=>partPhotoUrl(props.part))
const photoButton=ref(null)
const photoOpen=ref(false)
const photoFailed=ref(false)
const showVisual=computed(()=>!props.suppressEmptyVisual || Boolean(modelUrl.value || photoUrl.value))
function closePhoto(){
  photoOpen.value=false
  nextTick(()=>photoButton.value?.focus({preventScroll:true}))
}
watch(photoUrl,()=>{photoOpen.value=false;photoFailed.value=false})
watch(()=>[props.part?.id,displayedPartModel(props.part)],()=>{variantId.value=''})
</script>
<style>
.part-model-detail .model-evidence{margin:0 0 8px;display:flex;flex-wrap:wrap;align-items:center;gap:4px 9px;line-height:1.5;font-size:12px;color:#4c6172;overflow-wrap:anywhere}
.model-evidence strong{padding:3px 7px;border-radius:4px;background:#fff1d8;color:#78450c}
.model-evidence details{flex-basis:100%;color:#305b78}
.model-evidence summary{cursor:pointer;font-weight:600}
</style>
<style scoped>
.part-visual-details{margin-top:8px}
.part-visual-details>summary{cursor:pointer;padding:10px 12px;border:1px solid #dfe7ee;border-radius:10px;color:#38566c;font-weight:600}
.part-variant-choice{display:flex;align-items:center;gap:10px;margin-bottom:12px;font-size:13px;color:#476575;flex-wrap:wrap}.part-variant-choice select{flex:1;min-width:0;max-width:100%;min-height:44px;padding:8px;border:1px solid #c7dbe3;border-radius:8px;background:#fff;color:#294d60;font:inherit}
.part-document-link{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;min-height:44px;margin-bottom:12px;padding:8px 12px;background:#f3f8fa;border:1px solid #dce9ed;border-radius:8px;color:#236176;text-decoration:none;font-size:14px}.part-document-link span{font-size:12px;color:#64748b}
.part-model-detail{margin:16px 0}.visual-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:16px}.visual-grid section{min-width:0}.photo-pane{padding:14px;border:1px solid #e3e8ef;border-radius:12px;background:#fff}h3{font-size:14px;margin:0 0 12px}.part-photo{display:block;width:100%;height:240px;padding:0;border:0;border-radius:6px;background:#f7f9fc;cursor:zoom-in}.part-photo img{display:block;width:100%;height:100%;object-fit:contain}.part-photo:focus-visible{outline:2px solid #236176;outline-offset:3px}.visual-empty{height:260px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;color:#64748b;background:#f7f9fc;border-radius:8px}.reference-evidence{margin-top:10px;padding:10px 12px;background:#f3f8fa;border-radius:8px;color:#476575;font-size:12px;overflow-wrap:anywhere}.reference-evidence summary{cursor:pointer;min-height:24px;line-height:24px}p{font-size:12px;color:#64748b;line-height:1.7;margin:8px 0 0}
</style>
