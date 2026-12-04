<template>
  <div class="fire-export-status" :class="{ 'fire-export-active': statusText || f.exportError }">
    <div class="fire-export-message">
      <p role="status">{{ statusText }}</p>
      <progress v-if="showPercent" :value="f.exportProgress" max="100" aria-label="Excel 接收进度" />
      <p v-if="f.exportError" role="alert">{{ f.exportError }}</p>
    </div>
    <el-button v-if="f.exporting" @click="f.stopRecordsExport">取消导出</el-button>
    <el-button v-else-if="f.exportError || f.exportPhase === 'cancelled'" @click="$emit('retry')">重试导出</el-button>
  </div>
</template>

<script setup>
import { computed, inject } from 'vue'

defineEmits(['retry'])
const f = inject('fireInspection')
const showPercent = computed(() => f.exportPhase === 'receiving' && f.exportProgress != null)
const statusText = computed(() => {
  switch (f.exportPhase) {
    case 'generating': return '正在生成 Excel…'
    case 'receiving': return showPercent.value ? `正在接收文件 ${f.exportProgress}%` : '正在接收 Excel 文件…'
    case 'download': return '已开始下载'
    case 'cancelled': return '已取消导出'
    default: return ''
  }
})
</script>

<style scoped>
.fire-export-active {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  margin-bottom: 12px;
  padding: 8px 12px;
  border: 1px solid #dfe5ef;
  border-radius: 8px;
  background: #f7f9fc;
}
.fire-export-message { flex: 1; min-width: 0; }
.fire-export-message p { margin: 0; font-size: 13px; line-height: 1.5; }
.fire-export-message p[role="alert"] { color: #a12634; }
.fire-export-message progress { width: min(100%, 240px); height: 8px; accent-color: #625bbb; }
.fire-export-status :deep(.el-button) { min-height: 44px; margin: 0; }
</style>
