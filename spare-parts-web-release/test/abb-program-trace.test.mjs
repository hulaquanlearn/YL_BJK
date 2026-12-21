import test from 'node:test'
import assert from 'node:assert/strict'
import {tracePoint,projectTrace} from '../src/utils/abb-program-trace.mjs'
import {robotReferenceJoints as home} from '../src/utils/abb-kinematics.mjs'
import {AbbProgramSession} from '../src/utils/abb-program-session.mjs'

test('TCP is derived from the rendered pose and current tool, never a future target',()=>{
 const event={type:'motion',tool:'tool0',joints:[60,20,0,0,90,0]}
 const origin=tracePoint(home,event)
 assert.ok(Math.abs(origin.x-1912.5)<=.5)
 assert.equal(origin.y,0);assert.equal(origin.z,2060)
 assert.deepEqual(tracePoint(home,{...event,tool:'t',toolPose:{pos:[0,0,100],quat:[1,0,0,0]}}),{...origin,z:origin.z-100})
 assert.equal(tracePoint(home,{...event,tool:'missing'}),null)
 assert.equal(tracePoint(home,{type:'cell'}),null)
 const plot=projectTrace([{x:0,y:0},{x:50,y:100},{x:500,y:50,start:true}])
 assert.equal(plot.path.match(/M/g).length,2)
 assert.equal(plot.path.match(/L/g).length,1)
 assert.equal(projectTrace([]),null)
})

test('WaitTime holds a normal routine and only outstanding time is awaited after resume',async()=>{
 let clock=0,calls=0,pausing=true
 const updates=[]
 const session=new AbbProgramSession({getJoints:()=>home,update:p=>updates.push(p),request:async body=>{
  calls++
  if(!body.state)return {state:{pc:1},events:[],stop:{type:'wait',kind:'time',seconds:2,line:4}}
  assert.equal(body.state.pc,1);assert.equal(body.elapsed,0)
  return {state:{pc:2},events:[],stop:{type:'end'}}
 }})
 session.wait=async (seconds,active,progress)=>{
  assert.ok(active())
  assert.equal(calls,1)
  if(pausing){clock+=.7;progress(seconds-.7);session.stop();pausing=false}
  else clock+=seconds
 }
 await session.run()
 assert.equal(calls,1);assert.equal(session.dwell.remaining,1.3)
 await session.run()
 assert.equal(clock,2);assert.equal(calls,2);assert.ok(session.ended)
 assert.equal(updates.findLast(p=>'dwellSeconds' in p).dwellSeconds,null)
})

test('stopping a prefetched move discards the old start but preserves one committed event',async()=>{
 let joints=home.slice(),runs=0,completed=0
 const target=[20,0,0,0,90,0]
 const session=new AbbProgramSession({
  getJoints:()=>joints,update:p=>{completed+=p.events?.filter(e=>e.type==='motion').length||0},
  move:async motion=>{
   runs++
   if(runs===1){joints=[10,0,0,0,90,0];session.stop()}
   else {assert.deepEqual(motion.frames,[target]);joints=target}
  },
  request:async()=>({state:{pc:2},events:[],stop:{type:'end'}})
 })
 session.pending={before:null,joints:home,prepared:{frames:[[5,0,0,0,90,0],target],duration:1},response:{state:{pc:1},stop:{type:'yield'},events:[{type:'motion',instruction:'MoveAbsJ',joints:target}]}}
 await session.run()
 assert.equal(completed,0)
 await session.run()
 assert.equal(runs,2);assert.equal(completed,1);assert.equal(session.history.length,1)
})
import {createTraceHistory} from '../src/utils/abb-program-trace.mjs'
import {createProgramPath} from '../src/utils/abb-program-path.mjs'
import {TRACE_LIMIT} from '../src/utils/abb-trace-limit.mjs'

test('whole trace is bounded, preserves gaps and keeps the newest rendered point',()=>{
 const history=createTraceHistory()
 for(let i=0;i<26001;i++)history.push({x:i,y:50,z:100,start:i===16153})
 const points=history.points('all')
 assert.equal(history.points('recent').length,600)
 assert.ok(points.length<=TRACE_LIMIT)
 assert.equal(points[0].x,0)
 assert.equal(points.at(-1).x,26000)
 assert.ok(points.find(p=>p.x>=16153).start)
 const {root,update}=createProgramPath()
 update(points)
 const [line,marker]=root.children
 assert.equal(line.geometry.drawRange.count,2*(points.length-2))
 assert.deepEqual(marker.position.toArray(),[26,.1,-.05])
 history.clear()
 update(history.points('all'))
 assert.equal(line.geometry.drawRange.count,0)
 assert.equal(marker.visible,false)
})

test('process colors share the same sampled TCP points without reconnecting discontinuities',async()=>{
 const {createProgramPath}=await import('../src/utils/abb-program-path.mjs')
 const {root,update}=createProgramPath()
 const pts=[{x:0,y:0,z:0},{x:1,y:2,z:3,color:'#2169bc'},{x:5,y:6,z:7,start:true},{x:7,y:8,z:9,color:'#078351'}]
 const plot=projectTrace(pts)
 assert.deepEqual(plot.segments.map(s=>s.color),['#2169bc','#078351'])
 assert.equal(plot.segments.map(s=>s.path).join('').match(/L/g).length,2)
 update(pts)
 const g=root.children[0].geometry
 assert.equal(g.drawRange.count,4)
 assert.notEqual(g.attributes.color.getY(0),g.attributes.color.getY(2))
 update([])
 assert.equal(g.drawRange.count,0)
 assert.equal(root.children[1].visible,false)
})
