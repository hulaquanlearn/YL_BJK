import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import * as THREE from 'three'
import {modelLoadingText} from '../src/utils/abb-model-loader.mjs'
import {robotEquipmentParts} from '../src/utils/abb-robot.mjs'
import {ref,computed} from 'vue'

function harness(){
 const text=fs.readFileSync(new URL('../src/components/agv/AbbRobotViewer.vue',import.meta.url),'utf8'),source=text.slice(text.indexOf('function toggleVisibility('),text.indexOf('function togglePot('))
 const model=new THREE.Group(),hidden=ref(new Set()),programRunning=ref(false),calls={created:0,receiving:0},ctx=vm.createContext({THREE,model,hidden,programRunning,plantEnabled:computed(()=>!hidden.value.has('feed-station')),plantLoading:ref(false),plantStatus:{},request:{},modelLoadingText,robotEquipmentParts,selected:ref(''),disposed:false,meshes:[],paint(){},fit(){},showReceivingPose(){calls.receiving++},disposeModel(){},registerMeshes(){},robotPlantEquipment:['feed-station','infrared-camera'].map(id=>({id,position:[0,0,0],create(){calls.created++;return new THREE.Group()}}))});vm.runInContext(source,ctx);return {ctx,model,hidden,programRunning,calls}
}
test('repeated preparation and concurrent loading reuse each plant assembly instead of leaving unhideable duplicate cameras',async()=>{
 const h=harness();await Promise.all([h.ctx.loadPlant('infrared-camera'),h.ctx.loadPlant('infrared-camera')]);await h.ctx.loadPlant('infrared-camera');await h.ctx.loadPlant('feed-station');await h.ctx.loadPlant('feed-station');assert.equal(h.model.children.length,2);assert.equal(h.calls.created,2)
 h.ctx.toggleVisibility('infrared-camera');assert.equal(h.model.getObjectByName('infrared-camera').visible,false);await h.ctx.loadPlant('infrared-camera');assert.equal(h.model.getObjectByName('infrared-camera').visible,false);h.ctx.toggleVisibility('infrared-camera');assert.equal(h.model.getObjectByName('infrared-camera').visible,true);assert.equal(h.model.children.length,2)
});
test('feeder visibility changes leave the shared camera box untouched and never change robot pose, even when paused',async()=>{
 const h=harness();await h.ctx.loadPlant('feed-station');await h.ctx.loadPlant('infrared-camera');h.ctx.toggleVisibility('infrared-camera');h.programRunning.value=true
 for(let i=0;i<4;i++){await h.ctx.togglePlant();assert.equal(h.model.getObjectByName('infrared-camera').visible,false);assert.equal(h.model.getObjectByName('feed-station').visible,!h.hidden.value.has('feed-station'))}
 assert.equal(h.calls.receiving,0);assert.equal(h.model.children.length,2);h.programRunning.value=false;await h.ctx.togglePlant();await h.ctx.togglePlant();assert.equal(h.calls.receiving,0)
});

test('IRC5 uses tool progress phases, keeps its own retry and clears the status on success',async()=>{
 const {ctx,model,hidden}=harness(),id='irc5-cabinet'
 ctx.robotPlantEquipment.push({id,url:'cabinet.glb',position:[0,0,0]})
 let notify,finish,fail
 ctx.loadAbbModel=(_,options)=>new Promise((resolve,reject)=>{notify=options.onProgress;finish=resolve;fail=reject})
 const pending=ctx.loadPlant(id)
 assert.equal(ctx.plantStatus[id].text,'正在连接IRC5 控制柜…')
 await Promise.resolve()
 notify({loaded:50,total:200})
 assert.equal(ctx.plantStatus[id].text,'IRC5 控制柜下载 25%')
 notify({loaded:1048576,total:0})
 assert.equal(ctx.plantStatus[id].text,'IRC5 控制柜已下载 1.0 MB')
 fail(new Error('offline'))
 await pending
 assert.equal(ctx.plantStatus[id].error,true)
 assert.ok(hidden.value.has(id))
 await ctx.loadPlant('feed-station')
 assert.equal(ctx.plantStatus[id].error,true)
 ctx.toggleVisibility(id)
 const retry=ctx.loadPlant(id)
 await Promise.resolve()
 notify({phase:'prepare'})
 assert.equal(ctx.plantStatus[id].text,'正在装配IRC5 控制柜…')
 finish(new THREE.Group())
 await retry
 assert.equal(ctx.plantStatus[id],undefined)
 assert.equal(model.getObjectByName(id).visible,true)
})
test('hiding a pending cabinet suppresses late errors and clearing it allows a fresh request',async()=>{
 const {ctx}=harness(),id='irc5-cabinet'
 ctx.robotPlantEquipment.push({id,url:'cabinet.glb',position:[0,0,0]})
 ctx.loadAbbModel=async()=>{throw Error('offline')}
 const pending=ctx.loadPlant(id)
 ctx.toggleVisibility(id)
 await pending
 assert.equal(ctx.plantStatus[id],undefined)
 assert.equal(ctx.plantLoading.value,false)
 ctx.loadAbbModel=async()=>new THREE.Group()
 ctx.toggleVisibility(id)
 await ctx.loadPlant(id)
 assert.equal(ctx.model.getObjectByName(id).visible,true)
})
