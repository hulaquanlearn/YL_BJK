// Run after exporting line.glb with Blender.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import {feeding} from './sequence.mjs'
import {route,steps} from './flow.mjs'
import {corridorMap} from './corridor.mjs'
const glb=fs.readFileSync('.local/brewing-line-v1/line.glb')
const json=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)))
const nodes=Object.fromEntries(json.nodes.map(n=>[n.name,n]))
const xyz=name=>nodes[name].translation
const near=(a,b)=>assert.ok(Math.abs(a-b)<.001, a+' != '+b)
test('出入窖轨道在定量出糟机与窖池之间，双工位与并排辊道同距',()=>{
 for(let i=0;i<3;i++){
  const [x,,z]=xyz('Scale'+i)
  near(x,16*(i-1))
  for(const car of ['Single','Double'])assert.ok(xyz(car)[2]>z&&xyz(car)[2]<15)
 }
 for(const i of [1,3]){
  near(xyz('Buffer'+(i+1))[0]-xyz('Buffer'+i)[0],2.37)
 }
 for(let i=0;i<6;i++){
  const buffer=nodes['Buffer'+i]
  near(buffer.rotation[1],-Math.SQRT1_2)
  const parts=json.meshes[buffer.mesh].primitives
  const rim=parts.find(p=>json.materials[p.material].name==='Gunmetal')
  const access=json.accessors[rim.attributes.POSITION]
  assert.ok(access.max[0]>1.85)
 }
})
test('两车在喂料口正上方翻转，两侧轨道让开落料通道',()=>{
 const [,y,z]=xyz('Intake0')
 near(z,(xyz('Upper1')[2]+xyz('Upper2')[2])/2)
 for(const id of [1,2]){
  near(xyz('Upper'+id+'Skip')[2],xyz('Intake'+(id-1))[2])
  assert.ok(Math.abs(xyz('Upper'+id+'Track')[2]-z)>1.2)
 }
 assert.ok(xyz('WasteBelt')[1]<xyz('WasteChute')[1]&&xyz('WasteChute')[1]<xyz('RawRGV')[1])
 for(const car of ['Upper1Skip','Upper2Skip'])assert.ok(xyz(car)[1]>y)
 assert.ok(xyz('Scraper')[1]>xyz('WasteBelt')[1])
 near(xyz('Scraper')[2]-9.955,xyz('WasteBelt')[2])
 near(xyz('Auxiliary')[2],xyz('WasteBelt')[2])
 assert.ok(xyz('RawRGV')[2]<-17.3&&xyz('WasteBelt')[2]<-17.3)
 assert.ok(xyz('LiftMix')[2]>-17.3&&xyz('LiftMix')[2]<xyz('Single')[2])
 assert.match(corridorMap(),/原粮破曲/)
})
test('丢糟经刮板和皮带外送，回窖经摊晾、RGV 和行车',()=>{
 assert.deepEqual(route(true).slice(14).map(i=>steps[i][0]),['丢糟刮板机','原粮丢糟皮带机'])
 assert.deepEqual(route(false).slice(14),[14,15,16,17])
})
test('先停稳再倒扣，卸糟后链板送料，机器人到位后开闸',()=>{
 for(let j=0;j<=1000;j++){
  const a=feeding(7,j/1000),b=feeding(8,j/1000)
  if(a.angle>0)assert.equal(a.travel,1)
  if(a.unload>0&&a.unload<1)assert.equal(a.angle,Math.PI)
  assert.equal(a.gate+a.chain,0)
  if(b.gate>0)assert.equal(b.ready,1)
 }
 assert.equal(feeding(7,1).angle,0)
 assert.equal(feeding(8,1).reserve,0)
 assert.equal(feeding(8,.7).gate,1)
})
