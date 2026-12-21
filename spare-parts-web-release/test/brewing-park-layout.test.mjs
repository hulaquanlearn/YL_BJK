import test from 'node:test'
import assert from 'node:assert/strict'
import {parkBuildings,parkCorridors,parkRiverPoints,parkRooms,quPlan,quParkLinks} from '../src/utils/brewing-park-layout.mjs'
const building=id=>parkBuildings.find(b=>b.id===id).boxes[0]
const corridor=id=>parkCorridors.find(c=>c.id===id)
test('five is narrower than two, right aligned, with open ground between six and five',()=>{
 const two=building('two'),five=building('five'),six=building('six')
 assert.ok(five[2]<two[2]);assert.equal(five[0]+five[2],two[0]+two[2]);assert.ok(five[0]-(six[0]+six[2])>two[0]-(building('three')[0]+building('three')[2]))
})
test('five extends slightly farther towards the river than six from the same road frontage',()=>{
 const five=building('five'),six=building('six')
 assert.equal(five[1],six[1])
 assert.ok(five[3]>six[3]&&five[3]<=six[3]*1.1)
})
test('four starts level with five and six and both connecting corridors terminate inside it',()=>{
 const four=building('four');assert.equal(four[1],building('five')[1]);assert.equal(four[1],building('six')[1]);assert.ok(four[3]>building('six')[3])
 for(const id of ['one-four','five-four']){const [x,z]=corridor(id).to;assert.ok(x>four[0]&&x<four[0]+four[2]&&z>four[1]&&z<four[1]+four[3])}
})
test('raw grain and horizontal corridor alignments preserve the confirmed layout without a central branch',()=>{
 const raw=['breaking','grain','steam'].map(building);assert.ok(raw.every(b=>b[0]===raw[0][0]));assert.equal(raw[0][1]+raw[0][3],building('three')[1]+building('three')[3])
 for(const ids of [['breaking-three','three-two','two-one'],['grain-six','six-five','five-four']]){const z=corridor(ids[0]).from[1];for(const id of ids){assert.equal(corridor(id).from[1],z);assert.equal(corridor(id).to[1],z)}}
 assert.ok(!parkCorridors.some(c=>c.from[0]>55&&c.from[0]<60&&c.from[1]!==c.to[1]));assert.ok(corridor('three-six'))
})
// Read rectangles in the user's plan orientation: right = -Z, down = +X.
function planRect(id){
 const [x,z,w,d]=building(id)
 return {left:-z-d,top:x,right:-z,bottom:x+w,cx:-z-d/2,cy:x+w/2}
}
test('site drawing: grain, breaking and store 1 form one row above workshop 3',()=>{
 const [grain,breaking,south,west,three,one]=['grain','breaking','qu-store1','qu-store2','three','qu-zone1'].map(planRect)
 assert.equal(grain.cy,breaking.cy)
 assert.equal(south.cy,breaking.cy)
 assert.ok(grain.right<breaking.left&&breaking.right<south.left)
 assert.equal(west.left,breaking.left)
 assert.equal(one.cx,south.cx)
 assert.equal(one.cy,west.cy)
 assert.ok(west.bottom<breaking.top&&one.bottom<south.top)
 assert.ok(three.top>breaking.bottom&&three.left<breaking.cx&&three.right>breaking.cx)
 assert.deepEqual(parkBuildings.flatMap(b=>b.stations||[]),['S02','S01','S03','S04','S05','S06'])
})
test('中控图与园区一致，制曲楼西侧保留短段，东西端均缩进，五六栋分开',()=>{
 for(const layout of [parkBuildings,quPlan]){
  const rect=id=>{
   if(layout===parkBuildings)return planRect(id)
   const [x,z,w,d]=layout.find(b=>b.id===id).boxes[0]
   return {left:x,right:x+w,top:z,bottom:z+d,cx:x+w/2}
  }
  const [one,two,three,four,five,six]=[1,2,3,4,5,6].map(n=>rect('qu-zone'+n))
  const press=rect('qu')
  for(const b of [one,two,three,four]){
   assert.equal(b.left,one.left);assert.equal(b.right,one.right)
   assert.ok(b.left<press.left&&press.left<b.cx&&b.cx<press.right&&press.right<b.right)
  }
  assert.equal(five.left,six.left);assert.equal(five.right,six.right)
  assert.ok(five.left>four.right&&five.top>four.top&&five.top<four.bottom)
  assert.ok(five.bottom<six.top&&six.bottom<press.bottom)
  const column=[four,three,press,two,one]
  for(let i=1;i<column.length;i++)assert.ok(column[i-1].bottom<column[i].top)
  assert.equal(rect('qu-store2').left,rect('breaking').left)
 }
 for(const [x,z,w,d] of quParkLinks)for(const b of parkBuildings){
  const [u,v,a,c]=b.boxes[0]
  assert.ok(x+w<=u||u+a<=x||z+d<=v||v+c<=z,'a link crosses '+b.id)
 }
})
test('四栋到曲库1的五段连廊在东西天井之间共用一条直线',()=>{
 const ids=['qu-zone4','qu-zone3','qu','qu-zone2','qu-zone1','qu-store1']
 const depth=building(ids[0])[3]
 const axis=building(ids[0])[1]+depth/2
 for(const [i,id] of ids.entries()){
  const [x,z,w,d]=building(id)
  if(id!=='qu')assert.equal(z+d/2,axis)
  else assert.ok(z<axis&&axis<z+d)
  if(i===0)continue
  const [u,,a]=building(ids[i-1])
  const link=quParkLinks.find(([p,q,r,s])=>p===u+a&&p+r===x&&q<=axis&&axis<=q+s)
  assert.ok(link,id);assert.equal(link[1]+link[3]/2,axis)
 }
})
test('hexi connects four continuously through the transverse corridor to seven',()=>{
 const four=building('four'),seven=building('seven'),a=corridor('hexi-long'),b=corridor('hexi-cross'),c=corridor('hexi-seven')
 assert.equal(a.from[1],four[1]+four[3]);assert.deepEqual(a.to,b.from);assert.deepEqual(b.to,c.from);assert.equal(c.to[1],seven[1]);assert.ok(c.to[0]>seven[0]&&c.to[0]<seven[0]+seven[2])
})
test('river winds behind five and six and continues beneath the long Hexi corridor',()=>{
 const long=corridor('hexi-long');assert.ok(parkRiverPoints.some(([x,z])=>x===long.from[0]&&z>long.from[1]&&z<long.to[1]));assert.ok(parkRiverPoints.some(([x,z])=>x>building('five')[0]&&z>108));assert.ok(new Set(parkRiverPoints.map(p=>p[1])).size>3)
})
test('spare parts room stays inside five-grain floor one at the marked corner facing six',()=>{
 const room=parkRooms.find(r=>r.id==='spare-room'),grain=building('grain'),six=building('six'),[x,z,w,d]=room.box;assert.equal(room.building,'grain');assert.equal(room.floor,1);assert.ok(x>=grain[0]&&z>=grain[1]&&x+w<=grain[0]+grain[2]&&z+d<=grain[1]+grain[3]);assert.equal(x+w,grain[0]+grain[2]);assert.ok(six[0]>x+w);assert.ok(z+d/2>grain[1]+grain[3]/2);assert.ok(!parkBuildings.some(b=>b.id==='warehouse'))
})
test('both third-floor transport loops close and are supported continuously by floors or corridors',()=>{
 const raw=corridor('breaking-grain').from[0]
 const parkTransportLoops=[[[42.5,34],[72.5,34],[102.5,34],[102.5,73.5],[75.75,73.5],[42.5,73.5],[42.5,34]],[[42.5,34],[raw,34],[raw,73.5],[42.5,73.5],[42.5,34]]]
 const covered=([x,z])=>parkBuildings.some(b=>b.boxes.some(([a,c,w,d])=>x>=a&&x<=a+w&&z>=c&&z<=c+d))||parkCorridors.some(({from:a,to:b})=>x>=Math.min(a[0],b[0])-1.5&&x<=Math.max(a[0],b[0])+1.5&&z>=Math.min(a[1],b[1])-1.5&&z<=Math.max(a[1],b[1])+1.5)
 for(const loop of parkTransportLoops){assert.deepEqual(loop[0],loop.at(-1));for(let i=1;i<loop.length;i++){const a=loop[i-1],b=loop[i],steps=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1]));for(let n=0;n<=steps;n++)assert.ok(covered([a[0]+(b[0]-a[0])*n/steps,a[1]+(b[1]-a[1])*n/steps]),'Unsupported transport segment')}}
 assert.deepEqual(corridor('breaking-grain').from,[building('breaking')[0]+9,building('breaking')[1]+building('breaking')[3]])
 assert.deepEqual(corridor('breaking-grain').to,[building('grain')[0]+9,building('grain')[1]])
})

test('AGV follows separate closed east and west circuits and returns to the next pickup',async()=>{
 const {quLoops,quStations,quRoutes,transportPose,pressDocks,quLinks}=await import('../src/utils/qu-floor.mjs')
 assert.deepEqual(Object.values(pressDocks).flat().map(d=>d.code),['6011','6001','6002','6012'])
 assert.equal(quLoops.length,10)
 assert.ok(quRoutes.some(route=>route.some(([x,z],i)=>x===34.5&&z<-3.5&&route[i+1]?.[0]===x&&route[i+1][1]>-2.5)))
 assert.deepEqual(quLoops.filter(l=>l.zone==='qu-zone3').map(l=>l.numbers),[[109,110],[111,112]])
 for(const {points} of quLoops){
  assert.deepEqual(points[0],points.at(-1))
  assert.equal(new Set(points.map(p=>p.join())).size,4)
 }
 assert.ok(quStations.S01[0]>quStations.S02[0]&&quStations.S02[0]>quLoops[0].points[0][0])
 for(const b of quPlan.filter(b=>b.stations)){
  const [x,z,w,d]=b.boxes[0]
  for(const station of b.stations){
   const [u,v]=quStations[station]
   assert.ok(u>x&&u<x+w&&v>z&&v<z+d)
   assert.ok(quRoutes.some(r=>r.at(-1)===quStations[station]||r.at(-1).join()===[u,v].join()))
  }
 }
 for(const [index,route] of quRoutes.entries()){
  assert.deepEqual(route.at(-1),quRoutes[(index+1)%quRoutes.length][0])
  // Check both laden and empty trips at the only two crossings out of zone 1.
  const outbound=index%2===0?route:route.slice().reverse()
  const [u,v]=outbound.at(-1)
  const [x,z]=outbound.at(-2)
  if(u<13){
   assert.equal(x,19)
   assert.equal(z,v)
   assert.ok([12.22,13.78].includes(v))
  }else{
   assert.deepEqual([x,z],[19,20])
   const [a,c]=outbound.at(-3)
   assert.equal(a,19)
   assert.ok(c<15,'store 1 must be reached from zone 1 along the middle aisle')
  }
  for(let i=1;i<route.length;i++){
   const [x,z]=route[i-1],[u,v]=route[i]
   assert.notEqual(x===u,z===v,'no diagonal shortcuts or duplicate nodes')
  }
 }
 const floors=[...quLinks,...quPlan.filter(b=>b.id.startsWith('qu')).flatMap(b=>b.boxes)]
 let previous=transportPose(0)
 for(let t=.05;t<1000;t+=.05){
  const p=transportPose(t)
  if(!p){assert.deepEqual([previous.x,previous.z],quRoutes[0][0]);return}
  assert.ok(Math.hypot(p.x-previous.x,p.z-previous.z)<.11)
  assert.ok(p.x>=13||p.z>=11.5,'no west bypass through empty ground')
  assert.ok(floors.some(([x,z,w,d])=>p.x>=x&&p.x<=x+w&&p.z>=z&&p.z<=z+d),'AGV off floor')
  previous=p
 }
 assert.fail('transport cycle did not end')
})

test('一至四栋东西双环，五六栋各一环，全部运输线避开房间和天井',async()=>{
 const {quLoops,roomBanks,transportPose}=await import('../src/utils/qu-floor.mjs')
 assert.equal(roomBanks.length,64)
 assert.equal(new Set(roomBanks.map(r=>r.number)).size,64)
 assert.deepEqual(roomBanks.filter(r=>r.loop.zone==='qu-zone6').map(r=>r.number),[6107,6106,6103,6102,6108,6105,6104,6101])
 const outside=([x,z,w,d],p)=>p.x<x||p.x>x+w||p.z<z||p.z>z+d
 const obstacles=[]
 for(const b of quPlan.filter(b=>b.id.startsWith('qu-zone'))){
  const [x,z,w,d]=b.boxes[0],loops=quLoops.filter(l=>l.zone===b.id)
  const single=['qu-zone5','qu-zone6'].includes(b.id)
  assert.deepEqual(loops.map(l=>l.side),single?[0]:[-1,1])
  for(const loop of loops){
   obstacles.push(loop.court)
   for(const side of [-1,1]){
    const row=roomBanks.filter(r=>r.loop===loop&&r.side===side)
    assert.equal(row.length,single?4:3)
    for(const [i,r] of row.entries()){
     if(!single)assert.ok((r.x-x-w/2)*loop.side>r.width/2)
     assert.ok((r.z-z-d/2)*side>r.depth/2)
     if(i)assert.ok(r.x-row[i-1].x>=r.width)
     obstacles.push([r.x-r.width/2,r.z-r.depth/2,r.width,r.depth])
    }
   }
  }
 }
 for(let t=0;t<1000;t+=.05){
  const pose=transportPose(t)
  if(!pose)break
  assert.ok(obstacles.every(box=>outside(box,pose)))
 }
})

test('中控接曲、两座曲库的码垛图层与六个站位对应，使用本地静态图',async()=>{
 const {stationArt,stationPlans}=await import('../src/utils/qu-stations.mjs')
 const {readFileSync}=await import('node:fs')
 const {createHash}=await import('node:crypto')
 for(const path of new Set(Object.values(stationArt))){
  assert.match(path,/^\/assets\/qu-mes-[a-z0-9-]+\.png$/)
  const file=readFileSync(new URL('../public'+path,import.meta.url))
  assert.ok(path.endsWith(createHash('sha256').update(file).digest('hex').slice(0,8)+'.png'))
 }
 for(const b of quPlan.filter(b=>b.stations))for(const id of b.stations){
  const [x,z,w,d]=b.boxes[0], [u,v,a,c]=stationPlans[id]
  assert.ok(stationArt[id]&&u-a/2>=x&&v-c/2>=z&&u+a/2<=x+w&&v+c/2<=z+d)
 }
 assert.ok(stationPlans.S02[0]<stationPlans.S01[0])
 assert.ok(stationPlans.S03[0]<stationPlans.S04[0])
 assert.ok(stationPlans.S05[1]<stationPlans.S06[1])
})

test('主路两侧各留七个示意单位，三处跨路连廊跟随楼栋收窄',()=>{
 for(const [a,b] of [['three','six'],['two','five'],['one','four']]){
  const top=building(a)[1]+building(a)[3],bottom=building(b)[1]
  assert.deepEqual([top,bottom],[43,65])
  assert.equal((top+bottom)/2,54)
 }
 assert.deepEqual([corridor('three-six').from[1],corridor('three-six').to[1]],[43,65])
 assert.equal(corridor('one-four').from[1],43)
 assert.deepEqual([corridor('breaking-grain').from[1],corridor('breaking-grain').to[1]],[43,66])
})

test('曲库码垛的模拟托盘连续移动，交接时与 AGV 对齐',async()=>{
 const {stationFrame}=await import('../src/utils/qu-demo.mjs')
 for(const id of ['S03','S04','S05','S06']){
  let prev=stationFrame(id,0)
  for(let n=1;n<400;n++){
   const f=stationFrame(id,n/100)
   assert.ok(f.load.distanceTo(prev.load)<.08,id+' load')
   assert.ok(f.arm.distanceTo(prev.arm)<.08,id+' arm')
   if(n<=100)
    assert.ok(Math.hypot(f.car.x-f.load.x,f.car.z-f.load.z)<1e-6)
   prev=f
  }
 }
})

test('两站拆垛供架，接曲、步进、机械手装架逐层重复，五层后第六架空盖',async()=>{
 const {pressFrame}=await import('../src/utils/qu-press.mjs')
 const {layerTime,capTime,handoffTime,pressTime,playback}=await import('../src/utils/qu-playback.mjs')
 for(const [station,id] of ['S02','S01'].entries()){
  const frame=t=>pressFrame(id,t)
  for(let i=0;i<5;i++){
   const start=i*layerTime
   const [first,step,grab,place,stack]=[0,1.2,3,3.9,5.99].map(dt=>frame(start+dt))
   assert.ok(first.racks[i].x>0&&grab.racks[i].x===0&&stack.racks[i].x<0)
   assert.ok(Math.abs(first.batch.x)>Math.abs(step.batch.x)&&step.batch.z>grab.batch.z)
   assert.ok(grab.gripping&&grab.arm.y>grab.batch.y&&grab.batch.y>step.batch.y)
   assert.equal(grab.loaded,i)
   assert.equal(place.loaded,i+1)
   assert.ok(Math.abs(place.racks[i].x-place.batch.x)<1e-8)
   assert.equal(place.racks[i].z,place.batch.z)
   assert.equal(stack.loaded,i+1)
   assert.ok(stack.racks.slice(0,i+1).every(r=>r.x===stack.racks[0].x))
   const menu=playback('press',start+station*pressTime)
   menu.times.forEach((time,index)=>{
    const snap=playback('press',time+station*pressTime)
    assert.equal(snap.step,index)
    assert.equal(snap.station,station)
   })
  }
  assert.equal(frame(capTime).racks.length,6)
  assert.equal(frame(capTime).loaded,5)
  assert.ok(frame(capTime).racks[5].x>0)
  assert.ok(frame(handoffTime).racks.every(r=>r.x<0))
 }
})

test('接曲站先盖顶再整垛交接，AGV 仅携带五层曲块和六个架整体驶离',async()=>{
 const {pressFrame}=await import('../src/utils/qu-press.mjs')
 const {stationPlans}=await import('../src/utils/qu-stations.mjs')
 const {handoffTime,driveTime,pressTime}=await import('../src/utils/qu-playback.mjs')
 for(const id of ['S01','S02']){
  let prev=pressFrame(id,0)
  for(let i=1;i<pressTime*100;i++){
   const t=i/100,f=pressFrame(id,t)
   assert.ok(f.arm.distanceTo(prev.arm)<.055)
   f.racks.forEach((r,k)=>{
    assert.ok(r.distanceTo(prev.racks[k])<.055)
    if(t<handoffTime)assert.ok(r.z>2)
    else {
     assert.equal(f.loaded,5)
     assert.equal(r.x,f.racks[0].x)
     assert.equal(r.z,f.racks[0].z)
     if(k)assert.ok(r.y-f.racks[k-1].y>.14)
     if(t>=driveTime){
      assert.ok(Math.abs(stationPlans[id][0]+(id==='S02'?-1:1)*r.x-f.car.x)<1e-6)
      assert.equal(r.z,f.car.z)
     }
    }
   })
   prev=f
  }
 }
})

test('S02、S01 共用 ABB 原模型，接曲夹具随第六轴保持水平并夹住同一批曲块',async()=>{
 const {readFile}=await import('node:fs/promises')
 const {Group,Vector3,Quaternion}=await import('three')
 const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js')
 const {robotModelUrl}=await import('../src/utils/abb-robot.mjs')
 const {pressFrame}=await import('../src/utils/qu-press.mjs')
 const {mountPressRobot,pressJoints}=await import('../src/utils/qu-press-robot.mjs')
 const {clampRobotJoints}=await import('../src/utils/abb-kinematics.mjs')
 const buf=await readFile(new URL('../public'+robotModelUrl,import.meta.url))
 const {scene}=await new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length),'')
 function part(parent,build){
  const g=new Group()
  build(()=>{})
  parent.add(g)
  return g
 }
 for(const sign of [-1,1]){
  const root=new Group(),cad=scene.clone(true)
  root.scale.x=sign
  const update=mountPressRobot(root,cad,part,sign,.39)
  const hand=cad.getObjectByName('axis6').getObjectByName('接曲夹具')
  assert.ok(hand)
  root.updateMatrixWorld(true)
  assert.ok(cad.matrixWorld.determinant()>0)
  for(let i=0;i<1000;i++){
   const f=pressFrame(sign<0?'S02':'S01',i*.04)
   const joints=pressJoints(f.arm,sign)
   assert.deepEqual(clampRobotJoints(joints),joints)
   update(f)
   const tip=hand.getWorldPosition(new Vector3())
   assert.ok(tip.distanceTo(f.arm.clone().multiply(new Vector3(sign,1,1)))<1e-6)
   assert.ok(hand.getWorldQuaternion(new Quaternion()).angleTo(new Quaternion())<1e-6)
   if(f.gripping){
    assert.equal(f.grip,1)
    assert.ok(Math.abs(tip.x-sign*f.batch.x)+Math.abs(tip.z-f.batch.z)+Math.abs(tip.y-.151-f.batch.y)<1e-6)
   }else if(f.layer===5)assert.equal(f.grip,0)
  }
 }
})

test('接曲站每排两块，每块居中跨在同一组两条步进皮带上',async()=>{
 const {drawPress,fullRack,pressFrame}=await import('../src/utils/qu-press.mjs')
 const {stationPlans}=await import('../src/utils/qu-stations.mjs')
 const load=[]
 fullRack((...box)=>load.push(box))
 const blocks=load.filter(box=>box[6]===0xc47a32)
 const row=blocks.filter(box=>box[1]===blocks[0][1]&&box[2]===blocks[0][2])
 assert.equal(row.length,2)
 for(const id of ['S02','S01']){
  const machine=[]
  drawPress((...box)=>machine.push(box),id)
  const belts=machine.filter(box=>box[6]===0xf2ebd6)
  assert.equal(belts.length,8)
  const sign=id==='S02'?-1:1
  for(const t of [2.3,8.3]){
   const {batch}=pressFrame(id,t)
   for(const [dx,,,width] of row){
    const x=stationPlans[id][0]+sign*(batch.x+dx)
    const pair=belts.filter(b=>Math.abs(b[0]-x)+b[3]/2<width/2)
    assert.equal(pair.length,2)
    assert.ok(Math.abs((pair[0][0]+pair[1][0])/2-x)<1e-8)
    assert.equal(pair[0][1]+pair[0][4]/2,batch.y)
   }
  }
 }
})
