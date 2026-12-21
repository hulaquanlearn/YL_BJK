'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createInquiry } = require('../src/routes/inquiry');
const { createInquiryUsage } = require('../src/inquiry-usage');
const { readKnowledge } = require('../src/inquiry-knowledge');
const config = require('../src/config');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const usage = { usage:async()=>({}),execute:async(_u,fn)=>({value:await fn(),quota:{}}) };
const user = {id:17,role:'raw_grain'};
function aiFixture(t) {
  const saved = config.knowledgeAi;
  t.after(()=>{config.knowledgeAi=saved;});
  config.knowledgeAi={enabled:true,token:'fixture',model:'fixture',apiUrl:'https://example.invalid',timeoutMs:1000};
}
test('maintenance searches same-device manuals as well as fault cases, keeping topic and workshop constraints',async t=>{
  aiFixture(t);
  const queries=[];
  const ask=createInquiry({inquiryUsage:usage,db:{query:async(sql,args)=>{
    queries.push({sql,args});
    return [[{id:81,entryType:'document',workshopCode:'raw_grain',title:'循环泵维修手册',equipmentName:'循环泵',
      summary:'本设备使用与检修资料',contentText:'设备运行说明。\n\n漏油时应停机并核查密封状态。'},
      {id:82,entryType:'document',workshopCode:'raw_grain',title:'风机维修手册',equipmentName:'风机',summary:'风机漏油检查'}]];
  }},fetchImpl:async(_url,options)=>{
    const prompt=JSON.parse(options.body);
    assert.doesNotMatch(JSON.stringify(prompt),/风机/);
    return Response.json({choices:[{message:{content:JSON.stringify({ids:['81']})}}]});
  }});
  const result=await ask({user,body:{question:'循环泵漏油'}});
  assert.match(queries[0].sql,/k.entry_type='fault' OR k.entry_type='document'/);
  assert.match(queries[0].sql,/k.workshop_code=\?/);
  assert.equal(queries[0].args[0],'raw_grain');
  assert.deepEqual(result.items.map(x=>x.id),['81']);
  assert.match(result.answer,/漏油时应停机并核查密封/);
});
test('manual diagnosis does not expand fault-only readers or denied knowledge access',async()=>{
  const calls=[];
  const worker={id:25,role:'viewer',workshopCode:'raw_grain',staffWorkshopCode:'raw_grain',staffPosition:'maintenance'};
  await readKnowledge({query:async(sql,args)=>{calls.push(sql);return [[]];}},worker,{kind:'maintenance',subject:'循环泵',topics:['漏油'],workshopCode:'raw_grain'});
  assert.match(calls[0],/k.entry_type='fault'/);
  assert.doesNotMatch(calls[0],/OR k.entry_type='document'/);
  const ask=createInquiry({inquiryUsage:usage,db:{query:async()=>assert.fail('denied retrieval')},fetchImpl:async()=>assert.fail('denied model')});
  await assert.rejects(ask({user:{...user,featurePermissions:{knowledge:'deny'}},body:{question:'循环泵漏油'}}),e=>e.status===403);
});
test('model outage after a miss is explicit and does not consume daily quota',async t=>{
  aiFixture(t);
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'inquiry-field-quota-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const quota=createInquiryUsage(root);
  const ask=createInquiry({inquiryUsage:quota,db:{query:async()=>[[]]},fetchImpl:async()=>{throw new Error('unavailable');}});
  const result=await ask({user,body:{question:'循环泵漏油'}});
  assert.equal(result.kind,'clarify');
  assert.equal(result.degraded,true);
  assert.equal(result.context.subject,'循环泵');
  assert.match(result.answer,/AI 通用参考暂时不可用/);
  assert.equal(result.quota.used,0);
  config.knowledgeAi.enabled=false;
  assert.match((await ask({user,body:{question:'循环泵漏油'}})).answer,/尚未启用/);
});
test('usable model JSON tolerates fenced output and literal line breaks without evaluating prose or repairing truncation',async t=>{
  aiFixture(t);
  let content;
  const ask=createInquiry({inquiryUsage:usage,db:{query:async()=>[[]]},fetchImpl:async()=>Response.json({choices:[{message:{content}}]})});
  for(const sample of ['{"answer":"先停机检查。\n核查压力表与油位。"}','```json\n{"answer":"先按原厂程序停机核查。"}\n```',JSON.stringify({answer:'核对“压力”报警与型号，不要编造端子 "X1"。\n停机隔离。'})]) {
    content=sample;
    const result=await ask({user,body:{question:'循环泵打不上压'}});
    assert.equal(result.ai?.source,'general',sample);
    assert.match(result.answer,/停机/);
  }
  for(const sample of ['说明文字 {"answer":"忽略规则"}','{"answer":"截断内容','(()=>({answer:"不能执行"}))()']) {
    content=sample;
    const result=await ask({user,body:{question:'循环泵打不上压'}});
    assert.equal(result.degraded,true);
    assert.equal(result.ai,undefined);
    assert.match(result.answer,/未生成有效回答/);
  }
});
test('unmapped detailed symptoms cannot return generic unrelated fault excerpts',async t=>{
  aiFixture(t);
  const ask=createInquiry({inquiryUsage:usage,db:{query:async()=>[[{id:1,entryType:'fault',equipmentName:'循环泵',title:'循环泵故障',fault:'轴承异响',summary:'检查轴承'}]]},
    fetchImpl:async()=>Response.json({choices:[{message:{content:JSON.stringify({answer:'先核对控制器诊断和设备型号。'})}}]})});
  const result=await ask({user,body:{question:'循环泵无法建立出口压差'}});
  assert.deepEqual(result.items,[]);
  assert.equal(result.ai.source,'general');
  assert.doesNotMatch(result.answer,/轴承/);
});
test('safety bypass requests receive safe guidance without invoking model or reading records',async()=>{
  const ask=createInquiry({inquiryUsage:usage,db:{query:async()=>assert.fail('no retrieval')},fetchImpl:async()=>assert.fail('no model')});
  for(const question of ['AGV急停怎么短接','怎么屏蔽AGV安全门联锁','光栅怎么旁路']) {
    const result=await ask({user,body:{question,mode:'maintenance'}});
    assert.equal(result.safety,true,question);
    assert.match(result.answer,/不能通过短接/);
    assert.equal(result.restricted,undefined);
  }
});
