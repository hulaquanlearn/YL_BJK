import {applyPhysicalShelfLayout} from './warehouse-location.mjs'
const shelfKeys=Array.from({length:23},(_,i)=>(i<20?'shelf-':'unnamed-')+String(i<20?i+1:i-19).padStart(2,'0'))
import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {buildParkGeometry,quLevels} from './brewing-park-geometry.mjs'
import {parkBuildings,parkRooms} from './brewing-park-layout.mjs'
import {stationPlans} from './qu-stations.mjs'
import {stationTime} from './qu-playback.mjs'
import {quFloor,quLoops} from './qu-floor.mjs'
import {terrain} from './park-terrain.mjs'
import {archBridge,bridgeHeight} from './park-roads.mjs'
const V=(...a)=>new T.Vector3(...a)
const box=new T.BoxGeometry(),leaf=new T.IcosahedronGeometry(1,0),ball=new T.SphereGeometry(1,8,6)
function batch(group){
 const series=new Map()
 function add(x,y,z,w,h,d,col,shape=box,lit=false,angle=0){
  const id=shape.uuid+lit
  if(!series.has(id))series.set(id,{shape,lit,items:[]})
  series.get(id).items.push({x,y,z,w,h,d,col,angle})
 }
 add.flush=()=>{
  for(const {shape,lit,items} of series.values()){
   const mesh=new T.InstancedMesh(shape,lit?new T.MeshBasicMaterial():new T.MeshLambertMaterial(),items.length)
   items.forEach(({x,y,z,w,h,d,col,angle},i)=>{
    mesh.setMatrixAt(i,new T.Matrix4().makeRotationX(angle).scale(V(w,h,d)).setPosition(x,y,z));mesh.setColorAt(i,new T.Color(col))
   });group.add(mesh)
  }
 }
 return add
}
const white=0xf2f1ea,blue=0x1b5191,iron=0x566576,silver=0xb3bfc6
function rail(add,x,y,z,dx,dz){
 const n=Math.ceil((dx+dz)/.68)
 for(let i=0;i<=n;i++)add(x+dx*i/n,y+.28,z+dz*i/n,.046,.56,.046,silver)
 for(const h of [.29,.56])add(x+dx/2,y+h,z+dz/2,dx||.055,.05,dz||.055,iron)
}
// The road and bridge use one centreline. Build the crown, stone fascia
// and balustrades along the curve so the arch reads in side views too.
function addArchBridge(add){
 const {x,start,end,width}=archBridge
 const count=48,step=(end-start)/count
 const stone=0xe1ddcf,cap=0xf2efe5
 for(let i=0;i<count;i++){
  const a=start+i*step,b=a+step,za=bridgeHeight(a),zb=bridgeHeight(b)
  const angle=Math.atan2(za-zb,step),length=Math.hypot(step,zb-za)
  const seg=(dx,y,w,h,color)=>add(x+dx,(za+zb)/2+y,(a+b)/2,w,h,length+.012,color,box,false,angle)
  seg(0,-.045,width,.105,0x707c81)
  if(i%6<3)seg(0,.019,.12,.017,0xead399)
  seg(0,-.28,width+.66,.38,stone)
  for(const side of [-1,1]){
   const edge=side*(width/2+.16)
   seg(edge,.05,.35,.23,stone)
   seg(edge,.84,.19,.14,cap)
   seg(edge,.48,.1,.09,stone)
   if(i%2===0)add(x+edge,za+.48,a,.105,.77,.11,stone)
  }
 }
 for(let i=0;i<=count;i+=6)for(const side of [-1,1]){
  const z=start+step*i,y=bridgeHeight(z),u=x+side*(width/2+.16)
  add(u,y+.54,z,.24,1.08,.24,stone)
  add(u,y+1.09,z,.3,.095,.3,cap)
  add(u,y+1.19,z,.15,.15,.15,cap,ball)
 }
}
function rawWorkshop(add,b,x,z,w,d){
 const h=b.height+.425,c=x+w/2,m=z+d/2,e=x+w
 if(!b.id.startsWith('qu-zone'))add(c,h+.05,m,w+.55,.15,d+.55,white)
 if(b.id.startsWith('qu')){
  for(const edge of [x,e])rail(add,edge,h+.13,z,0,d)
  for(const edge of [z,z+d])add(c,h+.22,edge,w,.23,.14,blue)
  return
 }
 if(b.id==='steam'){
  // Upper hall and two continuous blue fascia lines along the road.
  for(const y of [3.25,h]){
   add(c,y,m,w+.68,.16,d+.68,white)
   add(c,y+.22,m,w+.44,.29,d+.44,blue)
   add(c,y+.39,m,w+.18,.06,d+.18,silver)
  }
  for(const i of [z+3.75,z+7]){
   add(e+.04,1.14,i,.1,2.28,1.35,iron)
   for(const side of [-1,1])add(e+.11,1.09,i+side*.32,.07,2.15,.56,side<0?blue:white)
   add(e+.39,2.38,i,.86,.11,1.94,silver)
   add(e+.08,2.72,i,.15,.5,1.85,white)
  }
  const deck=h+.42
  for(const [dx,width] of [[-3.4,3.6],[3.4,3.6]]){
   for(let k=0;k<8;k++)add(c+dx-width/2+k*.48,deck+.025,m,.045,.055,d-.32,0x98a6af)
  }
  // Hopper frame below the taller elevator and feed duct.
  const bin=c+2.18
  for(const dx of [-.85,.85])for(const dz of [1.15,2.85])add(bin+dx,deck+2.1,z+dz,.09,4.2,.09,iron)
  for(const y of [1.3,3.8]){
   add(bin,deck+y,z+2,2,.12,2,silver)
   rail(add,bin+.87,deck+y,z+1,0,2)
  }
  add(bin,deck+2.94,z+2,1.33,1.57,1.37,white)
  add(bin,deck+1.75,z+2,.61,.89,.66,0x418b95)
  add(c+1.1,deck+4.12,z+2,2.3,.36,.54,silver)
  for(const [offset,rise] of [[2,8],[11,4.2]]){
   const at=z+offset
   add(c,deck+rise/2+.35,at,.62,rise+.7,.74,white)
   for(const dx of [-1,1])for(const dz of [-1,1])add(c+dx,deck+rise/2,at+dz,.105,rise,.105,iron)
   for(let k=0;k<4;k++){
    const y=deck+rise*(k+1)/4
    add(c,y,at,2.32,.1,2.32,silver)
    for(const dx of [-1,1]){
     rail(add,c+dx,y,at-1,0,2)
     add(c+dx,y-rise/8,at,.085,.09,Math.hypot(2,rise/4),iron,box,false,(k%2?1:-1)*Math.atan(rise/8))
    }
   }
  }
  for(const y of [deck+1.4,deck+2.1])add(c,y,m,1.15,.13,9,silver)
  for(const dx of [-.52,.52])for(let k=0;k<12;k++)add(c+dx,deck+1.75,z+2.375+k*.75,.08,.08,1.03,iron,box,false,k%2?.75:-.75)
  add(c,deck+2.34,m,.62,.35,9,white)
  return
 }
 if(b.id==='breaking'){
  for(const at of [c+1.55,c+4]){
   add(at,1.44,z+d+.04,2.28,2.88,.1,iron)
   for(let i=0;i<16;i++)add(at,.1+i*.175,z+d+.12,2.17,.16,.08,0xbcbcb8)
  }
  add(c+2.76,3.05,z+d+.41,5.22,.16,.9,silver)
  for(const y of [6.2,12.2,15.2])for(const at of [c-1.12,c+1.12])add(at,y,z+d+.22,.47,.43,.46,iron)
  for(const i of [x,e])rail(add,i,h+.13,z,0,d)
  return
 }
 add(c-2,h+1,m+3,2.6,1.8,2.5,white)
 add(c-2,h+1.98,m+3,3,.19,3,white)
 for(const y of [9.46,12.4])for(let i=0;i<6;i++){
  const at=z+1.35+i*1.98
  if(y<10&&at>z+5.5&&at<z+9.5)continue
  add(e+.32,y,at,.69,.44,.62,0x418b95)
  add(e+.68,y,at,.052,.33,.49,iron)
 }
 // The open pipe rack turns from the steam hall to the enclosed crossing.
 const start=z+9,end=z+d+10
 for(const dx of [.45,2.35]){
  for(let i=0;i<=5;i++)add(e+dx,3.2,start+(end-start)*i/5,.28,6.4,.28,0xbabbb6)
  for(const y of [4.25,6.25])add(e+dx,y,(start+end)/2,.28,.34,end-start,silver)
  rail(add,e+dx,6.55,start,0,end-start)
 }
 add(e+1.4,6.45,(start+end)/2,2.3,.2,end-start,silver)
 for(const at of [start,end]){
  add(e+1.37,6.45,at,2.74,.2,1.36,silver)
  for(const y of [4.25,6.25])add(e+1.37,y,at,2.74,.29,.26,silver)
 }
 for(const dx of [.8,1.35,1.9]){
  add(e+dx/2,5.12,start,dx,.25,.25,iron)
  add(e+dx,5.12,(start+end)/2,.25,.25,end-start,iron)
  add(e+dx,2.56,end,.25,5.12,.25,silver)
 }
}

function roofName(group,b,x,z){
 const text=({'qu':'制曲楼',breaking:'破曲',grain:'五粮'})[b.id]||b.name.replace('区','栋')
 const canvas=document.createElement('canvas')
 canvas.width=112*text.length;canvas.height=128
 const ctx=canvas.getContext('2d')
 ctx.font='bold 94px Microsoft YaHei, sans-serif'
 ctx.textAlign='center';ctx.textBaseline='middle'
 ctx.lineWidth=10;ctx.strokeStyle='#fff';ctx.fillStyle='#124759'
 ctx.strokeText(text,canvas.width/2,64);ctx.fillText(text,canvas.width/2,64)
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
 const tag=new T.Sprite(new T.SpriteMaterial({map,depthWrite:false}))
 tag.position.set(x,(b.height||10)+2.2,z)
 tag.scale.set(4.15*text.length,4.9,1)
 group.add(tag)
 return tag
}
function park(root){
 const {plane,trees,lamps,rand}=terrain(true)
 root.add(plane)
 const g=buildParkGeometry(T);root.add(g.group)
 const noon={band:0x626875,wall:0xfff7e4,panel:0xb0b9bd,concrete:0x7a8c99,steel:0x526a78,glass:0x285778,roof:0xe4e0d6}
 const night={band:0x384660,wall:0xb1bed2,panel:0x859ab6,concrete:0x425a6e,steel:0x648297,glass:0x614634,roof:0x9baec2}
 const surfaces=[]
 g.group.traverse(m=>{
  if(!m.isMesh)return
  const kind=m.userData.material
  m.castShadow=true
  m.material.roughness=.7
  surfaces.push({mat:m.material,id:m.userData.building,glass:kind==='glass',a:new T.Color(night[kind]),b:new T.Color(noon[kind])})
 })
 const decor=new T.Group();root.add(decor)
 const landscape=batch(decor),roof=new T.Group(),grainRoof=new T.Group(),interior=new T.Group()
 root.add(roof,interior);roof.add(grainRoof)
 const main=batch(roof),small=batch(grainRoof)
 addArchBridge(landscape)
 for(const [x,z] of trees){
  const s=.58+rand()*.93
  landscape(x,s,z,.17,s*2,.17,0x5b4637)
  for(let i=0;i<3;i++)landscape(x+(rand()-.5)*s,1.55*s+i*.57*s,z+(rand()-.5)*s,s*.87,s*1.2,s*.87,[0x38735b,0x71964b,0x578948][i],leaf)
 }
 for(const [x,z] of lamps){
  landscape(x,1.05,z,.09,2.1,.09,0x71859a)
  landscape(x,2.15,z,.18,.12,.18,0xffffff,ball,true)
 }
 function showPassages(level){
  // Slice the six buildings at the selected floor, leaving the store and
  // production buildings as landmarks. Include railings and window frames.
  const cut=level?[new T.Plane(V(0,-1,0),quLevels[level-1].base+1.2)]:null
  for(const [id,group] of g.buildingGroups)if(id.startsWith('qu-zone')){
   for(const mesh of group.children){
    if(mesh.isSprite)mesh.position.y=cut?cut[0].constant+1:18.2
    if(!mesh.isMesh)continue
    mesh.material.clippingPlanes=cut
    mesh.material.clipShadows=!!cut
   }
  }
  for(const {floor,corridor} of quLevels){
   const group=g.corridorGroups.get(corridor)
   const selected=floor===level
   group.visible=!level||floor<=level
   for(const mesh of group.children){
    const deck=mesh.userData.material==='concrete'
    mesh.visible=!selected||deck
    if(deck)mesh.material.emissive.setHex(selected?0xe88b14:0)
   }
  }
 }
 const frames=new Map(),contextNames=[],roofNames=[]
 for(const b of parkBuildings){
  const f=batch(g.buildingGroups.get(b.id));frames.set(b.id,f)
  const add=b.id==='grain'?small:b.id.startsWith('qu-zone')?f:main
  for(const [x,z,w,d] of b.boxes){
   if(b.id==='grain'||b.id==='three')contextNames.push(roofName(g.buildingGroups.get(b.id),b,x+w/2,z+d/2))
   if(b.height){
    rawWorkshop(add,b,x,z,w,d)
    if(b.floors===5)roofNames.push(roofName(g.buildingGroups.get(b.id),b,x+w/2-(b.id.startsWith('qu-zone')?3.4:0),z+d/2))
    continue
   }
   const edge=0xc1bdb4
   for(const i of [0,w])add(x+i,10.56,z+d/2,.16,.28,d,edge)
   for(const i of [0,d])add(x+w/2,10.56,z+i,w,.28,.16,edge)
   for(let i=.65;i<w;i+=.78)add(x+i,10.45,z+d/2,.049,.058,d-.3,0xbcb6aa)
   if(!b.facade)continue
   const count=Math.max(2,Math.floor(w/5)),rows=Math.floor(d/5.7),span=w/count,len=d/rows
   for(let k=0;k<count;k++)for(let l=0;l<rows;l++){
    const cx=x+span*(k+.5),cz=z+len*(l+.5)
    add(cx+.26,10.44,cz-.15,span*.87,.025,2.27,0xa8a49e)
    add(cx,10.48,cz,span*.76,.1,1.95,0x999991)
    add(cx,10.88,cz,span*.68,.8,1.48,0x637586)
    add(cx,11.36,cz,span*.74,.23,1.78,0xe8e4d7)
    for(let t of [-1,0,1])add(cx+t*span*.28,10.91,cz,.1,.77,1.55,edge)
   }
  }
 }
 for(const s of g.descriptors){
  if(s.kind!=='window-glass')continue
  if(s.corridor && !frames.has(s.corridor))frames.set(s.corridor,batch(g.corridorGroups.get(s.corridor)))
  const [x,y,z]=s.min,[u,v,w]=s.max
  const frame=frames.get(s.building||s.corridor),flat=u-x>w-z
  const tint=0xb8c6ca
  frame((u+x)/2,(v+y)/2,(w+z)/2,.078,v-y,.078,tint)
  if(s.large||s.corridor)frame((u+x)/2,(v+y)/2,(w+z)/2,flat?u-x:.08,.067,flat?.08:w-z,tint)
 }
 for(const s of g.descriptors){
  if(s.kind!=='corridor-roof'||!frames.has(s.corridor))continue
  const [x,,z]=s.min,[u,y,v]=s.max
  if(v-z>u-x)for(const i of [x+.08,u-.08])rail(frames.get(s.corridor),i,y,z,0,v-z)
  else for(const i of [z+.08,v-.08])rail(frames.get(s.corridor),x,y,i,u-x,0)
 }
 for(const f of frames.values())f.flush()
 landscape.flush();main.flush();small.flush()
 const inside=batch(interior),[rx,rz,rw,rd]=parkRooms[0].box
 const [gx,gz,gw,gd]=parkBuildings.find(b=>b.id==='grain').boxes[0]
 const midX=gx+gw/2,midZ=gz+gd/2
 inside(midX,.05,midZ,gw,.15,gd,0x879aab)
 inside(rx+rw/2,.17,rz+rd/2,rw,.15,rd,0x20cabf,box,true)
 for(const x of [gx,gx+gw,rx])inside(x,1.3,x===rx?rz+rd/2:midZ,.17,2.6,x===rx?rd:gd,0xd8e5ee)
 for(const z of [gz,gz+gd])inside(midX,1.3,z,gw,2.6,.18,0xd8e5ee)
 // The doorway and shelving inside the first-floor room are illustrative.
 inside(rx+1.4,1.3,rz,2.8,2.6,.18,0xd8e5ee)
 inside(rx+rw-.16,1.3,rz,.32,2.6,.18,0xd8e5ee)
 inside(rx+rw-1,2.45,rz,1.38,.3,.18,0x129d95)
 for(let i=0;i<gw;i++)inside(gx+i,.14,midZ,.025,.01,gd,0xbac5d0)
 for(let i=0;i<gd;i++)inside(midX,.14,gz+i,gw,.01,.025,0xbac5d0)
 // Fit the original four-tier shelf layout inside the park room footprint.
 for(const layoutKey of shelfKeys){
  const {position:{x,z},size:{width,depth,height}}=applyPhysicalShelfLayout({layoutKey})
  const a=rx+rw/2+x*.19,b=rz+rd/2+z*.11
  for(let h=0;h<4;h++)inside(a,.28+h*.24,b,width*.19,.036,depth*.15,0x248aca)
  for(const dx of [-1,1])for(const dz of [-1,1])inside(a+dx*width*.095,.65,b+dz*depth*.075,.025,height*.29,.025,0x1567a4)
 }
 inside.flush();interior.visible=false
 for(const m of decor.children)m.castShadow=!m.material.isMeshBasicMaterial
 const groundShadow=new T.Mesh(plane.geometry,new T.ShadowMaterial({color:0x142338,transparent:true,depthWrite:false}))
 groundShadow.rotation.copy(plane.rotation);groundShadow.position.copy(plane.position);groundShadow.position.y+=.015
 root.add(groundShadow);groundShadow.receiveShadow=true
 let nightGround
 function shade({lamps,daylight,warm,direct},focus){
  if(daylight<1&&!nightGround){
   nightGround=terrain(false).plane
   nightGround.renderOrder=-1
   root.add(nightGround)
  }
  plane.visible=daylight>0
  plane.material.color.setRGB(1,.84+.16*daylight-.09*warm,.84+.16*daylight-.25*warm)
  if(nightGround){
   nightGround.visible=daylight<1
   nightGround.material.opacity=1-daylight
  }
  groundShadow.visible=direct>0
  groundShadow.material.opacity=.27*direct
  for(const {id,mat,glass,a,b} of surfaces){
   mat.color.lerpColors(a,b,daylight)
   mat.emissive.set(glass?(id?0xffc27a:0xffdb99):0).multiplyScalar(lamps)
   if(id && id===(focus||'grain'))mat.emissive.add(new T.Color(0x005953))
  }
  for(const m of decor.children)if(m.material.isMeshBasicMaterial)m.material.color.setRGB(.57+lamps*.43,.62,.66-lamps*.42)
 }
 return {g,grainRoof,interior,shade,contextNames,roofNames,showPassages}
}
export function setup(el,emit,labels){
 const r=new T.WebGLRenderer({antialias:true,alpha:true})
 r.localClippingEnabled=true
 r.setPixelRatio(Math.min(1.8,devicePixelRatio));el.appendChild(r.domElement)
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,1200)
 const orbit=new OrbitControls(camera,r.domElement)
 orbit.enablePan=false;orbit.maxPolarAngle=1.47;orbit.minZoom=.5;orbit.maxZoom=9
 const sun=new T.DirectionalLight(),sky=new T.HemisphereLight()
 sun.target.position.set(14,0,64);scene.add(sun,sun.target,sky)
 sun.castShadow=true
 Object.assign(sun.shadow.camera,{left:-195,right:195,top:195,bottom:-195,near:1,far:580})
 sun.shadow.camera.updateProjectionMatrix()
 sun.shadow.mapSize.set(1024,1024)
 sun.shadow.bias=-.00025
 r.shadowMap.enabled=true;r.shadowMap.autoUpdate=false
 const ray=new T.Raycaster()
 let active,light,view,frame,flight,drag,w,h,span=158,focus=''
 const campus=new T.Group();scene.add(campus)
 let demoKey='',demoTime=0,progress=()=>{}
 let floor,following=false,transportFrame,elapsed=0,last=0
 function followCar(){
  const next=floor.car.position.clone().add(floor.root.position)
  camera.position.add(next).sub(orbit.target)
  orbit.target.copy(next)
  orbit.update()
 }
 let robotCenter=0
 function robotX(){
  return stationPlans[demoTime<stationTime('press')?'S02':'S01'][0]
 }
 function reportDemo(){
  if(view==='robot'&&demoKey==='press'&&robotCenter){
   const x=robotX(),shift=x-robotCenter
   camera.position.x+=shift
   orbit.target.x+=shift
   robotCenter=x
  }
  if(demoKey)progress(demoTime,demoKey==='press'?floor.pressStatus:'')
 }
 function pauseTransport(paused){
  cancelAnimationFrame(transportFrame)
  if(paused||focus!=='qu')return
  last=performance.now()
  function advance(now){
   if(now-last>=40){
    const dt=Math.min(now-last,120)/1000;last=now
    if(demoKey){
     if(demoKey!=='press'||!floor.pressStatus)demoTime=(demoTime+dt)%(2*stationTime(demoKey))
     reportDemo();floor.move(demoTime)
    }
    else {elapsed+=dt;if(!floor.move(elapsed)){elapsed=0;floor.move(0)}}
    if(following)followCar()
    if(!flight)r.render(scene,camera)
   }
   transportFrame=requestAnimationFrame(advance)
  }
  transportFrame=requestAnimationFrame(advance)
 }
 function render(){
  if(active&&campus.visible){
   const pixelsPerUnit=h*camera.zoom/(camera.top-camera.bottom)
   for(const tag of active.roofNames)tag.visible=focus==='qu-campus'?tag.parent===active.g.buildingGroups.get('breaking'):pixelsPerUnit>=2.45
   for(const tag of [...active.roofNames,...active.contextNames]){
    const height=focus==='qu-campus'?Math.min(7.2,Math.max(4.9,15/pixelsPerUnit)):4.9
    tag.scale.multiplyScalar(height/tag.scale.y)
   }
  }
  r.render(scene,camera)
  if(focus==='qu'){labels([]);return}
  const loc=(id,p)=>{
   const v=V(...p).project(camera)
   return {id,x:(v.x+1)*w/2+el.offsetLeft,y:(1-v.y)*h/2+el.offsetTop}
  }
  {
   const all=parkBuildings.filter(b=>focus==='qu-campus'?b.id==='qu'||b.id.startsWith('qu-'):focus?focus===b.id:!b.id.startsWith('qu-')).map(b=>{
    const [x,z,a,d]=b.boxes[0]
    if(focus==='qu-campus')return loc(b.id,[x+a/2,volumes.find(v=>v.id===b.id).bounds.max.y+.4,z+d/2])
    if(b.id==='qu')return loc(b.id,[x,b.height+1.7,z])
    return loc(b.id,b.id==='grain'&&focus?[x+a-2.25,2,z+d-1.75]:[x+a/2,b.height?b.height+1.7:11.7,z+d/2])
   })
   labels(all.sort((a,b)=>Number(b.id==='grain')-Number(a.id==='grain')))
  }
 }
 function resize(){
  w=el.clientWidth;h=el.clientHeight;if(!w||!h)return
  r.setSize(w,h)
  const H=focus==='qu'?Math.max(54,43*h/w):focus==='qu-campus'?Math.max(166,160*h/w):Math.max(span,(view==='top'?317:324)*h/w)
  Object.assign(camera,{left:-H*w/h/2,right:H*w/h/2,top:H/2,bottom:-H/2})
  camera.updateProjectionMatrix();if(active)render()
 }
 const observer=new ResizeObserver(resize);observer.observe(el)
 function stop(){cancelAnimationFrame(frame);flight=false}
 orbit.addEventListener('start',stop)
 orbit.addEventListener('change',()=>{if(active&&!flight)render()})
 function go(target,offset,zoom,instant){
  stop()
  const start=performance.now(),from=camera.position.clone(),base=orbit.target.clone(),scale=camera.zoom
  flight=true
  function tick(now){
   const t=instant||matchMedia('(prefers-reduced-motion: reduce)').matches?1:Math.min(1,Math.max(0,(now-start)/760)),s=t*t*(3-2*t)
   orbit.target.lerpVectors(base,target,s)
   camera.position.lerpVectors(from,target.clone().add(offset),s)
   camera.zoom=scale+(zoom-scale)*s;camera.updateProjectionMatrix()
   orbit.update();render()
   if(t<1)frame=requestAnimationFrame(tick);else flight=false
  }
  tick(start)
 }
 function update(opts){
  const initial=!active,keep=!initial&&view===opts.view&&focus===opts.focus&&!opts.reset
  const relight=light!==opts.light||focus!==opts.focus
  light=opts.light;view=opts.view;focus=opts.focus
  const top=view==='top'
  if(initial)active=park(campus)
  const qu=focus==='qu'
  following=qu&&opts.following
  if(qu&&!floor){floor=quFloor(batch,()=>{reportDemo();render()});scene.add(floor.root)}
  if(qu){
   const level=quLevels[(opts.level||1)-1]
   floor.setLevel(level.floor,opts)
   const key=following?'':opts.press?'press':opts.store
   if(key!==demoKey){demoKey=key;demoTime=0}
   progress=opts.onDemo||(()=>{})
   if(key)reportDemo()
   floor.move(key?demoTime:elapsed)
   floor.root.position.y=level.base-.22
  }
  r.clippingPlanes=qu?floor.planes:[]
  const slice=focus==='qu-campus'?opts.level:0
  active.showPassages(slice)
  for(const {id,bounds} of volumes)if(id.startsWith('qu-zone'))
   bounds.max.y=slice?quLevels[slice-1].base+1.2:16.7
  for(const label of active.contextNames)label.visible=focus==='qu-campus'
  campus.visible=!qu
  if(floor)floor.root.visible=qu
  orbit.zoomToCursor=!following
  orbit.enablePan=(qu&&!following)||focus==='qu-campus'
  orbit.maxZoom=qu&&opts.press?54:9
  if(!keep)pauseTransport(!qu||opts.paused)
  if(relight){
   const {daylight:k,up,south,east,direct,warm}=light
   active.shade(light,focus)
   const direction=V(east,Math.max(.23,up),south).normalize()
   direction.lerp(V(-.62,.74,.26),1-direct).normalize()
   sun.position.copy(sun.target.position).addScaledVector(direction,280)
   sky.color.set(0xc3deff).lerp(new T.Color(0xffffff),k)
   sky.groundColor.set(0x243958).lerp(new T.Color(0x9da9c4),k)
   sky.intensity=1.05+.9*k
   sun.color.set(0xb7d9ff).lerp(new T.Color(0xfff5e8),k).lerp(new T.Color(0xffac69),warm)
   sun.intensity=1.34+.72*direct
   r.shadowMap.needsUpdate=initial||direct>0
  }
  if(!keep)r.shadowMap.needsUpdate=true
  orbit.enableRotate=!top;span=top?294:242
  if(!keep)resize()
  {
   if(qu){
    if(keep){render();return}
    if(view==='robot'&&demoKey==='press'){
     robotCenter=robotX()
     const zoom=Math.min(camera.top*2/2.42,camera.right*2/2.18,54)
     go(V(robotCenter,.78,2.78).add(floor.root.position),V(-64,106,212),zoom,true)
     return
    }
    robotCenter=0
    const zone=quLoops.find(l=>l.zone==='qu-zone'+(opts.zoneIndex+1)),loop=quLoops[opts.roomIndex]
    const center=loop&&V((loop.points[0][0]+loop.points[1][0])/2,0,(loop.points[0][1]+loop.points[2][1])/2)
    const store=opts.store==='qu-store1'?V(19,0,19.8):opts.store==='qu-store2'?V(9.125,0,12.5):null
    const target=following?floor.car.position.clone():opts.press?V(21.3,.48,2.65):store|| (zone?V(zone.side?zone.points[0][0]:31,0,(zone.points[0][1]+zone.points[2][1])/2):center||V(20,0,5))
    const depth=(zone||loop)?floor.level-1:0
    if(!following&&!top)target.y-=depth*.42
    const fit=cells=>Math.min(camera.top*2/(top?7:8.2+depth*.75),camera.right*2/cells,9)
    const zoom=following?4:opts.press?Math.min(camera.top*2/(top?6.05:5.35),camera.right*2/6.55,14):store?opts.store==='qu-store1'?Math.min(fit(14),camera.top*2/(top?10.5:13)):Math.min(fit(7),camera.top*2/13):zone?fit(zone.side?14.5:10.5):loop?fit(7.8):1
    go(target.add(floor.root.position),top?V(0,280,.01):opts.press?V(39,166,174):V(36,205,122),zoom,true)
    return
   }
   const room=focus==='grain'
   active.grainRoof.visible=!room;active.interior.visible=room
   active.g.buildingGroups.get('grain').visible=!room
   for(const k of ['grain-six','breaking-grain','breaking-grain-west'])active.g.corridorGroups.get(k).visible=!room
   let target=V(12,0,64)
   if(focus==='qu-campus'){
    if(keep){render();return}
    go(V(-29,7,9),top?V(.01,280,0):V(124,235,40),1,true)
    return
   }
   if(focus){const [x,z,a,d]=parkBuildings.find(b=>b.id===focus).boxes[0];target=V(x+a/2,room?1:5,z+d/2)}
   else if(top)target=V(12,0,66)
   if(keep){render();return}
   go(target,top?V(.01,280,0):room?V(102,242,108):V(175,190,83),room?7.5:focus?2.5:1,initial)
  }
 }
 const canvas=r.domElement
 // Use each independent footprint for picking.
 const volumes=parkBuildings.flatMap(b=>b.boxes.map(([x,z,width,depth])=>({
  id:b.id,bounds:new T.Box3(V(x,0,z),V(x+width,b.height?b.height+.7:b.facade?11.48:10.7,z+depth))
 })))
 const steam=parkBuildings.find(b=>b.id==='steam')
 const [sx,sz,sw]=steam.boxes[0]
 for(const [offset,height] of [[2,8.7],[11,4.9]]){
  volumes.push({id:steam.id,bounds:new T.Box3(V(sx+sw/2-1.16,steam.height,sz+offset-1.16),V(sx+sw/2+1.16,steam.height+.85+height,sz+offset+1.16))})
 }
 const ndc=new T.Vector2(),point=V()
 function buildingAt(e){
  const rect=canvas.getBoundingClientRect()
  if(focus==='qu'||!active||!rect.width||!rect.height)return
  ndc.set(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height)
  ray.setFromCamera(ndc,camera)
  let best=Infinity,id
  for(const volume of volumes){
   if(!active.g.buildingGroups.get(volume.id)?.visible)continue
   if(!ray.ray.intersectBox(volume.bounds,point))continue
   const distance=point.distanceToSquared(ray.ray.origin)
   if(distance<best){best=distance;id=volume.id}
  }
  return id
 }
 canvas.addEventListener('pointerdown',e=>{
  drag=e.isPrimary&&e.button===0?{id:e.pointerId,x:e.clientX,y:e.clientY}:null
  canvas.style.cursor=''
 })
 function moved(e){return Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>(e.pointerType==='touch'?9:5)}
 canvas.addEventListener('pointermove',e=>{
  if(drag&&moved(e))drag=null
  if(!e.buttons&&e.pointerType==='mouse')canvas.style.cursor=buildingAt(e)?'pointer':''
 })
 canvas.addEventListener('pointercancel',()=>{drag=null})
 canvas.addEventListener('pointerup',e=>{
  const tap=drag&&drag.id===e.pointerId&&!moved(e)
  drag=null
  if(!tap)return
  const id=buildingAt(e)
  if(id)emit(id)
 })
 return {update,pauseTransport,seekDemo(seconds){
  if(!demoKey||focus!=='qu')return
  demoTime=seconds;reportDemo();floor.move(seconds);render()
 },dispose(){floor?.dispose();cancelAnimationFrame(transportFrame);stop();observer.disconnect();orbit.dispose();scene.traverse(m=>{m.geometry?.dispose();m.material?.map?.dispose();m.material?.dispose()});sun.shadow.dispose();r.dispose();canvas.remove()}}
}
