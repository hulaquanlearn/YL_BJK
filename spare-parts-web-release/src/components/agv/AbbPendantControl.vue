<template>
  <div class="abb-linked-pendant" :class="{'is-pendant-primary':primaryView==='pendant'}">
    <div class="pendant-model-pane">
      <FlexPendantModel ref="pendantModel" :title="screenTitle" :step="screen" :status="screenStatus" @inspect="inspectKey" @action="selectMenu" @jog="jog" @control="hardwareControl"/>
    </div>
    <div ref="robotTarget" class="pendant-robot-target"></div>
    <div class="pendant-column">
      <div class="pendant-help" role="status"><strong>{{help.title}}</strong><p>{{help.text}}</p></div>
      <div v-if="programRunning || programCurrent" class="pendant-live-status" role="status"><strong>{{programRunning?'程序运行中':'程序状态'}}</strong><span>{{programStatus}}</span><small v-if="programCurrent?.line">{{programCurrent.file||programCurrent.fileId}} · 第 {{programCurrent.line}} 行</small><code v-if="programCurrent?.code" class="pendant-current-code">{{programCurrent.code}}</code></div>
    </div>
    <section class="pendant-robot-column" aria-label="示教器联动机器人">
      <div class="pendant-axis-row" aria-label="六轴实时角度"><output v-for="n in 6" :key="n" :aria-label="'J'+n+'当前角度'" :title="'范围：'+jointLimits[n-1][0]+'° ～ '+jointLimits[n-1][1]+'°'">J{{n}} <b>{{format(joints[n-1])}}°</b></output></div>
    </section>
  </div>
</template>
<script setup>
import {ref,computed,watch,onMounted,onBeforeUnmount} from 'vue'
import {useRoute} from 'vue-router'
import {Matrix4,Vector3} from 'three'
import {pendantKeys,pendantJogComponents,pendantJogLegend} from '../../utils/abb-pendant-controls.mjs'
import {robotFlangeMatrix} from '../../utils/abb-kinematics.mjs'
import {inverseRobotJoints} from '../../utils/abb-inverse-kinematics.mjs'
import FlexPendantModel from './FlexPendantModel.vue'
import {robotJointLimits} from '../../utils/abb-kinematics.mjs'
import {pendantHardware} from '../../utils/abb-guide.mjs'
const titles={jog:'手动操纵',program:'程序编辑器',production:'自动生产窗口',data:'程序数据',frames:'工具与工件坐标',io:'输入输出',control:'控制面板',logs:'事件日志',info:'系统信息',files:'FlexPendant 资源管理器',backup:'备份与恢复',calibrate:'校准',hotedit:'HotEdit',locked:'锁定屏幕','routine-picker':'选择例程','task-picker':'选择任务','module-picker':'选择模块','source-view':'程序源码','signal-detail':'模拟信号', 'data-detail':'数据声明','program-debug':'程序状态',quickset:'快速设置'}
const windowLabels={production:'自动生产',program:'程序编辑',io:'I/O',backup:'备份恢复',control:'控制面板',files:'资源管理',frames:'坐标数据'}
const maxWindows=6,listSizes={io:6,'data-list':7,data:18,hotedit:6,files:7,logs:9}
const signalViews={all:'全部信号',DI:'数字输入',DO:'数字输出',AI:'模拟输入',AO:'模拟输出',GI:'组输入',GO:'组输出',simulated:'已有模拟值'}
const panelItems=[
 ['display','外观','调整位置读数精度'],['monitor','运行监控','运动许可和速度'],
 ['pendant','FlexPendant','摇杆模式和增量'],['io','I/O','打开离线信号监视'],
 ['language','语言','查看当前显示语言'],['progkeys','ProgKeys','查看按键配置状态'],
 ['info','控制器信息','查看离线系统属性'],['logs','诊断','浏览执行事件'],
 ['frames','坐标配置','查看工具与工件数据'],['touch','触摸屏','恢复模型正面视图']
]
const infoGroups=['控制器属性','系统属性','硬件设备','软件资源']
const props=defineProps({primaryView:{type:String,default:'robot'},joints:{type:Array,required:true},jointLimits:{type:Array,default:()=>robotJointLimits},playing:Boolean,programRunning:Boolean,programStatus:{type:String,default:''},programCurrent:{type:Object,default:null},programContext:{type:Object,default:()=>({})},programSpeed:{type:Number,default:100}})
const emit=defineEmits(['target','jog','demo','home','move','stop','program-command'])
const route=useRoute()
const initialPage=props.programRunning||route.query.backup?'production':'menu'
const robotTarget=ref(),page=ref(initialPage),axis=ref(0),increment=ref(.02),mode=ref('joint')
const activeWindow=ref(initialPage==='menu'?'':initialPage),windows=ref(activeWindow.value?[activeWindow.value]:[])
let quickReturn=''
const listPositions=new Map()
const selectedSignal=ref(''),selectedData=ref(null),taskFilter=ref(''),moduleFilter=ref('')
const ioView=ref('all'),ioPicker=ref(''),ioPickerPage=ref(0),ioGroup=ref(''),windowLimit=ref(false)
const positionDigits=ref(3),dataTask=ref(''),dataType=ref('')
const hotModule=ref(''),hotTarget=ref(''),infoGroup=ref(0),selectedLog=ref(null),quickTab=ref('speed')
const programStatus=computed(()=>props.programStatus||'请在主画面选择程序'),programCurrent=computed(()=>props.programCurrent),programContext=computed(()=>props.programContext||{})
// Physical keys address the one shared session; there is no pendant-owned runner.
const programControl={value:Object.fromEntries(['stop','start','step','poseChanged','restart','resetPointer','selectRoutine','selectBackup','setSignal'].map(action=>[action,(...args)=>emit('program-command',{action,args})]))}
const incrementEnabled=ref(false),pendantModel=ref(),listPage=ref(0),fileCurrent=ref(null)
const enableState=ref(0),emergency=ref(false),speedPercent=ref(props.programSpeed??100),motionAllowed=computed(()=>enableState.value===1&&!emergency.value&&speedPercent.value>0)
watch(()=>props.programSpeed,value=>{if(Number.isFinite(value))speedPercent.value=value})
function setSpeed(value){speedPercent.value=Math.max(0,Math.min(100,value));emit('program-command',{action:'setSpeed',args:[speedPercent.value]});if(speedPercent.value===0){programControl.value?.stop();emit('stop')}}
const interlockReason=computed(()=>emergency.value?'模拟急停已按下，请先复位急停':enableState.value!==1?'未使能：先点击使能按钮':speedPercent.value===0?'速度为0，请先在快速设置中调整速度':'')
const help=ref({title:'IRC5 / RobotWare 6.08',text:'硬按键位置按ABB手册；屏幕为离线功能子集。上方可编程键保持未配置，底部为程序控制键。'})
const format=value=>(Number(value)||0).toFixed(3)
const jogStep=computed(()=>!incrementEnabled.value?(mode.value==='linear'?10:1):mode.value==='linear'?({'0.005':.05,'0.02':1,'0.2':5}[increment.value]):increment.value)
const incrementName=computed(()=>incrementEnabled.value?({'0.005':'小','0.02':'中','0.2':'大'}[increment.value]):'无')
const subpages={'data-list':'程序数据 · 变量列表','data-scope':'程序数据 · 选择任务','backup-picker':'选择离线备份','backup-info':'当前备份','calibrate-detail':'机械单元 · ROB_1','control-detail':'控制面板设置','log-detail':'事件详情','jog-mode':'选择动作模式','jog-format':'位置格式'}
const screenTitle=computed(()=>subpages[page.value]||titles[page.value]||'FlexPendant')
const screenStatus=computed(()=>['program','production','hotedit'].includes(page.value)?programStatus.value:'J'+(axis.value+1)+' = '+format(props.joints[axis.value])+'° · '+incrementName.value+' '+jogStep.value+(mode.value==='linear'?'mm':'°'))
const flangePose=computed(()=>mode.value==='joint'?null:robotFlangeMatrix(props.joints,props.jointLimits))
const signals=computed(()=>programContext.value.signals||[])
const ioGroups=field=>[...new Set(signals.value.map(signal=>signal[field]).filter(Boolean))].sort()
const displaySignals=computed(()=>{
 const view=ioView.value
 if(view==='all')return signals.value
 if(view==='simulated')return signals.value.filter(signal=>signal.value!=null||signal.override!=null)
 if(view==='network'||view==='device')return signals.value.filter(signal=>signal[view]===ioGroup.value)
 return signals.value.filter(signal=>signal.type===view)
})
const declarations=computed(()=>programContext.value.declarations||[])
const dataTasks=computed(()=>[...new Set(declarations.value.map(row=>row.task).filter(Boolean))].sort())
const scopedData=computed(()=>declarations.value.filter(row=>!dataTask.value||row.task===dataTask.value))
const dataTypes=computed(()=>[...new Set(scopedData.value.map(row=>row.type.toLowerCase()))].sort())
const hotPoints=computed(()=>declarations.value.filter(row=>row.type.toLowerCase()==='robtarget'&&!row.scope))
const hotModules=computed(()=>[...new Map(hotPoints.value.map(row=>[row.fileId,{id:row.fileId,label:row.module||row.file}])).values()])
const targetKey=row=>row.fileId+':'+row.line
const hotSelection=computed(()=>hotPoints.value.find(row=>targetKey(row)===hotTarget.value))
const controlItem=ref('monitor')
const eventLabel=e=>e.message||(e.signal?e.signal+' = '+e.value:e.routine||e.instruction||e.stage||e.name||e.type)
watch(()=>programContext.value.backup?.id,(id,previous)=>{
 if(id===previous)return
 ioView.value='all';ioGroup.value='';ioPicker.value='';selectedSignal.value=''
 dataTask.value='';dataType.value='';selectedData.value=null
 hotModule.value='';hotTarget.value='';selectedLog.value=null
 listPositions.clear();listPage.value=0
 if(['signal-detail','data-list','data-detail','data-scope','source-view','log-detail'].includes(page.value))openPage(activeWindow.value||'menu',{window:false})
})
const availableRoutines=computed(()=>(programContext.value.routines||[]).filter(routine=>
 (!taskFilter.value||routine.task===taskFilter.value)&&(!moduleFilter.value||routine.fileId===moduleFilter.value)))
const listItems=computed(()=>{
 const ctx=programContext.value
 switch(page.value){
  case 'io':return displaySignals.value
  case 'data':return dataTypes.value
  case 'data-list':return scopedData.value.filter(row=>row.type.toLowerCase()===dataType.value)
  case 'data-scope':return ['',...dataTasks.value]
  case 'hotedit':return hotModule.value?hotPoints.value.filter(row=>row.fileId===hotModule.value):hotModules.value
  case 'logs':return [...(ctx.events||[])].reverse()
  case 'backup-picker':return ctx.library||[]
  case 'files':return ctx.files||[]
  case 'routine-picker':return availableRoutines.value
  case 'task-picker':return [...new Set((ctx.routines||[]).map(routine=>routine.task).filter(Boolean))]
  case 'module-picker':return [...new Map(availableRoutines.value.map(routine=>[routine.fileId,{id:routine.fileId,label:routine.module||routine.file}])).values()]
  default:return []
 }
})
function openPage(id,{window=true,reset=false}={}){
 if(window&&!windows.value.includes(id)&&windows.value.length>=maxWindows){
  windowLimit.value=true
  openPage(activeWindow.value,{window:false})
  return false
 }
 if(id!=='io')ioPicker.value=''
 if(page.value!==id){listPositions.set(page.value,listPage.value);page.value=id;listPage.value=reset?0:listPositions.get(id)||0}
 else if(reset)listPage.value=0
 if(window){activeWindow.value=id;if(!windows.value.includes(id))windows.value=[...windows.value,id]}
 return true
}
function closePage(){
 if(ioPicker.value){ioPicker.value='';return}
 if(page.value==='quickset'){openPage(quickReturn||activeWindow.value||'menu',{window:false});return}
 if(page.value==='data-detail'){openPage('data-list',{window:false});return}
 if(['jog-format','jog-mode'].includes(page.value)&&activeWindow.value==='control'){openPage('control-detail',{window:false});return}
 if(page.value!==activeWindow.value){openPage(activeWindow.value||'menu',{window:false});return}
 const index=windows.value.indexOf(activeWindow.value)
 windows.value=windows.value.filter(id=>id!==activeWindow.value)
 activeWindow.value=windows.value[Math.max(0,index-1)]||''
 openPage(activeWindow.value||'menu',{window:false})
}
const screen=computed(()=>{
 const item=(id,label,rect,options={})=>({id,label,rect,...options})
 const pageName=page.value,ctx=programContext.value,routine=ctx.routine
 const action=(id,label,start,end,options)=>item(id,label,[start,398,end,438],options)
 let choices=[],address='',table=null,notice='',banner=null,popup=null,panes=[]
 const rows=[]
 const count=listItems.value.length,size=listSizes[pageName]||6,offset=Math.min(listPage.value,Math.max(0,Math.ceil(count/size)-1))*size
 const segment=listItems.value.slice(offset,offset+size)
 const pager=()=>{if(count>size){choices.push(action('list-prev','上一页',9,151,{disabled:offset===0}),action('list-next','下一页',496,636,{disabled:offset+size>=count}));notice=(offset+1)+'–'+Math.min(offset+size,count)+' / '+count}}
 const list=(prefix,label,key=value=>value.id)=>{
  choices=segment.map((value,i)=>item(prefix+key(value),label(value),[10,92+i*45,635,132+i*45]))
  pager()
 }
 const listTable=(heads,widths,items,cells,id,{top=79,rowHeight=38,right=641,available=()=>true}={})=>{
  const values=items.map(cells)
  table={heads,widths,rows:values,top,rowHeight}
  if(id)choices=items.flatMap((value,i)=>available(value)?[item(id(value,i),String(values[i][0]),[3,top+31+i*rowHeight,right,top+31+(i+1)*rowHeight],{overlay:true})]:[])
 }
 if(pageName==='menu'){
  const left=['hotedit','io','jog','production','program','data'],right=['backup','calibrate','control','logs','files','info']
  choices=[...left.map((id,i)=>item(id,titles[id],[16,65+i*43,306,104+i*43])),...right.map((id,i)=>item(id,titles[id],[324,65+i*43,629,104+i*43]))]
 }
 else if(pageName==='jog'){
  const modeLabel={joint:axis.value<3?'轴 1–3':'轴 4–6',linear:'直线运动',orient:'重定位'}[mode.value]
  panes=[{x:8,y:91,w:372,h:297,title:'操纵属性',properties:[
   ['机械单元','ROB_1'],['动作模式',modeLabel],['坐标系',mode.value==='joint'?'关节':mode.value==='orient'?'法兰':'基座'],
   ['工具坐标','tool0'],['工件坐标','wobj0'],['增量',incrementName.value]
  ]}]
  choices=[['mechanical-unit','机械单元 ROB_1',0],['jog-mode','动作模式',1],['frames','坐标系',2],['frames-tool','工具坐标 tool0',3],['frames-tool','工件坐标 wobj0',4],['increment-size','增量',5]]
   .map(([id,label,index])=>item(index===4?'frames-workobject':id,label,[10,124+index*40,377,164+index*40],{overlay:true}))
  choices.push(item('jog-format','位置格式…',[399,320,630,354]))
 }
 else if(pageName==='jog-mode')choices=[['joint-1','轴 1–3'],['joint-4','轴 4–6'],['linear','直线运动'],['orient','重定位']].map(([id,label],i)=>item('set-jog:'+id,label,[12,94+i*54,632,140+i*54]))
 else if(pageName==='jog-format')choices=[2,3].map((digits,i)=>item('position-digits:'+digits,digits+' 位小数',[12,98+i*56,632,146+i*56],{selected:positionDigits.value===digits}))
 else if(pageName==='program'){
  address=[routine?.task,routine?.module||routine?.file,routine?.name].filter(Boolean).join(' / ')
  choices=[item('program-task','任务与程序 ▾',[6,79,214,107]),item('program-module','模块 ▾',[218,79,425,107]),item('program-select-routine','例行程序 ▾',[429,79,639,107]),action('program-debug','程序状态',6,173),action('program-pointer','PP 移至开头',177,355,{disabled:props.programRunning||!routine}),action('program-declarations','显示声明',359,492),action('files','模块源码',496,639)]
 }
 else if(pageName==='production'){
  address=[ctx.backup?.displayName||ctx.backup?.filename,routine?.task,routine?.module||routine?.file,routine?.name].filter(Boolean).join(' / ')
  choices=[action('program-load','加载程序…',6,198,{disabled:props.programRunning}),action('program-main','PP 移至 Main',202,421,{disabled:props.programRunning||!routine}),action('program-debug','程序状态',425,639)]
 }
 else if(pageName==='quickset'){
  choices=[['jog','微动'],['run','程序'],['speed','速度'],['io','I/O']].map(([id,label],i)=>item('quick-tab:'+id,label,[537,87+i*67,634,142+i*67],{selected:quickTab.value===id}))
  if(quickTab.value==='speed')choices.push(item('speed-minus-1','−1%',[246,178,355,224]),item('speed-plus-1','＋1%',[388,178,497,224]),item('speed-minus-5','−5%',[246,239,355,285]),item('speed-plus-5','＋5%',[388,239,497,285]),...[0,25,50,100].map((value,i)=>item('speed-set-'+value,value+'%',[227+i*72,308,293+i*72,350])))
  else if(quickTab.value==='jog')choices.push(item('jog','打开手动操纵',[227,139,513,193]),item('axis-group','切换轴组',[227,205,513,259]),item('increment','切换增量',[227,271,513,325]))
  else if(quickTab.value==='run')choices.push(item('production','自动生产窗口',[227,139,513,193]),item('program','程序编辑器',[227,205,513,259]))
  else choices.push(item('io','打开输入输出',[227,139,513,193]))
 }
 else if(pageName==='routine-picker')list('choose-routine:',r=>[r.task,r.module||r.file,r.name].filter(Boolean).join(' / '))
 else if(pageName==='task-picker')list('choose-task:',String,String)
 else if(pageName==='module-picker')list('choose-module:',m=>m.label)
 else if(pageName==='backup-picker')list('choose-backup:',b=>b.displayName||b.filename)
 else if(pageName==='backup'){
  choices=[item('backup-info','查看当前备份',[41,170,302,296],{symbol:'▤'}),item('program-load','加载离线备份',[343,170,604,296],{symbol:'⇩',disabled:props.programRunning})]
  banner={title:'离线备份库',text:'当前会话从已导入的 ABB 备份读取程序。'}
 }
 else if(pageName==='backup-info')rows.push('当前备份',ctx.backup?.displayName||ctx.backup?.filename||'尚未选择备份','已读文件 '+(ctx.files?.length||0)+' 个','可用例程 '+(ctx.routines?.length||0)+' 个')
 else if(pageName==='files'){
  banner={title:'路径 · 备份文件',text:ctx.backup?.displayName||ctx.backup?.filename||'未选择备份'}
  listTable(['名称','类型','所在任务'],[318,128,194],segment,f=>[f.name,f.readable===false?'不可读':f.extension||f.name.match(/\.[^.]+$/)?.[0]||'文件',f.task||'系统'],f=>'choose-file:'+f.id,{top:122,rowHeight:34,available:file=>file.readable!==false})
  if(!count)rows.push('当前备份没有可浏览的文件');pager()
 }
 else if(pageName==='data'){
  banner={title:'已用数据类型',text:'范围　RAPID / '+(dataTask.value||'全部任务')}
  choices=segment.map((type,i)=>item('data-type:'+type,type,[9+i%3*211,142+Math.floor(i/3)*39,213+i%3*211,177+Math.floor(i/3)*39]))
  choices.push(item('data-scope','更改范围…',[498,90,637,118]));pager()
  if(!count)rows.push('当前范围没有可读数据声明')
 }
 else if(pageName==='data-scope')list('data-task:',task=>task||'全部任务',String)
 else if(pageName==='data-list'){
  banner={title:dataType.value,text:'范围　RAPID / '+(dataTask.value||'全部任务')}
  listTable(['名称','声明','模块 / 例程'],[247,120,273],segment,d=>[d.name,d.storage,[d.module||d.file,d.scope].filter(Boolean).join(' / ')],(value,index)=>'data:'+String(offset+index),{top:122,rowHeight:34})
  pager()
 }
 else if(pageName==='io'){
  const viewLabel=signalViews[ioView.value]||ioGroup.value
  banner={title:viewLabel,text:'从列表选择一个离线 I/O 信号'}
  listTable(['名称','模拟值','类型','设备 / 映射'],[264,85,77,214],segment,s=>[s.name,s.value??'—',s.type,[s.device,s.map].filter(Boolean).join(' / ')||'—'],s=>'signal:'+s.name,{top:122,rowHeight:40,right:ioPicker.value?425:641})
  if(!count)rows.push('该视图暂无信号')
  if(!ioPicker.value)pager()
  choices.push(item('io-filter','视图 ▾',[500,87,637,118]))
  if(ioPicker.value){
   popup={x:426,y:121,w:212,h:277}
   const field=ioPicker.value
   const entries=field==='views'?[...Object.entries(signalViews),...(ioGroups('network').length?[['network','工业网络 ›']]:[]),...(ioGroups('device').length?[['device','I/O 设备 ›']]:[])]:
    ioGroups(field).slice(ioPickerPage.value*8,ioPickerPage.value*8+8).map(value=>[value,value])
   choices.push(...entries.map(([id,label],i)=>item((field==='views'?'io-view:':'io-group:')+id,label,[429,124+i*25,635,148+i*25],{popup:true,selected:field==='views'?id===ioView.value:id===ioGroup.value})))
   if(field!=='views'){
    choices.push(item('io-groups-back','返回类型',[429,330,635,355],{popup:true}))
    if(ioPickerPage.value>0)choices.push(item('io-groups-prev','上一页',[429,362,527,391],{popup:true}))
    if((ioPickerPage.value+1)*8<ioGroups(field).length)choices.push(item('io-groups-next','下一页',[536,362,635,391],{popup:true}))
   }
  }
 }
 else if(pageName==='signal-detail'){
  const signal=ctx.signals?.find(s=>s.name===selectedSignal.value)
  if(signal){
   rows.push(signal.name+'  ·  '+signal.type,'模拟值　'+(signal.value??'—'),'设定值　'+(signal.override??'自动'),[signal.network,signal.device,signal.map].filter(Boolean).join(' / '),signal.label)
   if(/^(DI|DO)$/.test(signal.type))choices=[action('signal-set-auto','自动',168,290,{disabled:props.programRunning}),action('signal-set-0','设为 0',298,420,{disabled:props.programRunning}),action('signal-set-1','设为 1',428,550,{disabled:props.programRunning})]
   else rows.push('数值设定可在模型程序面板的 I/O 监视器操作。')
  }
 }
 else if(pageName==='data-detail'){
  const data=selectedData.value
  if(data)rows.push(data.name+'  ·  '+data.storage+' '+data.type+data.dimensions,[data.task,data.module||data.file,data.scope].filter(Boolean).join(' / '),data.file+' · 第 '+data.line+' 行','声明初值 '+(data.initial||'—'))
 }
 else if(pageName==='program-debug')rows.push(programStatus.value,programCurrent.value?.file||'',programCurrent.value?.line?'程序指针　'+programCurrent.value.line+' 行':'')
 else if(pageName==='source-view'&&fileCurrent.value){
  address=fileCurrent.value.file
  choices=[action('source-prev','上一页',9,156,{disabled:fileCurrent.value.line===1}),action('source-next','下一页',489,636,{disabled:fileCurrent.value.line+fileCurrent.value.excerpt.length>fileCurrent.value.total})]
 }
 else if(pageName==='frames'){
  rows.push('点动工具　tool0 · 工件　wobj0','直线模式以机器人基座为参考。','重定位以法兰为参考。')
  const tools=ctx.frames?.tools||[],wobjs=ctx.frames?.wobjs||[]
  if(tools.length)rows.push('备份工具　'+tools.map(tool=>tool.name).join('、'))
  if(wobjs.length)rows.push('备份工件　'+wobjs.map(wobj=>wobj.name).join('、'))
 }
 else if(pageName==='control')choices=[item('enable-toggle','使能：'+(enableState.value===1?'已使能':'未使能'),[10,100,635,145]),item('quickset','速度：'+speedPercent.value+'%',[10,155,635,200]),item('motion-mode','动作模式',[10,210,635,255]),item('axis-group','切换轴组',[10,265,635,310]),item('increment-size','增量：'+incrementName.value,[10,320,635,365]),action('lock','锁定屏幕',9,210)]
 if(pageName==='control')listTable(['设置','说明'],[233,407],panelItems,([,name,description])=>[name,description],([id])=>'control-entry:'+id,{rowHeight:30})
 if(pageName==='control-detail'){
  const setting=controlItem.value
  banner={title:panelItems.find(([id])=>id===setting)?.[1]}
  if(setting==='monitor')choices=[item('enable-toggle','使能 · '+(enableState.value===1?'已使能':'未使能'),[10,141,635,192]),item('quickset','运行速度 · '+speedPercent.value+'%',[10,202,635,253])]
  if(setting==='pendant')choices=[item('jog-mode','动作模式',[10,141,635,192]),item('increment-size','增量 · '+incrementName.value,[10,202,635,253]),action('lock','锁定屏幕',9,210)]
  if(setting==='progkeys')rows.push('四个可编程键在当前离线会话均未配置。')
  if(setting==='display')choices=[item('jog-format','位置精度 · '+positionDigits.value+' 位小数',[10,141,635,192])]
  if(setting==='language')rows.push('当前显示语言　简体中文')
  if(setting==='touch')choices=[item('reset-front','恢复正面视图',[10,141,635,192])]
 }
 if(pageName==='info'){
  const backup=ctx.backup?.displayName||ctx.backup?.filename||'尚未选择'
  const details=[
   [['连接','离线仿真'],['模式',ctx.controllerMode==='auto'?'自动':'手动'],['程序',props.programRunning?'运行中':'已停止']],
   [['备份',backup],['任务',ctx.routine?.task||'未选择'],['例程',ctx.routine?.name||'未选择']],
   [['机械单元','ROB_1'],['机器人','IRB 6700'],['关节数',String(props.joints.length)]],
   [['备份文件',String(ctx.files?.length||0)],['例程',String(ctx.routines?.length||0)],['信号',String(signals.value.length)]]
  ]
  panes=[{x:8,y:90,w:246,h:334,title:'系统信息分类'},{x:262,y:90,w:375,h:334,title:infoGroups[infoGroup.value],properties:details[infoGroup.value],labelWidth:90}]
  choices=infoGroups.map((name,i)=>item('info-group:'+i,name,[17,125+i*49,245,167+i*49],{selected:i===infoGroup.value}))
 }
 if(pageName==='logs'){
  banner={title:'离线执行事件',text:'选择事件查看详情'}
  listTable(['类型','事件','行'],[133,437,70],segment,e=>[e.type,eventLabel(e),e.line??'—'],(value,index)=>'log:'+String(offset+index),{top:121,rowHeight:27})
  if(!count)rows.push('当前离线会话暂无事件')
  pager()
 }
 if(pageName==='log-detail'&&selectedLog.value){
  const log=selectedLog.value
  rows.push(eventLabel(log),'类型　'+log.type,log.line?'程序行　'+log.line:'',log.file||'')
 }
 if(pageName==='calibrate'){
  banner={title:'机械单元',text:'选择机械单元查看离线模型位置。'}
  listTable(['名称','状态'],[236,404],[{name:'ROB_1'}],unit=>[unit.name,'仿真模型 · 校准状态未读取'],()=>'calibrate-detail',{top:133,rowHeight:48})
 }
 if(pageName==='calibrate-detail')rows.push(...props.joints.map((value,index)=>'J'+(index+1)+'　'+Number(value).toFixed(positionDigits.value)+'°'),'校准及计数器写入需要连接控制器。')
 if(pageName==='locked')choices=[item('unlock','解除屏幕锁定',[170,220,475,285])]
 if(pageName==='hotedit'){
  const selected=hotSelection.value,module=hotModules.value.find(item=>item.id===hotModule.value)
  panes=[
   {x:8,y:90,w:309,h:299,title:module?.label||'备份目标',empty:count?'':'当前备份暂无可读点位'},
   {x:325,y:90,w:312,h:299,title:'选定目标',labelWidth:73,empty:selected?'':'从左侧选择目标',
    properties:selected?[['名称',selected.name],['模块',selected.module||selected.file],['数据类型',selected.type],['来源','第 '+selected.line+' 行'],['补偿','离线查看']]:[]}
  ]
  choices=segment.map((entry,i)=>item(module?'hot-target:'+targetKey(entry):'hot-module:'+entry.id,module?entry.name:'＋ '+entry.label,[16,123+i*42,309,161+i*42],{selected:module&&targetKey(entry)===hotTarget.value}))
  if(module)choices.push(action('hot-up','返回模块',155,292))
  if(selected)choices.push(action('hot-source','定位源码',339,484))
  pager()
 }
 if(['backup-picker','task-picker','module-picker','routine-picker'].includes(pageName)&&!count)rows.push(ctx.loading?'正在读取备份…':'当前没有可选项目')
 const taskbar=windows.value.map(id=>({id,label:windowLabels[id]||titles[id],selected:id===activeWindow.value}))
 return {page:pageName,choices,rows:rows.filter(Boolean),table,banner,popup,panes,notice,address,current:pageName==='source-view'?fileCurrent.value:programCurrent.value,routine,joints:props.joints,flangePose:flangePose.value,mode:mode.value,axis:axis.value,jogLegend:pageName==='jog'?pendantJogLegend(mode.value,Math.floor(axis.value/3)):'',enableState:enableState.value,emergency:emergency.value,speedPercent:speedPercent.value,programRunning:props.programRunning,controllerMode:ctx.controllerMode,incrementEnabled:incrementEnabled.value,taskbar,activeWindow:activeWindow.value,windowLimit:windowLimit.value,positionDigits:positionDigits.value,quickTab:quickTab.value}
})
function chooseAxis(index){axis.value=index;openPage('jog');help.value={title:'J'+(index+1)+' 关节点动',text:'当前轴组 '+(index<3?'1–3':'4–6')+'。摇杆左右、上下、旋转分别对应当前组的三个轴。'}}
function showFile(file,start=1){
 const lines=(file.text||'').split(/\r\n|\n|\r/)
 fileCurrent.value={file:file.name,fileId:file.id,line:start,total:lines.length,excerpt:lines.slice(start-1,start+12).map((text,index)=>({line:start+index,text}))}
 openPage('source-view',{window:false})
}
function selectMenu(action){
 if(windowLimit.value){if(action==='window-limit-dismiss')windowLimit.value=false;return}
 if(page.value==='locked'&&action!=='unlock')return
 const ctx=programContext.value
 if(action==='unlock'){openPage('menu',{window:false});return}
 if(action==='list-next'||action==='list-prev'){const max=Math.max(0,Math.ceil(listItems.value.length/(listSizes[page.value]||6))-1);listPage.value=Math.max(0,Math.min(max,listPage.value+(action==='list-next'?1:-1)));return}
 if(action.startsWith('window:')){const id=action.slice(7);if(windows.value.includes(id))openPage(id);return}
 if(action.startsWith('choose-task:')){taskFilter.value=action.slice(12);moduleFilter.value='';openPage('module-picker',{window:false,reset:true});return}
 if(action.startsWith('choose-module:')){moduleFilter.value=action.slice(14);openPage('routine-picker',{window:false,reset:true});return}
 if(action.startsWith('choose-routine:')){if(!props.programRunning){programControl.value?.selectRoutine(action.slice(15));openPage(activeWindow.value||'program')}return}
 if(action.startsWith('choose-backup:')){if(!props.programRunning){programControl.value?.selectBackup(action.slice(14));openPage(windows.value.length===maxWindows&&!windows.value.includes('production')?activeWindow.value:'production')}return}
 if(action.startsWith('choose-file:')){const file=ctx.files?.find(f=>f.id===action.slice(12));if(file?.readable!==false&&file)showFile(file);else help.value={title:'文件不可读',text:file?.reason||'没有可读取的文本内容。'};return}
 if(action==='source-prev'||action==='source-next'){const current=fileCurrent.value,file=ctx.files?.find(f=>f.id===current?.fileId);if(file)showFile(file,Math.max(1,Math.min(current.total,current.line+(action==='source-next'?13:-13))));return}
 if(action.startsWith('signal:')){selectedSignal.value=action.slice(7);openPage('signal-detail',{window:false});return}
 if(action==='io-filter'){ioPicker.value=ioPicker.value?'':'views';return}
 if(action==='io-groups-back'){ioPicker.value='views';return}
 if(action==='io-groups-prev'||action==='io-groups-next'){ioPickerPage.value+=action.endsWith('next')?1:-1;return}
 if(action.startsWith('io-view:')){
  const view=action.slice(8)
  if(view==='network'||view==='device'){ioPicker.value=view;ioPickerPage.value=0}
  else{ioView.value=view;ioPicker.value='';listPage.value=0}
  return
 }
 if(action.startsWith('io-group:')){ioView.value=ioPicker.value;ioGroup.value=action.slice(9);ioPicker.value='';listPage.value=0;return}
 if(action.startsWith('signal-set-')){const signal=ctx.signals?.find(s=>s.name===selectedSignal.value),value=action.slice(11);if(!props.programRunning&&signal&&/^(DI|DO)$/.test(signal.type))programControl.value?.setSignal(signal.name,value==='auto'?undefined:Number(value));return}
 if(action.startsWith('data:')){selectedData.value=listItems.value[Number(action.slice(5))];openPage('data-detail',{window:false});return}
 if(action==='data-scope'){openPage('data-scope',{window:false,reset:true});return}
 if(action.startsWith('data-task:')){dataTask.value=action.slice(10);openPage('data',{window:false,reset:true});return}
 if(action.startsWith('data-type:')){dataType.value=action.slice(10);openPage('data-list',{window:false,reset:true});return}
 if(action.startsWith('hot-module:')){hotModule.value=action.slice(11);hotTarget.value='';listPage.value=0;return}
 if(action.startsWith('hot-target:')){hotTarget.value=action.slice(11);return}
 if(action==='hot-up'){hotModule.value='';hotTarget.value='';listPage.value=0;return}
 if(action==='hot-source'){const target=hotSelection.value,file=ctx.files?.find(f=>f.id===target?.fileId);if(file&&file.readable!==false)showFile(file,target.line);return}
 if(action.startsWith('control-entry:')){
  const id=action.slice(14)
  if(['io','info','logs','frames'].includes(id))openPage(id)
  else{controlItem.value=id;openPage('control-detail',{window:false})}
  return
 }
 if(action.startsWith('info-group:')){infoGroup.value=Number(action.slice(11));return}
 if(action.startsWith('log:')){selectedLog.value=listItems.value[Number(action.slice(4))];openPage('log-detail',{window:false});return}
 if(action.startsWith('quick-tab:')){quickTab.value=action.slice(10);return}
 if(action==='reset-front'){pendantModel.value?.resetView();return}
 if(action.startsWith('position-digits:')){positionDigits.value=Number(action.slice(16));closePage();return}
 if(action.startsWith('set-jog:')){
  const selected=action.slice(8)
  mode.value=selected.startsWith('joint-')?'joint':selected
  if(mode.value==='joint')axis.value=selected==='joint-4'?3:0
  closePage();return
 }
 if(['jog-mode','jog-format','backup-info','calibrate-detail'].includes(action)){openPage(action,{window:false});return}
 if(action==='enable-toggle'){toggleEnable();return}
 if(action==='session-logout'||action==='lock'){setEnable(0);openPage('locked',{window:false});return}
 if(action==='session-restart'){setEnable(0);programControl.value?.resetPointer();mode.value='joint';setSpeed(100);windows.value=[];activeWindow.value='';openPage('menu',{window:false});return}
 if(action==='program-load'){if(!props.programRunning)openPage('backup-picker',{window:false,reset:true});return}
 if(action==='program-declarations'){if(openPage('data',{reset:true}))dataTask.value=ctx.routine?.task||'';return}
 if(action==='program-main'){const main=ctx.routines?.find(r=>/^main$/i.test(r.name)&&r.task===ctx.routine?.task);if(!props.programRunning&&main)programControl.value?.resetPointer(main.id);else if(!main)help.value={title:'PP 移至 Main',text:'当前任务没有可读取的 Main 例程。'};return}
 if(action==='program-pointer'){if(!props.programRunning)programControl.value?.resetPointer();return}
 if(action==='program-debug'){openPage('program-debug',{window:false});return}
 if(action==='program-task'){openPage('task-picker',{window:false,reset:true});return}
 if(action==='program-module'){taskFilter.value=ctx.routine?.task||'';moduleFilter.value='';openPage('module-picker',{window:false,reset:true});return}
 if(action==='program-select-routine'){taskFilter.value=ctx.routine?.task||'';moduleFilter.value=ctx.routine?.fileId||'';openPage('routine-picker',{window:false,reset:true});return}
 if(action.startsWith('speed-')){const [,kind,amount]=action.split('-');setSpeed(kind==='set'?Number(amount):speedPercent.value+(kind==='plus'?1:-1)*Number(amount));return}
 if(/^(io|jog|program|frames|control|logs|info|remote)-\d+$/.test(action))action=action.replace(/-\d+$/,'')
 if(action==='remote'){pendantModel.value?.openJoystick();help.value={title:'摇杆方向',text:'点击黑色摇杆可展开蓝色方向键；斜向同时操作两个方向。运动受使能、轴组和动作模式控制。'};return}
 if(action.startsWith('remote-')){if(action==='remote-stop'){programControl.value?.stop();emit('stop');return}const direction={n:[0,1,0],ne:[1,1,0],e:[1,0,0],se:[1,-1,0],s:[0,-1,0],sw:[-1,-1,0],w:[-1,0,0],nw:[-1,1,0],'z-plus':[0,0,1],'z-minus':[0,0,-1]}[action.slice(7)];if(direction)jog({directions:direction,remote:true});return}
 if(action==='quickset'){
  if(page.value==='quickset')closePage()
  else{quickReturn=page.value;openPage('quickset',{window:false})}
  return
 }
 if(action==='menu'){openPage(page.value==='menu'?(activeWindow.value||'menu'):'menu',{window:false});return}
 if(action==='close'){closePage();return}
 if(['mechanical-unit','motion-mode','axis-group','increment'].includes(action)){hardwareControl(action);return}
 if(action==='increment-size'){increment.value=increment.value===.005 ? .02 : increment.value===.02 ? .2 : .005;incrementEnabled.value=true;return}
 if(action.startsWith('axis-')){chooseAxis(Number(action.slice(5)));return}
 if(action==='jog'){chooseAxis(axis.value);return}
 if(action==='frames-tool'||action==='frames-workobject'){openPage('frames');return}
 if(titles[action]){openPage(action);return}
 if(action==='jog-positive'||action==='jog-negative'){jog(action==='jog-positive'?1:-1);return}
 if(['start','stop','forward'].includes(action)){hardwareControl(action);return}
 const text={'base-frame':'基坐标固定在机器人底座，X/Y 为水平面方向，Z 向上。直线模式的摇杆操作以该坐标为基准。','tool-frame':'法兰坐标系随末端转动；工具 TCP 由工具数据给出。重定位模式改变法兰方向。','tcp':'TCP 是程序用于定位的工具工作点；更换外形模型不会改写程序中的 TCP，程序联动按备份数据计算。','info':'ABB IRB 6700-150/3.20，IRC5 / RobotWare 6。运动学使用本机 ABB 原始 CAD 的 DH 参数和补偿矩阵。'}
 help.value={title:action==='info'?'系统信息':{'base-frame':'基坐标系','tool-frame':'工具坐标系','tcp':'工具 TCP'}[action]||action,text:text[action]||'选择屏幕功能或实体按键。'}
}
function inspectKey(id){const key=pendantKeys.find(k=>k.id===id);if(key)help.value={title:key.label,text:key.text};else if(id==='emergency')explainHardware(id);else if(id.startsWith('jog-'))explainHardware('joystick')}
let manualJogging=false,heldProgram=false
function jog(value){
 if(!motionAllowed.value){help.value={title:'手动运动未获许可',text:interlockReason.value};return}
 if(props.playing||props.programRunning){
  if(props.programRunning||!manualJogging)help.value={title:'模型正在运动',text:'请先停止当前动作，再进行手动点动。'}
  return
 }
 const step=jogStep.value
 const group=Math.floor(axis.value/3)*3,direct=typeof value==='number'
 const direction=direct?value:value.direction,channel=direct?axis.value%3:value.channel
 const directions=value?.directions||[0,1,2].map(i=>i===channel?direction:0)
 const components=direct?directions:pendantJogComponents(directions,mode.value,group/3)
 const length=Math.hypot(...components)
 if(!length)return
 const vector=new Vector3(...components).multiplyScalar(step/length)
 if(!value?.remote)openPage('jog')
 if(mode.value==='joint'){
  const deltas=components.map((value,index)=>({axis:group+index,delta:value*step/length})).filter(move=>move.delta)
  programControl.value?.poseChanged()
  manualJogging=true
  emit('jog',{deltas,duration:incrementEnabled.value?.08:.25,speed:()=>speedPercent.value/100})
  help.value={title:'关节点动',text:deltas.map(move=>'J'+(move.axis+1)+' '+(move.delta>0?'+':'')+format(move.delta)+'°').join(' · ')}
  return
 }
 const target=robotFlangeMatrix(props.joints,props.jointLimits)
 if(mode.value==='linear'){const p=new Vector3().setFromMatrixPosition(target).addScaledVector(vector,.001);target.setPosition(p)}
 else target.multiply(new Matrix4().makeRotationAxis(vector.clone().normalize(),step*Math.PI/180))
 const result=inverseRobotJoints(target,props.joints,{attempts:1,positionTolerance:.000001,rotationTolerance:.000001,limits:props.jointLimits})
 if(!result.ok){help.value={title:'点动停止',text:result.reason};return}
 programControl.value?.poseChanged()
 manualJogging=true
 emit('move',{frames:[result.joints],duration:incrementEnabled.value?.08:.35,speed:()=>speedPercent.value/100,done:()=>{}})
 help.value={title:mode.value==='linear'?'基坐标直线点动':'法兰重定位',text:'沿所选方向点动 '+step+(mode.value==='linear'?'mm':'°')+'，按逆运动学更新六轴。'}
}
function explainHardware(id){const item=pendantHardware.find(h=>h.id===id);if(item)help.value={title:item.label,text:item.text}}
function hardwareControl(action){
 if(action==='jog-release'){if(manualJogging){manualJogging=false;emit('stop')}return}
 if(action==='hold-release'){if(heldProgram){heldProgram=false;hardwareControl('stop')}return}
 if(action==='hold-start'){
  if(props.programRunning||props.playing||!motionAllowed.value||page.value==='locked')return
  heldProgram=true
  hardwareControl('start')
  return
 }
 if(action==='enable'){toggleEnable();return}
 if(action==='reset-emergency'){resetEmergency();return}
 if(action==='emergency'){emergency.value=true;setEnable(0);help.value={title:'模拟急停',text:'程序和点动已停止。复位急停后仍需重新使能并主动启动。'};return}
 inspectKey(action)
 if(action.startsWith('preset-')){help.value={title:'可编程键未配置',text:'实机功能由控制面板 ProgKeys 决定，当前没有读取到现场按键配置。'};return}
 if(action==='mechanical-unit'){help.value={title:'机械单元 ROB_1',text:'当前只有一个机器人机械单元，选择保持 ROB_1。'};return}
 if(action==='axis-group'){mode.value='joint';chooseAxis(axis.value<3?3:0);return}
 if(action==='increment'){incrementEnabled.value=!incrementEnabled.value;help.value={title:'切换增量',text:incrementEnabled.value?'启用已选择的增量':'关闭增量；鼠标摇杆使用短点动'};return}
 if(action==='motion-mode'){mode.value=mode.value==='joint'?'linear':mode.value==='linear'?'orient':'joint';openPage('jog');return}
 if(action==='stop'){heldProgram=false;manualJogging=false;programControl.value?.stop();emit('stop');return}
 if(['start','forward','backward'].includes(action)){
  if(!motionAllowed.value){help.value={title:'程序运动未获许可',text:interlockReason.value};return}
  if(!['program','production'].includes(page.value))openPage('production')
  if(action==='start')programControl.value?.start();else if(action==='forward')programControl.value?.step();else help.value={title:'步退尚未实现',text:'IRC5步退按RAPID指令处理，不能用模型姿态历史代替；当前不执行步退。'}
 }
}
function setEnable(value){enableState.value=value;if(value!==1)hardwareControl('stop');help.value={title:'背部三段使能',text:value===1?'当前模拟使能处于中间位，可操作摇杆或运行程序。':value===2?'完全压下，运动许可撤销。':'已松开使能，运动停止。'}}
function toggleEnable(){if(!emergency.value&&page.value!=='locked')setEnable(enableState.value===0?1:0)}
function resetEmergency(){emergency.value=false;setEnable(0)}

onMounted(()=>emit('target',robotTarget.value))
onBeforeUnmount(()=>emit('target',null))
</script>
<style scoped>
.pendant-live-status{display:flex;flex-direction:column;gap:6px;margin-top:12px;padding:12px 16px;background:#eaf5f0;border:1px solid #bcdccd;border-radius:10px;color:#256751;font-size:13px}.pendant-live-status small{color:#648777}
.abb-linked-pendant{display:grid;grid-template-columns:minmax(300px,.85fr) minmax(400px,1.4fr);gap:18px;padding:18px;min-height:0;overflow:auto;flex:1}.pendant-column,.pendant-robot-column{min-width:0}.pendant-help{padding:14px 16px;margin-top:12px;border:1px solid #d4e4ec;background:#edf7fa;border-radius:10px}.pendant-help strong{font-size:14px;color:#256679}.pendant-help p{font-size:13px;line-height:1.8;color:#5c7c90;margin:7px 0 0}.pendant-robot-column{display:flex;flex-direction:column}.pendant-robot-target{height:430px;flex:1;min-height:300px;position:relative;display:flex;background:radial-gradient(ellipse at 50% 35%,#fff,#dbe8f1);border:1px solid #d2e2ec;border-radius:12px;overflow:hidden}.pendant-robot-target :deep(.robot-stage){width:100%;height:100%}.pendant-axis-row{display:flex;gap:5px;margin-top:12px;flex-wrap:wrap}.pendant-axis-row output{flex:1;white-space:nowrap;font-size:12px;padding:7px;text-align:center;border:1px solid #d3e2ea;border-radius:7px;color:#618093;background:#fff}.pendant-axis-row b{display:block;font-size:11px;margin-top:3px}
@media(max-width:850px){.abb-linked-pendant{grid-template-columns:1fr;padding:12px}.pendant-robot-target{height:360px;flex:none}.pendant-column{max-width:600px;width:100%;justify-self:center}}
.abb-linked-pendant>.pendant-model-pane{grid-column:1;grid-row:1;min-width:0;display:flex}
.pendant-model-pane :deep(.flexpendant-model){width:100%;min-width:0}
.abb-linked-pendant>.pendant-robot-target{grid-column:2;grid-row:1;min-width:0}
.abb-linked-pendant.is-pendant-primary>.pendant-model-pane{grid-column:2}
.abb-linked-pendant.is-pendant-primary>.pendant-robot-target{grid-column:1}
.abb-linked-pendant>.pendant-column,.abb-linked-pendant.is-pendant-primary>.pendant-column{grid-column:1;grid-row:2}
.abb-linked-pendant>.pendant-robot-column,.abb-linked-pendant.is-pendant-primary>.pendant-robot-column{grid-column:2;grid-row:2;align-self:end}
.pendant-current-code{font:11px/1.6 Consolas,monospace;overflow-wrap:anywhere}
@media(min-width:851px){
 .abb-linked-pendant{grid-template-rows:minmax(300px,1fr) auto}
 .abb-linked-pendant.is-pendant-primary{grid-template-columns:minmax(265px,.8fr) minmax(420px,2.2fr)}
 .abb-linked-pendant>.pendant-robot-target{grid-row:1/3;height:auto;min-height:0;margin-bottom:72px;align-self:stretch}
 .abb-linked-pendant.is-pendant-primary>.pendant-robot-target{grid-row:1/3}
 .abb-linked-pendant.is-pendant-primary>.pendant-column{grid-column:2}
 .abb-linked-pendant.is-pendant-primary>.pendant-robot-column{grid-column:1}
}
@media(max-width:850px){.abb-linked-pendant>.pendant-model-pane,.abb-linked-pendant.is-pendant-primary>.pendant-model-pane,.abb-linked-pendant>.pendant-robot-target,.abb-linked-pendant.is-pendant-primary>.pendant-robot-target{grid-column:1}.abb-linked-pendant:not(.is-pendant-primary)>.pendant-model-pane{grid-row:2}.abb-linked-pendant:not(.is-pendant-primary)>.pendant-robot-target{grid-row:1;height:360px}.abb-linked-pendant.is-pendant-primary>.pendant-model-pane{grid-row:1}.abb-linked-pendant.is-pendant-primary>.pendant-robot-target{grid-row:2;height:240px}.abb-linked-pendant>.pendant-column,.abb-linked-pendant.is-pendant-primary>.pendant-column{grid-column:1;grid-row:3}.abb-linked-pendant>.pendant-robot-column,.abb-linked-pendant.is-pendant-primary>.pendant-robot-column{grid-column:1;grid-row:4}}
</style>


