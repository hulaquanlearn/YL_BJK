<template>
  <section class="flexpendant-model" aria-label="ABB原始FlexPendant三维示教器">
    <div class="flexpendant-view-tools">
      <button type="button" :disabled="loading || Boolean(failure)" @click="resetView">恢复正面视图</button>
      <button type="button" :disabled="loading || Boolean(failure)" :aria-pressed="joystickOpen" @click="cancelJog();joystickOpen=!joystickOpen">辅助操作</button>
      <button type="button" :aria-pressed="annotationsOpen" :disabled="loading || Boolean(failure)" @click="toggleAnnotations">按键标注</button>
      <button v-if="step?.emergency" type="button" @click="activate('reset-emergency')">复位急停</button>
      <span class="pendant-view-hint">拖动旋转 · 滚轮或双指缩放</span>
    </div>
    <div class="pendant-cad">
      <div ref="host" class="flexpendant-canvas" tabindex="0" role="application" aria-label="示教器屏幕和实体按键" @contextmenu.prevent @pointerdown="pointerDown" @pointermove="pointerMove" @pointerup="pick" @pointercancel="releaseJoystick" @lostpointercapture="releaseJoystick" @keydown="keyboard" @keyup="releaseDirection" @blur="cancelJog"/>
      <button v-for="area in projectedScreen" :key="area.id" type="button" class="pendant-hotspot pendant-lcd-hotspot" :aria-label="area.label" :aria-current="area.selected?'page':undefined" :style="area.style" @click="activate('screen:'+area.id)"/>
      <button v-for="key in projectedKeys" :key="key.id" type="button" class="pendant-hotspot" :aria-label="key.label" :title="key.label" :style="key.style" @pointerenter="$emit('inspect',key.id)" @focus="$emit('inspect',key.id)" @click="activate(key.id)"/>
      <div v-if="joystickPanel && joystickOpen" class="pendant-joystick" aria-label="三维摇杆方向键">
        <button type="button" class="joystick-enable" :style="joystickPanel.enable" :aria-pressed="step?.enableState===1" :disabled="step?.emergency" @click="activate('enable')">使能<span v-if="annotationsOpen" class="pendant-note-marker virtual" :class="{selected:activeNote==='enable'}" aria-hidden="true">15</span></button>
        <div class="joystick-direction-pad" :style="joystickPanel.pad">
          <button v-for="direction in joystickPanel.directions" :key="direction.id" type="button" :style="direction.position" :aria-label="'摇杆方向：'+direction.label" :title="direction.label" @pointerdown="pressDirection(direction,$event)" @pointerup="releaseDirection" @pointercancel="releaseDirection" @lostpointercapture="releaseDirection" @keydown.space.prevent="pressDirection(direction,$event)" @keydown.enter.prevent="pressDirection(direction,$event)" @keyup.space.prevent="releaseDirection" @keyup.enter.prevent="releaseDirection" @blur="releaseDirection">{{direction.arrow}}</button>
        </div>
        <button type="button" class="joystick-hold" :style="joystickPanel.hold" @pointerdown="pressRun" @pointerup="releaseRun" @pointercancel="releaseRun" @lostpointercapture="releaseRun" @keydown.space.prevent="pressRun" @keydown.enter.prevent="pressRun" @keyup.space.prevent="releaseRun" @keyup.enter.prevent="releaseRun" @blur="releaseRun">按住运行<span v-if="annotationsOpen" class="pendant-note-marker virtual" :class="{selected:activeNote==='hold'}" aria-hidden="true">16</span></button>
      </div>
      <template v-if="annotationsOpen">
        <span v-for="key in projectedKeys" :key="'note-'+key.id" class="pendant-note-marker" :class="{selected:activeNote===key.id}" :style="{left:key.x+'px',top:key.y+'px'}" aria-hidden="true">{{key.index}}</span>
        <span v-if="stickMarker" class="pendant-note-marker" :class="{selected:activeNote==='joystick'}" :style="stickMarker" aria-hidden="true">14</span>
      </template>
      <div v-if="loading || failure" class="flexpendant-status" :role="failure?'alert':'status'">{{failure || loadingProgress}}</div>
    </div>
    <section v-if="annotationsOpen" class="pendant-annotations" aria-label="实体按键功能说明">
      <nav aria-label="按键列表">
        <button v-for="note in hardwareNotes" :key="note.id" type="button" :aria-pressed="activeNote===note.id" @click="showNote(note.id)"><span aria-hidden="true">{{note.index}}</span>{{note.label}}</button>
      </nav>
      <p v-if="currentNote" role="status"><strong>{{currentNote.label}}</strong>{{currentNote.text}}</p>
    </section>
  </section>
</template>
<script setup>
import {computed,ref,watch,onMounted,onBeforeUnmount} from 'vue'
import * as THREE from 'three'
import {loadAbbModel,modelLoadingText} from '../../utils/abb-model-loader.mjs'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {pendantKeys,pendantKeyAt,pendantSurfacePoint} from '../../utils/abb-pendant-controls.mjs'
import {pendantHardware} from '../../utils/abb-guide.mjs'
import {drawPendantScreen} from '../../utils/abb-pendant-screen.mjs'
import {finishPendant} from '../../utils/abb-pendant-details.mjs'
import {createPendantEnableKey} from '../../utils/abb-pendant-enable.mjs'

const props=defineProps({title:String,step:Object,status:String})
const emit=defineEmits(['action','jog','control','inspect'])
const host=ref(),loading=ref(true),loadingProgress=ref('正在连接示教器…'),failure=ref('')
const projectedKeys=ref([]),projectedScreen=ref([]),joystickPanel=ref(null),stickMarker=ref(null),joystickOpen=ref(false)
const annotationsOpen=ref(false),activeNote=ref('emergency')
const hardNote=id=>pendantHardware.find(item=>item.id===id)
const hardwareNotes=[
 ...pendantKeys.filter(key=>key.id.startsWith('preset-')).sort((a,b)=>a.id.localeCompare(b.id)),
 ...pendantKeys.filter(key=>!key.id.startsWith('preset-')),
 {id:'emergency',label:'急停按钮',text:'按下模型上的红色实体键会停止离线程序和微动。复位急停后，重新使能才可继续运动。'},
 {id:'joystick',label:'摇杆',text:'左右、前后和扭转对应三路输入。斜向同时驱动两路。LCD 微动页显示当前轴组及离线方向。'},
 {id:'enable',label:'三段使能',text:hardNote('enable').text},
 {id:'hold',label:'保持运行',text:'使能后，按住此虚拟控制可运行所选例程，松开时停在当前程序位置。'}
].map((note,index)=>({...note,index:index+1}))
const currentNote=computed(()=>hardwareNotes.find(note=>note.id===activeNote.value))
const joystickDirections=[
 {id:'nw',arrow:'↖',label:'左上',vector:[-1,1,0]},{id:'n',arrow:'↑',label:'上',vector:[0,1,0]},{id:'ne',arrow:'↗',label:'右上',vector:[1,1,0]},
 {id:'w',arrow:'←',label:'左',vector:[-1,0,0]},{id:'e',arrow:'→',label:'右',vector:[1,0,0]},
 {id:'sw',arrow:'↙',label:'左下',vector:[-1,-1,0]},{id:'s',arrow:'↓',label:'下',vector:[0,-1,0]},{id:'se',arrow:'↘',label:'右下',vector:[1,-1,0]},
 {id:'z-down',arrow:'↺',label:'逆时针',vector:[0,0,-1]},{id:'z-up',arrow:'↻',label:'顺时针',vector:[0,0,1]}
]
let joystickGesture=null,lastJoystickTime=0,heldDirection=null,heldRun=false
let anchors=[],screenCorners=[],frontFrame=[],hitAreas=[],hitSignature='',needsRender=true,layoutDirty=true,backgroundScreen
let renderer,scene,camera,controls,root,observer,animation=0,disposed=false,start,screenTexture,screenCanvas,screenMesh,enableKey
const request=new AbortController(),raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2(),meshes=[]
// Metres in the CAD model. The arrow ring lies over the front of the joystick.
const stickCenter=new THREE.Vector3(.1093,0,.046),stickRadius=.022
const stickPoint=(x=0,y=0)=>stickCenter.clone().add(new THREE.Vector3(x,y,0))
const pointStyle=({x,y})=>({left:x+'px',top:y+'px'})

function toggleAnnotations(){annotationsOpen.value=!annotationsOpen.value;if(annotationsOpen.value){openJoystick();showNote(activeNote.value)}}
function showNote(id){activeNote.value=id}
function openJoystick(){releaseDirection();joystickOpen.value=true}
function joystickDirection(direction){emit('jog',{directions:direction.vector,remote:true})}
function capturePress(event){if(event.pointerId!==undefined)event.currentTarget.setPointerCapture(event.pointerId)}
function pressDirection(direction,event){
 if(event.repeat||(event.button!==undefined&&event.button!==0))return
 releaseDirection();capturePress(event);heldDirection={direction,start:performance.now(),last:performance.now()};joystickDirection(direction)
}
function releaseDirection(){if(!heldDirection)return;heldDirection=null;emit('control','jog-release')}
function pressRun(event){
 if(heldRun||event.repeat||(event.button!==undefined&&event.button!==0))return
 capturePress(event);releaseDirection();heldRun=true;emit('control','hold-start')
}
function releaseRun(){if(heldRun){heldRun=false;emit('control','hold-release')}}
function cancelJog(){releaseDirection();releaseJoystick();releaseRun()}
defineExpose({openJoystick,resetView})

function drawScreen(){
 if(!screenCanvas)return
 const content={title:props.title,step:props.step,status:props.status}
 if(!['menu','quickset'].includes(props.step?.page))backgroundScreen=content
 const nextAreas=drawPendantScreen(screenCanvas,{...content,background:backgroundScreen}),signature=JSON.stringify(nextAreas)
 if(signature!==hitSignature){hitAreas=nextAreas;hitSignature=signature;layoutDirty=true}
 enableKey?.setEnabled(props.step?.enableState===1)
 if(screenTexture)screenTexture.needsUpdate=true
 needsRender=true
}
function buildAnchors(){
 root.updateMatrixWorld(true)
 const panel=meshes.find(mesh=>mesh.userData.cadMaterial===6)
 anchors=pendantKeys.flatMap(key=>{
  const u=key.x/150,v=1-key.y/419,p=pendantSurfacePoint(panel,u,v)
  const edges=[[u-key.r/150,v],[u+key.r/150,v],[u,v-key.r/419],[u,v+key.r/419]].map(([x,y])=>pendantSurfacePoint(panel,x,y))
  return p?[{id:key.id,label:key.label,index:hardwareNotes.find(note=>note.id===key.id).index,p,radius:.006,edges:edges.every(Boolean)?edges:null}]:[]
 })
 anchors.push({id:'emergency',label:'急停按钮',index:13,p:new THREE.Vector3(.104,.088,.014),radius:.009})
 screenCorners=[[0,0],[1,0],[0,1],[1,1]].map(([u,v])=>pendantSurfacePoint(screenMesh,u,v))
 frontFrame=[
  new THREE.Vector3(-.158,-.094,.02),new THREE.Vector3(.152,.109,.05),
  ...screenCorners.filter(Boolean),...anchors.flatMap(({p,edges})=>edges||[p]),
  new THREE.Vector3(.136,.108,.022), stickPoint(.034),stickPoint(0,-.043)
 ]
}
function projectJoystick(toPixel,width,height){
 const center=toPixel(stickCenter)
 if(center.z>=1||center.x<0||center.x>width||center.y<0||center.y>height)return null
 const edge=toPixel(stickPoint(stickRadius))
 const radius=Math.hypot(edge.x-center.x,edge.y-center.y)
 return {
  center:pointStyle(center),
  pad:{'--arrow-hit':Math.max(16,Math.min(34,radius*.58))+'px'},
  enable:pointStyle(toPixel(stickPoint(0,.035))),hold:pointStyle(toPixel(stickPoint(0,-.037))),
  directions:joystickDirections.map(direction=>{
   const [x,y,twist]=direction.vector
   const scale=twist ? 0 : stickRadius/Math.hypot(x,y)
   return {...direction,position:pointStyle(toPixel(stickPoint(twist*.008+x*scale,y*scale)))}
  })
 }
}
function projectAnchors(){
 if(!camera||!root||!host.value)return
 camera.updateMatrixWorld()
 const {clientWidth:width,clientHeight:height}=host.value
 const front=camera.position.clone().sub(controls.target).normalize().z>.42
 if(!front){projectedKeys.value=[];projectedScreen.value=[];joystickPanel.value=null;stickMarker.value=null;return}
 const toPixel=point=>{
  const p=point.clone().project(camera)
  return {x:(p.x+1)*width/2,y:(1-p.y)*height/2,z:p.z}
 }
 const px=(x,y,w,h)=>({left:x+'px',top:y+'px',width:w+'px',height:h+'px'})
 joystickPanel.value=projectJoystick(toPixel,width,height)
 stickMarker.value=joystickPanel.value?.center
 projectedKeys.value=anchors.map(anchor=>{
  const p=toPixel(anchor.p),edge=toPixel(anchor.p.clone().add(new THREE.Vector3(anchor.radius,0,0)))
  let w=Math.max(14,Math.abs(edge.x-p.x)*2),h=w,angle=0
  if(anchor.edges){
   const [left,right,bottom,top]=anchor.edges.map(toPixel),dx=right.x-left.x,dy=right.y-left.y
   w=Math.hypot(dx,dy);h=Math.hypot(top.x-bottom.x,top.y-bottom.y);angle=Math.atan2(dy,dx)
  }
  return {id:anchor.id,label:anchor.label,index:anchor.index,x:p.x,y:p.y,z:p.z,style:{...px(p.x-w/2,p.y-h/2,w,h),transform:'rotate('+angle+'rad)'}}
 }).filter(key=>key.z<1&&key.x>=0&&key.x<=width&&key.y>=0&&key.y<=height)
 if(screenCorners.some(point=>!point)){projectedScreen.value=[];return}
 const screenPoint=(x,y)=>{
  const u=x/645,v=y/483
  const a=screenCorners[0].clone().lerp(screenCorners[1],u)
  const b=screenCorners[2].clone().lerp(screenCorners[3],u)
  return toPixel(a.lerp(b,v))
 }
 projectedScreen.value=hitAreas.flatMap(area=>{
  const points=[[area.left,area.top],[area.right,area.top],[area.right,area.bottom],[area.left,area.bottom]].map(([x,y])=>screenPoint(x,y))
  if(points.some(p=>p.z>=1||p.z<=-1))return []
  const left=Math.min(...points.map(p=>p.x)),top=Math.min(...points.map(p=>p.y))
  const right=Math.max(...points.map(p=>p.x)),bottom=Math.max(...points.map(p=>p.y))
  if(right<0||bottom<0||left>width||top>height||right-left<1||bottom-top<1)return []
  const polygon=points.map(p=>(p.x-left)+'px '+(p.y-top)+'px').join(',')
  return [{...area,style:{...px(left,top,right-left,bottom-top),clipPath:'polygon('+polygon+')'}}]
 })
}
function activate(id){
 releaseDirection()
 if(id.startsWith('screen:'))emit('action',id.slice(7))
 else emit('control',id)
}
function keyboard(event){
 const vector={ArrowUp:[0,1,0],ArrowDown:[0,-1,0],ArrowLeft:[-1,0,0],ArrowRight:[1,0,0],PageUp:[0,0,1],PageDown:[0,0,-1]}[event.key]
 if(!vector)return
 event.preventDefault();pressDirection({vector},event)
}
function releaseJogKey(event){if(/^(Arrow(Up|Down|Left|Right)|Page(Up|Down)|Enter| )$/.test(event.key))releaseDirection()}
watch(()=>[props.title,props.step,props.status],drawScreen)

function resetView(){
 if(!root||!camera)return
 cancelJog()
 controls.enableDamping=false;controls.update()
 const center=new THREE.Box3().setFromPoints(frontFrame).getCenter(new THREE.Vector3())
 const vertical=Math.tan(THREE.MathUtils.degToRad(camera.fov)/2)*.94,horizontal=vertical*camera.aspect
 // Keep the entire shell and cable gland visible at every aspect ratio.
 const distance=Math.max(...frontFrame.map(point=>point.z-center.z+Math.max(
  Math.abs(point.x-center.x)/horizontal,Math.abs(point.y-center.y)/vertical
 )))
 camera.up.set(0,1,0);camera.position.copy(center).add(new THREE.Vector3(0,0,distance));controls.target.copy(center);controls.update();controls.enableDamping=true
 needsRender=true;layoutDirty=true
}
function resize(){
 const width=host.value?.clientWidth,height=host.value?.clientHeight
 if(!renderer||!width||!height)return
 renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();resetView()
}
function hitAt(event){
 const rect=host.value.getBoundingClientRect()
 pointer.set((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1)
 raycaster.setFromCamera(pointer,camera)
 return raycaster.intersectObjects(meshes)[0]
}
function pointerDown(event){if(event.button!==0){start=null;return}
 if(!root)return
 start={x:event.clientX,y:event.clientY}
 const hit=hitAt(event)
 if(hit?.object.userData.cadMaterial===1&&root.worldToLocal(hit.point.clone()).z>0){
  joystickGesture={pointerId:event.pointerId,x:event.clientX,y:event.clientY,dx:0,dy:0};controls.enabled=false;host.value.setPointerCapture(event.pointerId)
 }
}
function pointerMove(event){
 if(joystickGesture&&event.pointerId===joystickGesture.pointerId){joystickGesture.dx=event.clientX-joystickGesture.x;joystickGesture.dy=event.clientY-joystickGesture.y}
}
function releaseJoystick(){
 const gesture=joystickGesture
 joystickGesture=null
 if(gesture&&host.value?.hasPointerCapture(gesture.pointerId))host.value.releasePointerCapture(gesture.pointerId)
 if(gesture?.moved)emit('control','jog-release')
 if(controls)controls.enabled=true
}
function updateJoystick(time){
 if(!joystickGesture||time-lastJoystickTime<120)return
 const {dx,dy}=joystickGesture
 if(Math.hypot(dx,dy)<4)return
 lastJoystickTime=time;joystickGesture.moved=true;emit('jog',{directions:[dx,-dy,0]})
}
function repeatDirection(time){
 if(!heldDirection)return
 if(time-heldDirection.start<(props.step?.incrementEnabled?1000:150)||time-heldDirection.last<100)return
 heldDirection.last=time;joystickDirection(heldDirection.direction)
}
function pick(event){
 if(event.button!==0)return
 if(joystickGesture){const moved=joystickGesture.moved||Math.hypot(joystickGesture.dx,joystickGesture.dy)>4;releaseJoystick();if(moved){start=null;return}}
 if(!root||!start||Math.hypot(event.clientX-start.x,event.clientY-start.y)>5)return
 start=null
 const hit=hitAt(event);if(!hit)return
 if(hit.object.userData.hardware==='enable'){activate('enable');return}
 if(hit.object===screenMesh&&hit.uv){
  const x=hit.uv.x*645,y=hit.uv.y*483,area=hitAreas.find(a=>x>=a.left&&x<=a.right&&y>=a.top&&y<=a.bottom)
  if(area)activate('screen:'+area.id)
  return
 }
 const material=hit.object.userData.cadMaterial
 if(material===5||material===0){activate('emergency');return}
 if(material===6&&hit.uv&&hit.face.normal.z>.8){const id=pendantKeyAt(hit.uv.x,hit.uv.y);if(id)activate(id);return}
 if(material===1&&root.worldToLocal(hit.point.clone()).z>0){joystickOpen.value=!joystickOpen.value;return}
 if(material===1)activate('enable')
}
function disposeRoot(object){
 const materials=new Set(),textures=new Set()
 object?.traverse(node=>{node.geometry?.dispose();if(node.material)for(const material of Array.isArray(node.material)?node.material:[node.material])materials.add(material)})
 for(const material of materials){if(material.map)textures.add(material.map);material.dispose()}
 for(const texture of textures)texture.dispose()
}
onMounted(async()=>{
 window.addEventListener('blur',cancelJog)
 window.addEventListener('keyup',releaseJogKey)
 document.addEventListener('visibilitychange',cancelJog)
 screenCanvas=document.createElement('canvas');screenCanvas.width=1290;screenCanvas.height=966;drawScreen()
 try{
  scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(35,1,.001,10);renderer=new THREE.WebGLRenderer({alpha:true,antialias:true})
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));renderer.setClearColor(0,0);renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1
  host.value.appendChild(renderer.domElement)
  controls=new OrbitControls(camera,renderer.domElement)
  controls.addEventListener('change',()=>{layoutDirty=true;needsRender=true})
  controls.enableDamping=true;controls.enableZoom=true;controls.enablePan=true;controls.screenSpacePanning=true
  controls.mouseButtons={LEFT:THREE.MOUSE.ROTATE,MIDDLE:THREE.MOUSE.DOLLY,RIGHT:THREE.MOUSE.PAN}
  controls.touches={ONE:THREE.TOUCH.ROTATE,TWO:THREE.TOUCH.DOLLY_PAN};controls.minDistance=.13;controls.maxDistance=1.8
  scene.add(new THREE.HemisphereLight(0xffffff,0x718799,2.5))
  const light=new THREE.DirectionalLight(0xffffff,2.4);light.position.set(-1,2,3);scene.add(light)
  observer=new ResizeObserver(resize);observer.observe(host.value);resize()
  const loadedRoot=await loadAbbModel('/models/abb-irb6700/flexpendant.glb',{signal:request.signal,onProgress:progress=>loadingProgress.value=modelLoadingText(progress,'示教器')})
  if(disposed){disposeRoot(loadedRoot);return}
  root=loadedRoot
  scene.add(root)
  root.traverse(mesh=>{if(!mesh.isMesh)return;meshes.push(mesh);if(mesh.material.name==='CAD-material-7')screenMesh=mesh})
  if(!screenMesh)throw Error('示教器屏幕缺失')
  const panel=meshes.find(mesh=>mesh.userData.cadMaterial===6)
  for(const mesh of meshes){
   const material=mesh.material,id=mesh.userData.cadMaterial
   if(id===2)material.color.setHex(0x747679)
   if(id===1||id===4)material.color.setHex(0x27292b)
   if(id===6){material.toneMapped=false;material.map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())}
  }
  if(panel)meshes.push(finishPendant(root,panel))
  enableKey=createPendantEnableKey(root);meshes.push(enableKey.key)
  screenTexture=new THREE.CanvasTexture(screenCanvas);screenTexture.colorSpace=THREE.SRGBColorSpace;screenTexture.flipY=false
  screenTexture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
  const oldMaterial=screenMesh.material
  screenMesh.material=new THREE.MeshBasicMaterial({map:screenTexture,side:THREE.DoubleSide,toneMapped:false})
  oldMaterial.dispose();drawScreen();buildAnchors();resize();loading.value=false
  const animate=(time=0)=>{
   if(disposed)return
   animation=requestAnimationFrame(animate)
   if(document.hidden)return
   updateJoystick(time);repeatDirection(time)
   controls.update()
   if(layoutDirty){projectAnchors();layoutDirty=false}
   if(needsRender){renderer.render(scene,camera);needsRender=false}
  }
  animate()
 }catch(error){if(!disposed&&error.name!=='AbortError'){loading.value=false;failure.value='三维示教器加载失败，请关闭窗口后重试。'}}
})
onBeforeUnmount(()=>{
 cancelJog();disposed=true
 window.removeEventListener('blur',cancelJog);window.removeEventListener('keyup',releaseJogKey);document.removeEventListener('visibilitychange',cancelJog)
 request.abort();cancelAnimationFrame(animation);observer?.disconnect();controls?.dispose();disposeRoot(scene)
 renderer?.dispose();renderer?.forceContextLoss();renderer?.domElement.remove()
})
</script>
<style scoped>
.flexpendant-model{position:relative;min-width:0;border:1px solid #c6c6c4;border-radius:12px;background:#eeeeec;overflow:hidden;align-self:start}
.flexpendant-view-tools{display:flex;gap:6px;flex-wrap:wrap;padding:7px 9px;border-bottom:1px solid #c6c6c4}
.flexpendant-view-tools button,.pendant-annotations button{font:inherit;font-size:12px;min-height:32px;padding:0 8px;color:#254f54;border:1px solid #b0b5b4;border-radius:4px;background:#fafafa;cursor:pointer}
.flexpendant-view-tools button[aria-pressed=true],.pendant-annotations button[aria-pressed=true]{border-color:#116c77;background:#e7f1f1}
.flexpendant-view-tools button:disabled{opacity:.55;cursor:default}
.pendant-view-hint{align-self:center;margin-left:auto;color:#52666c;font-size:11px}
.pendant-cad{position:relative;overflow:hidden;background:#e7ecef}
.flexpendant-canvas{width:100%;aspect-ratio:1.46;min-height:285px;position:relative;touch-action:none}
.flexpendant-canvas :deep(canvas){width:100%;height:100%;display:block;touch-action:none}
.flexpendant-status{position:absolute;inset:0;background:#edf4f9e8;display:grid;place-items:center;z-index:4;font-size:13px;padding:20px;text-align:center}
.flexpendant-model .pendant-hotspot{position:absolute;min-height:0!important;padding:0!important;border:0!important;border-radius:50%;background:transparent!important;cursor:pointer;z-index:2}
.flexpendant-model .pendant-lcd-hotspot{border-radius:0;z-index:1}
.pendant-hotspot:hover,.pendant-hotspot:focus-visible,.flexpendant-canvas:focus-visible{outline:2px solid #49aec0;outline-offset:-2px}
.pendant-joystick,.joystick-direction-pad{position:absolute;inset:0;pointer-events:none}
.pendant-joystick{z-index:3}
.pendant-joystick button{font:inherit;pointer-events:auto;touch-action:none;user-select:none;cursor:pointer}
.pendant-joystick .joystick-enable,.pendant-joystick .joystick-hold{position:absolute;transform:translate(-50%,-50%);min-height:23px;min-width:55px;padding:2px 6px;border:1px solid #d0d2d3a0;border-radius:4px;background:#28292bcc;color:#fff;font-size:11px;line-height:1.2}
.pendant-joystick .joystick-enable[aria-pressed=true]{background:#196846;border-color:#98ddaa}
.pendant-joystick button:active{background:#217e90}
.pendant-joystick button:disabled{opacity:.55}
.joystick-direction-pad>button{position:absolute;transform:translate(-50%,-50%);display:grid;place-items:center;width:var(--arrow-hit);height:var(--arrow-hit);min-height:0;padding:0;border:0;border-radius:50%;background:#181f254d;color:white;font-size:clamp(13px,calc(var(--arrow-hit)*.82),23px);line-height:1;text-shadow:0 1px 2px #000}
.joystick-direction-pad>button:hover,.joystick-direction-pad>button:focus-visible{background:#181f2590}
.pendant-note-marker{position:absolute;z-index:4;transform:translate(-50%,-55%);pointer-events:none;display:grid;place-items:center;width:19px;height:19px;border:1px solid #fff;border-radius:50%;background:#24536b;color:#fff;font:bold 10px sans-serif}
.pendant-note-marker.selected{background:#9b4569}
.pendant-note-marker.virtual{left:0;top:50%}
.pendant-annotations{padding:10px;background:#f7fafb;border-top:1px solid #c6c6c4}
.pendant-annotations nav{display:flex;gap:5px;flex-wrap:wrap}
.pendant-annotations button>span{display:inline-block;margin-right:5px;color:#486b80;font:11px Consolas,monospace}
.pendant-annotations p{display:flex;flex-direction:column;gap:5px;margin:8px 0 0;padding:8px 10px;border-left:2px solid #116c77;background:white;color:#3c5461;font-size:12px;line-height:1.5}
</style>
