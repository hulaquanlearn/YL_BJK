<template>
 <dialog ref="dialog" class="irc5-view" aria-label="IRC5 控制柜内部" @close="$emit('close')">
  <header><strong>IRC5 控制柜内部</strong><button v-if="!error" :aria-pressed="showLabels" @click="showLabels=!showLabels">标签</button><button @click="reset">恢复视角</button><button @click="dialog.close()">返回场景</button></header>
  <div class="irc5-body">
   <div ref="host" class="irc5-model" @pointerdown="down" @pointerup="pick">
    <template v-if="showLabels && !error">
     <svg class="irc5-leaders" aria-hidden="true">
      <g v-for="label in labels" :key="label.id">
       <line :x1="label.x" :y1="label.y" :x2="label.endX" :y2="label.endY"/>
       <circle :cx="label.x" :cy="label.y" r="3.5"/>
      </g>
     </svg>
     <button v-for="label in labels" :key="label.id" class="irc5-label" :title="label.title" :aria-label="label.title"
      :aria-pressed="selected===label.part" :style="{left:label.left+'px',top:label.top+'px',width:label.w+'px',height:label.h+'px'}"
      @pointerdown.stop @pointerup.stop @click="choose(label.part)">{{label.text}}</button>
    </template>
    <span v-if="error">三维视图不可用，可从部件列表查看说明。</span>
   </div>
   <aside>
    <div class="irc5-parts">
     <button v-for="part in cabinetParts" :key="part[0]" :aria-pressed="selected===part" @click="choose(part)"><b>{{part[0]}}</b>{{part[1]}}</button>
    </div>
    <p v-if="selected" aria-live="polite"><strong>{{selected[0]}} · {{selected[1]}}</strong><br>{{selected[2]}}<small v-if="!solo && selected[0]!=='G3'"><br>已隐藏线束及遮挡件</small></p>
    <button v-if="selected && !error" @click="setSolo(!solo)">{{solo?'查看安装位置':'单独查看部件'}}</button>
    <p v-if="!selected">点击标签或列表查看安装位置与用途。点击“恢复视角”返回全柜。</p>
   </aside>
  </div>
  <footer>点击部件查看说明 · 拖动旋转 · 滚轮或双指缩放。依据 ABB 3HAC047136 单柜图及培训照片建模，尺寸、选件及线束为示意。</footer>
 </dialog>
</template>
<script setup>
import {ref,shallowRef,onMounted,onBeforeUnmount} from 'vue'
import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {cabinetLabels,cabinetParts,createCabinetInterior} from '../../utils/irc5-interior.mjs'
defineEmits(['close'])
const dialog=ref(),host=ref(),selected=shallowRef(null),solo=ref(false),error=ref(false)
const scene=new T.Scene(),camera=new T.PerspectiveCamera(35,1,5,10000),ray=new T.Raycaster()
let controls,renderer,observer,root,start
const anchors=[],labels=shallowRef([]),showLabels=ref(true)
function render(){
 if(!renderer)return
 renderer.render(scene,camera)
 labels.value=cabinetLabels(anchors,camera,host.value.clientWidth,host.value.clientHeight,selected.value?.[0])
}
function choose(part){
 selected.value=part
 frameView()
}
function reset(){selected.value=null;setSolo(false)}
function setSolo(value){solo.value=value;frameView()}
function frameView(){
 if(!controls)return
 const id=selected.value?.[0],part=id&&root.getObjectByName(id)
 const cutaway={G3:['carrier','A31'],A42:['A41'],G1:['contactors'],A21:['E3']}
 const concealed=id?['loom',...(cutaway[id]||[])]:[]
 for(const group of root.children){
  group.visible=solo.value?group===part:!concealed.includes(group.name)
  for(const m of group.children)m.material.emissive.setHex(!solo.value&&group===part?0x095370:0)
 }
 let size=1120,width=1550
 const dir=new T.Vector3(-.155,.07,1)
 controls.target.set(177,5,280)
 if(part){
  const bounds=new T.Box3().setFromObject(part)
  bounds.getCenter(controls.target)
  if(solo.value){
   const diameter=bounds.getSize(new T.Vector3()).length()
   size=width=diameter*1.04
   dir.set(-.29,.2,1).applyQuaternion(part.quaternion)
  }else{
   size=470;width=560
   if(['A21','A42'].includes(id))dir.set(-1.14,.08,1)
   else if(id==='A43')dir.set(.73,.06,1)
   else if(id==='G1'||id==='G2')dir.set(.26,.06,1)
   else dir.set(-.06,.04,1)
  }
 }
 const distance=1.65*Math.max(size,width/camera.aspect)
 camera.position.copy(controls.target).addScaledVector(dir.normalize(),distance)
 controls.maxDistance=Math.max(4000,distance*2)
 controls.update();render()
}
function down(e){start=[e.clientX,e.clientY]}
function pick(e){
 if(!start||!root||Math.hypot(e.clientX-start[0],e.clientY-start[1])>5)return
 const r=host.value.getBoundingClientRect()
 ray.setFromCamera(new T.Vector2((e.clientX-r.left)*2/r.width-1,1-(e.clientY-r.top)*2/r.height),camera)
 const id=ray.intersectObjects(root.children.filter(g=>g.visible),true).find(hit=>hit.object.userData.part)?.object.userData.part
 const part=cabinetParts.find(p=>p[0]===id)
 if(part)choose(part)
}
onMounted(()=>{
 dialog.value.showModal()
 try{renderer=new T.WebGLRenderer({antialias:true,alpha:true})}catch{error.value=true;return}
 renderer.setPixelRatio(Math.min(2,devicePixelRatio))
 host.value.appendChild(renderer.domElement)
 root=createCabinetInterior()
 root.updateMatrixWorld(true)
 for(const part of cabinetParts){
  const bounds=new T.Box3().setFromObject(root.getObjectByName(part[0]))
  anchors.push({part,center:bounds.getCenter(new T.Vector3())})
 }
 const lamp=new T.DirectionalLight(0xfff5e9,2.1)
 lamp.position.set(2,5,6)
 scene.add(root,lamp,new T.HemisphereLight(0xffffff,0x9fb0c0,1.85))
 controls=new OrbitControls(camera,renderer.domElement)
 controls.minDistance=80
 controls.addEventListener('change',render)
 observer=new ResizeObserver(()=>{
  const {clientWidth:w,clientHeight:h}=host.value
  if(!w||!h)return
  renderer.setSize(w,h)
  camera.aspect=w/h;camera.updateProjectionMatrix();frameView()
 })
 observer.observe(host.value)
})
onBeforeUnmount(()=>{
 observer?.disconnect();controls?.dispose()
 const resources=new Set()
 root?.traverse(m=>{if(m.isMesh){if(m.isInstancedMesh)m.dispose();resources.add(m.geometry);resources.add(m.material)}})
 resources.forEach(r=>r.dispose())
 renderer?.dispose();renderer?.forceContextLoss()
})
</script>
<style>
.irc5-view{width:min(1080px,94vw);max-height:94dvh;padding:0;border:0;border-radius:14px;color:#213e54;background:#fff;font:14px/1.6 system-ui;margin:auto}
.irc5-view::backdrop{background:#0a1f34a8}
.irc5-view header,.irc5-view footer{display:flex;align-items:center;gap:8px;padding:12px 16px}
.irc5-view header strong{margin-right:auto;font-size:17px}
.irc5-view footer{color:#526779;font-size:13px}
.irc5-body{display:grid;grid-template-columns:1fr 215px;background:#edf3f7}
.irc5-model{position:relative;min-width:0;height:min(68dvh,665px);overflow:hidden;display:grid;place-items:center;background:radial-gradient(white,#dce6ee)}
.irc5-view aside{padding:12px}
.irc5-parts{display:grid;gap:5px}
.irc5-view button{background:white;border:1px solid #cadae6;color:#315570;border-radius:6px;padding:7px 10px;cursor:pointer;text-align:left;font-size:13px}
.irc5-model canvas{position:absolute;inset:0;z-index:0}
.irc5-leaders{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1;stroke:#09607b;stroke-width:1.5;fill:white;filter:drop-shadow(0 0 1px white)}
.irc5-view .irc5-label{position:absolute;z-index:2;text-align:center;padding:0;color:#114965;border-color:#80aebf;box-shadow:0 2px 6px #17344318;font-weight:600;white-space:nowrap}
.irc5-parts b{display:inline-block;width:40px}
.irc5-view button:hover,.irc5-view button[aria-pressed=true]{background:#12658e;color:white}
.irc5-view p{margin:12px 4px}
@media(max-width:760px),(max-height:620px){
 .irc5-body{grid-template-columns:1fr}
 .irc5-model{height:max(185px,45dvh)}
 .irc5-view header{flex-wrap:wrap;gap:5px;padding:8px}
 .irc5-parts{grid-template-columns:repeat(3,1fr)}
 .irc5-view button{padding:5px;font-size:12px}
 .irc5-parts b{display:block;width:auto}
 .irc5-view header strong{font-size:14px}
}
</style>
