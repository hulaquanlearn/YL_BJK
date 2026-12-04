import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import {Matrix4,Vector3} from 'three'
import {robotFlangeMatrix,robotReferenceJoints,robotJointLimits} from '../src/utils/abb-kinematics.mjs'
import {inverseRobotJoints} from '../src/utils/abb-inverse-kinematics.mjs'
import {pendantKeys,pendantJogComponents,pendantJogLegend} from '../src/utils/abb-pendant-controls.mjs'
import {pendantHardware} from '../src/utils/abb-guide.mjs'
import {drawPendantScreen} from '../src/utils/abb-pendant-screen.mjs'

function controller(){
 const events=[],calls=[],watchers=[],props={joints:robotReferenceJoints.slice(),playing:false,programSpeed:100}
 const script=fs.readFileSync(new URL('../src/components/agv/AbbPendantControl.vue',import.meta.url),'utf8').match(/<script setup>([\s\S]*?)<\/script>/)[1].replace(/^import .*$/gm,'')
 const context=vm.createContext({ref:value=>({value}),computed:fn=>({get value(){return fn()}}),useRoute:()=>({query:{}}),defineProps:()=>props,defineEmits:()=>((name,value)=>events.push({name,value})),watch:(get,fn)=>watchers.push({get,fn}),onMounted(){},onBeforeUnmount(){},Matrix4,Vector3,robotFlangeMatrix,robotJointLimits,inverseRobotJoints,pendantKeys,pendantHardware,pendantJogComponents,pendantJogLegend})
 vm.runInContext(script+'\nthis.subject={jog,selectMenu,hardwareControl,enableState,motionAllowed,emergency,mode,axis,page,screen,screenStatus,programControl,increment,incrementEnabled,help,speedPercent,pendantModel,programContext,programCurrent};',context)
 const state=context.subject;state.programControl.value={stop:()=>calls.push('stop'),start:()=>calls.push('start'),step:()=>calls.push('step'),poseChanged:()=>calls.push('poseChanged')}
 return {state,events,calls,props,syncProps:()=>watchers.forEach(w=>w.fn(w.get()))}
}

test('screen arrows require enable and diagonal directions move two joints together in the selected axis group',()=>{
 const {state:s,events,calls}=controller();s.pendantModel.value={openJoystick:()=>calls.push('openJoystick')};s.selectMenu('remote');s.selectMenu('remote-ne')
 assert.equal(events.some(e=>e.name==='jog'),false)
 s.hardwareControl('enable');s.incrementEnabled.value=true;assert.equal(s.motionAllowed.value,true);s.selectMenu('remote-ne')
 let move=events.findLast(e=>e.name==='jog').value
 assert.deepEqual(Array.from(move.deltas,d=>d.axis),[0,1]);assert.ok(Math.abs(Math.hypot(...move.deltas.map(d=>d.delta))-.02)<1e-10)
 s.selectMenu('axis-group');assert.equal(s.page.value,'jog');s.selectMenu('remote-sw')
 move=events.findLast(e=>e.name==='jog').value;assert.deepEqual(Array.from(move.deltas,d=>d.axis),[3,4]);assert.ok(move.deltas.every(d=>d.delta>0))
 s.hardwareControl('enable');assert.equal(s.motionAllowed.value,false);const count=events.filter(e=>e.name==='jog').length;s.selectMenu('remote-n');assert.equal(events.filter(e=>e.name==='jog').length,count)
})

test('linear diagonal arrows preserve their screen and solve a real 1mm combined TCP displacement',()=>{
 const {state:s,events,props}=controller();s.hardwareControl('enable');s.incrementEnabled.value=true;s.selectMenu('remote');s.selectMenu('motion-mode');assert.equal(s.page.value,'jog');assert.equal(s.mode.value,'linear')
 s.selectMenu('remote-ne');const move=events.findLast(e=>e.name==='move').value
 const before=new Vector3().setFromMatrixPosition(robotFlangeMatrix(props.joints)),after=new Vector3().setFromMatrixPosition(robotFlangeMatrix(move.frames.at(-1))),delta=after.sub(before)
 assert.ok(Math.abs(delta.x+.001/Math.sqrt(2))<.000001);assert.ok(Math.abs(delta.y-.001/Math.sqrt(2))<.000001);assert.ok(Math.abs(delta.z)<.000001)
 assert.ok(!s.screen.value.choices.some(c=>/^remote-(n|ne|e|se|s|sw|w|nw)$/.test(c.id)),'directions now appear beside the physical joystick')
})

test('emergency stop cancels motion, blocks program start, and reset requires enabling again',()=>{
 const {state:s,calls}=controller();s.hardwareControl('enable');s.hardwareControl('start');assert.ok(calls.includes('start'));calls.length=0
 s.hardwareControl('emergency');assert.equal(s.emergency.value,true);assert.equal(s.motionAllowed.value,false);assert.ok(calls.includes('stop'));s.hardwareControl('start');assert.ok(!calls.includes('start'))
 s.hardwareControl('reset-emergency');assert.equal(s.motionAllowed.value,false);s.hardwareControl('enable');s.hardwareControl('forward');assert.ok(calls.includes('step'))
})

test('quick-setting zero speed stops and blocks motion until a nonzero speed is chosen',()=>{
 const {state:s,calls,events}=controller();s.hardwareControl('enable');s.selectMenu('speed-set-0');assert.equal(s.motionAllowed.value,false);assert.ok(calls.includes('stop'))
 s.selectMenu('remote-ne');assert.ok(!events.some(e=>e.name==='jog'));s.selectMenu('speed-set-25');assert.equal(s.motionAllowed.value,true);assert.equal(s.speedPercent.value,25)
 s.selectMenu('remote-ne');assert.ok(events.some(e=>e.name==='jog'))
})

test('menu pages are usable and production displays the same current source as the linked program',()=>{
 const {state:s,props}=controller(),current={file:'Current.mod',line:42,excerpt:[{line:42,text:'MoveJ p1,v100,z10,tool0;'}]}
 props.programCurrent=current;props.programContext={routine:{name:'CurrentRoutine'},files:[{id:'f1',name:'Current.mod',text:'MODULE Current\nENDMODULE'}],signals:[{name:'di1',type:'DI',value:0}]}
 for(const page of ['io','control','logs','info','backup','files','calibrate','hotedit']){s.selectMenu(page);assert.equal(s.page.value,page);s.selectMenu('close')}
 s.selectMenu('production');assert.equal(s.page.value,'production');assert.equal(s.screen.value.current,current);assert.equal(s.screen.value.routine.name,'CurrentRoutine')
 s.selectMenu('choose-file:f1');assert.equal(s.screen.value.current.file,'Current.mod');assert.equal(s.screen.value.current.excerpt[0].text,'MODULE Current')
 s.selectMenu('lock');s.selectMenu('program');assert.equal(s.page.value,'locked');s.selectMenu('unlock');assert.equal(s.page.value,'menu')
})

test('six LCD windows fit without overlapping quick settings and a seventh can be opened after closing one',()=>{
 const {state:s}=controller()
 const context={setTransform(){},fillRect(){},strokeRect(){},fillText(){},measureText(text){return {width:text.length*8}}}
 const canvas={width:645,height:483,getContext:()=>context}
 const draw=()=>drawPendantScreen(canvas,{step:s.screen.value})
 for(const view of ['production','hotedit','io','jog','program','data'])s.selectMenu(view)
 const windows=draw().filter(area=>area.id.startsWith('window:'))
 assert.equal(windows.length,6)
 assert.ok(windows.at(-1).right<=draw().find(area=>area.id==='quickset').left)
 s.selectMenu('menu');s.selectMenu('calibrate')
 assert.deepEqual(draw().map(area=>area.id),['window-limit-dismiss'])
 s.selectMenu('window:production');assert.equal(s.page.value,'data')
 s.selectMenu('window-limit-dismiss');s.selectMenu('close');s.selectMenu('calibrate')
 assert.equal(s.page.value,'calibrate');assert.equal(s.screen.value.taskbar.length,6)
})

test('I/O categories and devices filter real signals and data categories retain their task scope',()=>{
 const {state:s,props}=controller()
 props.programContext={
  signals:[{name:'Ready',type:'DI',device:'PLC1',value:1},{name:'Motor',type:'DO',device:'PLC2',value:0}],
  declarations:[{name:'other',type:'robtarget',task:'T_ROB2',fileId:'other',line:2},{name:'p1',type:'robtarget',task:'T_ROB1',fileId:'main',line:2}]
 }
 s.selectMenu('io');s.selectMenu('io-filter');s.selectMenu('io-view:DO')
 assert.equal(s.screen.value.table.rows.length,1);assert.equal(s.screen.value.table.rows[0][0],'Motor')
 s.selectMenu('io-filter');s.selectMenu('io-view:device');s.selectMenu('io-group:PLC1')
 assert.equal(s.screen.value.table.rows.length,1);assert.equal(s.screen.value.table.rows[0][0],'Ready')
 s.selectMenu('data');s.selectMenu('data-scope');s.selectMenu('data-task:T_ROB1');s.selectMenu('data-type:robtarget')
 assert.equal(s.screen.value.table.rows.length,1);assert.equal(s.screen.value.table.rows[0][0],'p1')
 s.selectMenu('data:0');assert.match(s.screen.value.rows[0],/^p1/);s.selectMenu('close');assert.equal(s.page.value,'data-list')
})

test('HotEdit selects a backup robtarget and opens its source without issuing a program command',()=>{
 const {state:s,props,events}=controller()
 props.programContext={
  declarations:[{name:'p1',type:'robtarget',task:'T_ROB1',module:'Main',fileId:'main',line:2}],
  files:[{id:'main',name:'Main.mod',text:'MODULE Main\nCONST robtarget p1:=[[0,0,0]];\nENDMODULE'}]
 }
 s.selectMenu('hotedit');s.selectMenu('hot-module:main');s.selectMenu('hot-target:main:2')
 assert.equal(s.screen.value.panes[1].properties[0][1],'p1')
 s.selectMenu('hot-source')
 assert.equal(s.screen.value.current.line,2);assert.match(s.screen.value.current.excerpt[0].text,/robtarget p1/)
 assert.equal(events.length,0)
})

test('pendant follows the shared running program and blocks manual jogging during its waits',()=>{
 const {state:s,props,events}=controller();props.programRunning=true;props.programStatus='正在执行 MoveL';props.programCurrent={line:80,file:'Main.mod'};props.programContext={routine:{name:'main'}};s.selectMenu('production');
 assert.equal(s.screen.value.programRunning,true);assert.equal(s.screenStatus.value,props.programStatus);assert.equal(s.screen.value.current.line,80);
 props.programCurrent={line:95,file:'Main.mod'};props.programStatus='等待暂存斗料满';assert.equal(s.screen.value.current.line,95);assert.equal(s.screenStatus.value,props.programStatus);
 s.hardwareControl('enable');events.length=0;s.jog({directions:[1,0,0],remote:true});assert.equal(events.some(e=>e.name==='jog'),false);assert.match(s.help.value.text,/先停止/);
 const source=fs.readFileSync(new URL('../src/components/agv/AbbPendantControl.vue',import.meta.url),'utf8');assert.doesNotMatch(source,/<AbbProgramControl\b/);
})

test('default arrow taps are visible short motions and their speed provider follows live override changes',()=>{
 const {state:s,events}=controller();s.hardwareControl('enable');s.selectMenu('remote-n')
 const motion=events.findLast(e=>e.name==='jog').value;assert.equal(motion.deltas[0].delta,-1);assert.equal(motion.speed(),1)
 s.selectMenu('speed-set-25');assert.equal(motion.speed(),.25);s.selectMenu('speed-set-0');assert.equal(motion.speed(),0)
})

test('releasing a manual jog stops the viewer immediately and never stops an unrelated program',()=>{
 const {state:s,events,props,calls}=controller()
 s.hardwareControl('jog-release');assert.equal(events.length,0)
 s.hardwareControl('enable');s.jog({directions:[1,0,0],remote:true});events.length=0;calls.length=0
 s.hardwareControl('jog-release');assert.deepEqual(events.map(e=>e.name),['stop']);assert.equal(calls.length,0)
 s.hardwareControl('jog-release');assert.equal(events.length,1,'duplicate release is harmless')
 props.playing=true;s.jog({directions:[1,0,0],remote:true});s.hardwareControl('jog-release');assert.equal(events.length,1)
})


test('pendant speed changes address the main override and external speed changes update the LCD and live jog provider',()=>{
 const {state:s,events,props,syncProps}=controller();props.programRunning=true;props.programSpeed=50;syncProps();s.selectMenu('quickset');assert.equal(s.screen.value.speedPercent,50);
 s.selectMenu('speed-minus-5');assert.equal(s.screen.value.speedPercent,45);const command=events.findLast(e=>e.name==='program-command');assert.equal(command.value.action,'setSpeed');assert.equal(command.value.args[0],45);
 props.programRunning=false;s.hardwareControl('enable');s.selectMenu('remote-n');const motion=events.findLast(e=>e.name==='jog').value;assert.equal(motion.speed(),.45);props.programSpeed=20;syncProps();assert.equal(s.screen.value.speedPercent,20);assert.equal(motion.speed(),.2);
});

test('taskbar switches between opened windows and closes only the active window',()=>{
 const {state:s}=controller()
 s.selectMenu('production');s.selectMenu('menu');s.selectMenu('io')
 assert.deepEqual(Array.from(s.screen.value.taskbar,tab=>[tab.id,tab.selected]),[['production',false],['io',true]])
 s.selectMenu('quickset');assert.equal(s.page.value,'quickset');assert.equal(s.screen.value.activeWindow,'io')
 s.selectMenu('quickset');assert.equal(s.page.value,'io')
 s.selectMenu('window:production');s.selectMenu('close')
 assert.equal(s.page.value,'io')
 assert.deepEqual(Array.from(s.screen.value.taskbar,tab=>tab.id),['io'])
 s.selectMenu('close');assert.equal(s.page.value,'menu');assert.equal(s.screen.value.taskbar.length,0)
})

test('opening an I/O row leaves the simulation unchanged until a value is selected',()=>{
 const {state:s,props,calls}=controller()
 props.programContext={signals:[{name:'di_ready',type:'DI',value:0}]}
 s.programControl.value.setSignal=(...args)=>calls.push(args)
 s.selectMenu('io');s.selectMenu('signal:di_ready')
 assert.equal(s.page.value,'signal-detail');assert.deepEqual(calls,[])
 s.selectMenu('signal-set-1');assert.deepEqual(calls,[['di_ready',1]])
 s.selectMenu('close');assert.equal(s.page.value,'io')
})

test('the manual hold control stops its own program on release',()=>{
 const {state:s,props,calls}=controller()
 s.hardwareControl('enable');s.hardwareControl('hold-start');s.hardwareControl('hold-release')
 assert.deepEqual(calls,['start','stop'])
 props.programRunning=true;s.hardwareControl('hold-start');s.hardwareControl('hold-release')
 assert.deepEqual(calls,['start','stop'])
})

test('clockwise and counterclockwise joystick rotation follow the displayed offline axis group',()=>{
 const {state:s,events}=controller()
 s.hardwareControl('enable')
 s.jog({directions:[0,0,1]})
 let move=events.findLast(event=>event.name==='jog').value.deltas[0]
 assert.equal(move.axis,2);assert.equal(move.delta,1)
 s.hardwareControl('axis-group');s.jog({directions:[0,0,1]})
 move=events.findLast(event=>event.name==='jog').value.deltas[0]
 assert.equal(move.axis,5);assert.equal(move.delta,-1)
 s.jog({directions:[0,0,-1]})
 assert.equal(events.findLast(event=>event.name==='jog').value.deltas[0].delta,1)
})
