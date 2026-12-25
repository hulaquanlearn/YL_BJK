import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {face,dimsFor,plate} from './faces.mjs'
import {courseConfig} from './engine.mjs'
const layouts={
 0:{PS1:[-177,-84],PLC1:[-6,-84],KM1:[170,-84],SB1:[-180,102],SB2:[-80,102],M1:[130,103]},
 1:{PS1:[-191,-84],PLC1:[-40,-84],KM1:[108,-84],KM2:[192,-84],SB1:[-200,102],SB3:[-129,102],SB2:[-58,102],M1:[130,103]}
}
const anchorsByCourse={
 0:{p:[-34,-61],n:[-12,-61],l:[-92,-61],m:[-81,-61],i:[-34,-61],j:[-21,-61],q:[-70,61],a:[-31,-5],b:[31,-5],s:[-22,45],t:[22,45],u:[-22,45],v:[22,45]},
 1:{p:[-27,-61],n:[-10,-61],l:[-92,-61],m:[-81,-61],i:[-34,-61],j:[-24,-61],k:[-14,-61],q:[-70,61],r:[-59,61],a:[-27,-5],b:[27,-5],c:[-27,-5],d:[27,-5],s:[-18,45],t:[18,45],w:[-18,45],x:[18,45],u:[-18,45],v:[18,45]}
}
export function mountCabinet(host,handlers){
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-325,325,250,-250,1,3000)
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
 renderer.setPixelRatio(Math.min(devicePixelRatio,2))
 const el=renderer.domElement
 host.append(el)
 const light=new T.DirectionalLight(0xfffaf6,2.08)
 light.position.set(-350,600,680)
 scene.add(light,new T.HemisphereLight(0xf6faff,0xbcc8d0,1.75))
 const world=new T.Group()
 scene.add(world)
 let parts={},lights=[],buttons=[],rotor,sliders={},points={},state,focus,wireGroup,last='',raf,angle=-.11,elev=.12,zoom=1,dx=0,dy=0,down
 let activeCourse=-1,activeCfg=courseConfig(0),activeLayout=layouts[0],activeDims=dimsFor(0),slots={}
 const resources=new Set(),cache=new Map(),assemblies=new Map(),slotGroups=new Map()
 const keep=o=>(resources.add(o),o)
 const mat=color=>{
  if(typeof color==='object')return color
  if(!cache.has(color))cache.set(color,keep(new T.MeshStandardMaterial({color,roughness:.72,metalness:.11})))
  return cache.get(color)
 }
 function decal(canvas){
  const map=keep(new T.CanvasTexture(canvas))
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
  return keep(new T.MeshBasicMaterial({map,transparent:true,alphaTest:.02}))
 }
 function add(parent,geo,color,x,y,z){
  const mesh=new T.Mesh(keep(geo),mat(color))
  mesh.position.set(x,-y,z);parent.add(mesh);return mesh
 }
 const unit=new T.BoxGeometry(),circle=new T.CylinderGeometry(1,1,1,40).rotateX(Math.PI/2)
 function box(g,x,y,z,w,h,d,c,r=0){
  if(r)return add(g,new RoundedBoxGeometry(w,h,d,2,r),c,x,y,z)
  const b=add(g,unit,c,x,y,z);b.scale.set(w,h,d);return b
 }
 function cyl(g,x,y,z,r,d,c){
  const b=add(g,circle,c,x,y,z);b.scale.set(r,r,d);return b
 }
 function label(g,x,y,z,w,h,canvas){
  return add(g,new T.PlaneGeometry(w,h),decal(canvas),x,y,z)
 }
 function shadow(g,x,y,z,w,h){
  label(g,x,y,z,w+48,h+48,plate(w+48,h+48,({c})=>{
   c.shadowColor='rgba(23,39,54,.62)';c.shadowBlur=12;c.shadowOffsetX=5;c.shadowOffsetY=9;c.fillStyle='#4a5661'
   c.fillRect(24,24,w,h)
  },1)).raycast=()=>{}
 }
 function screw(g,x,y,z){
  cyl(g,x,y,z,5,2,0x687989);cyl(g,x,y,z+1,4,2,0xd8e0e6)
  for(const a of [-.48,1.09])box(g,x,y,z+2.2,6,1,.6,0x536373).rotation.z=a
 }
 function led(g,x,y,z,key,r=2.6){
  const lamp=cyl(g,x,y,z,r,1,0x203630)
  lights.push({lamp,key,on:keep(new T.MeshBasicMaterial({color:0x56ff7e}))})
 }
 const base=new T.Group();world.add(base)
 shadow(base,0,0,-17,587,420)
 box(base,0,0,-7,588,428,16,0x909da9,6)
 box(base,0,0,1,580,420,8,0xd2dbe1,4)
 box(base,0,0,5,548,389,3,0xbcc8d1)
 for(const sign of [-1,1]){
  box(base,sign*284,0,17,12,417,33,0xc2cbd3,2)
  box(base,0,sign*205,17,576,12,33,0xd6dfe5,2)
  for(const y of [-189,189])screw(base,sign*270,y,8)
 }
 for(const y of [-82,101]){
  box(base,0,y,10,529,36,6,0x919fa9)
  for(const d of [-16,16])box(base,0,y+d,15,530,4,8,0xe5ebef)
  for(let i=-10;i<=10;i++)box(base,i*25,y,13,13,6,2,0x5c6d7b)
 }
 function duct(x,y,len,vertical){
  const g=new T.Group();g.position.set(x,-y,0);if(vertical)g.rotation.z=Math.PI/2;base.add(g)
  box(g,0,0,16,len,25,20,0x657583)
  for(let i=-len/2+4;i<len/2;i+=9)box(g,i,0,24,6,29,20,0x9aaab6)
  box(g,0,0,35,len,20,5,0xb4c1cc,1)
  for(const a of [-9,9])box(g,0,a,38,len,1,1,0xe3e9ef)
 }
 for(const y of [-177,18,177])duct(0,y,475,false)
 for(const x of [-250,250])duct(x,0,374,true)
 for(let i=0;i<7;i++){
  const x=-15+i*9
  box(base,x,101,31,8.6,75,38,i===6?0xe2b334:i<2?0x3782b8:0x99a6ad)
  for(const y of [76,124])cyl(base,x,y,50,2.8,1,0x23323b)
  box(base,x,99,51,8,12,2,0xf2f1e8)
  box(base,x,88,51,5,5,2,0xef8735)
 }
 function motor(g){
  box(g,0,40,27,122,14,32,0x1e4566,2)
  box(g,0,3,46,125,81,64,0x165381,8)
  for(let x=-56;x<=55;x+=7)box(g,x,4,51,3,82,62,0x397bad,1)
  box(g,-14,-38,49,51,27,46,0x286491,3)
  box(g,-14,-42,74,53,21,4,0x3778a7,1)
  label(g,-14,-41,77,46,11,plate(46,11,({rect,txt})=>{rect(0,0,46,11,'#c4d3db');txt('M1   3~ MOTOR',3,8,5.5,'#23374a')}))
  cyl(g,12,6,80,46,20,0x235882);cyl(g,12,6,91,41,4,0x5686a5)
  cyl(g,12,6,94,36,4,0x122d46)
  rotor=new T.Group();g.add(rotor);rotor.position.set(12,-6,98)
  for(let i=0;i<9;i++){
   const a=i*2*Math.PI/9
   box(rotor,Math.cos(a)*20,-Math.sin(a)*20,0,31,11,4,i===0?0xffb44e:0x82b5d2,2).rotation.z=a+.36
  }
  cyl(g,12,6,101,11,6,0x477fa7);cyl(g,12,6,105,6,3,0x9eb0ba)
  for(const r of [17,24,31])add(g,new T.TorusGeometry(r,.8,6,48),0x153a54,12,6,106)
  for(let i=0;i<4;i++)box(g,12,6,107,71,1.3,1,0x274b64).rotation.z=i*Math.PI/4
 }
 function ensureSlots(course){
  if(slotGroups.has(course))return slotGroups.get(course)
  const cfg=courseConfig(course),curLayout=layouts[course],curDims=dimsFor(course)
  const map={}
  for(const id of cfg.ids){
   const [x,y]=curLayout[id],[w,h]=curDims[id]
   map[id]=label(base,x,y,21,w,h,plate(w,h,({c,rect,txt})=>{
    rect(0,0,w,h,'#e1eaf1')
    c.setLineDash([5,3]);c.strokeStyle='#618496';c.lineWidth=1.6;c.strokeRect(2,2,w-4,h-4)
    txt('+  '+id,w/2,h/2,11,'#295874',true,'center')
    txt('点击安装',w/2,h/2+15,8,'#476a7a',false,'center')
   },2))
   map[id].userData.id=id
  }
  slotGroups.set(course,map)
  return map
 }
 function build(cpu,course){
  const cfg=courseConfig(course),curLayout=layouts[course],curDims=dimsFor(course),anchors=anchorsByCourse[course]
  sliders={}
  for(const id of cfg.ids){
   const g=new T.Group();parts[id]=g;world.add(g)
   const [x,y]=curLayout[id],[w,h,d]=curDims[id]
   g.userData.id=id;g.position.set(x,-y,0)
   shadow(g,0,0,20,id==='M1'?120:w,id==='M1'?75:h)
   if(id==='M1'){motor(g);continue}
   box(g,0,0,d/2+8,w,h,d-16,id.startsWith('SB')?0x82909d:0x273640,3)
   label(g,0,0,d+.35,w,h,face(id,cpu,curDims[id]))
   if(!id.startsWith('SB')){
    for(const sign of [-1,1]){
     for(let i=-5;i<=5;i++)box(g,sign*w/2,8*i,32,1,4,24,0x13212a)
     for(let x=-w/2+6;x<w/2-2;x+=7)box(g,x,sign*h/2,35,4,1,26,0x111d22)
    }
   }
   if(id==='KM1'||id==='KM2'){
    const sx=w/89,gap=21.5*sx
    for(const y of [-62.5,62.5])for(let i=0;i<4;i++){
     const x=-32.5*sx+gap*i
     add(g,new T.TorusGeometry(6.6*Math.min(1,sx+.06),1.15,6,20),0x344550,x,y,d+1)
     screw(g,x,y,d+.5)
    }
    for(const y of [-44,46])box(g,0,y,d+1,w-5,2,3,0x35454c)
    sliders[id]=box(g,0,-8,d+3,15,15,6,id==='KM2'?0x1d6fd6:0x14b4b4,1.2)
   }
   if(id==='PS1')led(g,course===1?-32:-41,22.5,d+1,'run')
   if(id==='PLC1'){
    if(!cpu){
     led(g,-91,-12,d+1,'run',2.2)
     if(course===1){
      for(const [k,u,v] of [['0',-10,-9],['1',-2,-9],['2',6,-9],['3',-10,29],['4',-2,29]])led(g,u,v,d+1,k,2)
     }else{
      for(const [k,u,v] of [['0',-10,-9],['1',-2,-9],['2',-10,29]])led(g,u,v,d+1,k,2)
     }
    }else{
     led(g,-38,-35,d+1,'run')
     if(course===1){
      for(const [k,v] of [['0',-50],['1',-44],['2',-38],['3',-32],['4',-26]])led(g,69,v,d+1,k,1.7)
     }else{
      for(const [k,v] of [['0',-50],['1',-44],['2',-38]])led(g,69,v,d+1,k,1.7)
     }
    }
   }
   if(id.startsWith('SB')){
    const kind=id==='SB1'?'start':id==='SB3'?'rev':'stop'
    const compact=w<75
    cyl(g,0,1,36,compact?23:27,8,0x212d35);cyl(g,0,1,42,compact?21:25,6,0xdae1e3);cyl(g,0,1,46,compact?18:22,5,0x253038)
    const b=new T.Group();g.add(b);buttons.push({b,kind})
    const color=kind==='start'?0x008e56:kind==='rev'?0x1d6fd6:0xc72329
    const top=kind==='start'?0x14b775:kind==='rev'?0x3689f0:0xee3937
    cyl(b,0,1,51,compact?15.5:19,11,color)
    cyl(b,0,1,57,compact?14.5:17.8,2,top)
    if(kind==='start')box(b,0,1,59,2,11,1,0xffffff)
    else if(kind==='rev'){box(b,-2.5,1,59,1.8,10,1,0xffffff);box(b,2.5,1,59,1.8,10,1,0xffffff)}
    else add(b,new T.TorusGeometry(compact?5.6:7,1,6,32),0xffffff,0,1,59)
   }
  }
  for(const k in cfg.ports){
   const id=cfg.ports[k][0],[x,y]=curLayout[id],d=curDims[id][2]
   const [u,v]=cpu&&id==='PLC1'?({l:[-91,65],m:[-77,65],i:[52,-50],j:[52,-41],k:[52,-32],q:[90,-50],r:[90,-41]})[k]:anchors[k]
   points[k]=[x+u,y+v,d+3]
   cyl(parts[id],u,v,d+1.2,4,2,0x101c23)
   add(parts[id],new T.TorusGeometry(3.6,.79,6,20),0xb8c7cb,u,v,d+2.5)
  }
 }
 function wiring(p){
  if(wireGroup){
   world.remove(wireGroup)
   wireGroup.children.forEach(m=>{m.geometry.dispose();resources.delete(m.geometry)})
  }
  wireGroup=new T.Group();world.add(wireGroup)
  const plcX=activeLayout.PLC1[0]
  p.wires.forEach(([a,b],index)=>{
   if(!points[a]||!points[b])return
   const [x,y,z]=points[a],[u,v,w]=points[b]
   const blue='nmbd'.includes(a)&&'nmbd'.includes(b)||a==='n'||b==='n'||a==='b'&&b==='n'
   const red='plsuw'.includes(a)&&'plsuw'.includes(b)
   const color=blue?0x1261bf:red?0xdc3026:('qa'.includes(a)&&'qa'.includes(b))?0xf68914:('rc'.includes(a)&&'rc'.includes(b))?0x9c4dcc:0x00897a
   const high=y<-100&&v<-100
   const lane=high?-177-(blue?6:-1):8+index*2.5
   const via=[[x,y,z],[x,y,z+11]]
   if(y>100&&v>100)via.push([x,177-(index%2)*3,50],[u,177-(index%2)*3,50])
   else if(high)via.push([x,lane,z+8],[u,lane,w+8])
   else{
    const edge=(x,y,z,k)=>{
     if(y<-100){
      if(state.cpu&&(k==='q'||k==='r')){
       const side=activeCourse===1?(k==='q'?plcX+106:plcX+110):plcX+121
       return [[side,y,z+9],[side,lane,62]]
      }
      if(state.cpu&&(k==='i'||k==='j'||k==='k')){
       const seam=plcX+(k==='i'?34:k==='j'?38:42)
       const side=activeCourse===1?(k==='i'?plcX+104:k==='j'?plcX+107:plcX+110):(k==='i'?plcX+109:plcX+115)
       return [[seam,y,z+9],[seam,-166-index*1.5,68],[side,-166-index*1.5,68],[side,lane,62]]
      }
      const side=x<-150?(blue?-255:-245):state.cpu?(k==='q'?plcX+106:plcX+110):(k==='i'?plcX-114:k==='j'?plcX-109:plcX-104)
      return [[x,-166-index*1.5,z+9],[side,-166-index*1.5,68],[side,lane,62]]
     }
     if(y>100){
      const side={s:-235,t:-158,w:-152,x:-88,u:-83,v:-24}[k]??x
      return [[x,164+index*1.4,51],[side,164+index*1.4,56],[side,lane,57]]
     }
     if('abcd'.includes(k)){
      const off='ac'.includes(k)?-20:20
      return [[x+off,y+5,z+9],[x+off,lane,60]]
     }
     return [[x,lane,67]]
    }
    via.push(...edge(x,y,z,a),...edge(u,v,w,b).reverse())
   }
   via.push([u,v,w+11],[u,v,w])
   const vectors=via.map(([a,b,c])=>new T.Vector3(a,-b,c))
   const path=new T.CurvePath()
   let prev=vectors[0]
   for(let i=1;i<vectors.length-1;i++){
    const cur=vectors[i],next=vectors[i+1]
    const len1=cur.distanceTo(prev),len2=cur.distanceTo(next)
    if(len1<.1||len2<.1)continue
    const t=cur.clone().lerp(prev,Math.min(.4,7/len1))
    const end=cur.clone().lerp(next,Math.min(.4,7/len2))
    path.add(new T.LineCurve3(prev,t));path.add(new T.QuadraticBezierCurve3(t,cur,end));prev=end
   }
   path.add(new T.LineCurve3(prev,vectors.at(-1)))
   const m=add(wireGroup,new T.TubeGeometry(path,135,1.75,8,false),color,0,0,0)
   m.userData.wire=index
  })
 }
 function position(){
  const w=host.clientWidth,h=host.clientHeight
  if(!w||!h)return
  const s=Math.max(647/w,488/h)/zoom
  Object.assign(camera,{left:-w*s/2,right:w*s/2,top:h*s/2,bottom:-h*s/2})
  camera.position.set(Math.sin(angle)*1000,Math.sin(elev)*1000,Math.cos(angle)*1000)
  camera.lookAt(0,0,0);camera.updateProjectionMatrix();camera.updateMatrixWorld()
  world.position.set(dx*s,-dy*s,-39)
  world.updateMatrixWorld()
  const screen={}
  for(const [k,[x,y,z]] of Object.entries(points)){
   const v=world.localToWorld(new T.Vector3(x,-y,z+4)).project(camera)
   screen[k]=[(1+v.x)*w/2,(1-v.y)*h/2]
  }
  handlers.project(screen);draw()
 }
 function draw(){if(host.clientWidth)renderer.render(scene,camera)}
 function refresh(data){
  const {p,bits,running,spinDir=0,spin=false,start,stop,rev=false,km1=false,km2=false,selected}=data
  const course=p.course===1?1:0
  const change=state?.cpu!==p.cpu||activeCourse!==course
  const effDir=spinDir||(spin?1:0)
  state={...data,cpu:p.cpu,effDir}
  if(change){
   Object.values(parts).forEach(g=>world.remove(g))
   for(const map of slotGroups.values())Object.values(map).forEach(m=>m.visible=false)
   activeCourse=course;activeCfg=courseConfig(course);activeLayout=layouts[course];activeDims=dimsFor(course)
   slots=ensureSlots(course)
   const key=p.cpu+':'+course
   if(!assemblies.has(key)){
    parts={};buttons=[];lights=[];points={};sliders={};build(p.cpu,course)
    assemblies.set(key,{parts,buttons,lights,points,rotor,sliders})
   }else{
    ;({parts,buttons,lights,points,rotor,sliders}=assemblies.get(key))
    world.add(...Object.values(parts))
   }
  }
  for(const id of activeCfg.ids){
   parts[id].visible=p.installed.includes(id)
   slots[id].visible=!parts[id].visible
  }
  const key=JSON.stringify(p.wires)
  if(change||last!==key){wiring(p);last=key}
  if(!focus){
   focus=new T.Box3Helper(new T.Box3(),0x049db3);world.add(focus)
  }
  focus.visible=!!parts[selected]?.visible
  if(focus.visible){
   const [x,y]=activeLayout[selected],[w,h,d]=activeDims[selected]
   focus.box.setFromCenterAndSize(new T.Vector3(x,-y,d/2+10),new T.Vector3(w+6,h+6,d+10))
  }
  lights.forEach(({lamp,key:lk,on})=>{
   const lit=lk==='run'?running:!!bits[Number(lk)]
   lamp.material=lit?on:mat(0x1b3030)
  })
  if(sliders.KM1)sliders.KM1.position.y=(course===1?km1:spin)?-3:8
  if(sliders.KM2)sliders.KM2.position.y=km2?-3:8
  buttons.forEach(({b,kind})=>b.position.z=(kind==='start'?start:kind==='rev'?rev:stop)?-7:0)
  if(change)position();else draw()
  if(effDir&&!raf)animate()
 }
 let then=0
 function animate(t=0){
  raf=0;if(!state?.effDir)return
  if(t-then>=32){rotor.rotation.z-=Math.min(90,t-then)*.005*state.effDir;then=t;draw()}
  raf=requestAnimationFrame(animate)
 }
 const ray=new T.Raycaster()
 el.onpointerdown=e=>{down=[e.clientX,e.clientY,angle,elev,dx,dy,e.shiftKey||e.button!==0];el.setPointerCapture(e.pointerId)}
 el.onpointermove=e=>{
  if(!down)return
  const [x,y,a,b,u,v,pan]=down
  if(pan){dx=u+e.clientX-x;dy=v+e.clientY-y}
  else{angle=T.MathUtils.clamp(a-(e.clientX-x)*.005,-1.1,1.1);elev=T.MathUtils.clamp(b+(e.clientY-y)*.005,-.85,.85)}
  position()
 }
 el.onpointerup=e=>{
  const d=down;down=null
  if(!d||Math.hypot(e.clientX-d[0],e.clientY-d[1])>4)return
  const r=el.getBoundingClientRect()
  ray.setFromCamera({x:(e.clientX-r.left)*2/r.width-1,y:1-(e.clientY-r.top)*2/r.height},camera)
  const hit=ray.intersectObjects([...activeCfg.ids.map(id=>parts[id].visible?parts[id]:slots[id]),wireGroup],true)[0]
  if(!hit)return
  let obj=hit.object
  if(obj.userData.wire!=null)return handlers.wire(obj.userData.wire)
  while(obj&&!obj.userData.id)obj=obj.parent
  if(obj)handlers.pick(obj.userData.id)
 }
 el.oncontextmenu=e=>e.preventDefault()
 el.onpointercancel=()=>down=null
 function view(action){
  if(typeof action==='number')zoom=T.MathUtils.clamp(zoom*action,.6,4)
  else{angle=action==='front'?0:-.11;elev=action==='front'?0:.12;dx=dy=0;zoom=1}
  position()
 }
 el.onwheel=e=>{e.preventDefault();view(e.deltaY>0?.89:1.12)}
 const observer=new ResizeObserver(()=>{
  if(!host.clientWidth||!host.clientHeight)return
  renderer.setSize(host.clientWidth,host.clientHeight);position()
 })
 observer.observe(host)
 return {refresh,view,dispose(){observer.disconnect();cancelAnimationFrame(raf);resources.forEach(r=>r.dispose());renderer.dispose();el.remove()}}
}
