<template>
  <div class="fire-mobile">
    <el-alert v-if="f.dashboardError" :title="'进度读取失败：'+f.dashboardError" type="warning" :closable="false" />
    <el-alert v-if="f.pageError || listError" :title="f.pageError || listError" type="error" :closable="false" />
    <FirePhotoRecognition />
    <div class="mobile-list-heading">
      <h3 :title="f.selectedCycle?.name">{{ inspectionTitle }}</h3>
      <div v-if="canExport" class="mobile-list-actions">
        <el-button class="app-export-action" text :loading="f.exporting" :aria-label="exportLabel + '（Excel）'" @click="exportRecords">
          <el-icon v-if="!f.exporting"><Download /></el-icon>导出
        </el-button>
      </div>
    </div>
    <div class="mobile-section-filter"><FireSectionFilter /></div>
    <template v-if="f.query.cycleId">
      <div class="mobile-status-tabs" role="group" aria-label="点检设备状态"><button type="button" :class="{active:f.query.status==='pending'}" @click="f.setStatus('pending')">未点检 <span class="pending-text">{{ pendingCount }}</span></button><button type="button" :class="{active:f.query.status==='checked'}" @click="f.setStatus('checked')">已点检 <span class="checked-text">{{ checkedCount }}</span></button><button type="button" :class="{active:f.query.status==='abnormal'}" @click="f.setStatus('abnormal')">异常记录 <span>{{ f.issuesError || f.issuesLoading ? '—' : (f.issueTotal ?? '—') }}</span></button></div>
      <form v-if="f.query.status!=='abnormal'" class="mobile-search" @submit.prevent="f.loadPoints"><el-input v-model="f.query.q" placeholder="搜索器材编码或位置" aria-label="查找点检设备" clearable /><el-button native-type="submit">查询</el-button></form>
      <FireExportStatus v-if="canExport && (f.exporting || f.exportError)" @retry="exportRecords" />
      <div v-loading="f.query.status==='abnormal'?f.issuesLoading:f.loading" class="mobile-asset-list">
        <template v-if="f.query.status==='abnormal'"><AppFireIssueCard v-for="issue in f.issueRows" :key="issue.id" :issue="issue" @open="assetId=>f.openPoint(issue.pointId,'issues',assetId)" /><el-empty v-if="!f.issuesLoading&&!listError&&!f.pageError&&!f.issueRows.length" description="暂无异常记录" /></template>
        <template v-else><button v-for="entry in pageEntries" :key="entry.asset.id" type="button" :aria-label="(entry.asset.code||entry.asset.name)+' · '+f.typeName(entry.asset.type)+' · '+(entry.asset.inspectionStatus==='checked'?'已点检':'未点检')" class="app-fire-asset" @click="f.openPoint(entry.point.id,undefined,entry.asset.id)"><div><header><strong>{{entry.asset.code || entry.asset.name || '未编业务号'}}</strong><span class="point-state" :class="entry.asset.inspectionStatus==='checked'?'checked':'pending'">{{entry.asset.inspectionStatus==='checked'?'已点检':'未点检'}}</span></header><span>{{f.typeName(entry.asset.type)}}<template v-if="entry.asset.lastCheckedAt && f.query.status==='checked'"> · {{f.time(entry.asset.lastCheckedAt)}}</template></span><p>{{entry.point.sectionName || '未分工段'}} · {{entry.point.areaName}} · {{f.location(entry.point)||entry.point.name}}</p></div><el-icon><ArrowRight/></el-icon></button><el-empty v-if="!f.loading&&!listError&&!f.pageError&&!entries.length" :description="f.query.status==='checked'?'暂无已点检记录':'当前没有未点检设备'" /></template>
      </div>
      <div class="pagination-bar"><el-pagination v-if="entries.length>24 && f.query.status!=='abnormal'" v-model:current-page="page" :page-size="24" :total="entries.length" layout="prev, pager, next" :pager-count="5" /><el-pagination v-if="f.query.status==='abnormal'&&f.issueTotal>f.issueQuery.pageSize" v-model:current-page="f.issueQuery.page" :page-size="f.issueQuery.pageSize" :total="f.issueTotal" layout="prev, pager, next" :pager-count="5" @current-change="f.loadIssues()" /></div>
    </template>
  </div>
</template>
<script setup>
import { computed, inject, ref, watch } from 'vue'
import { fireMobileAssets, firePage } from '../utils/fire-inspection.mjs'
import { isInstalledRecordApp } from '../utils/maintenance-records.mjs'
import FireExportStatus from '../components/fire/FireExportStatus.vue'
import FireSectionFilter from '../components/fire/FireSectionFilter.vue'
import FirePhotoRecognition from '../components/fire/FirePhotoRecognition.vue'
import AppFireIssueCard from './AppFireIssueCard.vue'
import { useAppPullRefresh } from './pull-refresh.mjs'
const f=inject('fireInspection'),page=ref(1)
const listError=computed(()=>f.query.status==='abnormal'?f.issuesError:f.listError)
const inspectionTitle=computed(()=>!f.selectedCycle?.inspectionMonth||f.selectedCycle.inspectionMonth===f.photoRecognition.periodMonth?`${f.photoRecognition.periodMonth?.slice(0,4)||''}年${Number(f.photoRecognition.periodMonth?.slice(5))||''}月点检`:`${f.selectedCycle.name||f.selectedCycle.inspectionMonth}设备`)
const entries=computed(()=>fireMobileAssets(f.points,f.query.status)),pageEntries=computed(()=>firePage(entries.value,page.value,24))
const pendingCount=computed(()=>fireMobileAssets(f.points,'pending').length),checkedCount=computed(()=>fireMobileAssets(f.points,'checked').length)
const installedApp = isInstalledRecordApp()
const exportLabel = installedApp ? '导出异常记录' : '导出点检记录'
const canExport = computed(() => f.query.cycleId && f.query.status === (installedApp ? 'abnormal' : 'checked') && f.permissions.canRead &&
  globalThis.window?.__wxjs_environment !== 'miniprogram')
useAppPullRefresh(() => f.reload(), {
  enabled: () => Boolean(f.query.cycleId || f.pageError),
  blocked: () => Boolean(f.loading || f.dashboardLoading || f.issuesLoading || f.exporting || f.detailVisible || 
    f.busy ||  f.recognitionBusy || f.recognitionSaving || f.hasUnsubmitted)
})
function exportRecords() {
  if (installedApp) return f.exportRecords({ result: 'abnormal' })
  return f.exportRecords({ q: f.query.q.trim() || undefined })
}
watch(()=>[f.query.status,f.query.sectionName,f.points],()=>{page.value=1})
</script>
<style scoped>
.mobile-list-actions {
  display: flex;
  align-items: center;
  flex: none;
  gap: 2px;
}
#app .mobile-list-actions > .el-button {
  min-width: 44px;
  min-height: 44px;
  margin: 0;
  padding: 8px;
}
</style>
