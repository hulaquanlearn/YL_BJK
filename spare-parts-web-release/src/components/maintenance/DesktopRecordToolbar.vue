<template>
 <div class="desktop-record-toolbar">
  <div class="record-toolbar-selection">
   <div class="record-toolbar-week">
    <el-button text aria-label="上一周" @click="$emit('shift-week',-7)"><el-icon><ArrowLeft/></el-icon></el-button>
    <label><span>{{weekLabel}}</span><input type="date" aria-label="选择统计周" :value="from" @change="$emit('select-week',$event.target.value)"/></label>
    <el-button text aria-label="下一周" @click="$emit('shift-week',7)"><el-icon><ArrowRight/></el-icon></el-button>
   </div>
   <div class="record-toolbar-types" role="group" :aria-label="typeLabel">
    <button v-for="(label,key) in types" :key="key" type="button" :aria-pressed="selectedType===key" @click="$emit('select-type',key)">{{label}}</button>
   </div>
  </div>
  <slot name="filters" />
  <div class="record-toolbar-actions">
   <slot name="actions" />
  </div>
 </div>
</template>

<script setup>
defineProps({weekLabel:String,from:String,types:Object,selectedType:String,typeLabel:String})
defineEmits(['shift-week','select-week','select-type'])
</script>

<style scoped>
.desktop-record-toolbar{--el-color-primary:#6059ac;--el-color-primary-light-3:#8b86c4;--el-color-primary-light-9:#f0effa;display:flex;align-items:center;flex-wrap:wrap;gap:10px 12px;margin-bottom:16px}
.record-toolbar-selection{display:flex;align-items:center;flex-wrap:wrap;gap:8px 12px}
.record-toolbar-week{display:flex;align-items:center;height:34px;border:1px solid #dce2e9;border-radius:6px;background:#fff}
.record-toolbar-week>.el-button{margin:0;padding:8px}
.record-toolbar-week label{position:relative;cursor:pointer;white-space:nowrap;min-width:114px;text-align:center;font-size:14px}
.record-toolbar-week input{position:absolute;inset:0;width:100%;opacity:0;cursor:pointer}
.record-toolbar-week label:focus-within{outline:2px solid #6059ac;outline-offset:2px;border-radius:4px}
.record-toolbar-types{display:flex;align-items:center;gap:3px}
.record-toolbar-types button{border:0;border-radius:5px;background:transparent;color:#657184;font:inherit;font-size:14px;padding:8px 12px;white-space:nowrap;cursor:pointer}
.record-toolbar-types button[aria-pressed=true]{background:#eeedf8;color:#6059ac;font-weight:650}
.record-toolbar-types button:focus-visible{outline:2px solid #6059ac;outline-offset:-2px}
.desktop-record-toolbar>:deep(.record-toolbar-filters){display:flex;flex:1 1 390px;align-items:center;flex-wrap:wrap;gap:8px;min-width:0}
.record-toolbar-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-inline-start:auto}
.record-toolbar-actions>:deep(.el-button){min-width:78px;margin:0;gap:4px}
</style>

<style>
.maintenance-page.desktop-record-panel{box-sizing:border-box;max-width:1520px;margin:0 auto;padding:18px 22px 28px;border:1px solid #e2e8ef;border-radius:12px;background:#fff}
.record-toolbar-search{flex:0 1 360px;min-width:min(100%,180px)}
.record-search-icon{display:inline-grid;place-items:center;width:22px;height:24px;padding:0;border:0;border-radius:4px;background:transparent;color:#64748b;font-size:16px;cursor:pointer}
.record-search-icon:hover,.record-search-icon:focus-visible{color:#6059ac}
.record-search-icon:focus-visible,.record-filter-toggle:focus-visible{outline:2px solid #6059ac;outline-offset:2px}
.record-filter-toggle{display:inline-flex;align-items:center;justify-content:center;gap:5px;min-height:32px;padding:0 12px;border:1px solid #dce2e9;border-radius:6px;background:#fff;color:#56657a;font:inherit;font-size:14px;white-space:nowrap;cursor:pointer}
.record-filter-toggle:hover,.record-filter-toggle[aria-expanded=true],.record-filter-toggle.is-active{border-color:#bcb7df;background:#f5f3fb;color:#6059ac}
.record-filter-dot{width:5px;height:5px;border-radius:50%;background:currentColor;flex:none}
.record-filter-actions{display:flex;justify-content:flex-end;align-items:center;flex-wrap:wrap;gap:8px;margin-top:4px}
.record-filter-actions>.el-button{margin:0}
.record-filter-actions>.el-button:first-child{margin-inline-end:auto}
.desktop-record-footer{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-top:14px}
.desktop-record-stats{display:flex;align-items:center;flex-wrap:wrap;gap:10px 24px;font-size:12px;color:#758093}
.desktop-record-stats>span:first-child,.desktop-record-stats strong{color:#536177;font-weight:650}
.desktop-record-stats strong{margin-inline:3px}
.desktop-record-footer>.el-pagination{margin-inline-start:auto}
@media(max-width:760px){.maintenance-page.desktop-record-panel{padding:14px 12px 22px}}
</style>
