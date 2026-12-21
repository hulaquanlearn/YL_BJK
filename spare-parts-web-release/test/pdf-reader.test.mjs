import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import {pdfFitScale} from '../src/utils/pdf-fit.mjs'
import {readPdfData} from '../src/utils/pdf-document.mjs'

test('authenticated PDF bytes can be reread after PDF.js transfers its buffer, without fetching blob URLs',async()=>{
 const file=new Blob(['%PDF-1.4\nfile'],{type:'application/pdf'}),first=await readPdfData(file)
 structuredClone(first,{transfer:[first.buffer]});assert.equal(first.byteLength,0)
 assert.equal(new TextDecoder().decode(await readPdfData(file)),'%PDF-1.4\nfile')
 await assert.rejects(readPdfData(new Blob([])),/empty/)
})

function subject(file,loadFile){
 let onUnmount=()=>{},parameters,loads=0,workers=0
 const props={file,loadFile,initialPage:2},source=fs.readFileSync(new URL('../src/components/PdfReader.vue',import.meta.url),'utf8').match(/<script setup>([\s\S]*?)<\/script>/)[1].replace(/^import .+$/gm,'')
 const context=vm.createContext({pdfFitScale,PdfWorker:class {constructor(){workers++}terminate(){}},getComputedStyle:()=>({paddingLeft:"12",paddingRight:"12",paddingTop:"12",paddingBottom:"12"}),AbortController,Blob,readPdfData,defineProps:()=>props,defineEmits:()=>()=>{},ref:value=>({value}),watch(){},onMounted(){},onBeforeUnmount:fn=>{onUnmount=fn},clearTimeout(){},window:{devicePixelRatio:1},warmPdfReader:async()=>({PDFWorker:class {destroy(){}},getDocument:options=>{parameters=options;loads++;return {promise:Promise.resolve({numPages:25,getPage:async()=>({getViewport:()=>({width:100,height:100}),render:()=>({promise:Promise.resolve(),cancel(){}})})}),destroy:async()=>{}}}})})
 vm.runInContext(source+'\ncanvas.value={style:{},getContext:()=>({})};surface.value={clientWidth:700,clientHeight:600};this.review={open,page,count,error};',context)
 return {state:context.review,options:()=>parameters,loads:()=>loads,workers:()=>workers,unmount:onUnmount}
}
test('PDF reader sends bytes and local resources to PDF.js, preserving page selection and retry under connect-src self',async()=>{
 const file=new Blob(['%PDF-1.4\nfile'],{type:'application/pdf'}),s=subject(file);await s.state.open()
 assert.equal(s.options().url,undefined);assert.equal(s.options().data[0],37);assert.equal(s.options().cMapUrl,'/pdfjs/cmaps/');assert.equal(s.state.page.value,2);assert.equal(s.state.count.value,25);assert.equal(s.state.error.value,'')
 await s.state.open();assert.equal(s.loads(),2)
})
test('remote PDFs use authenticated small ranges instead of waiting for a complete attachment',async()=>{
 const source={url:'/api/knowledge/20/preview',httpHeaders:{Authorization:'Bearer fixture'}},s=subject(undefined,async()=>source)
 await s.state.open()
 assert.equal(s.options().url,source.url)
 assert.equal(s.options().httpHeaders.Authorization,'Bearer fixture')
 assert.equal(s.options().data,undefined)
 assert.equal(s.options().disableAutoFetch,true)
 assert.equal(s.options().disableStream,true)
 assert.equal(s.options().rangeChunkSize,65536)
 assert.equal(s.state.error.value,'')
})
test('leaving during the file read cannot open a stale PDF task',async()=>{
 let resolve;const s=subject({arrayBuffer:()=>new Promise(r=>{resolve=r})}),pending=s.state.open();await new Promise(r=>setImmediate(r));s.unmount();resolve(new ArrayBuffer(8));await pending;assert.equal(s.loads(),0)
})
test('the reader starts its worker during the attachment request and cancels the request on close',async()=>{
 let signal
 const s=subject(undefined,requestSignal=>{
  signal=requestSignal
  return new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}))
 })
 const pending=s.state.open()
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(s.workers(),1)
 assert.equal(s.loads(),0)
 s.unmount()
 await pending
 assert.equal(signal.aborted,true)
 assert.equal(s.loads(),0)
})
