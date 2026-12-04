<template>
  <div class="app-count-orders">
    <section class="ico-toolbar" aria-label="盘点管理操作">
      <div class="ico-filters" role="group" aria-label="筛选盘点记录">
        <label class="ico-field" :class="{ 'ico-field-active': query.date }">
          <el-icon aria-hidden="true"><Calendar /></el-icon>
          <span>{{ query.date || '日期' }}</span>
          <input aria-label="筛选盘点日期" type="date" :value="query.date" @change="$emit('date', $event.target.value)" />
        </label>
        <label class="ico-field" :class="{ 'ico-field-active': query.status }">
          <span>{{ query.status || '状态' }}</span><el-icon aria-hidden="true"><ArrowDown /></el-icon>
          <select aria-label="筛选记录状态" :value="query.status" @change="$emit('status', $event.target.value)">
            <option value="">全部状态</option><option value="已完成">已完成</option><option value="历史未生效">历史未生效</option>
          </select>
        </label>
        <label v-if="isAdmin" class="ico-field" :class="{ 'ico-field-active': query.workshopCode }">
          <span>{{ query.workshopCode ? workshopName(query.workshopCode) : '车间' }}</span><el-icon aria-hidden="true"><ArrowDown /></el-icon>
          <select aria-label="筛选盘点车间" :value="query.workshopCode" @change="$emit('workshop', $event.target.value)">
            <option value="">全部车间</option><option v-for="item in workshops" :key="item.code" :value="item.code">{{ item.name }}</option>
          </select>
        </label>
        <span v-else class="ico-workshop">{{ workshopName(query.workshopCode) }}</span>
        <button v-if="hasFilters" class="ico-reset" type="button" aria-label="重置筛选" @click="$emit('reset')">重置</button>
      </div>
      <div v-if="$slots.monthExport" class="ico-export"><slot name="monthExport" /></div>
    </section>
    <el-alert v-if="error" :title="error" type="error" :closable="false"><el-button text @click="refresh()">重试</el-button></el-alert>
    <div class="ico-list" v-loading="loading" :aria-busy="loading" aria-label="盘点记录列表">
      <button v-for="row in rows" :key="row._id" type="button" class="ico-record" :aria-label="`查看${row.inventoryDate||''}${row.inventoryUser||''}盘点明细`" @click="$emit('detail',row)">
        <span class="ico-record-heading"><strong>{{ row.inventoryDate || '日期未记录' }}</strong><span class="ico-status" :class="{'ico-completed':completed(row)}">{{ completed(row)?'已完成':'历史未生效' }}</span></span>
        <span class="ico-meta">{{ workshopName(row.workshopCode) }} · {{ row.inventoryUser || '盘点人未记录' }}</span>
        <span class="ico-results">
          <span>盘点 <b>{{ row.count.rows.length }}</b> 项</span>
          <span v-if="row.gains" class="ico-gain">盘盈 {{ row.gains }} 项</span>
          <span v-if="row.losses" class="ico-loss">盘亏 {{ row.losses }} 项</span>
          <span v-if="row.count.unverifiedCount" class="ico-pending">待核实 {{ row.count.unverifiedCount }} 项</span>
          <span v-if="!row.count.rows.length" class="ico-muted">未记录明细</span>
          <span v-else-if="!row.count.differenceCount&&!row.count.unverifiedCount" class="ico-normal">账实一致</span>
        </span>
        <span v-if="row.inventoryRemark&&row.inventoryRemark!=='无说明'" class="ico-note">{{ row.inventoryRemark }}</span>
        <span class="ico-record-footer"><small>{{ row.inventoryNo || '单号未记录' }}</small><span>明细<el-icon><ArrowRight /></el-icon></span></span>
      </button>
      <el-empty v-if="!loading&&!error&&!rows.length" :description="hasFilters?'没有符合筛选条件的记录':'暂无盘点记录'" />
    </div>
    <div v-if="total>query.pageSize" class="ico-pagination"><el-pagination :current-page="query.page" :page-size="query.pageSize" :total="total" layout="prev, pager, next" :pager-count="5" @current-change="$emit('page',$event)" /></div>
  </div>
</template>
<script setup>
import { ArrowDown, ArrowRight, Calendar } from '@element-plus/icons-vue'
const props=defineProps({query:{type:Object,required:true},rows:{type:Array,default:()=>[]},total:Number,refresh:{type:Function,required:true},loading:Boolean,error:String,isAdmin:Boolean,hasFilters:Boolean,workshops:{type:Array,required:true}})
defineEmits(['status','date','workshop','reset','detail','page'])
const workshopName=code=>props.workshops.find(item=>item.code===code)?.name||code||'未记录车间'
const completed=row=>['已完成','已通过'].includes(row.approveStatus)
</script>
<style scoped>
.app-count-orders{color:#203449;min-width:0}
/* A fading loading mask must not become a touch target that disappears mid-pull. */
.ico-list :deep(.el-loading-fade-leave-active){pointer-events:none}
.ico-toolbar{display:flex;align-items:flex-start;gap:6px;margin-bottom:10px;border-bottom:1px solid #dfe6ed}
.ico-filters{display:flex;flex:1;flex-wrap:wrap;align-items:center;min-width:0;gap:0 8px}
.ico-field{position:relative;display:inline-flex;align-items:center;gap:4px;min-width:44px;max-width:100%;min-height:44px;padding:0 5px;border-radius:5px;color:#31475a;font-size:13px;font-weight:500;font-variant-numeric:tabular-nums}
.ico-field>span,.ico-workshop{overflow-wrap:anywhere}
.ico-field>.el-icon{flex:none;color:#66788b;font-size:12px}
.ico-field-active,.ico-field-active>.el-icon{color:#96314a}
.ico-field-active{font-weight:650}
.ico-field>input,.ico-field>select{position:absolute;inset:0;width:100%;height:100%;box-sizing:border-box;opacity:0;font:inherit;cursor:pointer}
.ico-field:focus-within,.ico-record:focus-visible,.ico-reset:focus-visible{outline:2px solid #a82f48;outline-offset:2px}
.ico-workshop{font-size:12px;color:#647588;padding-inline:5px}
.ico-reset{min-width:44px;min-height:44px;border:0;padding:0 5px;background:none;font:inherit;font-size:12px;cursor:pointer;color:#96314a}
.ico-export{display:flex;flex:none;align-items:center}
.ico-export::before{content:"";width:1px;height:16px;background:#d8e0e8;margin-inline-end:5px}
@media(max-width:360px){.ico-filters{column-gap:4px}}
.ico-list{display:grid;gap:8px;min-height:70px}
.ico-record{display:grid;gap:4px;width:100%;min-width:0;text-align:left;background:#fff;border:1px solid #e0e6ed;border-radius:10px;padding:10px 12px;color:inherit;font:inherit;cursor:pointer}
.ico-record:active{background:#fcf6f7}
.ico-record-heading,.ico-record-footer{display:flex;justify-content:space-between;align-items:center;gap:10px}
.ico-record-heading strong{min-width:0;font-size:15px;font-weight:650;line-height:22px;overflow-wrap:anywhere}
.ico-status{flex:none;font-size:11px;background:#f0f2f5;color:#5e7183;border-radius:5px;padding:3px 6px}
.ico-status.ico-completed{background:#eaf5ef;color:#26754e}
.ico-meta,.ico-note{font-size:12px;color:#647588;line-height:1.5;overflow-wrap:anywhere}
.ico-results{display:flex;align-items:baseline;gap:3px 12px;flex-wrap:wrap;line-height:20px;font-size:12px;color:#586e82}
.ico-results b{font-size:15px;color:#203449}
.ico-results .ico-gain{color:#9b631c}
.ico-results .ico-loss{color:#b03043}
.ico-results .ico-pending{color:#946019}
.ico-results .ico-normal{color:#24734d}
.ico-muted{color:#647588}
.ico-note{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.ico-record-footer{margin-top:2px;border-top:1px solid #edf0f3;padding-top:5px;font-size:12px;line-height:18px;color:#9b3048}
.ico-record-footer small{min-width:0;color:#647588;font-size:11px;overflow-wrap:anywhere}
.ico-record-footer>span{display:flex;align-items:center;gap:3px;flex:none}
.ico-pagination{display:flex;justify-content:center;margin-top:16px;overflow:auto}
</style>
