<template>
 <section class="robot-data-table" :aria-label="signals?'I/O 信号':'RAPID 程序数据'">
  <div class="robot-data-tools">
   <label>查找<input v-model.trim="search" type="search" :placeholder="signals?'信号名、设备或标签':'变量名、类型或模块'"/></label>
   <label>类型<select v-model="type"><option value="">全部</option><option v-for="option in types" :key="option">{{option}}</option></select></label>
   <label v-if="signals && groups.length">I/O 设备<select v-model="group"><option value="">全部设备</option><option v-for="option in groups" :key="option">{{option}}</option></select></label>
   <label v-if="!signals && groups.length">任务 / 模块<select v-model="group"><option value="">全部模块</option><option v-for="option in groups" :key="option">{{option}}</option></select></label>
  </div>
  <p v-if="signals" class="robot-data-context">{{simulated?'值来自当前离线预演。设置的值在执行下一条指令或继续运行时应用。':'从 ABB 备份读取配置。运行值可在模型预演的 I/O 监视器查看。'}}</p>
  <div class="robot-data-scroll" tabindex="0">
   <table>
    <thead v-if="signals"><tr><th scope="col">名称</th><th scope="col">类型</th><th v-if="simulated" scope="col">模拟值</th><th v-if="simulated" scope="col">设定值</th><th scope="col">网络 / 设备</th><th scope="col">映射</th><th scope="col">标签</th></tr></thead>
    <thead v-else><tr><th scope="col">名称</th><th scope="col">声明</th><th scope="col">类型</th><th scope="col">任务 / 模块 / 例程</th><th scope="col">声明初值</th></tr></thead>
    <tbody>
     <tr v-for="row in visible" :key="row.fileId+':'+row.line+':'+row.name">
      <th scope="row"><button v-if="locate && row.fileId" class="robot-data-link" @click="$emit('locate',{fileId:row.fileId,startLine:row.line,endLine:row.line})">{{row.name}}</button><code v-else>{{row.name}}</code></th>
      <template v-if="signals">
       <td>{{row.type||'—'}}</td><td v-if="simulated"><output>{{row.value??'—'}}</output></td>
       <td v-if="simulated" class="robot-data-input">
        <select v-if="/^(DI|DO)$/.test(row.type)" :value="row.override??''" :disabled="disabled" :aria-label="'设定 '+row.name" @change="setValue(row,$event.target.value)"><option value="">自动</option><option value="0">0</option><option value="1">1</option></select>
        <input v-else type="number" :step="/^(GI|GO)$/.test(row.type)?1:'any'" :value="row.override??''" :disabled="disabled" :aria-label="'设定 '+row.name" placeholder="自动" @change="setValue(row,$event.target.value)"/>
       </td>
       <td>{{groupOf(row)||'—'}}</td><td>{{row.map??'—'}}</td><td>{{row.label||'—'}}</td>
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
  <footer v-if="filtered.length>pageSize"><span>{{page*pageSize+1}}–{{Math.min((page+1)*pageSize,filtered.length)}} / {{filtered.length}}</span><button :disabled="!page" @click="page--">上一页</button><button :disabled="(page+1)*pageSize>=filtered.length" @click="page++">下一页</button></footer>
 </section>
</template>

<script setup>
import {computed,ref,watch} from 'vue'
const props=defineProps({rows:{type:Array,default:()=>[]},signals:Boolean,simulated:Boolean,disabled:Boolean,locate:Boolean})
const emit=defineEmits(['locate','set-value'])
const search=ref(''),type=ref(''),group=ref(''),page=ref(0),pageSize=40
const groupOf=row=>(props.signals?[row.network,row.device]:[row.task,row.module||row.file]).filter(Boolean).join(' / ')
const types=computed(()=>[...new Set(props.rows.map(row=>row.type).filter(Boolean))].sort())
const groups=computed(()=>[...new Set(props.rows.map(groupOf).filter(Boolean))].sort())
const filtered=computed(()=>props.rows.filter(row=>
 (!type.value||row.type===type.value)&&(!group.value||groupOf(row)===group.value)&&
 [row.name,row.type,row.label,row.scope,groupOf(row)].filter(Boolean).some(text=>text.toLowerCase().includes(search.value.toLowerCase()))))
const visible=computed(()=>filtered.value.slice(page.value*pageSize,(page.value+1)*pageSize))
watch([search,type,group],()=>{page.value=0})
watch(()=>filtered.value.length,length=>{page.value=Math.min(page.value,Math.max(0,Math.ceil(length/pageSize)-1))})
function setValue(row,value){
 const number=value===''?undefined:Number(value)
 if(number===undefined||Number.isFinite(number))emit('set-value',row.name,number)
}
</script>

<style scoped>
.robot-data-table{min-width:0;display:flex;flex-direction:column;gap:10px;color:#253b49;font-size:13px}
.robot-data-tools{display:flex;flex-wrap:wrap;gap:8px 12px}
.robot-data-tools label{display:flex;align-items:center;gap:6px;min-width:0}
.robot-data-table input,.robot-data-table select{min-width:0;max-width:175px;padding:6px;border:1px solid #b8ccd6;border-radius:5px;background:white;color:inherit;font:inherit}
.robot-data-context,.robot-data-empty{margin:0;color:#4e6878}.robot-data-empty{padding:16px}
.robot-data-scroll{overflow:auto;max-height:54dvh;border:1px solid #d0dfe6;border-radius:7px}
.robot-data-table table{width:100%;border-collapse:separate;border-spacing:0;text-align:left;background:#fff}
.robot-data-table th,.robot-data-table td{border-bottom:1px solid #e1eaee;padding:8px;vertical-align:top}
.robot-data-table thead th{position:sticky;top:0;z-index:1;background:#eaf3f6;white-space:nowrap}
.robot-data-table tbody tr:nth-child(even){background:#f7fafb}
.robot-data-table th:first-child,.robot-data-table td:nth-child(2){white-space:nowrap}
.robot-data-table code,.robot-data-table output{font-family:Consolas,monospace}
.robot-data-table td code{white-space:pre-wrap;overflow-wrap:anywhere}
.robot-data-table .robot-data-link,.robot-data-table footer button{font:inherit;color:#126477;border:1px solid #c8dce4;background:#fff;border-radius:4px;padding:4px 8px;cursor:pointer}
.robot-data-table .robot-data-link{font-family:Consolas,monospace;padding:0;border:none;background:transparent;text-decoration:underline}
.robot-data-table footer{display:flex;align-items:center;justify-content:flex-end;gap:8px}
.robot-data-table footer button:disabled{opacity:.45;cursor:default}
.robot-data-input input{width:78px}.robot-data-table summary{cursor:pointer}
</style>
