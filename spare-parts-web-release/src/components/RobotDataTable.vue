<template>
 <section class="robot-data-table" :aria-label="signals?'I/O 信号':'RAPID 程序数据'">
  <div class="robot-data-tools">
   <label>查找<input v-model.trim="search" type="search" :placeholder="signals?'信号名、含义或设备':'变量名、类型或模块'"/></label>
   <label>类型<select v-model="type"><option value="">全部</option><template v-if="signals"><option value=":input">机器人输入</option><option value=":output">机器人输出</option></template><option v-for="option in types" :key="option">{{option}}</option></select></label>
   <label v-if="signals && groups.length">I/O 设备<select v-model="group"><option value="">全部设备</option><option v-for="option in groups" :key="option">{{option}}</option></select></label>
   <label v-if="!signals && groups.length">任务 / 模块<select v-model="group"><option value="">全部模块</option><option v-for="option in groups" :key="option">{{option}}</option></select></label>
   <label v-if="waitingCount" class="robot-data-wait-filter"><input v-model="waitingOnly" type="checkbox"/>仅等待信号</label>
  </div>
  <div ref="viewport" class="robot-data-scroll" tabindex="0">
   <table>
    <thead v-if="signals"><tr><th scope="col">名称</th><th scope="col">信号含义</th><th scope="col">类型</th><th v-if="simulated" scope="col">模拟值</th><th v-if="diagnosis" scope="col">设定值</th><th v-if="showPlc" scope="col">PLC 地址</th><th scope="col">网络 / 设备</th><th scope="col" title="ABB 备份 DeviceMap 位偏移">映射</th></tr></thead>
    <thead v-else><tr><th scope="col">名称</th><th scope="col">声明</th><th scope="col">类型</th><th scope="col">任务 / 模块 / 例程</th><th scope="col">声明初值</th></tr></thead>
    <tbody v-for="block in visibleGroups" :key="block.device+':'+block.direction">
     <tr v-if="signals" class="robot-data-group"><th scope="rowgroup" :colspan="5 + Number(simulated) + Number(diagnosis) + Number(showPlc)">{{directionLabels[block.direction]}}<span v-if="!block.device"> · 未绑定设备</span><span v-else-if="showPlc && block.direction!=='other'"> · {{block.direction==='input'?'PLC 输出':'PLC 输入'}}</span></th></tr>
     <tr v-for="row in block.rows" :key="row.fileId+':'+row.line+':'+row.name" :class="{'robot-data-waiting':row.waiting}">
      <th scope="row"><button v-if="locate && row.fileId" class="robot-data-link" @click="$emit('locate',{fileId:row.fileId,startLine:row.line,endLine:row.line})">{{row.name}}</button><code v-else>{{row.name}}</code></th>
      <template v-if="signals">
       <td class="robot-data-meaning">{{row.meaning||'—'}}</td>
       <td>{{row.type||'—'}}</td>
       <td v-if="simulated"><output>{{row.value==null?'—':programSignalValue(row,row.value,signalProfile)}}</output><small v-if="row.waiting" class="robot-data-wait-status">等待<span v-if="row.waiting.operator"> {{row.waiting.operator}} {{row.waiting.expected}}</span></small></td>
       <td v-if="diagnosis" class="robot-data-input">
        <template v-if="simulated && abbSignalDirection(row.type)==='input'">
         <select v-if="row.type==='DI'" :value="row.override??''" :aria-label="'设定 '+row.name" @change="setValue(row,$event.target.value)"><option value="">不指定</option><option value="0">{{programSignalValue(row,0,signalProfile)}}</option><option value="1">{{programSignalValue(row,1,signalProfile)}}</option></select>
         <input v-else type="number" :step="row.type==='GI'?1:'any'" :value="row.override??''" :aria-label="'设定 '+row.name" placeholder="不指定" @change="setValue(row,$event.target.value,$event.target)"/>
        </template>
        <span v-else>{{row.override??'—'}}</span>
       </td>
       <td v-if="showPlc" class="robot-data-plc" :title="row.plc?.detail"><code>{{row.plc?.address||'—'}}</code><small v-if="row.plc?.note" class="robot-data-wait-status">{{row.plc.note}}</small></td>
       <td>{{groupOf(row)||'—'}}</td><td>{{String(row.map??'')||'—'}}</td>
      </template>
      <template v-else>
       <td>{{row.storage}}</td><td><code>{{row.type}}{{row.dimensions}}</code></td>
       <td>{{groupOf(row)}}<span v-if="row.scope"> / {{row.scope}}</span></td>
       <td><details v-if="row.initial?.length>85"><summary>{{row.initial.slice(0,72)}}…</summary><code>{{row.initial}}</code></details><code v-else>{{row.initial||'—'}}</code></td>
      </template>
     </tr>
    </tbody>
   </table>
   <p v-if="!visible.length" class="robot-data-empty">{{rows.length?'未找到匹配项':signals?'备份中没有可读取的 I/O 信号':'备份中没有可读取的数据声明'}}</p>
  </div>
  <footer><span>共 {{filtered.length}} {{signals?'个信号':'条数据'}}</span><slot name="actions"/><el-pagination v-if="filtered.length>pageSize" v-model:current-page="page" layout="pager" :page-size="pageSize" :total="filtered.length" :pager-count="5"/></footer>
 </section>
</template>

<script setup>
import {computed,ref,watch} from 'vue'
import {groupAbbSignals,abbSignalDirection} from '../utils/abb-program-inspection.mjs'
import {programSignalLabel,programSignalValue} from '../utils/abb-signal-display.mjs'
const props=defineProps({rows:{type:Array,default:()=>[]},signals:Boolean,simulated:Boolean,diagnosis:Boolean,locate:Boolean,signalProfile:String})
const emit=defineEmits(['locate','set-value'])
const search=ref(''),type=ref(''),group=ref(''),waitingOnly=ref(false),page=ref(1),pageSize=40,viewport=ref(null)
const directionLabels={input:'机器人输入',output:'机器人输出',other:'其他信号'}
const groupOf=row=>(props.signals?[row.network,row.device]:[row.task,row.module||row.file]).filter(Boolean).join(' / ')
const types=computed(()=>[...new Set(props.rows.map(row=>row.type).filter(Boolean))].sort())
const groups=computed(()=>[...new Set(props.rows.map(groupOf).filter(Boolean))].sort())
const showPlc=computed(()=>props.signals&&props.rows.some(row=>row.plc))
const rowsWithMeaning=computed(()=>props.signals?props.rows.map(row=>({...row,meaning:programSignalLabel(row,props.signalProfile)})):props.rows)
const waitingCount=computed(()=>props.rows.filter(row=>row.waiting).length)
const filtered=computed(()=>rowsWithMeaning.value.filter(row=>
 (!waitingOnly.value||row.waiting)&&(!type.value||row.type===type.value||`:${abbSignalDirection(row.type)}`===type.value)&&(!group.value||groupOf(row)===group.value)&&
 [row.name,row.type,row.meaning,row.label,row.scope,row.plc?.address,groupOf(row)].filter(Boolean).some(text=>text.toLowerCase().includes(search.value.toLowerCase()))))
const ordered=computed(()=>props.signals?groupAbbSignals(filtered.value).flatMap(block=>block.rows):filtered.value)
const visible=computed(()=>ordered.value.slice((page.value-1)*pageSize,page.value*pageSize))
const visibleGroups=computed(()=>props.signals?groupAbbSignals(visible.value):[{rows:visible.value}])
function resetScroll(){if(viewport.value)viewport.value.scrollTop=0}
watch([search,type,group,waitingOnly],()=>{page.value=1;resetScroll()})
watch(waitingCount,count=>{if(!count)waitingOnly.value=false})
watch(()=>filtered.value.length,length=>{page.value=Math.min(page.value,Math.max(1,Math.ceil(length/pageSize)))})
watch(page,resetScroll)
function setValue(row,value,field){
 if(field&&!field.validity.valid){field.reportValidity();field.value=row.override??'';return}
 const number=value===''?undefined:Number(value)
 if(number===undefined||Number.isFinite(number))emit('set-value',row.name,number)
}
</script>

<style scoped>
.robot-data-table{min-width:0;display:flex;flex-direction:column;gap:10px;color:#253b49;font-size:13px}
.robot-data-tools{display:flex;flex-wrap:wrap;gap:8px 12px}
.robot-data-tools label{display:flex;align-items:center;gap:6px;min-width:0}
.robot-data-table input,.robot-data-table select{min-width:0;max-width:175px;padding:6px;border:1px solid #b8ccd6;border-radius:5px;background:white;color:inherit;font:inherit}
.robot-data-empty{margin:0;padding:16px;color:#4e6878}
.robot-data-scroll{overflow:auto;max-height:54dvh;border:1px solid #d0dfe6;border-radius:7px}
.robot-data-table table{width:100%;border-collapse:separate;border-spacing:0;text-align:left;background:#fff}
.robot-data-table th,.robot-data-table td{border-bottom:1px solid #e1eaee;padding:8px;vertical-align:top}
.robot-data-table thead th{position:sticky;top:0;z-index:1;background:#eaf3f6;white-space:nowrap}
.robot-data-table tbody tr:nth-child(even){background:#f7fafb}
.robot-data-table .robot-data-group th{background:#f0f5f7;color:#4e6878;font-weight:600}
.robot-data-table tr.robot-data-waiting{background:#fff4df}
.robot-data-wait-status{display:block;color:#895412;white-space:nowrap}
.robot-data-table th[scope=row],.robot-data-meaning,.robot-data-plc{white-space:nowrap}
.robot-data-table code,.robot-data-table output{font-family:Consolas,monospace}
.robot-data-table td code{white-space:pre-wrap;overflow-wrap:anywhere}
.robot-data-table .robot-data-link{color:#126477;background:transparent;cursor:pointer}
.robot-data-table .robot-data-link{font-family:Consolas,monospace;padding:0;border:none;background:transparent;text-decoration:underline}
.robot-data-table footer{display:flex;align-items:center;justify-content:space-between;gap:8px}
.robot-data-table footer :deep(.el-pagination){margin-inline-start:auto}
.robot-data-input input{width:78px}.robot-data-table summary{cursor:pointer}
</style>
