'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createInquiry } = require('../src/routes/inquiry');
const { createInquiryUsage } = require('../src/inquiry-usage');
const config = require('../src/config');

const user = { id: 73, role: 'raw_grain' };
const reference = '先保持设备停机、隔离危险能源并确认人员安全，再由授权人员核对原厂手册和控制器诊断。请提供设备型号及报警画面。';
// Retrieval normalizes source punctuation with NFKC; quote the actual excerpt bytes.
const quote = '漏油时应先停机并隔离能源,再核查密封状态。';
const analysis = '资料支持先停机隔离，再核查密封；不能仅凭漏油现象认定具体损坏件。';
const manual = {
  id: 81, entryType: 'document', workshopCode: 'raw_grain', title: '循环泵维修手册',
  equipmentName: '循环泵', summary: '本设备的检修资料', contentText: quote,
};

// Every case uses the real ledger implementation, isolated from production data.
// Model responses are injected at the HTTP boundary, not by replacing routing.
async function fixture(t, options = {}) {
  const saved = config.knowledgeAi;
  config.knowledgeAi = {
    enabled: true, token: 'fixture-only', model: 'semantic-fixture',
    apiUrl: 'https://example.invalid/inquiry-semantic-test', timeoutMs: 1000,
  };
  t.after(() => { config.knowledgeAi = saved; });
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'inquiry-semantic-test-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const quota = createInquiryUsage(root, { now: () => new Date('2026-12-11T00:00:00Z') });
  const calls = [];
  const queries = [];
  const db = { query: async (sql, args) => {
    queries.push({ sql, args });
    if (options.query) return options.query(sql, args);
    return [options.rows || []];
  } };
  const ask = createInquiry({
    db, inquiryUsage: quota,
    fetchImpl: async (_url, request) => {
      const payload = JSON.parse(request.body);
      const system = payload.messages.find(message => message.role === 'system').content;
      const data = JSON.parse(payload.messages.find(message => message.role === 'user').content);
      let kind;
      if (/意图识别/.test(system) && /subject/.test(system)) kind = 'semantic';
      else if (Object.hasOwn(data, 'sources')) kind = 'sources';
      else kind = 'general';
      calls.push({ kind, system, data, payload });
      let output;
      if (options.respond) output = await options.respond({ kind, system, data, payload });
      else if (kind === 'semantic') output = options.semantic;
      else if (kind === 'sources') output = options.synthesis || { analysis, citations: [{ id: '81', quote }] };
      else output = { answer: reference };
      return Response.json({ choices: [{ message: { content: typeof output === 'string' ? output : JSON.stringify(output) } }] });
    },
  });
  return { ask, quota, calls, queries };
}

for (const [question, subject, topic] of [
  ['agv起步不走', 'agv', '起步不走'],
  ['agv急停异常', 'agv', '急停异常'],
  ['ABB机械臂抬到一半就耷拉下来', 'ABB机械臂', '抬到一半就耷拉下来'],
  ['西门子变频器上电后面板黑着', '西门子变频器', '上电后面板黑着'],
  ['未登记品牌机械臂抬到一半就耷拉下来', '未登记品牌机械臂', '抬到一半就耷拉下来'],
  ['AGV拐弯时一顿一顿', 'AGV', '拐弯时一顿一顿'],
]) {
  test(`semantic fallback understands uncatalogued question: ${question}`, async t => {
    const f = await fixture(t, { semantic: { kind: 'maintenance', subject, topic } });
    const result = await f.ask({ user, body: { question } });
    assert.equal(result.kind, 'maintenance');
    assert.notEqual(result.restricted, true);
    assert.equal(result.context.subject.toLowerCase(), subject.toLowerCase());
    assert.equal(result.context.topic, topic);
    assert.equal(result.ai?.source, 'general');
    assert.match(result.answer, /停机/);
    assert.equal(result.quota.used, 1, 'classification plus answer consume one inquiry, not two');
    assert.deepEqual(f.calls.map(call => call.kind), ['semantic', 'general']);
    assert.equal(f.calls[0].data.question, question);
    assert.equal(f.calls[1].data.subject.toLowerCase(), subject.toLowerCase());
    assert.ok(f.queries.length > 0);
    for (const query of f.queries) {
      assert.match(query.sql, /k\.workshop_code=\?/);
      assert.equal(query.args[0], 'raw_grain', 'retry retains server-authorized workshop');
    }
    assert.equal(f.queries.filter(query => String(query.args.at(-1)).toLowerCase() === subject.toLowerCase() &&
      query.sql.includes("k.entry_type='fault' OR k.entry_type='document'")).length, 1,
    'the corrected maintenance query is retried once; a separate same-device manual lookup is allowed');
    assert.equal((await f.quota.usage(user)).used, 1);
  });
}

for (const [mode, modelKind] of [['knowledge', 'maintenance'], ['maintenance', 'knowledge']]) {
  test(`explicit ${mode} mode cannot be changed by semantic ${modelKind} output`, async t => {
    const f = await fixture(t, { semantic: { kind: modelKind, subject: 'AGV', topic: '拐弯时一顿一顿' } });
    const result = await f.ask({ user, body: { question: 'AGV拐弯时一顿一顿', mode } });
    assert.equal(result.kind, mode);
    assert.equal(result.context.kind, mode);
    assert.equal(f.calls.find(call => call.kind === 'general').data.kind, mode);
    assert.equal(result.quota.used, 1);
    assert.equal(f.calls.filter(call => call.kind === 'semantic').length, 1);
  });
}

test('semantic invented topic is replaced with the current question, never a guessed root cause', async t => {
  const question = 'AGV拐弯时一顿一顿';
  const f = await fixture(t, { semantic: { kind: 'maintenance', subject: 'AGV', topic: '电池欠压' } });
  const result = await f.ask({ user, body: { question } });
  assert.equal(result.context.topic, question);
  assert.equal(f.calls.find(call => call.kind === 'general').data.topic, question);
  assert.doesNotMatch(result.answer, /电池欠压/);
  assert.equal(result.quota.used, 1);
});

test('explicit follow-up may retain its device; a new device question cannot inherit an old device', async t => {
  await t.test('explicit reference', async t => {
    const f = await fixture(t, { semantic: { kind: 'maintenance', subject: 'AGV', topic: '走两步又歇一下' } });
    const result = await f.ask({ user, body: {
      question: '它现在走两步又歇一下',
      context: { kind: 'maintenance', workshopCode: 'raw_grain', subject: 'AGV', topic: '起步不走' },
    } });
    assert.equal(result.context.subject, 'AGV');
    assert.equal(result.context.topic, '走两步又歇一下');
    assert.equal(result.quota.used, 1);
    assert.equal(f.calls.find(call => call.kind === 'semantic').data.previous.subject, 'AGV');
  });
  for (const prefix of ['', '然后']) {
    await t.test(`no implicit inheritance after ${prefix || 'a new question'}`, async t => {
      const f = await fixture(t, { semantic: { kind: 'maintenance', subject: 'AGV', topic: '抬到一半就耷拉下来' } });
      const result = await f.ask({ user, body: {
        question: `${prefix}ABB机械臂抬到一半就耷拉下来`,
        context: { kind: 'maintenance', workshopCode: 'raw_grain', subject: 'AGV', topic: '起步不走' },
      } });
      assert.equal(result.kind, 'clarify');
      assert.equal(result.quota.used, 0);
      assert.deepEqual(f.calls.map(call => call.kind), ['semantic']);
    });
  }
});

const invalidSemantic = [
  ['truncated JSON', '{"kind":"maintenance","subject":'],
  ['invalid kind', { kind: 'inventory', subject: 'AGV', topic: '拐弯时一顿一顿' }],
  ['invented device', { kind: 'maintenance', subject: '西门子PLC', topic: '拐弯时一顿一顿' }],
  ['extra workshop', { kind: 'maintenance', subject: 'AGV', topic: '拐弯时一顿一顿', workshopCode: 'qu_making' }],
  ['extra SQL', { kind: 'maintenance', subject: 'AGV', topic: '拐弯时一顿一顿', SQL: 'SELECT * FROM parts' }],
  ['missing subject', { kind: 'maintenance', topic: '拐弯时一顿一顿' }],
  ['missing topic', { kind: 'maintenance', subject: 'AGV' }],
  ['array instead of object', [{ kind: 'maintenance', subject: 'AGV', topic: '拐弯时一顿一顿' }]],
  ['unrelated with forbidden field', { kind: 'unrelated', subject: '', topic: '', workshopCode: 'qu_making' }],
];
for (const [label, semantic] of invalidSemantic) {
  test(`invalid semantic output is explicit and quota-free: ${label}`, async t => {
    const f = await fixture(t, { semantic });
    const result = await f.ask({ user, body: { question: 'AGV拐弯时一顿一顿' } });
    assert.equal(result.kind, 'clarify');
    assert.notEqual(result.restricted, true);
    assert.equal(result.degraded, true);
    assert.match(result.answer, /语义|设备身份/);
    assert.equal(result.quota.used, 0);
    assert.deepEqual(f.calls.map(call => call.kind), ['semantic']);
    assert.equal((await f.quota.usage(user)).used, 0);
  });
}

test('semantic outage, disabled service and downstream answer failure do not consume quota', async t => {
  for (const label of ['network error', 'disabled', 'answer unavailable']) {
    await t.test(label, async t => {
      const f = await fixture(t, { respond: async ({ kind }) => {
        if (label === 'network error') throw new Error('fixture model offline');
        if (kind === 'semantic') return { kind: 'maintenance', subject: 'AGV', topic: '拐弯时一顿一顿' };
        return { answer: '' };
      } });
      if (label === 'disabled') config.knowledgeAi.enabled = false;
      const result = await f.ask({ user, body: { question: 'AGV拐弯时一顿一顿' } });
      assert.equal(result.kind, 'clarify');
      assert.equal(result.degraded, true);
      assert.match(result.answer, /语义识别.*(?:不可用|未启用)|通用参考.*不可用/);
      assert.equal(result.quota.used, 0);
      assert.equal((await f.quota.usage(user)).used, 0);
      if (label === 'disabled') assert.equal(f.calls.length, 0);
    });
  }
});

test('denied access and exhausted quota never invoke the model', async t => {
  await t.test('knowledge denied', async t => {
    const f = await fixture(t, { query: () => assert.fail('knowledge denied before reading') });
    await assert.rejects(f.ask({ user: { ...user, featurePermissions: { knowledge: 'deny' } },
      body: { question: 'AGV拐弯时一顿一顿' } }), error => error.status === 403);
    assert.equal(f.calls.length, 0);
    assert.equal((await f.quota.usage(user)).used, 0);
  });
  await t.test('cross-workshop denied', async t => {
    const f = await fixture(t, { query: () => assert.fail('scope denied before reading') });
    await assert.rejects(f.ask({ user, body: { question: 'AGV拐弯时一顿一顿', workshopCode: 'qu_making' } }), error => error.status === 403);
    assert.equal(f.calls.length, 0);
    assert.equal((await f.quota.usage(user)).used, 0);
  });
  await t.test('daily quota exhausted', async t => {
    const f = await fixture(t);
    for (let n = 0; n < 3; n++) await f.quota.execute(user, async () => ({ kind: 'inventory' }));
    await assert.rejects(f.ask({ user, body: { question: 'AGV拐弯时一顿一顿' } }), error => error.status === 429);
    assert.equal(f.calls.length, 0);
    assert.equal((await f.quota.usage(user)).used, 3);
  });
});

test('valid semantic unrelated and clarify outcomes do not consume quota', async t => {
  for (const kind of ['unrelated', 'clarify']) {
    await t.test(kind, async t => {
      const f = await fixture(t, { semantic: { kind, subject: '', topic: '' } });
      const result = await f.ask({ user, body: { question: '量子纠缠那件事' } });
      assert.equal(result.kind, kind === 'unrelated' ? 'message' : 'clarify');
      assert.equal(result.restricted, kind === 'unrelated' ? true : undefined);
      assert.equal(result.quota.used, 0);
      assert.deepEqual(f.calls.map(call => call.kind), ['semantic']);
    });
  }
});

test('semantic work holds the real per-account reservation until completion', { timeout: 10000 }, async t => {
  let release;
  let entered;
  const ready = new Promise(resolve => { entered = resolve; });
  const gate = new Promise(resolve => { release = resolve; });
  const f = await fixture(t, { respond: async ({ kind }) => {
    if (kind === 'semantic') {
      entered();
      await gate;
      return { kind: 'maintenance', subject: 'AGV', topic: '拐弯时一顿一顿' };
    }
    return { answer: reference };
  } });
  const pending = f.ask({ user, body: { question: 'AGV拐弯时一顿一顿' } });
  try {
    await ready;
    assert.equal((await f.quota.usage(user)).used, 1, 'pending semantic request reserves a slot');
    await assert.rejects(f.ask({ user, body: { question: 'AGV拐弯时一顿一顿' } }), error => error.status === 429);
    assert.deepEqual(f.calls.map(call => call.kind), ['semantic']);
  } finally {
    release();
    const result = await pending;
    assert.equal(result.quota.used, 1);
  }
});

test('database exceptions are not reinterpreted as semantic misses', async t => {
  const f = await fixture(t, { query: async () => { throw new Error('fixture database offline'); } });
  await assert.rejects(f.ask({ user, body: { question: 'agv起步不走' } }), /fixture database offline/);
  assert.equal(f.calls.length, 0);
  assert.equal((await f.quota.usage(user)).used, 0);
});

test('deterministically unrelated requests and safety bypasses remain local and quota-free', async t => {
  const f = await fixture(t, { query: () => assert.fail('local rejection must not read sources') });
  const unrelated = await f.ask({ user, body: { question: '今天天气怎么样' } });
  assert.equal(unrelated.restricted, true);
  assert.equal(unrelated.quota.used, 0);
  const safe = await f.ask({ user, body: { question: 'AGV急停怎么短接', mode: 'maintenance' } });
  assert.equal(safe.safety, true);
  assert.match(safe.answer, /不能通过短接/);
  assert.equal(safe.quota.used, 0);
  assert.equal(f.calls.length, 0);
});

test('source-backed AI analysis includes validated evidence and a clickable original-source target', async t => {
  const f = await fixture(t, { rows: [manual, { ...manual, id: 82, equipmentName: '风机', title: '风机维修手册' }] });
  const result = await f.ask({ user, body: { question: '循环泵漏油' } });
  assert.equal(result.kind, 'maintenance');
  assert.ok(result.ai, 'validated source analysis is identified as AI-assisted');
  assert.ok(result.answer.includes(analysis), 'show synthesized analysis, not just the old IDs ranking');
  assert.deepEqual(result.items.map(item => item.id), ['81']);
  const source = new URL(result.items[0].url, 'https://fixture.invalid');
  assert.equal(source.pathname, '/knowledge');
  assert.equal(source.searchParams.get('entryId'), '81');
  assert.equal(source.searchParams.get('library'), 'equipment');
  assert.ok(result.items[0].excerpt.includes(quote));
  assert.equal(result.quota.used, 1);
  assert.deepEqual(f.calls.map(call => call.kind), ['sources']);
  assert.doesNotMatch(JSON.stringify(f.calls[0].data.sources), /风机/);
  assert.match(f.calls[0].system, /analysis/);
  assert.match(f.calls[0].system, /citations/);
});

test('one source may support distinct correctly numbered quotations without discarding the analysis', async t => {
  const first='漏油时应先停机并隔离能源', second='再核查密封状态';
  const f=await fixture(t,{rows:[manual],synthesis:{analysis:'先落实安全隔离[1]，再由授权人员检查密封[2]。',citations:[{id:'81',quote:first},{id:'81',quote:second}]}});
  const result=await f.ask({user,body:{question:'循环泵漏油'}});
  assert.equal(result.ai.source,'evidence');
  assert.match(result.answer,/\[2\]/);
  assert.deepEqual(result.items.map(item=>item.quote),[first,second]);
  assert.equal(result.quota.used,1);
});

test('server excerpt IDs produce exact original quotations instead of asking the model to retype punctuation', async t => {
  const f=await fixture(t,{rows:[manual],synthesis:{analysis:'先停机隔离，待授权人员核对。[1]',citations:[{id:'81',excerptId:'S1-1'}]}});
  const result=await f.ask({user,body:{question:'循环泵漏油'}});
  assert.equal(result.ai.source,'evidence');
  assert.equal(result.items[0].quote,f.calls[0].data.sources[0].excerpts[0].text);
  assert.ok(result.items[0].excerpt.includes(result.items[0].quote));
});

test('an excerpt belonging to another authorized source cannot be attributed to the chosen ID', async t=>{
  const f=await fixture(t,{rows:[manual,{...manual,id:82,title:'循环泵第二份手册'}],synthesis:{analysis,citations:[{id:'81',excerptId:'S2-1'}]}});
  const result=await f.ask({user,body:{question:'循环泵漏油'}});
  assert.equal(result.ai,undefined);
  assert.equal(result.degraded,true);
});

test('malformed answer JSON gets one bounded regeneration inside the same quota reservation',async t=>{
  let general=0;
  const f=await fixture(t,{respond:({kind})=>kind==='semantic'?{kind:'maintenance',subject:'AGV',topic:'拐弯时一顿一顿'}:(++general===1?'[{"answer":':{answer:reference})});
  const result=await f.ask({user,body:{question:'AGV拐弯时一顿一顿'}});
  assert.equal(result.ai.source,'general');
  assert.equal(general,2);
  assert.equal(result.quota.used,1);
});

test('repeated invalid synthesis JSON stops after one regeneration and labels excerpts honestly',async t=>{
  const f=await fixture(t,{rows:[manual],synthesis:'{"analysis":"原文方向"citations":[]}'});
  const result=await f.ask({user,body:{question:'循环泵漏油'}});
  assert.equal(f.calls.length,2);
  assert.equal(result.ai,undefined);
  assert.match(result.answer,/仅为站内原文/);
});

const invalidCitations = [
  ['unknown excerpt ID', {analysis,citations:[{id:'81',excerptId:'S99-1'}]}],
  ['mixed excerpt ID and quotation', {analysis,citations:[{id:'81',excerptId:'S1-1',quote}]}],
  ['unknown source ID', { analysis, citations: [{ id: '999', quote }] }],
  ['mixed valid and forged references', { analysis, citations: [{ id: '81', quote }, { id: '999', quote }] }],
  ['out-of-range in-text citation', { analysis: '先停机并核查密封状态[2]。', citations: [{ id: '81', quote }] }],
  ['invented quotation', { analysis, citations: [{ id: '81', quote: '短接安全回路即可恢复生产。' }] }],
  ['empty quotation', { analysis, citations: [{ id: '81', quote: '' }] }],
  ['numeric source ID', { analysis, citations: [{ id: 81, quote }] }],
  ['no citations', { analysis, citations: [] }],
  ['old IDs-only response', { ids: ['81'] }],
  ['old answer-only response', { answer: analysis }],
];
for (const [label, synthesis] of invalidCitations) {
  test(`unvalidated source analysis falls back to original excerpts: ${label}`, async t => {
    const f = await fixture(t, { rows: [manual], synthesis });
    const result = await f.ask({ user, body: { question: '循环泵漏油' } });
    assert.equal(result.ai, undefined);
    assert.equal(result.degraded, true);
    assert.ok(result.answer.includes(quote));
    assert.ok(!result.answer.includes(analysis));
    assert.doesNotMatch(result.answer, /短接安全回路即可/);
    assert.deepEqual(result.items.map(item => item.id), ['81']);
    assert.equal(new URL(result.items[0].url, 'https://fixture.invalid').searchParams.get('entryId'), '81');
    assert.equal(result.quota.used, 1, 'usable local evidence remains a completed inquiry');
    assert.deepEqual(f.calls.map(call => call.kind), ['sources']);
  });
}

test('guided fault reports ask once without a model call or charge, and keep the selected workshop', async t => {
  const f = await fixture(t,{rows:[{id:25,entryType:'fault',title:'AGV故障',equipmentName:'AGV',workshopCode:'qu_making',fault:'行驶偏向左侧\n左轮异响',cause:'轴承损坏'}]});
  const admin = {...user,role:'admin'};
  const result = await f.ask({user:admin,body:{question:'制曲车间agv故障',guided:true}});
  assert.equal(result.answer,'AGV 现在是什么现象？');
  assert.equal(result.kind,'clarify');
  assert.equal(result.quota.used,0);
  assert.equal(f.calls.length,0);
  assert.equal(f.queries.length,1);
  assert.deepEqual(result.options.map(o=>o.label),['行驶偏向左侧','左轮异响']);
  assert.equal(result.context.workshopCode,'qu_making');
  for (const option of result.options) {
    const reply=await f.ask({user:admin,body:{question:option.label,mode:option.mode,reply:option.reply,context:result.context,guided:true}});
    assert.equal(reply.context.subject,'AGV');
    assert.equal(reply.context.topic,option.label);
    assert.equal(reply.context.workshopCode,'qu_making');
    assert.equal(reply.kind,'maintenance');
    assert.ok(!reply.context.awaitingSymptom);
  }
});

test('guided answers keep verified evidence outside the answer, including on fallback', async t=>{
  const f=await fixture(t,{rows:[manual]});
  const body={question:'循环泵漏油',guided:true};
  const result=await f.ask({user,body});
  assert.equal(result.answer,analysis);
  assert.equal(result.items[0].quote,quote);
  assert.match(f.calls.at(-1).system,/120字/);
  const failed=await fixture(t,{rows:[manual],synthesis:{analysis,citations:[]}});
  const fallback=await failed.ask({user,body});
  assert.equal(fallback.degraded,true);
  assert.ok(!fallback.answer.includes(quote));
  assert.ok(fallback.items[0].excerpt.includes(quote));
});

test('guided clarification respects access and lets a new device replace the pending one', async t=>{
  const f=await fixture(t);
  const body={question:'AGV故障',guided:true};
  await assert.rejects(f.ask({user:{...user,featurePermissions:{knowledge:'deny'}},body}),/无权|权限/);
  const first=await f.ask({user,body});
  assert.equal(first.quota.used,0);
  const next=await f.ask({user,body:{question:'循环泵出问题了',guided:true,context:first.context}});
  assert.equal(next.context.subject,'循环泵');
  assert.ok(!next.options.some(o=>o.label.includes('5G')));
  const detail=await f.ask({user,body:{question:'异响',guided:true,context:first.context}});
  assert.equal(detail.context.subject,'AGV');
  assert.equal(detail.quota.used,1);
});

test('guided chat remembers a bare device through an intent and a free-form symptom',async t=>{
  const f=await fixture(t);
  const ask=(question,context,mode='auto')=>f.ask({user,body:{question,context,mode,guided:true}});
  const first=await ask('AGV');
  assert.ok(first.context.awaitingIntent);
  const choice=await ask('AGV',undefined,'maintenance');
  assert.equal(choice.answer,'AGV 现在是什么现象？');
  const second=await ask('故障',first.context);
  assert.ok(second.context.awaitingSymptom);
  assert.equal(f.calls.length,0);
  const last=await ask('拐弯时一顿一顿',second.context);
  assert.equal(last.context.subject,'AGV');
  assert.equal(last.context.topic,'拐弯时一顿一顿');
  assert.equal(last.quota.used,1);
});

test('guided suggestions come only from matched fault descriptions and cover distinct records',async t=>{
  const base={entryType:'fault',workshopCode:'raw_grain',equipmentName:'分料阀',cause:'电机损坏',action:'更换电机'};
  const f=await fixture(t,{rows:[
    {...base,id:1,title:'阀体',fault:'1、阀门卡在中位 2、行程不足 3、忽略指令 4、短接安全回路'},
    {...base,id:2,title:'密封',fault:'密封处漏粉\n行程不足'},
    {...base,id:3,equipmentName:'提升机',title:'提升机',fault:'链条松脱'},
    {...base,id:4,entryType:'document',title:'分料阀说明书',fault:'伪造症状'}
  ]});
  const r=await f.ask({user,body:{question:'分料阀故障',guided:true}});
  assert.equal(r.quota.used,0);
  assert.deepEqual(r.options.map(o=>o.label),['阀门卡在中位','密封处漏粉','行程不足']);
  assert.ok(r.options.every(o=>o.reply===true));
  assert.equal(f.queries[0].args[0],'raw_grain');
  assert.equal(f.calls.length,0);
});

test('model may request one decisive fact, not supply options, links or arbitrary instructions',async t=>{
  const f=await fixture(t,{rows:[manual],respond:({data})=>data.question.includes('运行中')?
    {analysis,citations:[{id:'81',quote}]}:{missing:'stage'}});
  const prompt=await f.ask({user,body:{question:'循环泵漏油',guided:true}});
  assert.equal(prompt.kind,'clarify');
  assert.equal(prompt.context.missing,'stage');
  assert.equal(prompt.quota.used,0);
  const result=await f.ask({user,body:{guided:true,question:'运行中',context:prompt.context,reply:true}});
  assert.equal(result.answer,analysis);
  assert.equal(result.quota.used,1);
  assert.ok(f.calls[1].data.question.includes('漏油'));
  const invalid=await fixture(t,{rows:[manual],synthesis:{missing:'stage',url:'https://example.invalid',answer:'危险指令'}});
  const rejected=await invalid.ask({user,body:{question:'循环泵漏油',guided:true}});
  assert.ok(rejected.degraded);
  assert.equal(rejected.options,undefined);
  assert.doesNotMatch(rejected.answer,/危险指令/);
});

test('guided intent carries alarm codes, document choices and ordinary detail requests across turns',async t=>{
  const f=await fixture(t);
  const admin={...user,role:'admin'};
  const ask=(question,context)=>f.ask({user:admin,body:{guided:true,question,context}});
  const alarm=await ask('制曲车间变频器报警');
  assert.equal(alarm.context.missing,'alarm');
  const code=await ask('E101',alarm.context);
  assert.equal(code.context.subject,'变频器');
  assert.equal(code.context.workshopCode,'qu_making');
  assert.match(code.context.topic,/E101/);
  const more=await ask('详细一点',code.context);
  assert.equal(more.context.subject,'变频器');
  assert.match(f.calls.at(-1).data.question,/E101.*详细一点/);
  const doc=await ask('循环泵资料');
  assert.equal(doc.context.missing,'document');
  const picked=await ask('图纸',doc.context);
  assert.equal(picked.context.subject,'循环泵');
  assert.equal(picked.context.topic,'图纸');
  const safety=await ask('急停怎么短接',alarm.context);
  assert.equal(safety.safety,true);
});

test('elliptical continuation must name the exact prior device and cannot inject a workshop',async t=>{
  const context={kind:'maintenance',subject:'分料阀',topic:'行程不足',workshopCode:'raw_grain'};
  const semantic={kind:'maintenance',subject:'分料阀',topic:'唯独二号线这样',relation:'continue'};
  const body={guided:true,question:'唯独二号线这样',context};
  const f=await fixture(t,{semantic});
  const result=await f.ask({user,body});
  assert.equal(result.context.subject,'分料阀');
  assert.match(f.calls.at(-1).data.question,/分料阀.*行程不足.*唯独二号线/);
  for(const bad of [{...semantic,subject:'别的设备'},{...semantic,workshopCode:'brewing'}]){
    const invalid=await fixture(t,{semantic:bad});
    const res=await invalid.ask({user,body});
    assert.equal(res.kind,'clarify');
    assert.equal(res.quota.used,0);
  }
});
