<template>
  <section class="panel fire-section" v-loading="f.recordsLoading">
    <div class="record-states" role="group" aria-label="本月点检状态">
      <button v-for="item in states" :key="item.key" type="button" :aria-pressed="f.recordQuery.assetState===item.key" :disabled="f.exporting" @click="f.selectRecordState(item.key)">{{ item.label }}<b v-if="item.count!=null">{{ item.count }}</b></button>
    </div>
    <form class="fire-record-filters"  @submit.prevent="f.loadRecords(true)">
      <FireSectionFilter />
      <el-select v-model="f.recordQuery.areaId" @change="f.loadRecords(true)" clearable placeholder="全部区域" aria-label="记录区域"><el-option v-for="a in f.areas" :key="a.id" :label="a.name" :value="a.id" /></el-select>
      <el-select v-if="!pending && !abnormal" v-model="f.recordQuery.result" @change="f.loadRecords(true)" clearable placeholder="全部结果" aria-label="点检结果"><el-option label="正常" value="normal" /><el-option label="异常" value="abnormal" /></el-select>
      <el-input v-model="f.recordQuery.q" @clear="f.loadRecords(true)" :placeholder="pending?'器材编码或位置':'器材编码、位置或点检人'" aria-label="搜索点检记录" clearable />
      <div class="fire-record-actions">
        <el-button native-type="submit">查询</el-button>
        <el-button type="primary" plain :icon="Download" :loading="f.exporting" :disabled="!f.permissions.canRead||!f.query.cycleId" title="导出本月符合当前筛选条件的全部条目" @click="f.exportRecords()">{{ pending?'导出未点检清单':'导出筛选结果' }}</el-button>
      </div>
    </form>
    <FireExportStatus @retry="f.exportRecords()" />
    <el-alert v-if="f.recordsError" :title="f.recordsError" type="error" :closable="false" />
    <el-table class="web-data-table" :data="f.recordRows" empty-text="当前条件暂无点检记录">
      <el-table-column label="器材 / 点位" min-width="320"><template #default="{row}"><strong>{{ recordCodes(row) }}</strong><small class="table-secondary">{{ row.pointSnapshot?.sectionName || '未分工段' }} · {{ row.pointSnapshot?.areaName }} · {{ row.pointSnapshot?.location || row.pointSnapshot?.name || row.pointSnapshot?.code }}</small></template></el-table-column>
      <el-table-column label="点检状态" width="96" align="center"><template #default="{row}"><span class="point-state" :class="row.pending?'pending':'checked'">{{ row.pending?'未点检':'已点检' }}</span></template></el-table-column>
      <el-table-column v-if="!pending" label="检查结果" width="96" align="center"><template #default="{row}"><el-tag :type="row.result==='normal'?'success':'danger'">{{ f.resultName(row.result) }}</el-tag></template></el-table-column>
      <el-table-column v-if="!pending" prop="actorName" label="点检人" min-width="112" />
      <el-table-column v-if="!pending" label="点检时间" width="178" class-name="table-date"><template #default="{row}">{{ row.actualCheckedAt?f.time(row.actualCheckedAt):'—' }}</template></el-table-column>
      <el-table-column v-if="!pending" label="凭证" width="112" align="right"><template #default="{row}">{{ row.photos?.length || 0 }} 张照片</template></el-table-column>
      <el-table-column label="详情" width="88" align="center"><template #default="{row}"><el-button link type="primary" @click="row.pending?f.openPoint(row.pointId,'assets',row.assetId):f.openRecord(row)">查看</el-button></template></el-table-column>
    </el-table>
    <div v-if="f.recordTotal>f.recordQuery.pageSize" class="pagination-bar"><el-pagination v-model:current-page="f.recordQuery.page" :page-size="f.recordQuery.pageSize" :total="f.recordTotal" layout="total, prev, pager, next" @current-change="f.loadRecords()" /></div>
  </section>
</template>
<script setup>
import FireSectionFilter from './FireSectionFilter.vue'
import FireExportStatus from './FireExportStatus.vue'
import { inject,computed } from 'vue'
import { Download } from '@element-plus/icons-vue'
const f=inject('fireInspection')
const pending=computed(()=>f.recordQuery.assetState==='pending')
const abnormal=computed(()=>f.recordQuery.assetState==='abnormal')
const states=computed(()=>[
 {key:'',label:'全部记录'},
 {key:'checked',label:'已点检',count:f.dashboard?.overall?.checkedAssets},
 {key:'pending',label:'未点检',count:f.dashboard?.overall?.pendingAssets},
 {key:'abnormal',label:'异常',count:f.dashboard?.overall?.openIssues}
])
function recordCodes(record){return (record.items||[]).map(i=>i.assetSnapshot?.code||i.assetSnapshot?.name).filter(Boolean).join('、')||record.pointSnapshot?.code||'消防器材'}
</script>

<style scoped>
.record-states{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px}
.record-states button{font:inherit;color:#46546b;border:1px solid #dfe3eb;background:#fff;border-radius:8px;padding:8px 14px;cursor:pointer}
.record-states button[aria-pressed=true]{background:#f0f1ff;color:#494dbe;border-color:#989ce9;font-weight:600}
.record-states b{margin-left:8px;font-variant-numeric:tabular-nums}
.record-states button:nth-child(2) b{color:#067754}
.record-states button:nth-child(3) b,.record-states button:nth-child(4) b{color:#c93638}
.fire-section .fire-record-filters{display:flex;flex-wrap:wrap;gap:12px}
.fire-record-filters>:deep(.el-select){flex:1 1 130px}
.fire-record-filters>:deep(.el-input){flex:2 1 230px}
.fire-record-filters .fire-record-actions{width:auto}
</style>
