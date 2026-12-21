import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import realAxios from 'axios'
const pending=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return{promise,resolve,reject}}
const tick=()=>new Promise(r=>setImmediate(r))
function client(file,name){let token='A',http;const reads=[],effects=[];const axios={...realAxios,create(opts){http=realAxios.create({...opts,adapter:config=>{const p=pending();reads.push({...p,config});return p.promise}});return http}};const code=fs.readFileSync(new URL('../src/api/'+file,import.meta.url),'utf8').replace(/^import .*$/gm,'').replace(/export /g,'');vm.runInNewContext(code,{axios,Blob,getToken:()=>token,clearSession(){effects.push('logout');token=''},ElMessage:{error:m=>effects.push(m)},location:{assign:p=>effects.push(p)},clientPlatform:()=> 'web',URL,setTimeout});return{http,reads,effects,switch(v='B'){token=v},token:()=>token}}
for(const [file,name]of [['office.js','office']]){
 test(name+' cancels old successes and old 401s after account switch or logout',async()=>{for(const next of ['B',''])for(const fail of [false,true]){const f=client(file,name),result=f.http.get('/records');await tick();f.switch(next);const config=f.reads[0].config;if(fail)f.reads[0].reject({config,response:{status:401,data:{msg:'old'}}});else f.reads[0].resolve({config,status:200,data:{owner:'A'}});await assert.rejects(result,e=>realAxios.isCancel(e));assert.equal(f.token(),next);assert.deepEqual(f.effects,[])}})
 test(name+' rechecks the session after Blob decoding and still handles current 401',async()=>{const f=client(file,name),body=pending(),blob=new Blob(['{}']);blob.text=()=>body.promise;const result=f.http.get('/export');await tick();f.reads[0].reject({config:f.reads[0].config,response:{status:401,data:blob}});await tick();f.switch();body.resolve('{"msg":"expired"}');await assert.rejects(result,e=>realAxios.isCancel(e));assert.deepEqual(f.effects,[]);const current=client(file,name),r=current.http.get('/records');await tick();current.reads[0].reject({config:current.reads[0].config,response:{status:401,data:{msg:'expired'}}});await assert.rejects(r);assert.equal(current.token(),'');assert.ok(current.effects.includes('/login'))})
 test(name+' keeps current successful writes and honors external cancellation',async()=>{const f=client(file,name),r=f.http.post('/reports',{note:'current'});await tick();const config=f.reads[0].config;assert.equal(config.headers.Authorization,'Bearer A');f.reads[0].resolve({config,status:200,data:{success:true}});assert.equal((await r).success,true);const c=f.http.get('/cancel');await tick();f.reads[1].reject(new realAxios.CanceledError('user canceled'));await assert.rejects(c,e=>realAxios.isCancel(e));assert.deepEqual(f.effects,[])})
 test(name+' never dispatches an operation confirmed under an earlier session',async()=>{
  const f=client(file,name),request=f.http.delete('/records/5',{expectedSessionToken:'A'})
  f.switch('B')
  await assert.rejects(request,e=>realAxios.isCancel(e))
  assert.deepEqual(f.reads,[])
  assert.deepEqual(f.effects,[])
 })
}
