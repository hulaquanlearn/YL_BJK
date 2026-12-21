import {createTraceHistory} from '../src/utils/abb-program-trace.mjs'
import {createLocalProgram} from '../src/utils/abb-local-program.mjs'
import {backupSignals,rapidDeclarations} from '../src/utils/abb-program-inspection.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import {ref,shallowRef,computed,watch,reactive,toRefs,nextTick,effectScope} from 'vue'

test('receiving-pose interlock does not cancel manual positioning, but revoking an active program still stops it',async()=>{
 const events=[],props=reactive({joints:[0,0,0,0,90,0],motionAllowed:true,speedPercent:100,toolType:'tool-640'});let session
 class Session{constructor(options){this.options=options;this.running=false;this.state={checkpoint:42};session=this}stop(){this.running=false;this.options.stopMotion()}}
 const script=fs.readFileSync(new URL('../src/components/agv/AbbProgramControl.vue',import.meta.url),'utf8').match(/<script setup>([\s\S]*?)<\/script>/)[1].replace(/^import .+$/gm,'')
 const ctx=vm.createContext({createTraceHistory,createLocalProgram,backupSignals,rapidDeclarations,ref,shallowRef,computed,watch,reactive,toRefs,inject:()=>reactive({backupId:'',routineId:''}),useRoute:()=>({query:{}}),onMounted(){},onBeforeUnmount(){},defineProps:()=>props,defineEmits:()=>((name,value)=>events.push({name,value})),defineExpose(){},AbbProgramSession:Session});const scope=effectScope();scope.run(()=>vm.runInContext(script,ctx))
 props.motionAllowed=false;await nextTick();assert.equal(events.filter(e=>e.name==='stop').length,0,'changing receivingMotion must not cancel its own manual move')
 props.motionAllowed=true;await nextTick();session.running=true;props.motionAllowed=false;await nextTick();assert.equal(events.filter(e=>e.name==='stop').length,1);assert.equal(session.state.checkpoint,42);scope.stop()
})

test('restart clears the old checkpoint and blocks execution until the rendered robot returns home',async()=>{
 let finishReset,session;const events=[],props=reactive({joints:[20,10,0,0,90,0],motionAllowed:true,speedPercent:100,toolType:'tool-640',resetPose:()=>new Promise(resolve=>{finishReset=resolve})})
 class Session{constructor(options){this.options=options;this.running=false;this.state={checkpoint:42};session=this}stop(){this.running=false;this.options.stopMotion()}clear(){this.stop();this.state=null}}
 const script=fs.readFileSync(new URL('../src/components/agv/AbbProgramControl.vue',import.meta.url),'utf8').match(/<script setup>([\s\S]*?)<\/script>/)[1].replace(/^import .+$/gm,'')
 const ctx=vm.createContext({createTraceHistory,createLocalProgram,backupSignals,rapidDeclarations,ref,shallowRef,computed,watch,reactive,toRefs,inject:()=>reactive({backupId:'',routineId:''}),useRoute:()=>({query:{}}),onMounted(){},onBeforeUnmount(){},defineProps:()=>props,defineEmits:()=>((name,value)=>events.push({name,value})),defineExpose(){},AbbProgramSession:Session}),scope=effectScope()
 scope.run(()=>vm.runInContext(script,ctx));const restarted=ctx.restart();assert.equal(session.state,null);assert.equal(vm.runInContext('busy.value',ctx),true);assert.ok(events.some(event=>event.name==='running'&&event.value))
 finishReset();await restarted;assert.equal(vm.runInContext('busy.value',ctx),false);assert.ok(events.some(event=>event.name==='status'&&event.value.includes('回到起始位')));assert.equal(events.findLast(event=>event.name==='running').value,false);scope.stop()
})

test('invalid settings stay editable, blocked code stays separate from RAPID, reset clears the run summary',async()=>{
 const props=reactive({joints:[0,0,0,0,90,0],motionAllowed:true,speedPercent:100,toolType:'tool-640'})
 let session,starts=0
 class Session{
  constructor({update}){this.update=update;session=this}
  clear(){this.state=null}
  async run(){starts++;this.update({error:'initial request failed',busy:false})}
 }
 const script=fs.readFileSync(new URL('../src/components/agv/AbbProgramControl.vue',import.meta.url),'utf8').match(/<script setup>([\s\S]*?)<\/script>/)[1].replace(/^import .+$/gm,'')
 const ctx=vm.createContext({createTraceHistory,createLocalProgram,backupSignals,rapidDeclarations,ref,shallowRef,computed,watch,reactive,toRefs,inject:()=>reactive({backupId:'a',routineId:'main'}),useRoute:()=>({query:{}}),onMounted(){},onBeforeUnmount(){},defineProps:()=>props,defineEmits:()=>()=>{},defineExpose(){},AbbProgramSession:Session})
 const scope=effectScope(),run=code=>vm.runInContext(code,ctx)
 scope.run(()=>run(script))
 run("plan.value={routine:{name:'main'}};index.value={automation:{id:'cell'}};source.value={files:[{id:'f',name:'Main.mod',text:'GetHeight;'}]}")
 for(const [height,capacity] of [[901,90],[39,90],[50,9],[50,251],['',90],[50,'']]){
  ctx.height=height;ctx.capacity=capacity
  await run('targetHeight.value=height;capacityLitres.value=capacity;start()')
  assert.ok(run('parameterError.value'))
  assert.equal(run('sourceLocked.value'),false)
 }
 assert.equal(starts,0)
 await run('targetHeight.value=40;capacityLitres.value=90;start()')
 assert.equal(starts,1)
 assert.equal(run('sourceLocked.value'),false)
 assert.equal(run('parameterError.value'),'')
 session.state={}
 const stop={type:'blocked',code:'protected-motion',fileId:'f',line:1,routine:'main'}
 session.update({current:stop,stop,error:'',events:[{type:'substitution'},{type:'motion'}]})
 assert.equal(run('current.value.code'),'GetHeight;')
 assert.equal(run('missingSource.value'),true)
 await run('start()');await run('step()')
 assert.equal(starts,1)
 assert.equal(run('substitutions.value'),1)
 assert.equal(run('completedCount.value'),1)
 run('clear()')
 assert.equal(run('blocked.value'),false)
 assert.equal(run('substitutions.value+completedCount.value+runMs.value'),0)
 scope.stop()
})

test('model uses account selection, honors the requested entry, and preserves checkpoints on cancellation',async()=>{
 const script=fs.readFileSync(new URL('../src/components/agv/AbbProgramControl.vue',import.meta.url),'utf8').match(/<script setup>([\s\S]*?)<\/script>/)[1].replace(/^import .+$/gm,'')
 for(const explicit of [false,true]){
  const routines=['main','Check'].map(name=>({kind:'PROC',id:'file:'+name,name,startLine:1,endLine:3,fileId:'file'}))
  const props=reactive({joints:[0,0,0,0,90,0],motionAllowed:true,speedPercent:100,toolType:'tool-640'})
  let mount,confirm=false,selected='b',session
  const events=[]
  class Session{
   constructor({update}){session=this;this.update=update}
   clear(){this.state=null}
   markManualPoseChange(){this.manualPoseChanged=true}
  }
  const ctx=vm.createContext({backupSignals,rapidDeclarations,createTraceHistory,createLocalProgram:()=>({load(){}}),
   ref,shallowRef,computed,watch,reactive,toRefs,inject:(_,value)=>value,
   useRoute:()=>({query:explicit?{backup:'a',routine:'file:Check'}:{}}),
   defineProps:()=>props,defineEmits:()=>name=>events.push(name),defineExpose(){},
   onMounted:fn=>mount=fn,onBeforeUnmount(){},AbbProgramSession:Session,
   window:{confirm:()=>confirm,addEventListener(){}},getUser:()=>({id:7}),
   localStorage:{getItem:k=>k==='robot-library-last-7'?selected:null,setItem:(k,v)=>{selected=v}},
   listRobotBackups:async()=>({data:[{id:'a',displayName:'酿酒'},{id:'b',displayName:'制曲'}]}),
   getRobotBackup:async()=>({data:{report:{files:[]}}}),
   getRobotMotion:async(_,id)=>({data:id?{routine:routines.find(r=>r.id===id)}:{routines}})
  })
  const scope=effectScope(),run=code=>vm.runInContext(code,ctx)
  scope.run(()=>run(script));await mount()
  assert.equal(run('backupId.value'),explicit?'a':'b')
  assert.equal(run('routineId.value'),explicit?'file:Check':'file:main')
  assert.equal(run('actionText.value'),explicit?'运行例程':'运行主程序')
  run('sourceLocked.value=true');session.state={line:8}
  session.update({busy:false,stop:{type:'wait',signal:'diReady',expected:1}})
  await nextTick()
  assert.ok(events.includes('attention'));assert.equal(run('actionText.value'),'查看输入')
  await run("selectBackup('b')");assert.equal(session.state.line,8)
  run('poseChanged()');assert.equal(run('actionText.value'),'需重置')
  confirm=true;await run("selectBackup('a')")
  assert.equal(selected,'a');assert.equal(session.state,null)
  scope.stop()
 }
})
