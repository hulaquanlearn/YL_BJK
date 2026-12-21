import {drawPress,fullRack,pressDemo} from './qu-press.mjs'
import {stationTime} from './qu-playback.mjs'
import * as T from 'three'
import {stationDemo} from './qu-demo.mjs'
import {buildAgvModel} from './agv-model.mjs'
import {stationDrawings,drawStacker} from './qu-stations.mjs'
import {quPlan,roomOrder,floorLinks} from './brewing-park-layout.mjs'

// Shared schematic route. The numbered points are only confirmed on floor one.
// Each half of zones 1–4 has its own loop sharing the central north/south aisle.
// The camera plan shows 109 and 110 inside the west loop, 111 and 112 inside the east.
export const quLoops=quPlan.filter(b=>b.id.startsWith('qu-zone')).flatMap((b,i)=>{
 const [x,z,w,d]=b.boxes[0],mid=z+d/2
 if(i>=4){
  const top=mid-.78,bottom=mid+.78,left=x+.5,right=x+w-.5
  return [{zone:b.id,side:0,points:[[left,bottom],[right,bottom],[right,top],[left,top],[left,bottom]],
   numbers:i===4?[117,118]:[119,120],court:[left+.49,top+.45,right-left-.98,bottom-top-.9]}]
 }
 return [-1,1].map(side=>{
  const entry=x+w/2,end=side<0?x+.55:x+w-.55
  const points=[[entry,mid+.78],[end,mid+.78],[end,mid-.78],[entry,mid-.78],[entry,mid+.78]]
  const first=101+4*i+(side>0?2:0)
  const left=Math.min(entry,end),right=Math.max(entry,end)
  return {zone:b.id,side,points,numbers:i<4?[first,first+1]:[],
   court:[left+.49,mid-.36,right-left-.98,.72]}
 })
})
// Two banks around each loop, with the open court and shared aisle excluded.
export const roomBanks=quLoops.flatMap(loop=>{
 const [x,z,w,d]=quPlan.find(b=>b.id===loop.zone).boxes[0]
 const start=x+.08+(loop.side===1?w/2+.58:0)
 const end=x+w-.08-(loop.side===-1?w/2+.58:loop.side?0:1)
 const count=loop.side?3:4,pitch=(end-start)/count
 const building=Number(loop.zone.slice(-1)),rows=roomOrder[Math.max(0,building-4)]
 return [-1,1].flatMap((side,row)=>Array.from({length:count},(_,i)=>({
  loop,side,x:start+(i+.5)*pitch,z:z+d/2+side*1.57,width:pitch-.05,depth:.8,
  number:building*1000+100+rows[row][i+(loop.side===1?3:0)]
 })))
})

function gallery(add,[x,z,w,d],y=0){
 const cx=x+w/2,cz=z+d/2
 for(const side of [-1,1]){
  const edge=cz+side*(d/2-.027)
  add(cx,y+.285,edge,w,.25,.054,0xf1eee6)
  add(cx+side*(w/2-.027),y+.285,cz,.054,.25,d,0xf1eee6)
  for(let i=0;i<=3;i++)add(x+.045+i*(w-.09)/3,y+.54,edge,.09,.76,.08,0xe8e5df)
 }
}

// Tile the floor around the two wells, leaving them open all the way down.
function drawWingSlab(add,[x,z,w,d],loops){
 const courts=loops.map(l=>l.court)
 const [,front,,depth]=courts[0]
 const tile=(a,b,c,e)=>add((a+c)/2,0,(b+e)/2,c-a,.32,e-b,0xb0b4b2)
 tile(x,z,x+w,front)
 tile(x,front+depth,x+w,z+d)
 let a=x
 for(const court of courts){
  const [left,,length]=court
  tile(a,front,left,front+depth)
  gallery(add,court)
  a=left+length
 }
 tile(a,front,x+w,front+depth)
}

function drawRoom(add,{x,z,width:w,depth:d,side}){
 const front=z-side*d/2,back=z+side*d/2
 add(x,.2,z,w,.08,d,0x586773)
 add(x,.56,back,w,.76,.05,0xe4e3db)
 for(const dir of [-1,1]){
  add(x+dir*w/2,.56,z,.045,.76,d,0xd8dad5)
  add(x+dir*w/2,.95,z,.06,.04,d,0xf9f7f3)
  const sx=x+dir*w*.365
  add(sx,.53,front,w*.27,.72,.045,0x968f89)
  if(dir===1){
   add(sx,.56,front-side*.031,w*.19,.32,.027,0xf8f6ea)
   for(const t of [-1,1])add(sx+t*w*.044,.56,front-side*.054,w*.075,.26,.025,0x415467)
  }else{
   add(sx,.48,front-side*.034,w*.23,.58,.033,0xb4764c)
   add(sx,.8,front-side*.034,w*.28,.035,.04,0x534e4b)
  }
 }
 add(x,.23,front,w/2,.035,.075,0xddd5c7)
 // One rectangular rack field per room. The lines are shelves, not partitions.
 for(let tier=0;tier<3;tier++){
  const y=.29+tier*.15
  add(x,y,z,w*.9,.035,d*.8,0x29465a)
  for(let k=0;k<6;k++)add(x,y+.055,z+(k-2.5)*d*.125,w*.86,.078,d*.094,0xc19357)
 }
 for(let k=-6;k<=6;k++)add(x+w*.07*k,.69,z,.022,.028,d*.79,0x415868)
 for(const dx of [-1,1])for(const dz of [-1,1])add(x+dx*w*.44,.48,z+dz*d*.38,.036,.5,.036,0x415868)
}
export const pressDocks={
 S02:[{x:19.875,code:'6011',empty:true},{x:20.925,code:'6001'}],
 S01:[{x:21.975,code:'6002'},{x:23.025,code:'6012',empty:true}]
}
export const quStations={
 S02:[20.925,1.25],S01:[21.975,1.25],S03:[16,20],S04:[22,20],S05:[10.95,12.22],S06:[10.95,13.78]
}
const pickup=side=>quStations[side<0?'S02':'S01']
// Only these covered links connect the buildings. No bypass west of zones 2–4.
export const quLinks=floorLinks
const order=[8,4,5,2,3,0,1,6,7,8,9]
const trips=[]
for(const [i,index] of order.entries()){
 const {points,side,zone}=quLoops[index],remote=!side,x=remote?26:19
 const source=l=>pickup(l.side||(l.zone==='qu-zone5'?-1:1))
 const start=source(quLoops[index]),next=source(quLoops[order[(i+1)%order.length]])
 const west=i%4>=2,drop=quStations[['S03','S04','S05','S06'][i%4]]
 const through=points.slice(0,4)
 if(!remote&&points[0][1]>start[1])through.reverse()
 // Enter and leave the single eastern circuits at the two junctions of each loop.
 if(remote)through.unshift([26,through[0][1]])
 // The first run uses the east crossing, subsequent runs serve each local ring.
 if(i===0){
  const six=quLoops.find(l=>l.zone==='qu-zone6').points
  through.splice(0,through.length,[26,points[2][1]],points[3],points[2],six[1],six[0])
 }
 const junction=i===0?-1.97:zone==='qu-zone5'?-7.22:-1.97
 const exit=remote?[[26,through.at(-1)[1]],[26,junction],[19,junction]]:[]
 const approach=west?[[19,drop[1]]]:[[19,20]]
 const back=[[19,drop[1]],[19,.83]]
 back.push([next[0],.83],next)
 trips.push({points:[start,[x,start[1]],...through,...exit,...approach,drop],loaded:true},
            {points:[drop,...back],loaded:false})
}
export const quRoutes=trips.map(t=>t.points)

// Round the turns inside the lane and sample by distance for constant travel speed.
function smooth(points){
 const path=[new T.Vector2(...points[0])]
 for(let i=1;i<points.length-1;i++){
  const a=new T.Vector2(...points[i-1]),b=new T.Vector2(...points[i]),c=new T.Vector2(...points[i+1])
  const r=Math.min(.4,a.distanceTo(b)/2,c.distanceTo(b)/2)
  const curve=new T.QuadraticBezierCurve(b.clone().lerp(a,r/b.distanceTo(a)),b,b.clone().lerp(c,r/b.distanceTo(c)))
  path.push(...curve.getPoints(10))
 }
 path.push(new T.Vector2(...points.at(-1)))
 return path
}
for(const trip of trips)trip.path=smooth(trip.points)
export function transportPose(seconds){
 for(const {path,loaded} of trips){
  let heading=0
  for(let i=1;i<path.length;i++){
   const a=path[i-1],b=path[i],duration=a.distanceTo(b)/2
   if(!duration)continue
   heading=Math.atan2(a.y-b.y,b.x-a.x)
   if(seconds<duration){
    const p=a.clone().lerp(b,seconds/duration)
    return {x:p.x,z:p.y,heading,loaded}
   }
   seconds-=duration
  }
  const {x,y:z}=path.at(-1)
  if(seconds<2)return {x,z,heading,loaded:seconds<1?loaded:!loaded}
  seconds-=2
 }
 return null
}

// Bake the existing vehicle's static surfaces once instead of drawing 1000 parts per frame.
function vehicle(){
 const {root}=buildAgvModel()
 const positions=[],colors=[],p=new T.Vector3()
 root.traverse(m=>{
  if(!m.isMesh||!m.visible)return
  const g=m.geometry,a=g.attributes.position,c=m.material.color
  for(let i=0;i<(g.index||a).count;i++){
   p.fromBufferAttribute(a,g.index?g.index.getX(i):i).applyMatrix4(m.matrixWorld)
   positions.push(p.x,p.y,p.z)
   colors.push(c.r,c.g,c.b)
  }
  g.dispose();m.material.dispose()
 })
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 g.computeVertexNormals()
 return new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true}))
}

export function quFloor(batch,redraw){
 const root=new T.Group(),add=batch(root),tags=[]
 const equipment=new T.Group(),machine=batch(equipment)
 root.add(equipment)
 const drawings=stationDrawings(root,equipment,redraw)
 const lower=Array.from({length:4},(_,i)=>{
  const group=new T.Group(),below=batch(group),y=-(i+1)*1.06
  group.position.y=y
  for(const [x,z,w,d] of quLinks)below(x+w/2,0,z+d/2,w,.3,d,0xb4c8cd)
  for(const b of quPlan.filter(b=>b.id.startsWith('qu-zone'))){
   drawWingSlab(below,b.boxes[0],quLoops.filter(l=>l.zone===b.id))
  }
  for(const {x,z,width:w,depth:d,side} of roomBanks){
   below(x,.53,z,w,.74,d,0xd6d5cf)
   below(x,.53,z+side*d/2,w*.6,.36,.025,0x42616d)
   below(x,.47,z-side*d/2,w*.5,.62,.025,0x98603e)
  }
  below.flush();root.add(group);return group
 })
 const ground=new T.Group(),base=batch(ground)
 for(const {court:[x,z,w,d]} of quLoops)base(x+w/2,.075,z+d/2,w,.12,d,0x59615f)
 base.flush();root.add(ground)
 function label(text,x,z,width,color='#123750'){
  const canvas=document.createElement('canvas')
  canvas.width=Math.round(width*88);canvas.height=88
  const ctx=canvas.getContext('2d')
  ctx.fillStyle=color;ctx.fillRect(0,0,canvas.width,88)
  ctx.fillStyle='white';ctx.font='bold 58px Microsoft YaHei, sans-serif'
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,canvas.width/2,44,canvas.width-12)
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
  const tag=new T.Sprite(new T.SpriteMaterial({map,depthTest:false,depthWrite:false}))
  tag.position.set(x,/^1[0-9]{2}$/.test(text)?.48:1.25,z);tag.scale.set(width,1,1);tag.renderOrder=4
  if(/^1[0-9]{2}$/.test(text))tag.scale.multiplyScalar(.67)
  else tag.scale.multiplyScalar(1.12)
  tag.userData={text,size:tag.scale.clone()}
  tags.push(tag)
  root.add(tag)
  return tag
 }
 for(const [x,z,w,d] of quLinks)add(x+w/2,0,z+d/2,w,.3,d,0xb4c8cd)
 for(const b of quPlan){
  const [x,z,w,d]=b.boxes[0],cx=x+w/2,cz=z+d/2
  const breaking=b.id==='breaking'
  const depth=breaking?6:d,mid=breaking?z+3:cz
  const loops=quLoops.filter(l=>l.zone===b.id)
  if(loops.length)drawWingSlab(add,b.boxes[0],loops)
  else {
   add(cx,-.18,mid,w+.2,.28,depth+.2,0x526b80)
   add(cx,0,mid,w,.32,depth,breaking?0xaebccc:b.id==='qu'?0x90918f:0xe5ece9)
  }
  if(!loops.length)for(const side of [-1,1]){
   const edge=mid+side*(depth/2-.06)
   if((breaking&&side<0)||(b.id==='qu-store2'&&side>0)){
    for(const [a,b] of [[x,8.625],[9.625,x+w]])add((a+b)/2,.35,edge,b-a,.4,.12,0x879dae)
   }else if(x<19&&x+w>19){
    for(const [a,b] of [[x,18.3],[19.7,x+w]])add((a+b)/2,.35,edge,b-a,.4,.12,0x879dae)
   }else add(cx,.35,edge,w,.4,.12,0x879dae)
  }
  if(breaking){label('破曲',cx,z+3,4);continue}
  if(!b.stations){
   label(b.name,loops[0].side?x+1.65:cx,loops[0].side?z-.62:cz,2.6)
   for(const loop of loops){
    const left=Math.min(loop.points[0][0],loop.points[1][0])
    const length=Math.abs(loop.points[0][0]-loop.points[1][0])
    loop.numbers.forEach((n,i)=>{
     const px=loop.side?left+1.43+i*(length-2.86):left+(i?1:length-1)
     const pz=loop.side?cz:loop.points[i?0:2][1]+(i?-.53:.53)
     label(String(n),px,pz,1.6,'#79333a').userData.loop=loop
    })
   }
   for(const [i,loop] of loops.entries()){
    if(!loop.side)continue
    const [a,,w]=loop.court
    label(b.name+(i?'东':'西'),a+w/2,z-.52,3.6).position.y=.32
   }
   for(const room of roomBanks)if(room.loop.zone===b.id){
    drawRoom(add,room)
    const tag=label(String(room.number),room.x,room.z,3.6,'#174866')
    tag.userData.room=room
    tag.position.y=1.03
   }
   continue
  }
  const press=b.id==='qu',west=b.id==='qu-store2'
  label(press?'制曲楼':b.name,cx,press?z-.6:west?z+.62:z+d-1,press?5.4:4,'#006958')
  b.stations.forEach(id=>{
   const [sx,sz]=quStations[id]
   if(press){
    drawPress(machine,id)
    label(id,id==='S02'?20.4:22.5,4.17,2.35,'#006958')
    return
   }
   label(id,west?7.47:sx,west?sz-.67:sz+1.32,2.6,'#006958')
   // Narrow docking marks leave the MES machinery visible from above.
   for(const side of [-1,1]){
    add(sx+(west?0:side*.5),.223,sz+(west?side*.48:.42),west?.82:.045,.025,west?.045:.72,0x18b395)
   }
   drawStacker(machine,id)
  })
 }
 const dockLinks=Object.values(pressDocks).flat().map(({x})=>({points:[[x,.83],[x,1.25]]}))
 dockLinks.push({points:[[19,.83],[23.025,.83]]},
  {points:[[24.45,-3.53],[26,-3.53]]})
 for(const {points} of [...trips,...quLoops,...dockLinks])for(let i=1;i<points.length;i++){
  const [x,z]=points[i-1],[u,v]=points[i]
  add((x+u)/2,.18,(z+v)/2,Math.abs(u-x)+.76,.035,Math.abs(v-z)+.76,0x657075)
  add((x+u)/2,.205,(z+v)/2,Math.abs(u-x)+.045,.02,Math.abs(v-z)+.045,0xffc333)
 }
 machine.flush()
 add.flush()
 const car=vehicle(),load=new T.Group(),crate=batch(load)
 const play=stationDemo(root,batch,car)
 const animatePress=pressDemo(equipment,batch,car,redraw)
 let demo='',planView=false
 root.add(car);car.add(load)
 car.scale.setScalar(.87)
 fullRack(crate)
 crate.flush()
 function move(seconds){
  car.visible=!demo
  const duration=stationTime(demo),index=Math.floor(seconds/duration)%2,t=seconds%duration
  const pressing=demo==='press'
  animatePress(pressing?['S02','S01'][index]:null,t,pressing||!demo)
  if(demo){
   const station=demo==='qu-store1'?['S03','S04']:['S05','S06']
   play(pressing?null:station[index],t/3,planView)
   return true
  }
  play(null)
  const pose=transportPose(seconds)
  if(!pose)return false
  car.position.set(pose.x,.28,pose.z);car.rotation.y=pose.heading
  load.visible=pose.loaded
  return true
 }
 move(0)
 return {root,move,car,dispose(){animatePress.dispose();drawings.dispose()},get pressStatus(){return animatePress.status},level:1,setLevel(level,opts){
  const top=opts.view==='top'
  const zone=quLoops.find(l=>l.zone==='qu-zone'+(opts.zoneIndex+1)),wing=quLoops[opts.roomIndex]
  const focus=opts.following?null:zone||wing
  const press=!opts.following&&opts.press
  const store=!opts.following&&opts.store
  demo=press?'press':store||''
  drawings.setTop(top&&!press&&!store)
  planView=top&&!store
  const selected=quPlan.find(b=>b.id===(store||focus?.zone))
  const rect=selected?.boxes[0]
  const planes=[]
  if(focus||press||store){
   const [x,z,w,d]=rect||quPlan.find(b=>b.id==='qu').boxes[0]
   const lo=wing&&wing.side>0?x+w/2-.4:x-.01
   const hi=wing&&wing.side<0?x+w/2+.4:x+w+.01
   planes.push(new T.Plane(new T.Vector3(1,0,0),-lo),new T.Plane(new T.Vector3(-1,0,0),hi),
    new T.Plane(new T.Vector3(0,0,1),-z+(zone?1:.01)),new T.Plane(new T.Vector3(0,0,-1),z+d+.01))
  }
  this.planes=planes
  this.level=level
  lower.forEach((group,i)=>group.visible=i<level-1)
  ground.position.y=-(level-1)*1.06
  for(const tag of tags){
   const {text,size,room}=tag.userData
   if(room){
    tag.visible=level===1&&!opts.following&&!press&&!store&&(!focus||(wing?room.loop===wing:room.loop.zone===selected.id))
    tag.scale.copy(size).multiplyScalar(.39)
    continue
   }
   const point=/^1[0-9]{2}$/.test(text),half=/区[东西]$/.test(text)

   if(focus){
    tag.visible=(point&&level===1&&tag.userData.loop.zone===selected.id&&(!wing||tag.userData.loop===wing))||
     (half&&!!zone&&text.startsWith(selected.name))
   }else if(press)tag.visible=opts.view!=='robot'&&/^S0[12]$/.test(text)
   else if(store)tag.visible=selected.stations.includes(text)
   else tag.visible=!half&&(!point||level===1)
   tag.scale.copy(size).multiplyScalar(focus?half?.53:.52:press?.255:store?.49:opts.following?.5:1)

   if(/^S0[12]$/.test(text)){
    tag.position.y=press?.35:1.25
    tag.position.z=press?4.26:3.68
   }
  }
 }}
}
