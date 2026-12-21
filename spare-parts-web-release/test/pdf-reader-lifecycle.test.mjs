import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import {pdfFitScale} from '../src/utils/pdf-fit.mjs'
import {ref} from 'vue'
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject}}
const tick=()=>new Promise(r=>setImmediate(r))
function subject(options={}){
 let destroy;const drawing=[],requested=[],nextDocument={value:null},props={file:new Blob(['%PDF-fixture']),initialPage:1,...options},surface={clientWidth:800,clientHeight:600},canvas={style:{},getContext:()=>({})}
 const script=fs.readFileSync(new URL('../src/components/PdfReader.vue',import.meta.url),'utf8').match(/<script setup>([\s\S]*?)<\/script>/)[1].replace(/^import .+$/gm,'')
 const previewCanvases=[];const dom={createElement(){const image={width:0,height:0,getContext:()=>({}),toDataURL:()=>"data:image/png;base64,fixture"};previewCanvases.push(image);return image}};
 const ctx=vm.createContext({pdfFitScale,PdfWorker:class {terminate(){}},getComputedStyle:()=>({paddingLeft:"12",paddingRight:"12",paddingTop:"12",paddingBottom:"12"}),document:dom,Blob,ref,watch(){},defineProps:()=>props,defineEmits:()=>()=>{},readPdfData:async()=>new Uint8Array([1]),warmPdfReader:async()=>({PDFWorker:class {destroy(){}},getDocument:()=>({promise:Promise.resolve(nextDocument.value),destroy:async()=>{}})}),onMounted(){},onBeforeUnmount:fn=>{destroy=fn},window:{devicePixelRatio:1},setTimeout,clearTimeout})
 vm.runInContext(script+'\nthis.s={open,render,previewPage,pagePreview,previewBusy,page,error,busy,scale,wheelZoom,pointerStart,pointerMove,pointerEnd,fitPage,fitWidth,setDoc(doc){pdf=doc},setCanvas(c,s){canvas.value=c;surface.value=s}};',ctx);ctx.s.setCanvas(canvas,surface)
 function document(name,numPages=25,getPage){
  return {numPages,destroy:async()=>{},getPage:getPage||(async n=>{
   requested.push([name,n]);return {getViewport:({scale})=>({width:600*scale,height:800*scale}),render:()=>{drawing.push(name);return {promise:Promise.resolve(),cancel(){}}}}
  })}
 }
 return {s:ctx.s,drawing,requested,previewCanvases,nextDocument,document,destroy:()=>destroy()}
}
test('switching PDF while its old page loads cannot paint the old document into the new reader',async()=>{const f=subject(),old=deferred(),next=deferred();f.s.setDoc(f.document('A',25,()=>old.promise));const p=f.s.render();f.nextDocument.value=next.promise;const opening=f.s.open();await tick();old.resolve({getViewport:()=>({width:600,height:800}),render:()=>{f.drawing.push('A');return {promise:Promise.resolve(),cancel(){}}}});await p;next.resolve(f.document('B'));await opening;assert.deepEqual(f.drawing,['B'])})
test('late render completion cannot clear the current page error',async()=>{const f=subject(),rendered=deferred();f.s.setDoc(f.document('A',25,async()=>({getViewport:()=>({width:600,height:800}),render:()=>({promise:rendered.promise,cancel(){}})})));const first=f.s.render();await tick();f.s.setDoc(f.document('B',25,async()=>{throw Error('cannot read B')}));await f.s.render();assert.ok(f.s.error.value);rendered.resolve();await first;assert.ok(f.s.error.value)})
test('manual page numbers display the same clamped integer that is actually rendered',async()=>{const f=subject();f.s.setDoc(f.document('A'));for(const [input,expected] of [[99,25],[-3,1],[2.5,2],['',1]]){f.s.page.value=input;await f.s.render();assert.equal(f.s.page.value,expected);assert.equal(f.requested.at(-1)[1],expected)}})


test("PDF page click opens a zoomable page image and releases the temporary rendering canvas",async()=>{
 const f=subject();f.s.setDoc(f.document("current"));await f.s.previewPage();assert.match(f.s.pagePreview.value,/^data:image\/png/);assert.equal(f.s.previewBusy.value,false);assert.equal(f.previewCanvases.length,1);assert.equal(f.previewCanvases[0].width,0);assert.equal(f.previewCanvases[0].height,0)
})
test("an enlarged page finishing after leaving is discarded",async()=>{
 const f=subject(),rendered=deferred();f.s.setDoc(f.document("current",25,async()=>({getViewport:({scale})=>({width:600*scale,height:800*scale}),render:()=>({promise:rendered.promise,cancel(){}})})));const pending=f.s.previewPage();await tick();f.destroy();rendered.resolve();await pending;assert.equal(f.s.pagePreview.value,"");assert.equal(f.previewCanvases[0].width,0)
})

test('PDF fits on open, zooms around the wheel/pinch point, pans, and resets without a size dropdown',async()=>{
 const f=subject(),area={clientWidth:800,clientHeight:600,scrollLeft:0,scrollTop:0,setPointerCapture(){},scrollTo(x,y){this.scrollLeft=x;this.scrollTop=y}},canvas={style:{},getContext:()=>({}),getBoundingClientRect(){return {left:12-area.scrollLeft,top:12-area.scrollTop,width:parseFloat(this.style.width),height:parseFloat(this.style.height)}}};f.s.setCanvas(canvas,area);f.s.setDoc(f.document('zoom'));await f.s.render();assert.equal(f.s.scale.value,1);
 const initial=parseFloat(canvas.style.width);f.s.wheelZoom({deltaY:-100,clientX:200,clientY:200});assert.ok(parseFloat(canvas.style.width)>initial);assert.ok(area.scrollLeft>0);
 const start=f.s.scale.value;f.s.pointerStart({pointerId:1,pointerType:'touch',clientX:100,clientY:100});f.s.pointerStart({pointerId:2,pointerType:'touch',clientX:200,clientY:100});f.s.pointerMove({pointerId:2,clientX:300,clientY:100});assert.ok(f.s.scale.value>start*1.9);f.s.pointerEnd({pointerId:2});const offset=area.scrollLeft;f.s.pointerMove({pointerId:1,clientX:50,clientY:100});assert.equal(area.scrollLeft,offset+50);f.s.pointerEnd({pointerId:1});f.s.fitPage();assert.equal(f.s.scale.value,1);assert.equal(area.scrollLeft,0);f.destroy();
 const template=fs.readFileSync(new URL('../src/components/PdfReader.vue',import.meta.url),'utf8').split('<script setup>')[0];assert.doesNotMatch(template,/el-select|PDF缩放/)
})

for(const [width,height] of [[390,780],[780,390]])test(`physical left goes next and right goes previous at ${width}x${height}; zoom pans without turning`,async()=>{
 const f=subject({allowFullscreen:true,fullscreen:true}),area={clientWidth:width,clientHeight:height,scrollLeft:0,scrollTop:0,setPointerCapture(){}},canvas={style:{},getContext:()=>({})};
 f.s.setCanvas(canvas,area);f.nextDocument.value=f.document('gestures');await f.s.open();f.s.page.value=3;
 const start=(x=200,y=100,id=1)=>f.s.pointerStart({pointerId:id,pointerType:'touch',clientX:x,clientY:y});
 const end=(x,y=100,type='pointerup',id=1)=>f.s.pointerEnd({pointerId:id,clientX:x,clientY:y,type});
 start();end(100);assert.equal(f.s.page.value,4);
 start();end(300);assert.equal(f.s.page.value,3);
 start();end(205,230);assert.equal(f.s.page.value,3,'vertical drags do not turn');
 start();end(180);assert.equal(f.s.page.value,3,'small movements do not turn');
 start();end(300,100,'pointercancel');assert.equal(f.s.page.value,3);
 start();start(220,100,2);end(300,100,'pointerup',2);end(100);assert.equal(f.s.page.value,3,'pinch must not become a swipe');
 f.s.scale.value=2;start();f.s.pointerMove({pointerId:1,clientX:100,clientY:120});end(100,120);
 assert.equal(area.scrollLeft,100);assert.equal(area.scrollTop,-20);assert.equal(f.s.page.value,3);
 f.s.scale.value=1;f.s.page.value=1;start();end(300);assert.equal(f.s.page.value,1);
 f.s.page.value=25;start();end(100);assert.equal(f.s.page.value,25);f.destroy();
})
test('landscape fullscreen prioritizes readable width, double-click fits the full page, and fit width restores it',async()=>{
 const f=subject({allowFullscreen:true,fullscreen:true}),area={clientWidth:780,clientHeight:390},canvas={style:{},getContext:()=>({})};
 f.s.setCanvas(canvas,area);f.nextDocument.value=f.document('wide');await f.s.open();
 assert.ok(parseFloat(canvas.style.width)>750);assert.ok(parseFloat(canvas.style.height)>390);
 f.s.fitPage();await tick();assert.ok(parseFloat(canvas.style.height)<390);
 f.s.fitWidth();await tick();assert.ok(parseFloat(canvas.style.width)>750);f.destroy();
})
test('knowledge fullscreen uses the actual viewport, hides document chrome and can reset to a complete page',()=>{
 const knowledge=fs.readFileSync(new URL('../src/views/Knowledge.vue',import.meta.url),'utf8');
 const reader=fs.readFileSync(new URL('../src/components/PdfReader.vue',import.meta.url),'utf8');
 assert.doesNotMatch(knowledge,/--pdf-landscape-turn|transform:rotate\(90deg\)/);
 assert.match(knowledge,/is-reader-fullscreen>\.el-dialog__header\{display:none\}/);
 assert.match(reader,/@dblclick.prevent="fitPage"/);
 assert.match(reader,/watch\(\(\)=>props.fullscreen/);
})
