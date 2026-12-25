<script setup>
import {ref,computed,onMounted,onBeforeUnmount,watch,shallowRef} from 'vue'
import {Box,Connection,Monitor,FolderOpened,Document,Plus,Minus,RefreshLeft,RefreshRight,VideoPlay,SwitchButton,Check,Setting,Grid,Right,ArrowDown,Delete,Close,QuestionFilled,Timer,FullScreen,Tools,EditPen,Upload,Download,Warning,View,Operation,Collection,School,Finished,CopyDocument,Lightning,Position,Select,Refresh,Pointer} from '@element-plus/icons-vue'
import {cpus,courses,courseConfig,devices,portName,contact,rung,project,validate,blank,scan,grade,graph} from './engine.mjs'
import {face,dimsFor} from './faces.mjs'
import {mountCabinet} from './cabinet.mjs'
import './lab.css'
const key='electrical-training-1'
function read(k,fallback=null){try{return JSON.parse(localStorage.getItem(key+k))??fallback}catch{return fallback}}
function store(k,val){try{localStorage.setItem(key+k,JSON.stringify(val));return true}catch{return false}}
const clone=o=>JSON.parse(JSON.stringify(o))
const saved=ref(read('project')),history=ref(read('history',[]))
const p=ref(project()),course=computed(()=>p.value.course===1?1:0),cfg=computed(()=>courseConfig(course.value)),courseInfo=computed(()=>courses[course.value])
const cpu=computed(()=>cpus[p.value.cpu]),check=computed(()=>validate(p.value))
const tab=ref(0),selected=ref('PLC1'),modal=ref(''),fault=ref(''),toast=ref(''),log=ref([]),exam=ref(false),seconds=ref(0),deadline=ref(0),report=ref(null),dismissNarrow=ref(false)
const run=ref(false),bits=ref(blank()),start=ref(false),rev=ref(false),stop=ref(false)
const km1On=computed(()=>run.value&&bits.value[course.value===1?3:2]&&fault.value!=='coil')
const km2On=computed(()=>course.value===1&&run.value&&bits.value[4]&&fault.value!=='coil2')
const conflict=computed(()=>course.value===1&&km1On.value&&km2On.value)
const spinDir=computed(()=>conflict.value?0:km1On.value?1:km2On.value?-1:0)
const spin=computed(()=>spinDir.value!==0)
const host=ref(),screen=shallowRef({}),fallback=ref(false),pending=ref(''),wire=ref(false),wireIndex=ref(-1),before=ref([]),after=ref([])
const rowIndex=ref(0),branch=ref(0),step=ref(0),edit=ref(false),showTree=ref(true),showParts=ref(true)
const tabs=['3D 控制柜','Main [OB1]','PLC 变量表','接线表']
const photo=computed(()=>{
 const d=dimsFor(course.value)
 return Object.fromEntries(cfg.value.ids.map(k=>[k,face(k,p.value.cpu,d[k]).toDataURL()]))
})
const device=computed(()=>selected.value==='PLC1'?[cpu.value.name,cpu.value.type,cpu.value.code,cpu.value.io,devices.PLC1[4]]:devices[selected.value])
const cpuPins=computed(()=>cfg.value.pinsFor(p.value.cpu))
const pin=k=>{
 const map=course.value===1?{i:0,j:1,k:2,q:3,r:4}:{i:0,j:1,q:2}
 return k in map?cpuPins.value[map[k]]:cfg.value.ports[k][1]
}
const present=k=>!!cfg.value.ports[k]&&p.value.installed.includes(cfg.value.ports[k][0])
const available=computed(()=>Object.keys(cfg.value.ports).filter(present))
const same=computed(()=>graph(p.value.wires,course.value))
const current=computed(()=>p.value.program[rowIndex.value])
const faults=computed(()=>cfg.value.faults)
const time=computed(()=>[Math.floor(seconds.value/60),seconds.value%60].map(n=>String(n).padStart(2,'0')).join(':'))
const traceRows=computed(()=>course.value===1
 ?[['I0.0 正转','#008f88'],['I0.1 停止许可','#4083bf'],['I0.2 反转','#2a6fdb'],['Q0.0 KM1','#bf7817'],['Q0.1 KM2','#9c4dcc']]
 :[['I0.0 启动','#008f88'],['I0.1 停止许可','#4083bf'],['Q0.0 接触器','#bf7817'],['M1 电机','#169655']])
let scene,interval,clock,msgTimer,sampler,pulses={},draft
const samples=shallowRef([]),frozen=ref(false)
function sample(){
 if(!run.value||frozen.value)return
 const row=course.value===1?[...bits.value.slice(0,5)]:[...bits.value.slice(0,3),spin.value]
 samples.value=[...samples.value.slice(-99),row]
}
function trace(i){
 return samples.value.map((row,j)=>{
  const x=100-samples.value.length+j,y=row[i]?4:23
  return (j?'V'+y:'M'+x+' '+y)+'H'+(x+1)
 }).join('')
}
function say(msg){
 toast.value=msg;clearTimeout(msgTimer);msgTimer=setTimeout(()=>toast.value='',2800)
 log.value.unshift([new Date().toLocaleTimeString('zh-CN',{hour12:false}),msg]);log.value.length=Math.min(log.value.length,60)
}
function resetFocus(){
 rowIndex.value=branch.value=step.value=0;pending.value='';edit.value=false;wireIndex.value=-1
}
function pause(silent=false){
 run.value=false;bits.value=blank(course.value);start.value=rev.value=stop.value=false
 for(const t of Object.values(pulses))clearTimeout(t)
 if(silent){toast.value='';clearTimeout(msgTimer)}
 else say('CPU 已停止，模拟输出已复位')
}
function change(fn,msg){
 pause(true)
 before.value.push(clone(p.value));if(before.value.length>60)before.value.shift()
 after.value=[];fn(p.value)
 pending.value='';wireIndex.value=-1
 if(msg)say(msg)
}
function undo(a,b){
 if(!a.length)return
 pause(true);b.push(clone(p.value));p.value=a.pop();resetFocus()
}
function load(data,info){
 change(()=>p.value=clone(data),info);fault.value='';resetFocus();tab.value=0;wire.value=false;selected.value='PLC1';modal.value='';scene?.view('reset')
}
function switchCourse(id,loaded=true){
 load(project(p.value.cpu,loaded,id),'已切换课题 · '+courses[id].name+(loaded?'':'（空柜）'))
}
function save(){
 if(store('project',p.value)){saved.value=clone(p.value);say('工程已保存到本机浏览器')}else say('浏览器未允许本地保存')
}
function install(id){
 if(!cfg.value.ids.includes(id))return
 selected.value=id
 if(!p.value.installed.includes(id))change(d=>d.installed.push(id),id+' 已吸附到安装位')
}
function remove(){
 const id=selected.value
 change(d=>{d.installed=d.installed.filter(k=>k!==id);d.wires=d.wires.filter(pair=>!pair.some(k=>cfg.value.ports[k]?.[0]===id))},id+' 已拆下，关联线已移除')
 modal.value=''
}
function connect(k){
 if(!present(k))return
 if(!pending.value){pending.value=k;return}
 const a=pending.value;pending.value=''
 if(a===k)return
 if(same.value(a,k))return say('端子已在同一网络中')
 change(d=>d.wires.push([a,k]),portName(a)+' → '+portName(k))
}
function selectWire(i){wireIndex.value=i;modal.value='line'}
function cut(i){change(d=>d.wires.splice(i,1),'已拆除导线');modal.value=''}
function go(t){
 tab.value=t;pending.value='';edit.value=false;modal.value=''
 if(t!==0)wire.value=false
}
function wireMode(){
 if(tab.value!==0)go(0)
 wire.value=!wire.value;pending.value=''
 if(wire.value)pause(true)
}
function compile(play=false){
 if(!check.value.ok){modal.value='check';return}
 if(!play){say('编译完成 · 0 个错误，控制回路检查通过');return}
 wire.value=false;pending.value='';edit.value=false;run.value=true;bits.value=blank(course.value);cycle()
 samples.value=[];frozen.value=false;sample();say('CPU 进入 RUN · 可操作控制按钮')
}
function cycle(){
 if(!run.value)return
 const next=scan(p.value.program,bits.value,start.value,stop.value,fault.value,rev.value,course.value)
 if(next.some((v,i)=>v!==bits.value[i]))bits.value=next
}
function pulse(which){
 if(!run.value){say('请先点击工具栏「运行」');return}
 const button=which==='SB1'?start:which==='SB3'?rev:stop
 button.value=true;cycle();clearTimeout(pulses[which])
 pulses[which]=setTimeout(()=>{button.value=false;cycle()},550)
}
function pick(id){
 if(!p.value.installed.includes(id))return install(id)
 selected.value=id
 if(run.value&&id.startsWith('SB'))pulse(id)
}
function selectRung(i,j=0,k=0){rowIndex.value=i;branch.value=j;step.value=k;edit.value=false}
function addContact(nc){
 const row=current.value.rows[branch.value]
 if(row.length>=5)return say('每支路最多 5 个触点')
 change(()=>row.push(contact(0,nc)))
 step.value=row.length-1;edit.value=true
}
function addRung(){
 const out=cfg.value.outTags.find(i=>!p.value.program.some(n=>n.out===i))??cfg.value.outTags[0]
 change(d=>d.program.push(rung(out)))
 selectRung(p.value.program.length-1)
}
function addBranch(){
 change(()=>current.value.rows.push([]))
 selectRung(rowIndex.value,current.value.rows.length-1)
}
function dropRow(i,j){
 selectRung(i);change(()=>current.value.rows.splice(j,1))
}
function removeRung(i){change(d=>d.program.splice(i,1));selectRung(0)}
function setContact(i,j,k){
 selectRung(i,j,k);edit.value=true
}
const cell=computed(()=>current.value?.rows[branch.value]?.[step.value])
function pathOn(row,k){return run.value&&row.slice(0,k+1).every(c=>bits.value[c.tag]!==c.nc)}
function begin(){
 draft={data:clone(p.value),before:[...before.value],after:after.value}
 exam.value=true;deadline.value=Date.now()+1200000;seconds.value=1200
 load(project(p.value.cpu,false,course.value),'考核开始 · '+courseInfo.value.name)
 before.value=[];after.value=[]
}
function submit(){
 if(!exam.value)return
 pause(true)
 const results=grade(p.value)
 report.value={date:new Date().toLocaleString('zh-CN'),courseName:courseInfo.value.name,model:cpu.value.type,elapsed:1200-seconds.value,results,score:results.reduce((s,[,n,ok])=>s+(ok?n:0),0)}
 history.value=[report.value,...history.value].slice(0,20)
 if(!store('history',history.value))say('成绩仅本次有效，浏览器未允许保存')
 exam.value=false;modal.value='result'
}
function exportReport(){
 if(!report.value)return
 const r=report.value
 const lines=[
  '电气实训考核成绩单',
  '================================',
  '实训课题：'+(r.courseName||'电机启停与自保持'),
  '考核时间：'+r.date,
  '控制器型号：'+r.model,
  '考核用时：'+r.elapsed+' 秒',
  '总分：'+r.score+' / 100',
  '--------------------------------',
  ...r.results.map(([label,n,ok])=>`${ok?'[✓]':'[✗]'} ${label}：${ok?n:0} / ${n} 分`),
  '--------------------------------',
  '备注：本成绩来自独立离线教学模型本机自动评分，仅用于练习复盘。'
 ]
 const blob=new Blob([lines.join('\r\n')],{type:'text/plain;charset=utf-8'})
 const url=URL.createObjectURL(blob)
 const a=document.createElement('a')
 a.href=url
 a.download=`电气实训成绩单_${(r.courseName||'电机启停与自保持').replace(/[\\/:*?"<>|]/g,'_')}_${r.score}分.txt`
 document.body.append(a);a.click();a.remove()
 setTimeout(()=>URL.revokeObjectURL(url),1000)
 say('已导出成绩单文本文件')
}
function printReport(){window.print()}
function restore(){
 if(!draft)return
 const old=draft;draft=null
 load(old.data,'已回到考核前的学习工程');before.value=old.before;after.value=old.after
}
function shortcut(e){
 if(e.key==='Escape'){modal.value='';pending.value='';edit.value=false;return}
 if(modal.value||e.target.matches('select,input'))return
 if(e.ctrlKey&&e.key==='s'){e.preventDefault();if(!exam.value)save()}
 if(e.ctrlKey&&e.key==='z'){e.preventDefault();undo(before.value,after.value)}
 if(e.key==='F5'){e.preventDefault();run.value?pause():compile(true)}
}
function draw(){
 scene?.refresh({p:p.value,running:run.value,bits:bits.value,spinDir:spinDir.value,spin:spin.value,km1:km1On.value,km2:km2On.value,start:start.value,rev:rev.value,stop:stop.value,selected:selected.value})
}
watch([p,run,bits,start,rev,stop,selected,spinDir,km1On,km2On],draw,{deep:true})
watch(conflict,v=>{if(run.value&&v)say('警告：KM1 与 KM2 同时吸合，存在互锁冲突！')})
watch(spinDir,v=>{if(run.value&&!conflict.value)say(v===1?(course.value===1?'KM1 已吸合 · M1 正转中':'KM1 已吸合 · M1 运行中'):v===-1?'KM2 已吸合 · M1 反转中':'接触器已释放 · M1 停转')})
function leave(e){if(exam.value){e.preventDefault();e.returnValue=''}}
onMounted(()=>{
 try{scene=mountCabinet(host.value,{project:s=>screen.value=s,pick,wire:selectWire});draw()}
 catch(e){console.error(e);fallback.value=true}
 interval=setInterval(cycle,50)
 sampler=setInterval(sample,100)
 clock=setInterval(()=>{if(exam.value){seconds.value=Math.max(0,Math.ceil((deadline.value-Date.now())/1000));if(!seconds.value)submit()}},250)
 window.addEventListener('keydown',shortcut);window.addEventListener('beforeunload',leave)
})
onBeforeUnmount(()=>{
 pause(true);clearInterval(interval);clearInterval(clock);clearInterval(sampler);clearTimeout(msgTimer);scene?.dispose()
 window.removeEventListener('keydown',shortcut);window.removeEventListener('beforeunload',leave)
})
</script>
<template>
<div class="lab">
 <div v-if="!dismissNarrow" class="narrow-hint" role="status"><span>当前屏幕较窄，建议使用电脑或宽屏浏览器（宽度 ≥ 1060 px）操作 3D 控制柜与梯形图。</span><button type="button" @click="dismissNarrow=true">知道了</button></div>
 <header>
  <div class="brand"><span class="mark"><Lightning/></span>电气实训中心</div>
  <div class="crumb">实训项目 <Right/> <button @click="modal='learn'" title="切换实训课题">{{courseInfo.name}}</button></div>
  <div class="modes"><button :class="{active:!exam}" @click="exam?modal='submit':modal='learn'"><Collection/>自由学习</button>
  <button :class="{active:exam}" @click="modal=exam?'submit':'exam'"><School/>{{exam?'交卷 · '+time:'培训考核'}}</button></div>
  <button @click="modal='help'" title="操作指南"><QuestionFilled/>操作指南</button>
 </header>
 <div class="toolbar">
  <button v-if="!exam" @click="modal='new'"><Plus/>新建</button>
  <button v-if="!exam" @click="save"><Download/>保存</button>
  <button v-if="!exam" @click="modal='learn'"><FolderOpened/>载入工程</button>
  <button v-else class="accent" @click="modal='submit'"><Timer/>剩余 {{time}} · 交卷</button>
  <i/>
  <button title="撤销" :disabled="!before.length" @click="undo(before,after)"><RefreshLeft/></button>
  <button title="重做" :disabled="!after.length" @click="undo(after,before)"><RefreshRight/></button>
  <i/>
  <button @click="modal='cpu'"><Setting/>设备组态</button>
  <button @click="wireMode" :class="{chosen:wire}"><Connection/>{{wire?'结束接线':'端子接线'}}</button>
  <button @click="compile()"><Finished/>编译检查</button>
  <div class="spacer"/>
  <span class="status" :class="{live:run}"><b/>{{run?'RUN':'STOP'}}</span>
  <button class="primary" :disabled="run" @click="compile(true)"><VideoPlay/>运行</button>
  <button class="border" :disabled="!run" @click="pause()"><SwitchButton/>停止</button>
 </div>
 <main>
  <aside class="left">
   <h3 @click="showTree=!showTree"><ArrowDown :class="{fold:!showTree}"/>项目树</h3>
   <div class="tree" v-if="showTree">
    <button @click="modal='cpu'"><ArrowDown/><FolderOpened class="folder"/>{{courseInfo.name}}</button>
    <button style="padding-left:27px" @click="modal='cpu'"><ArrowDown/><Monitor/>PLC_1 [{{cpu.type}}]</button>
    <button v-for="(s,i) in ['设备与网络','程序块 · Main [OB1]','PLC 变量表','端子接线表']" :class="{sel:tab===i}" @click="go(i)"><component :is="[Box,Document,Grid,Connection][i]"/>{{s}}</button>
   </div>
   <h3 @click="showParts=!showParts"><ArrowDown :class="{fold:!showParts}"/>元器件库 <small>{{p.installed.length}} / {{cfg.ids.length}}</small></h3>
   <div class="parts" v-if="showParts">
    <button v-for="id in cfg.ids" draggable="true" @dragstart="$event.dataTransfer.setData('text/plain',id)" @click="install(id)" :class="{sel:selected===id}">
     <img :src="photo[id]" alt=""><div>{{id==='PLC1'?cpu.name:devices[id][0]}}<small>{{id}}　{{id==='PLC1'?cpu.type:devices[id][1]}}</small></div>
     <Check v-if="p.installed.includes(id)"/><Plus v-else/>
    </button>
   </div>
   <button class="learnlink" v-if="!exam" @click="modal='task'"><Finished/>实训任务与评分标准<Right/></button>
  </aside>
  <section class="workspace">
   <nav>
    <button v-for="(t,i) in tabs" :class="{on:tab===i}" @click="go(i)"><component :is="[Box,Operation,Grid,Connection][i]"/>{{t}}</button>
   </nav>
   <div v-show="tab===0" class="stage" @dragover.prevent @drop.prevent="install($event.dataTransfer.getData('text/plain'))">
    <div class="hud"><span><b/> {{cpu.type}}　/　{{cpu.name}}</span><div>
     <button @click="scene?.view('front')" title="正视"><View/>正视</button><button title="缩小" @click="scene?.view(.8)"><Minus/></button>
     <button title="放大" @click="scene?.view(1.25)"><Plus/></button><button title="视图复位" @click="scene?.view('reset')"><FullScreen/></button>
    </div></div>
    <div class="viewport"><div class="render" ref="host"></div>
     <div v-if="fallback" class="fallback"><p>当前浏览器未启用 WebGL，已切换面板视图。可在接线表操作。</p>
      <button v-for="id in p.installed" @click="pick(id)"><img :src="photo[id]">{{id}}</button></div>
     <template v-if="wire&&!fallback"><button v-for="k in available" :key="k" class="pin" :class="{waiting:k===pending,joined:p.wires.some(pair=>pair.includes(k))}" :style="{left:screen[k]?.[0]+'px',top:screen[k]?.[1]+'px'}" :title="portName(k)+'  '+pin(k)" @click="connect(k)"><span>{{cfg.ports[k][1]}}</span></button></template>
    </div>
    <div class="stagefoot">
     <span v-if="!wire"><Pointer/> {{p.installed.length===cfg.ids.length?'拖动旋转　滚轮缩放　Shift + 拖动平移':'点击柜内虚线框安装，或从元器件库拖入'}}</span>
     <span v-else>{{pending?portName(pending)+' → 选择终点':'点击两个端子接线，点击导线可拆除'}}</span>
     <button @click="go(3)"><Connection/>{{p.wires.length}} 条接线</button>
    </div>
   </div>
   <div v-if="tab===1" class="sheet ladder">
    <div class="sheethead"><strong>Main [OB1]</strong> <span>LAD</span><div class="spacer"/><span>{{run?'在线监视 · 只读':'循环执行'}}</span></div>
    <div class="ladtools" v-if="!run">
     <button @click="addContact(false)"><em>─┤ ├─</em>常开</button>
     <button @click="addContact(true)"><em>─┤/├─</em>常闭</button>
     <button @click="addBranch" :disabled="current.rows.length>=4"><Plus/>并联支路</button>
     <button @click="addRung" :disabled="p.program.length>=3"><Plus/>程序段</button>
     <button @click="change(d=>d.program=[rung(cfg.outTags[0])]);resetFocus()" title="清空程序"><Delete/></button>
    </div>
    <div class="network" v-for="(r,i) in p.program" :class="{focused:i===rowIndex}">
     <div class="nethead" @click="selectRung(i)"><ArrowDown/>程序段 {{i+1}}　{{cfg.symbols[r.out]}} <button v-if="!run&&p.program.length>1" @click.stop="removeRung(i)"><Delete/></button></div>
     <div class="rung">
      <div class="branches">
       <div v-for="(row,j) in r.rows" class="branch" :class="{passing:pathOn(row,row.length-1),current:!run&&i===rowIndex&&j===branch}" @click="selectRung(i,j)">
        <button v-for="(c,k) in row" class="contact" :class="{power:pathOn(row,k),selected:edit&&i===rowIndex&&j===branch&&k===step}" @click.stop="!run&&setContact(i,j,k)">
         <span>%{{cfg.tags[c.tag]}}</span><strong>{{cfg.symbols[c.tag]}}</strong><em>{{c.nc?'─┤/├─':'─┤ ├─'}}</em>
        </button>
        <button class="empty" v-if="!row.length" @click.stop="selectRung(i,j);addContact(false)">＋ 插入触点</button>
        <button v-if="!run&&r.rows.length>1" class="del" @click.stop="dropRow(i,j)" title="删除支路"><Close/></button>
       </div>
      </div>
      <div class="coil" :class="{power:bits[r.out]}">
       <select :disabled="run" :value="r.out" @change="change(()=>r.out=+$event.target.value)">
        <option v-for="n in cfg.outTags" :value="n">%{{cfg.tags[n]}}</option>
       </select>
       <strong>{{cfg.symbols[r.out]}}</strong><em>─( )─</em>
      </div>
     </div>
    </div>
    <div class="edit" v-if="edit&&cell&&!run">触点
     <select :value="cell.tag" @change="change(()=>cell.tag=+$event.target.value)"><option v-for="(t,i) in cfg.tags" :value="i">%{{t}}　{{cfg.symbols[i]}}</option></select>
     <button @click="change(()=>cell.nc=!cell.nc)">{{cell.nc?'常闭':'常开'}} · 切换</button>
     <button @click="change(()=>current.rows[branch].splice(step,1));edit=false"><Delete/>删除</button>
    </div>
    <p v-if="!run">选中支路后插入串联触点。点击触点修改地址，点击线圈地址切换输出。每段最多 4 条并联支路，每支路最多 5 个触点。</p>
    <p v-else>绿色表示当前导通的逻辑。停止 CPU 后可以编辑程序。</p>
    <section v-if="run" class="trace">
     <h3><Monitor/>信号时序 <small>最近 10 秒 · 每格 1 秒</small><button @click="frozen=!frozen">{{frozen?'继续采样':'冻结波形'}}</button></h3>
     <div v-for="([label,stroke],i) in traceRows">
      <span>{{label}}</span>
      <svg viewBox="0 0 100 27" preserveAspectRatio="none"><path :d="trace(i)" vector-effect="non-scaling-stroke" fill="none" :stroke="stroke" stroke-width="2"/></svg>
      <code>{{+samples.at(-1)?.[i]}}</code>
     </div>
    </section>
   </div>
   <div class="sheet" v-if="tab===2">
    <div class="sheethead"><strong>默认变量表</strong><span>PLC_1</span></div>
    <table><thead><tr><th>名称</th><th>数据类型</th><th>地址</th><th>端子</th><th>监视值</th></tr></thead>
     <tbody><tr v-for="(t,i) in cfg.tags"><td>{{cfg.symbols[i]}}</td><td>Bool</td><td>%{{t}}</td><td>{{cpuPins[i]||'内部位'}}</td><td :class="{green:bits[i]}">{{run?String(bits[i]).toUpperCase():'—'}}</td></tr></tbody>
    </table>
    <p>本工程将数字量起始字节设为 0。地址用于教学台架，实际项目以设备组态为准。</p>
   </div>
   <div class="sheet" v-if="tab===3">
    <div class="sheethead"><strong>端子接线表</strong><span>{{p.wires.length}} 条导线</span><div class="spacer"/><button v-if="!exam" @click="change(d=>d.wires=cfg.links.filter(pair=>pair.every(present)),'已为在位器件恢复示范接线')">示范接线</button><button @click="change(d=>d.wires=[])"><Delete/>清空</button></div>
    <p>{{pending?portName(pending)+' → 请选择另一端':'依次选择两个端子建立连接。修改接线将停止仿真。'}}</p>
    <div class="terminals"><button v-for="k in available" :class="{chosen:k===pending}" @click="connect(k)">{{portName(k)}} <small v-if="cfg.ports[k][1]!==pin(k)">{{pin(k)}}</small></button><span v-if="!available.length">请先从左侧安装元器件。</span></div>
    <table><thead><tr><th>线号</th><th>起点</th><th>终点</th><th>操作</th></tr></thead>
    <tbody><tr v-for="([a,b],i) in p.wires"><td>W{{String(i+1).padStart(2,'0')}}</td><td>{{portName(a)}}</td><td>{{portName(b)}}</td><td><button @click="cut(i)"><Delete/>拆线</button></td></tr></tbody></table>
    <div class="ref" v-if="!exam"><b>示范网络</b><p v-for="[a,b] in cfg.links">{{same(a,b)?'✓':'○'}}　{{portName(a)}}　↔　{{portName(b)}}</p></div>
   </div>
  </section>
  <aside class="right">
   <h3><Setting/>设备属性<button @click="modal='part'"><EditPen/>详情</button></h3>
   <div class="property">
    <div class="summary"><img :src="photo[selected]"><div><strong>{{device[0]}}</strong><small>{{selected==='M1'?'教学台架':'SIEMENS'}} · {{device[1]}}</small></div></div>
    <div class="spec"><span>订货号</span>{{device[2]}}</div><div class="spec"><span>规格</span>{{device[3]}}</div>
    <button class="outline" v-if="selected==='PLC1'" @click="modal='cpu'"><Refresh/>切换 PLC 型号</button>
    <button class="outline" v-else @click="modal='part'">查看端子与说明</button>
   </div>
   <template v-if="wire">
    <h3><Connection/>接线端子<button @click="go(3)">接线表<Right/></button></h3>
    <div class="pinlist">
     <p>{{pending?portName(pending)+' → 请选择终点':'依次点击两个端子，或点柜内接线孔。'}}</p>
     <button v-for="k in available" :class="{chosen:k===pending}" @click="connect(k)">{{portName(k)}}<small v-if="cfg.ports[k][1]!==pin(k)">{{pin(k)}}</small><Check v-if="p.wires.some(pair=>pair.includes(k))"/></button>
     <p v-if="!available.length">请先安装器件。</p>
    </div>
   </template>
   <template v-else>
   <h3><Monitor/>在线监视<button @click="go(2)">变量表<Right/></button></h3>
   <div class="io">
    <div v-for="(t,i) in cfg.tags.slice(0,course===1?5:3)"><b :class="{lit:bits[i]}"/><code>%{{t}}</code>{{cfg.symbols[i]}}<strong :class="{green:bits[i]}">{{run?+bits[i]:'—'}}</strong></div>
    <div><b :class="{lit:km1On}"/><code>KM1</code>{{course===1?'正转接触器':'接触器'}}<strong :class="{green:km1On}">{{km1On?'吸合':'释放'}}</strong></div>
    <div v-if="course===1"><b :class="{lit:km2On}"/><code>KM2</code>反转接触器<strong :class="{green:km2On}">{{km2On?'吸合':'释放'}}</strong></div>
   </div>
   <h3><Operation/>仿真操作台</h3>
   <div class="console">
    <div class="motor" :class="{working:spin,conflict:conflict}"><span class="rotor">✣</span><div>M1　{{conflict?'互锁冲突':spinDir===1?(course===1?'电机正转中':'电机运行中'):spinDir===-1?'电机反转中':'电机已停止'}}<small>{{conflict?'KM1 与 KM2 同时吸合':spinDir===1?(course===1?'+1 440':'1 440')+' r/min':spinDir===-1?'-1 440 r/min':'0 r/min'}}</small></div></div>
    <div class="keys" :class="{tri:course===1}">
     <button @click="pulse('SB1')" :class="{pressed:start}"><b>Ⅰ</b>{{course===1?'正转 SB1':'启动 SB1'}}</button>
     <button v-if="course===1" class="rev" @click="pulse('SB3')" :class="{pressed:rev}"><b>Ⅱ</b>反转 SB3</button>
     <button @click="pulse('SB2')" :class="{pressed:stop}"><b>○</b>停止 SB2</button>
    </div>
    <select v-if="!exam" v-model="fault" @change="cycle();say(fault?faults[fault]:'故障已解除')"><option value="">故障模拟 · 正常</option><option v-for="(name,k) in faults" :value="k">{{name}}</option></select>
   </div>
   </template>
  </aside>
 </main>
 <footer><span><b/>本地仿真</span><span>PLC_1　{{cpu.type}}</span><span>{{run?'扫描周期目标 50 ms':'CPU 已停止'}}</span><span v-if="fault">⚠ {{faults[fault]}}</span><div class="spacer"/><button @click="modal='log'"><Document/>仿真日志 ({{log.length}})</button><span>教学模型 · 未连接现场设备</span></footer>
 <Transition><div class="toast" v-if="toast">{{toast}}</div></Transition>
 <div class="mask" v-if="modal" @click.self="modal=''"><article role="dialog">
  <button class="close" @click="modal=''" title="关闭"><Close/></button>
  <template v-if="modal==='cpu'||modal==='new'">
   <h2>{{modal==='cpu'?'设备组态':'新建空柜'}} · 选择控制器</h2>
   <div v-if="modal==='new'" class="course-switch"><button v-for="c in courses" :class="{chosen:c.id===course}" @click="switchCourse(c.id,false)">{{c.name}}</button></div>
   <p>{{modal==='cpu'?'切换 CPU 会停止仿真，保留逻辑地址、接线网络与程序。':'单击型号从当前课题空柜开始。当前学习工程可以通过撤销恢复。'}}</p>
   <button v-for="(c,i) in cpus" class="choice" :class="{chosen:i===p.cpu}" @click="modal==='new'?load(project(i,false,course),'空柜已就绪，请从左侧安装元器件'):(change(d=>d.cpu=i,'组态完成 · '+c.name),modal='',selected='PLC1')">
    <img :src="face('PLC1',i).toDataURL()"><div><strong>{{c.type}} · {{c.name}}</strong><small>{{c.detail}}　{{c.io}}</small><small>{{c.code}}</small></div><Right/>
   </button>
  </template>
  <template v-if="modal==='part'">
   <h2>{{selected}}　{{device[0]}}</h2><img class="large" :src="photo[selected]">
   <p>{{device[1]}}　{{device[2]}}　{{device[3]}}</p><p>{{device[4]}}</p>
   <p v-for="k in Object.keys(cfg.ports).filter(k=>cfg.ports[k][0]===selected)">{{portName(k)}}　{{pin(k)}}</p>
   <a v-if="selected==='PLC1'" :href="cpu.url" target="_blank" rel="noreferrer">查阅西门子手册 ↗</a>
   <div class="actions"><button v-if="p.installed.includes(selected)" @click="remove"><Delete/>拆下器件</button><button v-else @click="install(selected);modal=''">安装</button><button class="primary" @click="go(3)">接线表</button></div>
  </template>
  <template v-if="modal==='line'&&p.wires[wireIndex]"><h2>导线 W{{String(wireIndex+1).padStart(2,'0')}}</h2>
   <p>{{p.wires[wireIndex].map(portName).join('　→　')}}</p>
   <div class="actions"><button @click="cut(wireIndex)"><Delete/>拆除</button><button class="primary" @click="go(3)">全部接线</button></div>
  </template>
  <template v-if="modal==='check'"><h2>编译与接线检查</h2>
   <p v-for="s in [...check.errors,...check.program]">●　{{s}}</p>
   <template v-if="!exam"><p v-for="e in check.bad">错线　{{e.map(portName).join(' → ')}}</p><p v-for="e in check.missing">未连通　{{e.map(portName).join(' → ')}}</p></template>
   <div class="actions"><button @click="go(3)">检查接线</button><button class="primary" @click="go(1)">编辑程序</button></div>
  </template>
  <template v-if="modal==='learn'"><h2>自由学习 · 课题与工程</h2>
   <div class="course-switch"><button v-for="c in courses" :class="{chosen:c.id===course}" @click="switchCourse(c.id,true)">{{c.name}}</button></div>
   <button class="choice" @click="load(project(p.cpu,true,course),'已载入完整示范工程')"><Box/>完整样板 · {{courseInfo.name}}<Right/></button>
   <button class="choice" @click="modal='new'"><Plus/>从空柜开始<Right/></button>
   <button v-if="saved" class="choice" @click="load(saved,'已恢复保存的工程')"><FolderOpened/>本机保存 · {{courses[saved.course===1?1:0].name}} / {{cpus[saved.cpu].name}}<Right/></button>
   <button v-if="draft" class="choice" @click="restore"><RefreshLeft/>恢复考核前工程<Right/></button>
   <button class="choice" @click="modal='task'"><Finished/>检查当前工程得分<Right/></button>
  </template>
  <template v-if="['task','exam','submit','result'].includes(modal)">
   <h2>{{{exam:'培训考核',submit:'确认交卷',task:'实训任务 · 自测',result:'考核报告'}[modal]}}</h2>
   <p v-if="modal==='exam'">20 分钟 · 从空柜独立完成「{{courseInfo.name}}」装柜、接线与 LAD 编程。考核使用本机计时，到时自动评分。请勿关闭或刷新页面。</p>
   <p v-else-if="modal==='submit'">剩余 {{time}}，交卷后结束本次考核并保留工程供复盘。</p>
   <p v-else-if="modal==='result'">{{report.date}} · {{report.courseName||'电机启停与自保持'}} · {{report.model}} · 用时 {{report.elapsed}} 秒</p>
   <p v-else>{{courseInfo.summary}} 模拟测试不计入考核记录。</p>
   <template v-if="modal!=='submit'">
    <h2 class="score" v-if="modal!=='exam'">{{modal==='result'?report.score:grade(p).reduce((s,[,n,ok])=>s+(ok?n:0),0)}} / 100</h2>
    <div class="rubric" v-for="[label,n,ok] in modal==='result'?report.results:grade(p)"><span>{{label}}</span><strong :class="{green:modal!=='exam'&&ok}">{{modal==='exam'?n:ok?n:0}} 分</strong></div>
   </template>
   <div class="actions">
    <button v-if="modal==='exam'" @click="modal='records'">本机成绩</button>
    <button v-if="modal==='exam'" class="primary" @click="begin">开始考核</button>
    <button v-if="modal==='submit'" @click="modal=''">继续作答</button><button v-if="modal==='submit'" class="primary" @click="submit">确认交卷</button>
    <button v-if="modal==='result'" @click="exportReport"><Download/>导出成绩单</button>
    <button v-if="modal==='result'" @click="printReport"><Document/>打印 / 存 PDF</button>
    <button v-if="modal==='result'&&draft" @click="restore">恢复考核前工程</button>
    <button v-if="modal==='task'||modal==='result'" class="primary" @click="modal=''">返回工作区</button>
   </div>
  </template>
  <template v-if="modal==='records'"><h2>本机成绩 · 最近 20 次</h2><p v-if="!history.length">暂无成绩</p><button class="choice" v-for="r in history" @click="report=r;modal='result'">{{r.date}}　{{r.courseName||'启停自保持'}}　{{r.model}}　{{r.score}} 分<Right/></button></template>
  <template v-if="modal==='log'"><h2>本次仿真日志</h2><p v-if="!log.length">尚未运行仿真</p><p v-for="[t,s] in log">{{t}}　{{s}}</p></template>
  <template v-if="modal==='help'">
   <h2>电气实训中心 · 操作指南</h2>
   <p>① 点击顶部项目名或「载入工程」可切换「电机启停与自保持」和「电机正反转互锁」两套课题，支持 S7-1200 / S7-1500。</p>
   <p>② 点击「运行」，按柜内或右侧按钮操作；切换到 Main [OB1] 查看绿色导通通路和信号时序。常闭停止按钮释放时输入位为 1。</p>
   <p>③ 新建空柜后，点击或拖入左侧器件，自动吸附到预设安装位。使用「端子接线」或接线表依次选择两端，点击导线可拆除。</p>
   <p>④ 交卷按接线与程序行为自动评分，报告支持导出文本成绩单或打印为 PDF。工程通过「保存」写入本机，重新打开后可从「载入工程」恢复。</p>
   <p>这是独立教学模型，仿真仅覆盖所示数字量控制网络、触点和线圈。不可用作现场接线图或安全验证。</p>
   <div class="actions"><button class="primary" @click="modal=''">开始操作</button></div>
  </template>
 </article></div>
</div>
</template>
