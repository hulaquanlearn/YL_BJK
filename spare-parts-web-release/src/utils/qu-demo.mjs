import * as T from 'three'
import {stationPlans} from './qu-stations.mjs'

// Local playback only. Each station uses its own mirrored machine coordinates.
const V=(...args)=>new T.Vector3(...args)
const up=V(0,1,0)
const progress=(t,a,b)=>T.MathUtils.smoothstep(t,a,b)
export function stationFrame(id,t){
 const [x,z,w,d]=stationPlans[id],west=id==='S05'||id==='S06'
 const mirror=id==='S04'?-1:1
 const at=(u,v,h)=>V(x+mirror*(u-.5)*w,h,z+(v-.5)*d)
 const dock=west?V(10.95,.28,id==='S05'?12.22:13.78):V(19,.28,18.7)
 const away=west?V(11.45,.28,dock.z):V(19,.28,17.4)
 const car=away.clone().lerp(dock,progress(t,0,.85)-progress(t,1.55,2.3))
 const tray=dock.clone().setY(.63)
 const pick=at(.73,.19,.61)
 const place=at(.35,.19,.61)
 const from=tray
 const to=at(.09,.19,.61)
 const armBase=at(.55,.55,.74)
 let load
  if(t<1)load=car.clone().setY(.63)
  else if(t<2)load=from.clone().lerp(at(.73,.55,.61),progress(t,1,1.5)).lerp(pick,progress(t,1.5,2))
  else if(t<3)load=pick.clone().lerp(place,progress(t,2,3))
  else load=place.clone().lerp(to,progress(t,3.15,4))
 const grab=2,p=progress(t,grab,grab+1)
 const arm=pick.clone().lerp(place,p-progress(t,grab+1.2,grab+1.95))
 const lift=Math.sin(p*Math.PI)*.42
 if(t>=grab&&t<=grab+1)load.y+=lift
 arm.y+=.22+lift+.34*(1-progress(t,grab-.5,grab)+progress(t,grab+1,grab+1.2))
 return {car,armBase,arm,load,heading:west?Math.PI:Math.PI/2,phase:Math.floor(t)}
}

export function stationDemo(root,batch,vehicle){
 const group=new T.Group(),armGroup=new T.Group()
 root.add(group);group.add(armGroup)
 const agv=vehicle.clone(false)
 agv.scale.setScalar(.62)
 group.add(agv)
 function part(parent,build){
  const obj=new T.Group(),add=batch(obj)
  build(add);add.flush();parent.add(obj);return obj
 }
 const pallet=part(group,add=>{
  add(0,0,0,.56,.055,.44,0x924722)
  for(let i=-1;i<=1;i++)for(let j of [-1,1]){
   add(i*.17,.086,j*.102,.155,.124,.183,0xffb34e)
   add(i*.17,.154,j*.102,.145,.014,.174,0xffda8c)
  }
  for(const s of [-1,1])add(s*.172,.17,0,.035,.023,.42,0xfaf4d3)
 })
 // Three directional markers run along the active conveyor on both views.
 const guide=new T.Group()
 group.add(guide)
 const arrows=Array.from({length:3},()=>part(guide,a=>{
  for(let i=0;i<5;i++)for(const side of [-1,1])
   a(.022*i,0,side*(.088-.022*i),.032,.02,.039,0xff5829,undefined,true)
 }))
 const joint=part(armGroup,a=>a(0,0,0,.16,.2,.16,0x284b65))
 const hand=part(armGroup,a=>{
  a(0,0,0,.55,.07,.36,0xf3f8fe)
  for(const s of [-1,1])a(s*.29,-.065,0,.04,.16,.32,0x04ae87)
 })
 const links=[0,1].map(()=>part(armGroup,a=>a(0,0,0,.105,1,.12,0xe3ebef)))
 function connect(obj,a,b){
  const dir=b.clone().sub(a)
  obj.scale.y=dir.length()
  obj.position.lerpVectors(a,b,.5)
  obj.quaternion.setFromUnitVectors(up,dir.normalize())
 }
 group.visible=false
 return (id,t,top)=>{
  group.visible=!!id
  if(!id)return
  const {car,armBase,arm,load,heading}=stationFrame(id,t)
  const [cx,cz,w,d]=stationPlans[id]
  const sign=id==='S04'?-1:1
  guide.position.set(cx,top?.36:.71,cz-d*.31)
  guide.rotation.y=sign>0?Math.PI:0
  const size=id==='S05'||id==='S06'?.65:1
  arrows.forEach((arrow,i)=>{
   arrow.scale.setScalar(size)
   arrow.position.x=((i+t*2)%3-1.5)*w*.13
  })
  pallet.scale.setScalar(size)
  agv.position.copy(car);agv.rotation.y=heading
  pallet.position.copy(load)
  // Above the plan drawing leave the transferred tray visible from directly overhead.
  armGroup.visible=!top
  hand.position.copy(arm);hand.scale.setScalar(size)
  joint.position.lerpVectors(armBase,arm,.42);joint.position.y+=.66
  connect(links[0],armBase,joint.position)
  connect(links[1],joint.position,hand.position)
 }
}
