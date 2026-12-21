<template>
  <section class="pdf-reader" :class="{ 'has-fullscreen': allowFullscreen, 'is-fullscreen': fullscreen }" aria-label="站内PDF阅读器">
    <div class="pdf-toolbar">
      <div class="pdf-page-controls">
        <el-button v-if="!allowFullscreen" size="small" :disabled="page<=1||busy" @click="page--">上一页</el-button>
        <label>第 <input v-model.lazy.number="page" type="number" :min="1" :max="count||1" :disabled="!count" aria-label="PDF页码"/> / {{count||'…'}} 页</label>
        <el-button v-if="!allowFullscreen" size="small" :disabled="page>=count||busy" @click="page++">下一页</el-button>
      </div>
      <button v-if="fullscreen" type="button" class="pdf-reader-button" @click="fitWidth">适宽</button>
      <button v-if="allowFullscreen" type="button" class="pdf-reader-button pdf-fullscreen-button" :aria-pressed="fullscreen" @click="emit('toggle-fullscreen')">{{ fullscreen ? '退出全屏' : '全屏' }}</button>
      <button v-else type="button" class="pdf-reader-button" :disabled="busy||!count" @click="fitPage">适应页面</button>
    </div>
    <p v-if="error" role="alert" class="pdf-error">{{error}}<el-button text @click="open">重试</el-button></p>
    <p v-else-if="busy" role="status" class="pdf-loading">{{ count ? `正在加载第 ${page} 页…` : '正在打开 PDF…' }}</p>
    <div v-show="!error" ref="surface" class="pdf-surface" @dblclick.prevent="fitPage" @wheel.prevent="wheelZoom" @pointerdown="pointerStart" @pointermove="pointerMove" @pointerup="pointerEnd" @pointercancel="pointerEnd" @lostpointercapture="pointerEnd">
      <canvas ref="canvas" :aria-label="allowFullscreen ? 'PDF 页面，左滑下一页，右滑上一页，放大后拖动查看，双击恢复整页，可按方向键翻页或双指缩放' : 'PDF页面，可滚轮或双指缩放'" :tabindex="busy||error?-1:0" role="button" @keydown.enter.prevent="previewPage" @keydown.space.prevent="previewPage" @keydown.left.prevent="turnPage(-1)" @keydown.right.prevent="turnPage(1)"/>
    </div>
    <p v-if="!allowFullscreen&&!error&&count" class="pdf-hint">{{previewBusy?'正在打开大图…':'滚轮或双指缩放 · 拖动查看 · 适应页面恢复'}}</p>
    <el-image-viewer v-if="pagePreview" :url-list="[pagePreview]" :infinite="false" teleported @close="pagePreview=''" />
  </section>
</template>
<script>
import {ensurePdfCompatibility} from '../utils/pdf-compat.mjs'

export async function warmPdfReader() {
  await ensurePdfCompatibility()
  return import('pdfjs-dist/legacy/build/pdf.mjs')
}
</script>
<script setup>
import {ref,watch,onMounted,onBeforeUnmount} from 'vue'
import PdfWorker from '../workers/pdf.worker.mjs?worker'
import {pdfFitScale} from '../utils/pdf-fit.mjs'
import {readPdfData} from '../utils/pdf-document.mjs'
const props=defineProps({file:Blob,loadFile:Function,initialPage:{type:Number,default:1},allowFullscreen:Boolean,fullscreen:Boolean}),page=ref(props.initialPage),count=ref(0),scale=ref(1),busy=ref(false),error=ref(''),canvas=ref(),surface=ref(),pagePreview=ref(''),previewBusy=ref(false)
const emit = defineEmits(['toggle-fullscreen'])
let workerEngine,workerPort,dialogElement,ownsDialogClass=false,zoomTimer,baseSize=null,download
function releaseWorker(engine,port){try{engine?.destroy()}catch{}try{port?.terminate()}catch{}}
let pdf,task,renderTask,request=0,disposed=false,observer,timer,previewTask,paintedPage=0,paintKey='',paintDocument
async function open(){
 const id=++request
 download?.abort()
 const controller=props.loadFile ? new AbortController() : null
 download=controller
 renderRequest++;baseSize=null;paintedPage=0;paintKey='';scale.value=1;busy.value=true;error.value="";count.value=0;pagePreview.value="";previewBusy.value=false
 previewTask?.cancel();renderTask?.cancel()
 const previous=task,oldEngine=workerEngine,oldPort=workerPort
 task=null;pdf=null;workerEngine=null;workerPort=null
 try{
  const dataReady = (async () => {
   const file = controller ? await props.loadFile(controller.signal) : props.file
   // Remote PDFs are read in authenticated chunks; local Blobs remain byte-based.
    return file?.url ? {...file,disableAutoFetch:true,disableStream:true,rangeChunkSize:65536} : {data:await readPdfData(file)}
  })().catch(cause => { throw new Error(cause.response?.data?.msg || '文件暂时未能读取，请重试或下载原文件。') })
  const workerReady = (async () => {
   await previous?.destroy().catch(()=>{});releaseWorker(oldEngine,oldPort)
   try {
    const lib=await warmPdfReader()
    if(disposed||id!==request||controller?.signal.aborted)return
    workerPort=new PdfWorker()
    workerEngine=new lib.PDFWorker({port:workerPort})
    return lib
   } catch {
    throw new Error('阅读组件未能加载，请刷新页面后重试。')
   }
  })()
  const [data,lib]=await Promise.all([dataReady,workerReady])
  if(disposed||id!==request)return
  let loaded
  try {
   task=lib.getDocument({...data,worker:workerEngine,cMapUrl:"/pdfjs/cmaps/",cMapPacked:true,standardFontDataUrl:"/pdfjs/standard_fonts/",useSystemFonts:true,isEvalSupported:false})
   loaded=await task.promise
  } catch {
   throw new Error('PDF暂时无法读取，请重试。')
  }
  if(disposed||id!==request)return
  pdf=loaded;count.value=pdf.numPages;page.value=Math.min(Math.max(1,Math.trunc(Number(props.initialPage))||1),count.value);await render()
 }catch(e){if(!disposed&&id===request){controller?.abort();error.value=e.message||'PDF暂时无法读取，请重试。'}}
 finally{if(!disposed&&id===request)busy.value=false}
}
let renderRequest=0,fitMode='auto'
async function render(){
 if(!pdf||!canvas.value)return
 const area = surface.value
 if (!area) return
 const number=Math.min(Math.max(1,Math.trunc(Number(page.value)||1)),pdf.numPages)
 if(page.value!==number)page.value=number
 const zoom = scale.value
 const key = `${number}/${area.offsetWidth || area.clientWidth}/${area.offsetHeight || area.clientHeight}/${zoom}/${window.devicePixelRatio || 1}/${fitMode}/${props.fullscreen}`
 if (key === paintKey && paintDocument === pdf) return
 const id=++renderRequest,document=pdf,opening=request
 renderTask?.cancel()
 paintKey=key
 paintDocument=document
 busy.value=paintedPage!==number
 try {
  const style = getComputedStyle(area)
  // Measure the outer reader, so scrollbars appearing at a new zoom do not change the fit.
  const space = {
    width: (area.offsetWidth || area.clientWidth) - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - 2,
    height: (area.offsetHeight || area.clientHeight) - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) - 2
  }
  // A dialog can report no space while opening or closing. Keep the previous page until resize.
  if (space.width < 32 || space.height < 32) { paintKey=''; return }
  const current=await document.getPage(number)
  if(id!==renderRequest||disposed||document!==pdf||opening!==request)return
  if (zoom !== scale.value) { paintKey=''; return }
  const base = current.getViewport({ scale: 1 })
  const mode = fitMode==='auto' ? (props.fullscreen&&space.width>space.height?'width':'page') : fitMode
   const viewport = current.getViewport({ scale: pdfFitScale(base, space, mode) * zoom })
  const pixel = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(12000000 / (viewport.width * viewport.height)))
  baseSize={width:viewport.width/zoom,height:viewport.height/zoom};
  canvas.value.width=Math.ceil(viewport.width*pixel);canvas.value.height=Math.ceil(viewport.height*pixel);canvas.value.style.width=viewport.width+'px';canvas.value.style.height=viewport.height+'px'
  renderTask=current.render({canvasContext:canvas.value.getContext('2d'),viewport,transform:pixel===1?null:[pixel,0,0,pixel,0,0]})
  await renderTask.promise
  if(id===renderRequest&&!disposed&&document===pdf&&opening===request){paintedPage=number;error.value=''}
 }catch(e){if(id===renderRequest&&!disposed&&document===pdf&&opening===request){paintKey='';if(e.name!=='RenderingCancelledException')error.value='本页暂时无法显示，请重试。'}}
 finally{if(id===renderRequest&&!disposed&&document===pdf&&opening===request)busy.value=false}
}

async function previewPage(){
 if(busy.value||error.value||previewBusy.value||!pdf)return
 const documentAtClick=pdf,number=page.value,opening=request;previewBusy.value=true
 let image
 try{
  const current=await documentAtClick.getPage(number)
  if(disposed||documentAtClick!==pdf||opening!==request)return
  const base=current.getViewport({scale:1}),viewport=current.getViewport({scale:Math.min(3,2800/Math.max(base.width,base.height))})
  image=document.createElement("canvas");image.width=Math.ceil(viewport.width);image.height=Math.ceil(viewport.height)
  previewTask=current.render({canvasContext:image.getContext("2d"),viewport});await previewTask.promise
  if(!disposed&&documentAtClick===pdf&&opening===request&&number===page.value)pagePreview.value=image.toDataURL("image/png")
 }catch(e){if(e.name!=="RenderingCancelledException"&&!disposed&&documentAtClick===pdf&&opening===request)error.value="大图暂时未能加载，请重试。"}
 finally{if(image){image.width=0;image.height=0}if(opening===request)previewBusy.value=false}
}
// Reflow the existing page immediately; redraw sharply after the gesture settles.
const pointers=new Map()
let swipe
function turnPage(direction){
 if(props.allowFullscreen&&!busy.value&&!error.value&&count.value){
  page.value=Math.min(count.value,Math.max(1,(Math.trunc(Number(page.value))||1)+direction))
 }
}
function zoomAt(value,x,y){
 if(!baseSize||!surface.value||!canvas.value)return
 const next=Math.min(8,Math.max(.5,value)),previous=scale.value;if(Math.abs(next-previous)<.0001)return
 const area=surface.value,el=canvas.value
 const point = rect => ({ x:x-rect.left, y:y-rect.top, width:rect.width, height:rect.height })
 const before=point(el.getBoundingClientRect()),rx=before.x/Math.max(1,before.width),ry=before.y/Math.max(1,before.height)
 scale.value=next;el.style.width=baseSize.width*next+'px';el.style.height=baseSize.height*next+'px';const after=point(el.getBoundingClientRect());area.scrollLeft+=rx*after.width-after.x;area.scrollTop+=ry*after.height-after.y
 clearTimeout(zoomTimer);zoomTimer=setTimeout(render,100)
}
function setFit(mode){fitMode=mode;clearTimeout(zoomTimer);scale.value=1;surface.value?.scrollTo?.(0,0);render()}
function fitPage(){setFit('page')}
function fitWidth(){setFit('width')}
function wheelZoom(event){zoomAt(scale.value*Math.exp(-Math.max(-150,Math.min(150,event.deltaY))*.003),event.clientX,event.clientY)}
function pointerStart(event){
 if(event.pointerType==='mouse'&&event.button!==0)return
 const point={x:event.clientX,y:event.clientY}
 pointers.set(event.pointerId,point)
 swipe=props.allowFullscreen&&pointers.size===1&&scale.value<=1 ? {...point,id:event.pointerId} : null
 surface.value?.setPointerCapture?.(event.pointerId)
}
function pointerMove(event){
 const before=pointers.get(event.pointerId);if(!before)return;const pair=[...pointers.values()],oldDistance=pair.length===2?Math.hypot(pair[0].x-pair[1].x,pair[0].y-pair[1].y):0;pointers.set(event.pointerId,{x:event.clientX,y:event.clientY})
 if(pointers.size===2){const now=[...pointers.values()],distance=Math.hypot(now[0].x-now[1].x,now[0].y-now[1].y);if(oldDistance>1)zoomAt(scale.value*distance/oldDistance,(now[0].x+now[1].x)/2,(now[0].y+now[1].y)/2)}
 else if(pointers.size===1&&surface.value){
  const dx=before.x-event.clientX,dy=before.y-event.clientY

  surface.value.scrollLeft+=dx
  surface.value.scrollTop+=dy
 }
}
function pointerEnd(event){
 pointers.delete(event.pointerId)
 if(swipe?.id!==event.pointerId)return
 const start=swipe
 swipe=null
 if(event.type!=='pointerup'||scale.value>1)return
 const dx=event.clientX-start.x,dy=event.clientY-start.y
 // Physical left = next, right = previous, in either device orientation.
 if(Math.abs(dx)>=48&&Math.abs(dx)>Math.abs(dy)*1.5)turnPage(dx<0?1:-1)
}
watch(()=>props.fullscreen,()=>{swipe=null;pointers.clear();setFit('auto')},{flush:'post'})
watch([()=>props.file,()=>props.loadFile],()=>{if(canvas.value)open()});watch(()=>props.initialPage,v=>{page.value=v});watch(page,()=>{scale.value=1;surface.value?.scrollTo?.(0,0);render()})
onMounted(()=>{dialogElement=surface.value?.closest('.el-dialog');ownsDialogClass=!!dialogElement&&!dialogElement.classList.contains('abb-model-dialog');if(ownsDialogClass)dialogElement.classList.add('pdf-document-dialog');open();observer=new ResizeObserver(()=>{clearTimeout(timer);timer=setTimeout(render,80)});observer.observe(surface.value)})
onBeforeUnmount(()=>{disposed=true;download?.abort();clearTimeout(zoomTimer);pointers.clear();request++;renderRequest++;clearTimeout(timer);observer?.disconnect();pagePreview.value='';previewTask?.cancel();renderTask?.cancel();task?.destroy().catch(()=>{});releaseWorker(workerEngine,workerPort);if(ownsDialogClass)dialogElement?.classList.remove('pdf-document-dialog')})
</script>
<style scoped>.pdf-reader{position:relative;width:100%;min-width:0;min-height:0;display:flex;flex-direction:column;align-self:stretch;background:#edf1f5;border-radius:8px;overflow:hidden}.pdf-toolbar{display:flex;align-items:center;justify-content:center;gap:10px;flex-wrap:wrap;padding:10px;background:white;border-bottom:1px solid #e1e7ed;font-size:12px;color:#63768a}.pdf-toolbar label{display:flex;align-items:center;gap:5px}.pdf-toolbar input{width:48px;border:1px solid #dfe5ed;padding:6px;border-radius:5px;color:#314b60}.pdf-toolbar>.el-select{width:120px}.pdf-surface{touch-action:none;overscroll-behavior:contain;cursor:grab;user-select:none;flex:1;min-height:0;overflow:auto;padding:12px;text-align:center}.pdf-surface canvas{display:block;margin:auto;background:white;box-shadow:0 2px 12px #15253615;max-width:none}.pdf-loading,.pdf-error{padding:10px;margin:0;font-size:12px;color:#718399}.pdf-loading{position:absolute;top:58px;left:12px;right:12px;z-index:1;background:#ffffffea;pointer-events:none}.pdf-error{color:#a33346}.pdf-hint{margin:0;padding:8px 12px;font-size:12px;color:#64758a;text-align:center}.pdf-surface canvas{cursor:grab}.pdf-surface:active,.pdf-surface:active canvas{cursor:grabbing}.pdf-reader-button{border:1px solid #d7e2e9;border-radius:6px;background:#fff;color:#42677d;min-height:30px;padding:0 10px;cursor:pointer}.pdf-surface canvas:focus-visible{outline:2px solid #168598;outline-offset:3px}@media(max-width:480px){.pdf-toolbar{gap:6px;padding:8px}.pdf-toolbar>.el-select{width:105px}.pdf-toolbar .el-button{margin:0;padding:7px}.pdf-surface{padding:8px}}
.pdf-page-controls{display:flex;align-items:center;justify-content:center;gap:6px;white-space:nowrap}
.pdf-page-controls .el-button{margin:0}
.has-fullscreen .pdf-toolbar{gap:8px;padding:6px 8px}
.has-fullscreen .pdf-reader-button{min-height:40px}
.has-fullscreen .pdf-page-controls .el-button{min-height:40px}
.pdf-fullscreen-button{border-color:#a9bfce;background:#edf5fa;color:#294c61}
/* Fullscreen controls float over the document instead of taking a full row. */
.is-fullscreen{background:#3b424a;border-radius:0}
.is-fullscreen .pdf-toolbar{position:absolute;z-index:3;top:max(8px,env(safe-area-inset-top));right:max(8px,env(safe-area-inset-right));max-width:calc(100% - 16px);flex-wrap:nowrap;gap:6px;padding:4px!important;border:1px solid #d6dee5;border-radius:9px;background:#fffffff0;box-shadow:0 2px 12px #0002;font-size:12px}
.is-fullscreen .pdf-toolbar input{width:34px;padding:3px;min-height:26px;text-align:center}
.is-fullscreen .pdf-toolbar .pdf-reader-button{min-height:32px;padding:0 7px;font-size:12px;white-space:nowrap}
.is-fullscreen .pdf-surface{padding:4px max(4px,env(safe-area-inset-right)) max(4px,env(safe-area-inset-bottom)) max(4px,env(safe-area-inset-left))!important}
.is-fullscreen .pdf-loading{top:54px;left:auto;max-width:calc(100% - 24px);border-radius:6px}
@media(max-width:360px){.is-fullscreen .pdf-toolbar{gap:3px;font-size:11px}.is-fullscreen .pdf-toolbar input{width:28px}.is-fullscreen .pdf-toolbar .pdf-reader-button{padding:0 5px}}
</style>

<style>
.el-dialog.pdf-document-dialog{display:flex;flex-direction:column;height:min(90vh,1000px);height:min(90dvh,1000px);max-height:calc(100vh - 24px);max-height:calc(100dvh - 24px);margin:12px auto!important}
.el-dialog.pdf-document-dialog>.el-dialog__body{display:flex;flex-direction:column;flex:1;min-height:0;overflow:hidden!important;padding-bottom:0}
.pdf-document-dialog .pdf-reader{flex:1;height:100%;min-height:0}
.pdf-document-dialog .pdf-toolbar,.pdf-document-dialog .pdf-hint,.pdf-document-dialog .pdf-loading,.pdf-document-dialog .pdf-error{flex:none}
</style>
