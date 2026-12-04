import test from 'node:test'
import assert from 'node:assert/strict'
import { createRenderer, h, KeepAlive, nextTick, ref } from 'vue'
import {createPullRefresh} from '../src/utils/pull-refresh.mjs'
import { appPullScrollTop, appPullTarget, provideAppPullRefresh, useAppPullRefresh } from '../src/app/pull-refresh.mjs'
const event=(x,y,extra={})=>({touches:[{clientX:x,clientY:y}],cancelable:true,preventDefault(){this.prevented=true},...extra})
function setup(options={}){const states=[];let calls=0;const gesture=createPullRefresh({refresh:()=>{calls++},change:s=>states.push(s),...options});return {gesture,states,calls:()=>calls}}
test('a downward pull at the top triggers once after release and settles',async()=>{const {gesture:g,states,calls}=setup();g.start(event(10,10));const move=event(10,170);g.move(move);assert.equal(move.prevented,true);assert.equal(states.at(-1).ready,true);assert.equal(calls(),0);await g.end();assert.equal(calls(),1);assert.deepEqual(states.at(-1),{distance:0,refreshing:false,ready:false});await g.end();assert.equal(calls(),1)})
test('short pulls, horizontal swipes, upward motion, multitouch and cancellation do not refresh',async()=>{for(const move of [event(0,70),event(160,30),event(0,-20),event(0,180,{touches:[{},{}]}),event(0,180,{cancelable:false})]){const {gesture:g,calls}=setup();g.start(event(0,0));g.move(move);await g.end();assert.equal(calls(),0)}const {gesture:g,calls}=setup();g.start(event(0,0));g.move(event(0,200));g.cancel();await g.end();assert.equal(calls(),0)})
test('scrolled pages and loading do not claim ordinary scrolling',async()=>{for(const options of [{scrollTop:()=>40},{blocked:()=>true}]){const {gesture:g,calls}=setup(options);g.start(event(0,0));const move=event(0,200);g.move(move);await g.end();assert.equal(calls(),0);assert.equal(move.prevented,undefined)}})
test('rechecks loading and scroll position during a gesture and on release',async()=>{let blocked=false,top=0;const {gesture:g,calls}=setup({blocked:()=>blocked,scrollTop:()=>top});g.start(event(0,0));g.move(event(0,200));blocked=true;await g.end();assert.equal(calls(),0);blocked=false;g.start(event(0,0));top=40;g.move(event(0,200));await g.end();assert.equal(calls(),0)})
test('pending refresh prevents duplicate gestures; failure settles and permits retry',async()=>{let reject;const {gesture:g,states}=setup({refresh:()=>new Promise((_,r)=>{reject=r})});g.start(event(0,0));g.move(event(0,200));const pending=g.end();assert.equal(states.at(-1).refreshing,true);g.start(event(0,0));g.move(event(0,200));await g.end();reject(Error('offline'));await assert.rejects(pending,/offline/);assert.equal(states.at(-1).refreshing,false);g.start(event(0,0));g.move(event(0,200));assert.equal(states.at(-1).ready,true)})
test('disposal prevents late UI updates and subsequent refreshes',async()=>{let resolve;const {gesture:g,states}=setup({refresh:()=>new Promise(r=>{resolve=r})});g.start(event(0,0));g.move(event(0,200));const pending=g.end();g.dispose();const count=states.length;resolve();await pending;g.start(event(0,0));g.move(event(0,200));await g.end();assert.equal(states.length,count)})

test('the shell gesture respects nested scroll and ignores editors and model surfaces',()=>{
 const root={scrollTop:0}
 const list={parentElement:root,scrollTop:42,closest:()=>null}
 const row={parentElement:list,closest:()=>null}
 const page={scrollingElement:{scrollTop:0}}
 assert.equal(appPullTarget(row),row)
 assert.equal(appPullTarget({nodeType:3,parentElement:row}),row)
 assert.equal(appPullTarget({closest:selector=>selector.includes('canvas') ? {} : null}),null)
 const modal={scrollTop:0},surface={scrollTop:0,parentElement:modal,contains:element=>element!==modal}
 const content={parentElement:surface,closest:()=>modal}
 assert.equal(appPullTarget(content,surface),content)
 assert.equal(appPullScrollTop(row,root,page),42)
 list.scrollTop=0
 assert.equal(appPullScrollTop(row,root,page),0)
 page.scrollingElement.scrollTop=60
 assert.equal(appPullScrollTop(row,root,page),60)
 assert.equal(appPullScrollTop(content,modal,null),0)
 modal.scrollTop=25
 assert.equal(appPullScrollTop(content,modal,null),25)
})

test('the active refresh follows tabs and cached pages without calling an old route',async()=>{
 const node=()=>({children:[],parent:null})
 function remove(item){
  const parent=item.parent
  if (!parent) return
  parent.children.splice(parent.children.indexOf(item),1)
  item.parent=null
 }
 const renderer=createRenderer({
  createElement:node,createText:node,createComment:node,setText:()=>{},setElementText:()=>{},patchProp:()=>{},
  insert(item,parent,anchor){remove(item);item.parent=parent;const index=parent.children.indexOf(anchor);parent.children.splice(index<0?parent.children.length:index,0,item)},
  remove,parentNode:item=>item.parent,nextSibling:item=>item.parent?.children[item.parent.children.indexOf(item)+1]
 })
 const tab=ref('warehouse'),calls=[]
 let active
 const warehouse={name:'Warehouse',setup(){useAppPullRefresh(()=>calls.push('warehouse'));return ()=>h('div')}}
 const usage={name:'Usage',setup(){useAppPullRefresh(()=>calls.push('usage'),{enabled:()=>tab.value==='usage',blocked:()=>true});return ()=>h('div')}}
 const app=renderer.createApp({setup(){
  active=provideAppPullRefresh()
  return ()=>h('main',[
   h(KeepAlive,null,{default:()=>tab.value==='warehouse'?h(warehouse):null}),h(usage)
  ])
 }})
 app.mount(node())
 assert.equal(active.value.blocked(),false)
 active.value.refresh()
 tab.value='usage';await nextTick()
 assert.equal(active.value.blocked(),true)
 tab.value='profile';await nextTick()
 assert.equal(active.value,null)
 tab.value='warehouse';await nextTick()
 active.value.refresh()
 assert.deepEqual(calls,['warehouse','warehouse'])
 app.unmount()
 assert.equal(active.value,null)
})
