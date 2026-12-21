<template>
  <section class="panel fire-section" v-loading="f.issuesLoading">
    <form class="fire-filter-row" @submit.prevent="f.loadIssues(true)">
      <FireSectionFilter />
      <el-select v-model="f.issueQuery.areaId" clearable placeholder="全部区域" aria-label="异常区域"><el-option v-for="a in f.areas" :key="a.id" :label="a.name" :value="a.id" /></el-select>
      <el-input v-model="f.issueQuery.q" placeholder="搜索器材编码或异常内容" aria-label="搜索异常" clearable />
      <div class="fire-issue-actions">
        <el-button native-type="submit">查询</el-button>
        <el-button type="primary" plain :icon="Download" :loading="f.exporting" :disabled="!f.permissions.canRead" @click="f.exportIssues()">导出异常记录</el-button>
      </div>
    </form>
    <FireExportStatus @retry="f.exportIssues()" />
    <el-alert v-if="f.issuesError" :title="f.issuesError" type="error" :closable="false" />
    <el-table class="web-data-table" :data="f.issueRows" empty-text="当前条件暂无异常记录">
      <el-table-column label="器材 / 位置" min-width="260"><template #default="{row}"><strong>{{ row.assets?.map(a=>a.code || a.name).filter(Boolean).join('、') || row.pointSnapshot?.code }}</strong><small class="table-secondary">{{ row.pointSnapshot?.sectionName || '未分工段' }} · {{ row.pointSnapshot?.areaName }} · {{ row.pointSnapshot?.location || row.pointSnapshot?.name }}</small></template></el-table-column>
      <el-table-column label="异常情况" min-width="280"><template #default="{row}">{{ fireIssueProblem(row.remark) }}</template></el-table-column>
      <el-table-column prop="actorName" label="点检人" width="116" />
      <el-table-column label="点检时间" width="178" class-name="table-date"><template #default="{row}">{{ row.actualCheckedAt ? f.time(row.actualCheckedAt) : '—' }}</template></el-table-column>
      <el-table-column label="详情" width="128" align="center" class-name="fire-table-action"><template #default="{row}"><el-button link type="primary" @click="f.openPoint(row.pointId,'issues')">查看记录</el-button></template></el-table-column>
    </el-table>
    <div v-if="f.issueTotal>f.issueQuery.pageSize" class="pagination-bar"><el-pagination v-model:current-page="f.issueQuery.page" :page-size="f.issueQuery.pageSize" :total="f.issueTotal" layout="total, prev, pager, next" @current-change="f.loadIssues()" /></div>
  </section>
</template>
<script setup>
import {fireIssueProblem} from '../../utils/fire-issue-problem.mjs'
import FireSectionFilter from './FireSectionFilter.vue'
import FireExportStatus from './FireExportStatus.vue'
import { Download } from '@element-plus/icons-vue'
import { inject } from 'vue'
const f=inject('fireInspection')
</script>

<style scoped>
.fire-issue-actions {
  display: flex;
  flex: none;
  gap: 10px;
  margin-inline-start: auto;
}
.fire-issue-actions :deep(.el-button + .el-button) { margin-inline-start: 0; }
</style>
