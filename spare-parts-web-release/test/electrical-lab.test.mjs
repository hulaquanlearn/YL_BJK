import test from 'node:test'
import assert from 'node:assert/strict'
import {project,validate,contact,scan,grade,blank} from '../src/components/electrical/engine.mjs'

function score(p){return grade(p).reduce((sum,[,pts,pass])=>sum+(pass?pts:0),0)}
test('两种 CPU 的样板和空柜评分',()=>{
 for(const cpu of [0,1]){
  assert.equal(score(project(cpu)),100)
  assert.equal(score(project(cpu,false)),0)
 }
})
test('允许同网改线，断线、跨网和短接要锁定仿真',()=>{
 const p=project()
 p.wires[2]=['s','l']
 assert.ok(validate(p).ok)
 p.wires.pop()
 assert.equal(validate(p).missing.length,1)
 p.wires.push(['b','p'])
 assert.equal(validate(p).bad.length,1)
 p.wires.push(['p','n'])
 assert.match(validate(p).errors[0],/短接/)
})
test('启动断线、保持、停止优先和停止断线',()=>{
 const {program}=project()
 let bits=blank()
 for(const [start,stop,fault,want] of [[1,0,'start',false],[1,0,'',true],[0,0,'',true],[1,1,'',false],[0,0,'',false],[1,0,'',true],[0,0,'stop',false]]){
  bits=scan(program,bits,!!start,!!stop,fault)
  assert.equal(bits[2],want)
 }
})
test('按程序行为评分，接受中间位写法，拒绝空支路与重复线圈',()=>{
 const p=project()
 p.program[0].rows.pop()
 assert.ok(score(p)<100)
 p.program=[
  {rows:[[contact()],[contact(2)]],out:3},
  {rows:[[contact(1),contact(3)]],out:2}
 ]
 assert.equal(score(p),100)
 p.program.push({rows:[[]],out:2})
 assert.equal(validate(p).program.length,2)
})
test('正反转互锁课题：两种 CPU 样板 100 分、空柜 0 分、去互锁扣分',()=>{
 for(const cpu of [0,1]){
  assert.equal(score(project(cpu,true,1)),100)
  assert.equal(score(project(cpu,false,1)),0)
 }
 const p=project(0,true,1)
 assert.equal(validate(p).ok,true)
 // Remove the NC interlock contact on Q0.0 rung -> simultaneous start+rev energizes both outputs.
 p.program[0].rows[0].pop()
 p.program[1].rows[0].pop()
 assert.ok(score(p)<100)
 let bits=blank(1)
 bits=scan(p.program,bits,true,false,'',true,1)
 assert.equal(bits[3],true)
 assert.equal(bits[4],true)
 // Stop priority clears both outputs.
 bits=scan(p.program,bits,true,true,'',true,1)
 assert.equal(bits[3],false)
 assert.equal(bits[4],false)
})
