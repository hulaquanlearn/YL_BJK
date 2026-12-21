import {gunzipSync} from 'three/examples/jsm/libs/fflate.module.js'
import {corridorMap} from './corridor.mjs'
import {workshop} from './overview.mjs'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {bridge} from './bridge.mjs'
import {feeding} from './sequence.mjs'
import {transferMash} from './mash.mjs'
import {workcell,feedStation} from './cell.mjs'
import {steps,route} from './flow.mjs'

const $=s=>document.querySelector(s), stage=$('#stage'), V=(...a)=>new T.Vector3(...a)
const read=name=>{
 const bin=atob(models[name]),bytes=new Uint8Array(bin.length)
 for(let j=0;j<bin.length;j++)bytes[j]=bin.charCodeAt(j)
 return bytes[0]===0x1f&&bytes[1]===0x8b?gunzipSync(bytes).buffer:bytes.buffer
}
async function init(){
 if(window.parent!==window)document.documentElement.classList.add('embedded')
 const workshops={one:'一',two:'二',three:'三',four:'四',five:'五',six:'六'}
 const number=workshops[location.hash.slice(1)]||'一'
 const first=number==='一'
 $('header span').textContent=number+'车间 · '+(first?'5 条产线 / 15 栋':'共用工艺示意 · 栋数待核')
 $('#line').hidden=$('#factory').hidden=$('#gallery').hidden=!first
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-30,30,15,-15,.1,240)
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true})
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.5))
 renderer.shadowMap.autoUpdate=false
 renderer.shadowMap.needsUpdate=true
 renderer.shadowMap.enabled=true
 renderer.shadowMap.type=T.PCFShadowMap
 const pmrem=new T.PMREMGenerator(renderer),room=new RoomEnvironment()
 scene.environment=pmrem.fromScene(room,.04).texture
 scene.environmentIntensity=.49;room.dispose();pmrem.dispose()
 const canvas=renderer.domElement
 stage.append(canvas)
 const controls=new OrbitControls(camera,canvas)
 controls.maxPolarAngle=Math.PI*.479
 controls.minZoom=.15;controls.maxZoom=15
 const key=new T.DirectionalLight(0xfff9e9,1.53)
 key.position.set(-18,44,24);key.castShadow=true
 Object.assign(key.shadow.camera,{left:-48,right:48,top:48,bottom:-48,near:.1,far:120})
 key.shadow.mapSize.set(1536,1536);key.shadow.normalBias=.023;key.shadow.bias=-.0002
 scene.add(key,new T.HemisphereLight(0xe4f4ff,0xa4b0bb,.56))
 const gantry=bridge(),abb=await workcell(read)
 const line=(await new GLTFLoader().parseAsync(read('line'),'')).scene
 const detail=new T.Group(),hall=workshop(),cranes=[gantry,bridge(),bridge()]
 const robots=[abb.root]
 for(let i=1;i<3;i++){
   // Keep the same CAD geometry, with a separate hierarchy for each repeated station.
   const copy=abb.root.clone()
   copy.remove(copy.getObjectByName('Feeder'))
   copy.add(feedStation())
   copy.position.x=i*8.55
   robots.push(copy)
 }
 for(let i=0;i<3;i++){cranes[i].root.position.x=(i-1)*16;detail.add(cranes[i].root,robots[i])}
 scene.add(detail,hall);detail.add(line);hall.visible=false
 let production=0,bay=0,dual=false
 const offsetX=()=>16*(bay-1)
 const vehicle=()=>dual?'Double':'Single'
 const stepAt=i=>{
   const a=steps[i].slice()
   if([0,1,17].includes(i))a[3]=offsetX()
   if(i===2||i===16){a[3]=node(vehicle()).position.x;a[4]=dual?9.04:11.65;a[6]=vehicle()}
   return a
 }
 const node=name=>scene.getObjectByName(name)
 detail.traverse(m=>{if(m.isMesh){m.receiveShadow=true;m.castShadow=true}})
 const ground=new T.Mesh(new T.PlaneGeometry(120,100),new T.ShadowMaterial({opacity:.15}))
 ground.rotation.x=-Math.PI/2;ground.position.y=-.91;ground.receiveShadow=true;scene.add(ground)
 const names=new Map()
 for(const [i,step] of steps.entries())for(const name of step.slice(6)){
  if(!node(name))throw Error('缺少模型部件 '+name)
  if(!names.has(name))names.set(name,i)
 }
 for(const [id,lift] of [[3,'LiftMix'],[6,'LiftSteam'],[13,'LiftOut']])names.set(lift+'Car',id)
 for(let k=0;k<12;k++)names.set('Fan'+k,15)
 const streams=robots.slice(0,2).map((robot,j)=>transferMash(detail,robot,node('Intake'+j)))
 const panels=[]
 for(const root of [node('Feeder'),node('Intake0')])root.traverse(o=>{
   if(!o.isMesh||!(/walls|shrinking-hopper|chain-deck-.*-wall/.test(o.name)||root.name==='Intake0'&&o.material.metalness>.4))return
   const normal=o.material,glass=normal.clone()
   glass.transparent=true;glass.opacity=.27;glass.depthWrite=false
   panels.push([o,normal,glass])
 })
 const routes=new T.Group();detail.add(routes)
 const curves=[[[-23,12],[-23,-14.4],[-6,-14.4]],[[-6,-14.4],[22.8,-14.4],[22.8,-1.5]],[[22.8,-1.5],[22.8,.67],[5,.67]],[[4.2,7.68],[18,7.68]],[[-8.65,-21.25],[23.9,-21.25]]]
 for(const [i,pts] of curves.entries()){
  const color=i===4?0xe17d08:0x008e83
  const path=new T.CurvePath()
  for(let j=1;j<pts.length;j++)path.add(new T.LineCurve3(...[pts[j-1],pts[j]].map(([x,z])=>V(x,i===4?4.73:.085,z))))
  const mat=new T.MeshBasicMaterial({color})
  routes.add(new T.Mesh(new T.TubeGeometry(path,80,.054,6,false),mat))
  const arrow=new T.ConeGeometry(.24,.58,3)
  for(let d=1;d<path.getLength();d+=2.75){
   const f=d/path.getLength(),cone=new T.Mesh(arrow,mat)
   cone.position.copy(path.getPoint(f));cone.quaternion.setFromUnitVectors(V(0,1,0),path.getTangent(f));routes.add(cone)
  }
 }
 const dot=new T.Mesh(new T.SphereGeometry(.24,16,12),new T.MeshBasicMaterial({color:0xffbb2c}))
 const ring=new T.Mesh(new T.RingGeometry(.42,.53,48),new T.MeshBasicMaterial({color:0x00a48a,side:T.DoubleSide}))
 scene.add(dot,ring)
 const baseLabels=[[4,'二维拌合'],[7,'上甑转运'],[9,'机器人上甑'],[13,'糟源分流'],[15,'摊晾机'],[18,'丢糟刮板机'],[1,'定量出糟机'],[20,'单工位 RGV'],[21,'双工位 RGV']]
 let showTags=true,mode='all',ids=route(false),idx=0,t=0,playing=false,dirty=true,goal=null,last=0
 const pad=n=>String(n).padStart(2,'0')
 const tags=[]
 function tag(id,text,cls,action,pos,wide=false){
   const el=document.createElement('button')
   el.className='tag '+cls;el.textContent=text;el.onclick=action
   stage.append(el);tags.push({id,el,pos,wide})
 }
 function select(l,b){
  production=l;bay=b
  $('#line').value=l
  $('#bay').replaceChildren(...[0,1,2].map(j=>new Option('第 '+(l*3+j+1)+' 栋',j)))
  $('#bay').value=b
  choose(0)
  view('all',true)
 }
 function setVehicle(d){
  dual=d
  $('#double').classList.toggle('on',d);$('#single').classList.toggle('on',!d)
  choose(ids[idx]>=15&&ids[idx]<=17?16:2)
  view('follow')
 }
 $('#single').classList.add('on')
 $('#single').onclick=()=>setVehicle(false);$('#double').onclick=()=>setVehicle(true)
 $('#factory').onclick=()=>view('factory',true)
 $('#corridors').innerHTML=corridorMap()
 $('#gallery').onclick=()=>{
   if(mode==='gallery'){view('all',true);return}
   choose(19);playing=false;drawText();view('gallery',true)
 }
 $('#feed').onclick=()=>{
   choose(7);view('follow',true);playing=true;drawText()
 }
 $('#link').onclick=()=>{choose(19);view('link',true)}
 $('#section').onclick=()=>{choose(7);view('section',true)}
 $('#transfer').onclick=()=>{choose(0);view('transfer',true)}
 $('#line').onchange=e=>select(Number(e.target.value),0)
 $('#bay').onchange=e=>select(production,Number(e.target.value))
 for(let l=0;l<5;l++){
  $('#line').add(new Option('A'+(l+1)+' 产线',l))
  const dx=(l-2)*49
  tag(30,'A'+(l+1)+' 设备区','area',()=>select(l,0),()=>[dx,-9,7],true)
  for(let b=0;b<3;b++)tag(31,(l*3+b+1)+' 栋','bay',()=>select(l,b),()=>[dx+16*(b-1),36.4,-7],true)
 }
 for(let b=0;b<3;b++){
   tag(40+b,'','bay',()=>select(production,b),()=>mode==='transfer'?[16*(b-1),34.8,.6]:[16*(b-1),36.3,-5])
   tag(50+b,'定量出糟机','',()=>{select(production,b);choose(1);view('follow')},()=>[16*(b-1),6.08,3.2])
 }
 tag(27,'酿酒辅房 · 二、三层','area',()=>$('#link').click(),()=>[9,-22.5,10.3])
 for(const [id,name] of [...baseLabels,[-1,'']]){
  tag(id,name,id===20?'blue':id===21?'green':'',()=>{
    if(id>=20){setVehicle(id===21);return}
    if(id>=0)choose(id)
    view('follow')
  },()=>{
    if(id>=20){const p=node(id===20?'Single':'Double').position;return [p.x,p.z,2.1]}
    return stepAt(id<0?ids[idx]:id).slice(3,6)
  })
 }
 for(const [id,label,x,z,h,step] of [
   [61,'三层 · 丢糟刮板机',-8.65,-7,8.96,18],[62,'三层 · 上甑 RGV',15,-5.95,10.56,7],
   [63,'上甑喂料机',0,-6,8.6,8],[64,'二层 · 机器人和锅甑',8.55,-5,5.62,9],
   [65,'一层 · 接糟 RGV',10,-1.45,1.9,12]
 ])tag(id,label,'',()=>choose(step),()=>[x,z,h])
 function locate(){
  const w=stage.clientWidth,h=stage.clientHeight,boxes=[],i=ids[idx]
  for(const {el,id,pos,wide} of [...tags].reverse()){
   el.hidden=true
   if(mode==='gallery'||mode==='link'||(mode==='follow'&&(i===7||i===8)))continue
   if(mode==='section'){if(id<60)continue}
   else if(mode==='transfer'){
    if(![20,21,40,41,42,50,51,52].includes(id))continue
   }else if(id>=50)continue
   if(!showTags||wide!==(mode==='factory')||!wide&&mode==='follow'&&id!==-1||!wide&&w<560&&id!==-1&&id<40)continue
   if(id===i||mode!=='transfer'&&(i===2||i===16)&&id===(dual?21:20))continue
   if(id===-1)el.textContent=$('#title').textContent
   if(id>=40&&id<43)el.textContent=(production*3+id-39)+' 栋'+(w>500?' · 行车':'')
   const [x,z,y]=id===62?[node('Upper2').position.x,-5.95,10.56]:pos(),v=V(x,y,z).project(camera)
   const lower=(id===20||id===21)&&mode==='transfer'
   el.classList.toggle('lower',lower)
   const l=w*(1+v.x)/2,b=h*(1-v.y)/2+(lower?103:0)-(id>=40&&id<43||id===31?0:20)
   el.hidden=false
   const half=el.offsetWidth/2
   if(l<half+2||l>w-half-2||b<29||b>h-3||(!wide&&id<40&&boxes.some(([a,y,r])=>Math.abs(l-a)<r+half+4&&Math.abs(b-y)<36))){el.hidden=true;continue}
   boxes.push([l,b,half]);el.style.left=l+'px';el.style.top=b+'px'
   el.classList.toggle('active',id<0||id===40+bay)
  }
 }

 function view(v,immediate=false){
  mode=v
  const wide=v==='factory'
  $('#corridors').hidden=v!=='gallery'
  const cut=v==='section'||v==='follow'&&[7,8,9,10,11,12,18,19].includes(ids[idx])
  renderer.shadowMap.needsUpdate=true
  detail.visible=!wide;hall.visible=wide;ring.visible=dot.visible=!wide&&v!=='section';stage.classList.toggle('wide',wide)
  if(wide){playing=false;drawText()}
  for(const x of ['all','follow','top','factory','transfer','section','gallery','link'])$('#'+x).classList.toggle('on',x===v)
  const i=ids[idx],focus=v==='follow',top=v==='top'
  const close=focus&&i===8
  for(const [o,normal,glass] of panels)o.material=close?glass:normal
  for(const o of line.children){
    o.visible=v==='link'?/^(Auxiliary|RawGallery|RawRGV|WasteBelt|WasteChute|Scraper)$/.test(o.name)
      :close?/^(Intake0|Platform)$/.test(o.name)
      :!cut||!/^(Buffer|Scale|Single|Double|Cooler|CoolingFeeder|Fan)/.test(o.name)
  }
  for(const o of cranes)o.root.visible=!cut&&v!=='link'
  robots.forEach((o,j)=>o.visible=v!=='link'&&(!close||j===0))
  streams[1].group.visible=!close
  routes.visible=v!=='link'&&!close
  if(focus)animate()
  const [,,,x,z,y]=stepAt(i)
  const target=focus?V(x,y*.5,z):V(0,1.5,5.9)
  const q=focus?([0,17].includes(i)?2.7:[2,16].includes(i)?4.8:5.1):1
  const offset=(wide?V(0,78,45):top?V(0,70,.01):focus&&i>=8&&i<=11?V(24,32,52):focus?V(23,32,49):V(17,52,48)).normalize().multiplyScalar(86)
  const aspect=stage.clientWidth/stage.clientHeight
  const zoom=wide?Math.min(57/63,Math.max(57*aspect,72)/257):focus?Math.max(2.3,Math.min(q*aspect*.78,q)):1
  goal={target,offset,zoom}
  if(v==='all'){goal.target.y=2.05;goal.zoom=.9}
  if(top)goal.zoom=57/69
  if(v==='transfer'){
   goal.target=V(0,1.6,17.6)
   goal.offset=V(0,60,62)
   goal.zoom=Math.min(57/27,Math.max(57*aspect,72)/51)
  }
  if(v==='section'){
   goal.target=V(4.5,5.4,-4.9);goal.offset=V(3,9,85)
   goal.zoom=Math.min(57/15,Math.max(57*aspect,72)/38)
  }
  if(focus&&i>=9&&i<=11){
   goal.target=V(0,6.48,-5.8);goal.offset=V(24,17,78)
   goal.zoom=Math.min(57/11.7,Math.max(57*aspect,72)/13)
  }
  if(focus&&i===7){
   goal.target=V(0,8.45,-6.1);goal.offset=V(58,14,63)
   goal.zoom=Math.min(57/7.9,Math.max(57*aspect,72)/12)
  }
  if(close){
   goal.target=V(0,6.56,-6.55);goal.offset=V(76,11,23)
   goal.zoom=Math.min(57/5.65,Math.max(57*aspect,72)/7.6)
  }
  if(v==='link'){
   goal.target=V(0,6.2,-21.25);goal.offset=V(7,16,84)
   goal.zoom=Math.min(57/15,Math.max(57*aspect,72)/51)
  }
  if(focus&&i===18){
   goal.target=V(-8.65,7.65,-11.3);goal.offset=V(76,39,13)
   goal.zoom=Math.min(57/16,Math.max(57*aspect,72)/26)
  }
  if(focus&&i===19){
   goal.target=V(0,5.2,-21.25);goal.offset=V(-5,12,-84)
   goal.zoom=Math.min(57/20,Math.max(57*aspect,72)/51)
  }
  immediate=immediate||wide||camera.zoom<.9
  if(immediate)adjust(1)
  dirty=true
 }
 function adjust(k){
  const end=goal.target.clone().add(goal.offset)
  controls.target.lerp(goal.target,k);camera.position.lerp(end,k)
  camera.zoom=T.MathUtils.lerp(camera.zoom,goal.zoom,k)
  camera.updateProjectionMatrix();controls.update()
  if(camera.position.distanceTo(end)<.02&&Math.abs(goal.zoom-camera.zoom)<.002)goal=null
 }
 controls.addEventListener('start',()=>{goal=null})
 controls.addEventListener('change',()=>{dirty=true})
 function resize(){
  const w=stage.clientWidth,h=stage.clientHeight
  if(!w||!h)return
  const s=Math.max(57,72*h/w)
  Object.assign(camera,{left:-s*w/h/2,right:s*w/h/2,top:s/2,bottom:-s/2})
  camera.updateProjectionMatrix();renderer.setSize(w,h);dirty=true
 }
 new ResizeObserver(resize).observe(stage);resize()
 function renderMenu(){
  const nav=$('nav');nav.replaceChildren()
  for(const [j,id] of ids.entries()){
   const btn=document.createElement('button')
   btn.innerHTML='<b>'+pad(j+1)+'</b>'+steps[id][0]
   btn.onclick=()=>choose(id)
   nav.append(btn)
  }
  $('#return').classList.toggle('on',!ids.includes(18));$('#discard').classList.toggle('on',ids.includes(18))
 }
 function choose(i,auto=false){
  if(!ids.includes(i)){ids=route(i>=18);renderMenu()}
  idx=ids.indexOf(i);t=0;dirty=true
  if(!auto)playing=false
  if((mode==='link'&&i!==19)||mode==='gallery'||mode==='section'&&![7,8,9,10,11,12,13,18,19].includes(i))view('all',true)
  if(mode==='transfer'&&![0,1,2,16,17].includes(i))view('all',true)
  renderer.shadowMap.needsUpdate=true
  drawText()
  if(mode==='factory')view('all',true);else if(mode==='follow')view(mode)
 }
 function drawText(){
  const i=ids[idx],[name,desc,motor]=steps[i]
  $('#count').textContent=pad(idx+1)+' / '+ids.length
  $('#num').textContent=pad(idx+1)
  $('#title').textContent=[0,1,17].includes(i)?(production*3+bay+1)+' 栋 · '+name:[2,16].includes(i)?(dual?'双工位':'单工位')+name:name;$('#desc').textContent=desc;$('#drive').textContent=motor
  $('#prev').disabled=!idx;$('#next').disabled=idx===ids.length-1
  $('#play').textContent=playing?'Ⅱ 暂停':t===1?'↻ 重播':'▶ 播放'
  const menu=$('nav')
  for(const [n,b] of Array.from(menu.children).entries())b.className=n===idx?'on':n<idx?'past':''
  const b=menu.children[idx]
  b.scrollIntoView({block:'nearest',inline:'nearest'})
 }
 function switchRoute(discard){
  if(ids.includes(18)===discard)return
  const was=playing,old=ids[idx],progress=t
  ids=route(discard);renderMenu()
  choose(old>13?13:old,was)
  if(old<=13)t=progress
  playing=was
 }
 $('#return').onclick=()=>switchRoute(false);$('#discard').onclick=()=>switchRoute(true)
 $('#prev').onclick=()=>choose(ids[idx-1]);$('#next').onclick=()=>choose(ids[idx+1])
 $('#play').onclick=()=>{if(['gallery','factory'].includes(mode))view('all',true);if(t===1)choose(0);playing=!playing;renderer.shadowMap.needsUpdate=true;drawText();dirty=true}
 for(const id of ['all','top','follow'])$('#'+id).onclick=()=>view(id)
 $('#labels').onclick=()=>{showTags=!showTags;$('#labels').textContent=showTags?'隐藏标签':'显示标签';dirty=true}
 document.addEventListener('keydown',e=>{
  if(e.target.tagName==='SELECT')return
  if(e.code==='Space'&&e.target.tagName!=='BUTTON'){e.preventDefault();$('#play').click()}
  if(e.key==='ArrowRight')$('#next').click()
  if(e.key==='ArrowLeft')$('#prev').click()
  if(e.key==='Escape'){if(window.parent!==window)window.parent.postMessage('close-brewing-line',location.origin);else view('all')}
 })
 const ray=new T.Raycaster()
 let start
 canvas.onpointerdown=e=>{start=[e.clientX,e.clientY]}
 canvas.onpointerup=e=>{
  if(!start||e.button!==0||Math.hypot(e.clientX-start[0],e.clientY-start[1])>4)return
  const rect=canvas.getBoundingClientRect()
  ray.setFromCamera({x:(e.clientX-rect.left)*2/rect.width-1,y:1-(e.clientY-rect.top)*2/rect.height},camera)
  if(mode==='factory'){
    const p=ray.ray.intersectPlane(new T.Plane(V(0,1,0),0),V())
    if(p&&Math.abs(p.x)<=122.5&&p.z>=-17&&p.z<=38){
      const l=Math.round(p.x/49)+2;select(l,Math.min(2,Math.max(0,Math.round((p.x-(l-2)*49)/16)+1)))
    }
    return
  }
  for(const hit of ray.intersectObjects([line,...cranes.map(c=>c.root).filter(o=>o.visible),...robots],true)){
   if(mode==='link')return
   let owner=hit.object
   while(owner&&owner.visible)owner=owner.parent
   if(owner)continue
   const b=cranes.findIndex(c=>c.root.getObjectById(hit.object.id))
   if(b>=0){select(production,b);choose(0);view('follow');return}
   const r=robots.findIndex(o=>o.getObjectById(hit.object.id))
   if(r>0){choose(9);view('follow',true);controls.target.x+=r*8.55;camera.position.x+=r*8.55;controls.update();return}
   for(let n=hit.object;n;n=n.parent){
    if(['Auxiliary','RawGallery','RawRGV','WasteBelt'].includes(n.name)){ $('#link').click();return }
    if(!names.has(n.name))continue
    let i=names.get(n.name)
    if(['Single','Double'].includes(n.name)){setVehicle(n.name==='Double');return}
    if(i===1)select(production,Number(n.name.at(-1)))
    choose(i);view('follow');return
   }
  }
 }
 function animate(){
  const i=ids[idx],u=T.MathUtils.smoothstep(t,.03,.94),wave=Math.sin(t*Math.PI)**2
  const state=feeding(i,t)
  cranes.forEach((c,b)=>c.move(b===bay?i:1,t));abb.move(i,t,state,robots[1])
  $('#linkLabels').hidden=mode!=='link'
  const status=$('#feedPhase')
  status.hidden=!(i===7||i===8)
  if(!status.hidden){
    const label=state.label+(i===8&&mode==='follow'?'　·　剖视':'')
    if(status.textContent!==label)status.textContent=label
  }
  $('#feed').classList.toggle('on',mode==='follow'&&i>=7&&i<=9)
  for(const [k,name,lo,hi] of [[5,'MixRGV',-9.8,-9.14],[12,'Catch',18.65,-3.42]]){
   node(name).position.x=T.MathUtils.lerp(lo,hi,i===k?u:i>k?1:.32)
  }
  ring.visible=dot.visible=!['section','factory','gallery','link'].includes(mode)&&!(mode==='follow'&&(i===7||i===8))
  for(const [id,start,sign] of [[1,-3.4,1],[2,15,-1]]){
    const name='Upper'+id,body=node(name),skip=node(name+'Skip'),load=node(name+'Load')
    const x=T.MathUtils.lerp(start,node('Intake'+(id-1)).position.x,state.travel)
    body.position.x=skip.position.x=load.position.x=x
    skip.rotation.x=load.rotation.x=sign*state.angle
    load.visible=body.visible&&state.unload<1
    load.scale.x=load.scale.z=1-state.unload
    load.position.z=skip.position.z
    streams[id-1].update(state)
  }
  for(const [j,name] of ['Single','Double'].entries()){
    let x=j?10:-11.185
    if(name===vehicle()){
     const end=j?-20:-21.25
     const stop=offsetX()+(j?1.185:0)
     if(i===1)x=T.MathUtils.lerp(x,stop,u)
     if(i===2)x=T.MathUtils.lerp(stop,end,u)
     if(i>2&&i<15)x=end
     if(i===15)x=T.MathUtils.lerp(end,j?-3.015:-4.2,u)
     if(i===16)x=T.MathUtils.lerp(j?-3.015:-4.2,stop,u)
     if(i===17)x=stop
    }
    node(name).position.x=x
  }
  for(const [k,name] of [[3,'LiftMix'],[6,'LiftSteam'],[13,'LiftOut']])node(name+'Car').position.y=i===k?u*(k===3?2.49:7.29):0
  node('Drum').rotation.x=i===4?t*2*Math.PI:0
  for(let j=0;j<12;j++)node('Fan'+j).rotation.y=i===15?t*18*Math.PI:0
  node('RawRGV').position.x=mode==='link'?6:15-30*(idx+t)/ids.length
  const point=k=>{
    const s=stepAt(k),p=V(s[3],s[5]+.35,s[4])
    if([2,5,7,12,16].includes(k))p.x=node(s[6]).position.x
    if(k===18){
      p.z=i===18?T.MathUtils.lerp(-1.45,-21.25,T.MathUtils.smoothstep(t,.02,.67)):-1.45
      p.y=i===18?T.MathUtils.lerp(8.92,4.93,T.MathUtils.smoothstep(t,.68,.97)):8.92
    }
    if(k===19)p.x=i===19?T.MathUtils.lerp(-8.65,23.75,u):-8.65
    if(k===0||k===17){
      const u=k===0?t:1-t
      p.x=offsetX()+.72*(-2+10.5*T.MathUtils.smoothstep(u,.5,.82))
      p.z=31.76-12.96*T.MathUtils.smoothstep(u,.6,.99)
    }
    return p
  }
  const next=ids[idx+1]??i
  if(mode==='follow'&&[2,12,16].includes(i)&&playing&&!goal){const dx=point(i).x-controls.target.x;controls.target.x+=dx;camera.position.x+=dx;controls.update()}
  const phase=i===18?0:T.MathUtils.smoothstep(t,.70,1)
  dot.position.copy(point(i)).lerp(point(next),phase)
  dot.position.y+=Math.sin(Math.PI*phase)*1.35
  ring.position.copy(dot.position);ring.quaternion.copy(camera.quaternion);ring.scale.setScalar(1+wave*.34)
  $('#progress div').style.width=((idx+t)*100/ids.length)+'%'
 }
 const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches
 function frame(now){
  const dt=last?Math.min(1,(now-last)/1000):0;last=now
  if(playing&&!document.hidden){
    t+=dt*Number($('#speed').value)/(ids[idx]===7?7.2:ids[idx]===8?6.4:[0,17].includes(ids[idx])?5:3.4)
    if(t>=1){
      if(idx===ids.length-1){t=1;playing=false;drawText();if(ids[idx]===19)view(first?'gallery':'link',true)}
      else choose(ids[idx+1],true)
    }
    dirty=true
  }
  if(goal){adjust(reduced?1:1-Math.exp(-dt*8));dirty=true}
  if(dirty){animate();if(playing&&now-(frame.shadow||0)>480){renderer.shadowMap.needsUpdate=true;frame.shadow=now}renderer.render(scene,camera);locate();dirty=false}
  requestAnimationFrame(frame)
 }
 renderMenu();select(0,0);choose(0);view('all',true);frame(performance.now());$('#status').remove()
}
init().catch(e=>{$('#status').textContent='三维场景加载失败，请用支持 WebGL 2 的浏览器打开。'+e.message;console.error(e)})
