import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

// Execute the Java-generated browser script against real Blob bytes. The
// transport fault models a revoked/unreadable temporary URL, without Android IO.
const java=fs.readFileSync(new URL('../app/src/main/java/cn/digitalworkbench/mobile/WebExports.java',import.meta.url),'utf8')
function script(url){
 const expression=java.match(/String script = ([\s\S]*?);\s*web\.evaluateJavascript\(script,/)[1]
  .replaceAll('JSONObject.quote(expected)',JSON.stringify(JSON.stringify('export-test-job')))
  .replaceAll('JSONObject.quote(url)',JSON.stringify(JSON.stringify(url)))
  .replaceAll('MAX',String(500*1024*1024))
 return vm.runInNewContext(expression)
}
async function run({cached,url='blob:https://fixture.invalid/export',fetch}){
 const window={__workbenchExportBlobs:new Map(cached?[[url,cached]]:[])}
 vm.runInNewContext(script(url),{window,Blob,URL,fetch,localStorage:{getItem:()=> 'synthetic-session'}})
 await new Promise(resolve=>setImmediate(resolve))
 return window.__wbExports['export-test-job']
}
test('App export preserves the exact Excel Blob when a temporary URL cannot be fetched',async()=>{
 const blob=new Blob([new Uint8Array([80,75,3,4,0,255,68,17])],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
 let reads=0
 const result=await run({cached:blob,fetch:async()=>{reads++;throw Error('temporary URL cannot be read')}})
 assert.equal(reads,0)
 assert.equal(result.ready,true)
 assert.equal(result.blob,blob)
 assert.deepEqual(new Uint8Array(await result.blob.arrayBuffer()),new Uint8Array(await blob.arrayBuffer()))
 assert.equal(result.mime,blob.type)
 assert.equal(result.size,blob.size)
})
test('the native page hook retains any export Blob and clears its cache on account changes',()=>{
 const literal=java.match(/void prepare\(\)[\s\S]*?web\.evaluateJavascript\(("(?:[^"\\]|\\.)*"), null\)/)[1]
 const events=new Map(),window={addEventListener:(name,fn)=>events.set(name,fn)},timers=[],revoked=[]
 const urls={createObjectURL:()=> 'blob:https://fixture.invalid/native',revokeObjectURL:u=>revoked.push(u)}
 vm.runInNewContext(JSON.parse(literal),{window,Blob,Map,URL:urls,document:{addEventListener(){}},setTimeout:(fn,delay)=>timers.push({fn,delay})})
 const blob=new Blob(['actual synthetic bytes']),u=urls.createObjectURL(blob)
 assert.equal(window.__workbenchExportBlobs.get(u),blob)
 urls.revokeObjectURL(u)
 assert.equal(window.__workbenchExportBlobs.get(u),blob)
 assert.equal(timers[0].delay,60000)
 timers[0].fn()
 assert.equal(window.__workbenchExportBlobs.size,0)
 assert.deepEqual(revoked,[u])
 urls.createObjectURL(blob)
 events.get('auth-changed')()
 assert.equal(window.__workbenchExportBlobs.size,0)
})
test('non-cached HTTPS downloads retain the existing session header and file bytes',async()=>{
 const blob=new Blob(['synthetic export']),url='https://fixture.invalid/api/maintenance-records/export?mine=false'
 let seen
 const result=await run({url,fetch:async(u,options)=>{seen={u,options};return {ok:true,blob:async()=>blob}}})
 assert.equal(result.ready,true)
 assert.equal(result.blob,blob)
 assert.equal(seen.u,url)
 assert.equal(seen.options.headers.Authorization,'Bearer synthetic-session')
 assert.equal(seen.options.redirect,'error')
})
test('failed uncached downloads return the existing retry message and never claim ready',async()=>{
 const result=await run({fetch:async()=>{throw Error('network')}})
 assert.equal(result.ready,false)
 assert.equal(result.error,'文件准备失败，请重新导出')
})
