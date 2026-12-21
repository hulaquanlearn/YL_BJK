<template>
 <article class="app-fire-issue">
  <header><div class="app-issue-problem"><span>异常项</span><strong>{{ problem }}</strong></div></header>
  <dl><div v-if="reporter"><dt>点检人</dt><dd>{{ reporter }}</dd></div><div><dt>点检时间</dt><dd>{{ issue.actualCheckedAt ? f.time(issue.actualCheckedAt) : '—' }}</dd></div></dl>
  <p>{{ issue.source==='ai_photo' ? '消防检查卡' : '异常现场照片' }}<span v-if="!originalPhotos.length"> · 暂无照片</span></p>
  <div v-if="originalPhotos.length" class="fire-photo-grid"><FirePreviewImage v-for="photo in originalPhotos" :key="photo.id" :src="f.photoUrls[photo.id]" :preview-src-list="originalPhotos.map(p=>f.photoUrls[p.id]).filter(Boolean)" fit="cover" /></div>
 </article>
</template>
<script setup>
import FirePreviewImage from '../components/fire/FirePreviewImage.vue'
import {computed,inject} from 'vue'
import {fireIssueOriginalPhotos,fireIssueProblem} from '../utils/fire-issue-problem.mjs'
const props=defineProps({issue:{type:Object,required:true}}),f=inject('fireInspection')
const problem=computed(()=>fireIssueProblem(props.issue.remark))
const reporter=computed(()=>props.issue.events?.[0]?.actorName || props.issue.actorName || '')
const originalPhotos=computed(()=>fireIssueOriginalPhotos(props.issue))
</script>
<style scoped>
.app-fire-issue{border:1px solid #e3e9ef;border-radius:12px;padding:14px;margin:0 0 12px;color:#2e4558}.app-fire-issue>header{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}.app-issue-problem{display:grid;gap:3px;min-width:0}.app-issue-problem>span{font-size:12px;color:#8b99a5}.app-issue-problem>strong{font-size:15px;font-weight:650;line-height:1.5;overflow-wrap:anywhere}.app-fire-issue dl{display:grid;gap:8px;margin:14px 0 0;font-size:12px;line-height:1.6}.app-fire-issue dl>div{display:grid;grid-template-columns:62px minmax(0,1fr);gap:6px}.app-fire-issue dt{color:#8b99a5}.app-fire-issue dd{margin:0;overflow-wrap:anywhere;color:#63798b}.app-fire-issue :deep(.fire-photo-grid){gap:8px;margin-top:12px}.app-fire-issue :deep(.el-image){width:88px;height:72px;border-radius:8px}
</style>
