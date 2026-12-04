const test=require('node:test'),assert=require('node:assert/strict'),express=require('express');
const C=require('../src/ai-channels');
const options={env:{DEEPSEEK_API_KEY:'private-deepseek',KNOWLEDGE_AI_MODEL:'deepseek-flash'},base:{provider:'deepseek',token:'private-deepseek',model:'deepseek-flash',visionEnabled:true,configuredOverride:false}};
test('all roles see only DeepSeek and removed GPT selections are rejected before egress',()=>{for(const role of ['admin','viewer','raw_grain','qu_making','brewing']){const user={id:2,role},choices=C.choices(user,'knowledge',options);assert.deepEqual(choices.choices.map(c=>c.id),['deepseek']);assert.ok(!JSON.stringify(choices).includes('private'));assert.throws(()=>C.resolve(user,'gpt','knowledge',options),{status:410});}assert.equal(C.gptSettings,undefined);assert.equal(C.testGpt,undefined);assert.equal(C.saveGpt,undefined);});
test('legacy global compatible configuration cannot change the default DeepSeek service',()=>{const result=C.resolve({role:'admin'},undefined,'robot',{...options,base:{provider:'openai-compatible',token:'private-other',model:'other',configuredOverride:true}});assert.equal(result.token,'private-deepseek');assert.equal(result.apiUrl,'https://api.deepseek.com/chat/completions');assert.equal(result.model,'deepseek-flash');});

test('legacy Mini knowledge chat omits display metadata while retaining its model and response', async t => {
 const app = express();
 app.use(express.json());
 app.use((req, _res, next) => { req.user = { id: 1, role: 'admin' }; next(); });
 app.use('/api', C.router(), C.middleware());
 app.post('/api/ai/chat', (_req, res) => {
  assert.equal(C.scopedSettings().channel, 'deepseek');
  res.json({ success: true, data: { answer: '维修资料', evidence: [{ sourceId: '7' }] } });
 });
 const server = app.listen(0, '127.0.0.1');
 await new Promise(resolve => server.once('listening', resolve));
 t.after(() => { server.close(); server.closeAllConnections(); });
 const base = 'http://127.0.0.1:' + server.address().port + '/api';
 const mini = { 'X-Client-Platform': 'miniprogram' };
 const metadata = (feature, headers) => fetch(base + '/ai/channels?feature=' + feature, { headers }).then(response => response.json());
 const miniKnowledge = await metadata('knowledge', mini);
 assert.equal(miniKnowledge.data.default, 'deepseek');
 assert.deepEqual(miniKnowledge.data.choices, []);
 assert.equal((await metadata('robot', mini)).data.choices[0].id, 'deepseek');
 assert.equal((await metadata('firePhoto', mini)).data.choices[0].id, 'deepseek');
 assert.equal((await metadata('knowledge', { 'X-Client-Platform': 'web' })).data.choices[0].id, 'deepseek');
 const send = (headers, body) => fetch(base + '/ai/chat', {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body)
 }).then(response => response.json());
 assert.deepEqual((await send(mini, {})).data, { answer: '维修资料', evidence: [{ sourceId: '7' }] });
 assert.equal((await send({ 'X-Client-Platform': 'android' }, {})).data.ai.id, 'deepseek');
 assert.equal((await send(mini, { context: { entryId: 7, revisionNo: 1 } })).data.ai.id, 'deepseek');
});

test('old client forged channel requests cannot reach a business handler for any model entry point',async t=>{const app=express();app.use(express.json());app.use((req,_res,next)=>{req.user={role:'admin'};next()});app.use('/api',C.middleware());let calls=0;app.use('/api',(_req,res)=>{calls++;res.json({success:true,data:{}})});app.use((error,_req,res,_next)=>res.status(error.status||500).json({msg:error.message}));const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>{server.close();server.closeAllConnections()});for(const endpoint of ['/ai/chat','/fire-inspection/photo-recognitions','/robot-program/connection-check','/robot-program/library/x/analyze','/robot-program/library/x/annotation-run'])for(const mode of ['header','body']){const response=await fetch('http://127.0.0.1:'+server.address().port+'/api'+endpoint,{method:'POST',headers:{'Content-Type':'application/json',...(mode==='header'?{'X-AI-Channel':'gpt'}:{})},body:JSON.stringify(mode==='body'?{aiProvider:'gpt'}:{})});assert.equal(response.status,410,endpoint+mode);}assert.equal(calls,0);});
