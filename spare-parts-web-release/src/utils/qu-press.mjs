import * as T from 'three'
import {loadPressRobot,mountPressRobot} from './qu-press-robot.mjs'
import {stationPlans} from './qu-stations.mjs'
import {layerTime,filledLayers,capTime,handoffTime,driveTime} from './qu-playback.mjs'

const V=(...args)=>new T.Vector3(...args)
const ease=T.MathUtils.smoothstep
const pitch=.143,deck=.59,table=2.12,feed=.56,stack=-.525
const steel=0xb4c7d2,light=0xe1e9ec,frame=0x264359,orange=0xf57719,green=0x00867d
const sides=[-1,1]
// Each pair of narrow belts supports one brick centred between its two strips.
const pairCenters=[-.103,.103],stripOffset=.043,brickWidth=.184
const gripSpan=pairCenters[1]-pairCenters[0]+brickWidth
const cylinder=new T.CylinderGeometry(.5,.5,1,24)
const handed=id=>id==='S02'?-1:1

// One frame per physical rack. The sixth is an empty cover, never a sixth load.
export function pressFrame(id,t){
 const center=stationPlans[id][0],sign=handed(id)
 const layer=Math.min(filledLayers,Math.floor(t/layerTime)),cap=layer===filledLayers
 const u=t-layer*layerTime
 const dock=center+sign*stack
 const car=V(19+(dock-19)*(ease(t,capTime,capTime+2.7)-ease(t,driveTime,driveTime+2.95)),.23,1.25)
 const lift=ease(t,handoffTime,handoffTime+.62)-ease(t,handoffTime+2.12,driveTime-.28)
 const base=V(stack,deck+.16*lift-.075*ease(t,handoffTime+2.12,driveTime-.28),table+(1.25-table)*ease(t,handoffTime+.62,handoffTime+2.12))
 if(t>=driveTime)base.x=(car.x-center)*sign
 const supply=V(feed*(1-ease(u,.4,1.06)),deck+(filledLayers-layer)*pitch,table)
 supply.y+=.11*ease(u,0,.4)-((filledLayers-layer)*pitch+.11)*ease(u,1.06,1.65)
 const q=cap?(u-2.2)*1.8/(handoffTime-capTime-2.2):u-4.2
 const transfer=V(stack*ease(q,1.02,1.49),deck+(.14+layer*pitch)*ease(q,.63,1.02)-.14*ease(q,1.49,1.8),table)
 const racks=Array.from({length:filledLayers+1},(_,i)=>{
  if(i<layer||t>=handoffTime)return base.clone().setY(base.y+i*pitch)
  if(i>layer)return V(feed,deck+(filledLayers-i)*pitch,table)
  return u<1.65?supply:transfer
 })
 // A batch comes off the receiving belt and indexes to the robot on the step belt.
 const lane=layer%2?-feed:feed
 const pick=V(lane,deck+.03,2.77),place=V(0,deck+.03,table)
 const across=ease(u,2.57,3.11),move=ease(u,3.05,3.62),rise=.43*(ease(u,2.32,2.69)-ease(u,3.4,3.81))
 const batch=pick.clone().lerp(place,move).setX(lane*(1-across))
 batch.y+=rise
 batch.z+=.98*(1-ease(u,1.2,2.28))
 batch.x+=Math.sign(lane)*.30*(1-ease(u,0,1.2))
 const arm=pick.clone().lerp(place,move-ease(u,4.04,4.42))
 arm.x=lane*(1-across-ease(u,4.35,5.47))
 arm.y+=.151+rise+.32*(1-ease(u,1.85,2.26)+ease(u,3.91,4.21))
 if(cap)arm.copy(pick).setY(deck+.501)
 // Retract each head before moving it back above the next rack.
 const destacker=supply.clone()
 const nextHeight=(filledLayers-layer-1)*pitch
 const clearance=Math.max(.24,nextHeight+.135)
 destacker.y+=.132+clearance*ease(u,1.65,1.89)
 if(!cap)destacker.y-=(clearance-nextHeight)*ease(u,2.48,2.95)
 destacker.x+=feed*ease(u,1.89,cap?2.17:2.48)
 const stacker=transfer.clone()
 if(q<.63){
  stacker.x=stack*(1-ease(q,0,.37))
  stacker.y+=Math.max(0,layer-1)*pitch*(1-ease(q,.37,.63))
  stacker.y+=.18*(ease(u,0,.36)-ease(q,.37,.63))
 }
 if(t>=handoffTime)stacker.copy(base).setX(stack).y+=filledLayers*pitch
 stacker.y+=.132+.19*ease(t,driveTime-.28,driveTime+.125)
 return {car,racks,carrying:t>=handoffTime&&t<driveTime,arm,batch,layer,loaded:Math.min(filledLayers,layer+Number(!cap&&u>=3.81)),
  grip:cap?0:ease(u,2.26,2.32)-ease(u,3.81,3.91),gripping:!cap&&u>=2.32&&u<3.81,stacker,destacker}
}

function bricks(add,x,y,z){
 for(const center of pairCenters)for(const row of sides){
  add(x+center,y+.049,z+row*.08,brickWidth,.098,.145,0xc47a32)
  add(x+center,y+.101,z+row*.08,brickWidth-.004,.008,.14,0xffc369)
 }
}
function rack(add,x,y,z){
 for(const sign of sides){
  add(x+sign*.222,y+.015,z,.025,.03,.398,steel)
  add(x,y+.015,z+sign*.187,.46,.03,.025,light)
  for(const side of sides)add(x+sign*.217,y+pitch/2,z+side*.18,.026,pitch,.026,steel)
 }
 for(let i=-5;i<=5;i++)add(x+i*.038,y+.017,z,.011,.021,.37,0x545960)
 for(let i=-4;i<=4;i++)add(x,y+.012,z+i*.038,.428,.014,.012,0x697681)
}
export function fullRack(add){
 for(let i=0;i<=filledLayers;i++){
  rack(add,0,.459+i*pitch,0)
  if(i<filledLayers)bricks(add,0,.489+i*pitch,0)
 }
}

// Coordinates are local to a station. A single reflection mirrors the complete line.
export function drawPress(machine,id){
 const cx=stationPlans[id][0],sign=handed(id)
 const add=(x,y,z,...rest)=>machine(cx+sign*x,y,z,...rest)
 add(0,.206,2.93,2.07,.039,2.49,0x445764)
 for(const side of sides){
  add(.983*side,.23,2.92,.021,.012,2.5,0xfdb938)
  add(stack+.284*side,.232,1.27,.023,.02,.68,0x48ede1)
 }
 // The inlet and indexing belt have separate drives and a small transfer gap.
 for(const sign of sides){
  const x=sign*feed
  // Transverse receiving belt and four longitudinal indexing strips.
  add(sign*.69,.512,3.75,.69,.155,.443,frame)
  add(sign*.69,.598,3.75,.69,.042,.43,green)
  for(const edge of sides){
   add(sign*.69,.54,3.75+edge*.232,.69,.124,.03,light)
   add(sign*.919,.373,3.75+edge*.19,.056,.31,.056,steel)
  }
  const z=3.037,len=.97,color=0x282f34
  add(x,deck-.057,z,.443,.112,len,color)
  for(const edge of sides)add(x,deck-.022,z+edge*.478,.436,.073,.074,0x111a22)
  for(const center of pairCenters)for(const side of sides){
   add(x+center+side*stripOffset,deck+.015,z,.049,.03,len,0xf2ebd6)
  }
  for(const side of sides){
   add(x+side*.24,deck-.035,z,.037,.116,len,steel)
   for(const edge of sides)add(x+side*.224,.38,z+edge*.265,.048,.33,.05,frame)
  }
  add(x+sign*.282,.515,z+.21,.09,.12,.15,0x247aa1)
 }
 // Rollers for single rack placement, separate supply and stacking heads.
 add(0,.491,table,1.76,.113,.45,frame)
 for(let j=-16;j<=16;j++)add(j*.051,.563,table,.034,.054,.405,steel)
 for(const side of sides){
  add(0,.536,table+side*.23,1.81,.089,.026,light)
  for(const z of [1.76,2.46]){
   add(side*.89,.983,z,.065,1.56,.068,steel)
   add(side*.89,.306,z,.13,.155,.14,frame)
   add(side*.89,1.737,z,.099,.067,.096,orange)
  }
  add(side*.89,1.67,table,.083,.075,.82,light)
  for(let i=0;i<=9;i++)add(side*.963,.66,1.76+i*.08,.012,.85,.012,0x162835)
  for(const z of [1.76,2.49])add(side*.963,.67,z,.032,.93,.032,0xffb82c)
  for(const y of [.29,.7,1.08])add(side*.963,y,table,.022,.022,.76,frame)
 }
 add(0,1.659,1.76,1.82,.122,.083,steel)
 // Exposed energy chain and its silver guide above the transverse beam.
 add(0,1.729,1.76,1.77,.018,.071,light)
 for(let i=-18;i<=18;i++){
  add(i*.044,1.757,1.76,.042,.041,.052,0x28303a)
  add(i*.044,1.758,1.76,.014,.014,.055,0xdab44c)
 }
 add(0,1.684,table,1.82,.042,.044,steel)
 for(const x of [-.85,-.31,.31,.85]){
  add(x,.335,table,.058,.276,.382,steel)
  add(x,.25,table,.085,.047,.42,frame)
 }
 // Mesh guards with yellow frames, cable guides and drive cabinets.
 for(const dir of sides){
  add(dir*.916,.744,2.72,.083,1.05,.083,steel)
  add(dir*.916,1.365,2.72,.043,.44,.043,0x098ec8,cylinder)
  for(const z of [2.56,3.42,4.04])add(dir*.98,.625,z,.031,.79,.033,0xf3c114)
  for(const y of [.29,.55,.78,1])add(dir*.98,y,3,.012,.012,.9,frame)
  for(let k=0;k<16;k++)add(dir*.98,.633,2.56+k*.057,.008,.71,.008,0x233340)
  add(dir*.98,1,3,.036,.028,.9,0xffc421)
  add(dir*.878,.441,2.84,.128,.39,.31,steel)
  add(dir*.878,.46,3,.116,.184,.022,frame)
 }
 for(let i=-18;i<=18;i++)add(i*.019,.543,3.9,.004,.567,.005,0x27333a)
 for(let i=0;i<9;i++)add(0,.295+i*.064,3.9,.682,.004,.005,0x27333a)
 for(const x of [-.35,.35])add(x,.55,3.9,.032,.651,.027,0xffc421)
 for(const y of [.252,.57,.852])add(0,y,3.9,.724,.028,.027,0xffc421)
 for(const side of sides)add(stack+side*.29,1.675,1.7,.048,.064,1.14,light)
 add(0,.237,3.16,.55,.02,.495,frame)
}

export function pressDemo(root,batch,vehicle,redraw){
 const controller=new AbortController()
 const mounts=[]
 function part(parent,build){
  const g=new T.Group(),add=batch(g)
  build(add);add.flush();parent.add(g)
  return g
 }
 const agv=vehicle.clone(false)
 agv.scale.setScalar(.62);agv.rotation.y=Math.PI
 root.add(agv)
 const stations=['S02','S01'].map(id=>{
  const model=new T.Group()
  model.position.x=stationPlans[id][0];model.scale.x=handed(id)
  root.add(model)
  const racks=Array.from({length:filledLayers+1},()=>part(model,a=>rack(a,0,0,0)))
  const loads=racks.slice(0,-1).map(()=>part(model,a=>bricks(a,0,0,0)))
  const heads=[green,0x247aa1].map(color=>{
   const carriage=part(model,a=>{
    a(0,1.694,0,.32,.077,.172,frame)
    a(0,1.657,0,.605,.042,.059,steel)
    a(0,1.767,0,.212,.118,.159,steel)
    a(0,1.772,.081,.174,.062,.008,color)
    a(0,1.932,0,.041,.228,.041,0x007ec1,cylinder)
    for(let i=-2;i<=2;i++)a(.031*i,1.773,.086,.012,.044,.009,frame)
   })
   const actuator=part(model,a=>a(0,0,0,.056,1,.056,steel))
   const clamp=part(model,a=>{
    for(const s of sides){
     a(0,.048,s*.176,.515,.032,.024,steel)
     a(s*.245,.011,0,.028,.104,.39,color)
    }
    a(0,.069,0,.046,.034,.39,frame)
   })
   const jaws=part(model,a=>{
    for(const side of sides){
     a(side*.26,-.41,0,.021,.859,.146,steel)
     a(side*.245,-.829,0,.051,.034,.22,frame)
    }
   })
   return (pos,carry=false)=>{
    jaws.visible=carry
    jaws.position.copy(pos)
    clamp.position.copy(pos)
    carriage.position.set(pos.x,0,pos.z)
    actuator.position.set(pos.x,(pos.y+1.76)/2,pos.z)
    actuator.scale.y=Math.max(.015,1.64-pos.y)
   }
  })
  let poseArm,currentFrame=pressFrame(id,0)
  mounts.push(cad=>{
   poseArm=mountPressRobot(model,cad,part,handed(id),gripSpan)
   poseArm(currentFrame)
  })
  return (active,t,visible)=>{
   model.visible=visible
   if(!visible)return
   const f=pressFrame(id,active?t:0)
   currentFrame=f
   if(active)agv.position.copy(f.car)
   racks.forEach((g,i)=>g.position.copy(f.racks[i]))
   loads.forEach((g,i)=>{
    g.visible=i<=f.layer
    if(i<f.loaded)g.position.copy(f.racks[i]).y+=.03
    else g.position.copy(f.batch)
   })
   heads[0](f.destacker);heads[1](f.stacker,f.carrying)
   poseArm?.(f)
  }
 })
 function play(id,t,visible){
  agv.visible=!!id
  stations.forEach((play,i)=>play(id===(i?'S01':'S02'),t,visible))
 }
 play.status='正在加载 ABB 机器人…'
 play.dispose=()=>controller.abort()
 loadPressRobot(controller.signal).then(cad=>{
  if(controller.signal.aborted)return
  const second=cad.clone(true)
  mounts[0](cad)
  mounts[1](second)
  play.status=''
 },()=>{
  play.status='ABB 模型加载失败，请刷新重试'
 }).then(()=>{if(!controller.signal.aborted)redraw()})
 return play
}
