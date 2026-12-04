const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { parseInquiry, identifyTopic } = require('../src/inquiry-intent');
const { includesTerm } = require('../src/inquiry-knowledge');
const { createInquiry, createRouter } = require('../src/routes/inquiry');
const { createInquiryUsage } = require('../src/inquiry-usage');
const config = require('../src/config');

const administrator = { id:13, role:'admin' };
const rawManager = { id:17, role:'raw_grain' };
const rawWorker = { id:25, role:'viewer', workshopCode:'raw_grain',staffWorkshopCode:'raw_grain',staffPosition:'employee' };
const testUsage = {
  usage: async () => ({}),
  execute: async (_user,answer) => ({value:await answer(),quota:{}})
};

test('whole current subject takes priority over history across machine names and model formats', () => {
  const previous = { kind:'maintenance', subject:'潜伏式AGV', topic:'无法上电' };
  for (const [question, kind, subject] of [
    ['刮板机','clarify','刮板机'],
    ['螺旋输送机','clarify','螺旋输送机'],
    ['刮板机说明书在哪？','knowledge','刮板机'],
    ['那 刮板机有图吗','knowledge','刮板机'],
    ['刮板机有接线图吗','knowledge','刮板机'],
    ['刮板机还有哪些资料','knowledge','刮板机'],
    ['刮板机下一步该怎么检查','maintenance','刮板机'],
    ['什么是空气压缩机','knowledge','空气压缩机'],
    ['翻板阀有哪些备件','inventory','翻板阀'],
    ['我这里的循环泵一开就跳闸','maintenance','循环泵'],
    ['ABB ACS580 报 F001','maintenance','ABB ACS580'],
    ['那 500007058 还有多少','inventory','500007058'],
    ['那 500007058 库存还剩几个','inventory','500007058'],
    ['那智机器人有图吗','knowledge','那智机器人'],
  ]) {
    const result = parseInquiry(question,'auto',previous);
    assert.equal(result.kind,kind,question);
    assert.equal(result.subject,subject,question);
    assert.equal(result.followUp,undefined,question);
  }
  for (const question of ['那还有图吗','它的说明书','有图吗','它怎么保养','还是不行']) {
    const result = parseInquiry(question,'auto',previous);
    assert.equal(result.followUp,true,question);
    assert.equal(result.subject,previous.subject,question);
  }
  for (const [question,kind] of [
    ['具体在哪个库位？','inventory'],['库存还剩几个？','inventory'],['还有哪些资料？','knowledge'],
    ['下一步该怎么检查？','maintenance'],['检查后还是不行','maintenance'],['这个型号该怎么排查','maintenance']
  ]) {
    const result = parseInquiry(question,'auto',previous);
    assert.equal(result.kind,kind,question);
    assert.equal(result.followUp,true,question);
    assert.equal(result.subject,previous.subject,question);
    if (kind === 'maintenance') assert.equal(result.topic,previous.topic,question);
  }
  const newSymptom = parseInquiry('它现在开始漏油','auto',previous);
  assert.equal(newSymptom.subject,previous.subject);
  assert.deepEqual(identifyTopic(newSymptom.topic),['漏油','渗油']);
  assert.equal(parseInquiry('它和叉车都漏油','auto',previous).followUp,undefined);
  assert.deepEqual(identifyTopic(parseInquiry('ABB ACS580 报 F001').topic),['F001']);
  assert.ok(identifyTopic('图纸').includes('电路图'));
  assert.ok(identifyTopic('说明书').includes('手册'));
  assert.deepEqual(identifyTopic('接线图'),['接线图']);
  assert.equal(parseInquiry('有图吗').subject,'');
  assert.equal(parseInquiry('今天股市走势').reason,'off-topic');
  assert.equal(includesTerm('型号：ACS580-01','ACS580'),false);
  assert.equal(includesTerm('型号：ACS580','ACS580'),true);
});

function ledgerFixture() {
  const calls = [];
  const inventory = {
    readInventoryFilters: async () => ({ areas:['五粮货区','蒸糠工段'],shelfMap:{ 五粮货区:['4号'],蒸糠工段:['4号'] } }),
    readPartsPage: async (filters,exact) => {
      calls.push({filters,exact});
      const workshops = filters.workshopCode ? [filters.workshopCode] : ['raw_grain','qu_making'];
      const rows = workshops.map((workshopCode,index) => ({id:index+1, materialCode:'502000268',
        materialDesc:'测试备件', totalStock:7-index, unit:'个', workshopCode, locationType:'free_text',
        locationNote:'现场机旁柜', price:88}));
      return {rows,total:rows.length};
    },
    inventoryMetrics: async (filters,exact) => {
      calls.push({filters,exact});
      return {partTypes:20,lowStock:2,unitTotals:[{unit:'个',total:27},{unit:'套',total:4}]};
    }
  };
  return { inventory, calls };
}

test('inventory resolves full material codes, scope, location clarification and per-unit totals directly from ledger', async () => {
  const { inventory, calls } = ledgerFixture();
  let modelCalls = 0;
  const ask = createInquiry({inventory,inquiryUsage:testUsage,fetchImpl:async () => { modelCalls++; }});
  await assert.rejects(ask({user:rawManager,body:{question:'制曲车间库存总量'}}),{status:403});
  await assert.rejects(ask({user:rawManager,body:{question:'全部车间库存总量'}}),{status:403});
  await assert.rejects(ask({user:rawWorker,body:{question:'库存总量',workshopCode:'qu_making'}}),{status:403});
  await assert.rejects(ask({user:rawWorker,body:{question:'离心泵说明书'}}),{status:403});
  const result = await ask({user:rawWorker,body:{question:'502000268还有多少库存'}});
  assert.equal(result.workshopCode,'raw_grain');
  assert.deepEqual(calls.at(-1).exact,{code:'502000268'});
  assert.equal(result.items[0].quantity,7);
  assert.equal(result.items[0].price,undefined);
  const follow = await ask({user:rawWorker,body:{question:'那还有多少库存',context:result.context}});
  assert.equal(follow.items[0].code,result.items[0].code);
  const broad = await ask({user:administrator,body:{question:'查询5号货架',workshopCode:'qu_making'}});
  assert.match(broad.answer,/按文字登记/);
  const ambiguity = await ask({user:administrator,body:{question:'查4号货架第2层有什么库存'}});
  assert.deepEqual(ambiguity.options.map(option=>option.area),['五粮货区','蒸糠工段']);
  await ask({user:administrator,body:{question:'查4号货架第2层有什么库存',...ambiguity.options[0]}});
  assert.equal(calls.at(-1).filters.workshopCode,'');
  assert.equal(calls.at(-1).filters.warehouseAreaName,'五粮货区');
  assert.equal(calls.at(-1).filters.shelf,'4');
  assert.equal(calls.at(-1).filters.layer,'2');
  assert.equal(calls.at(-1).exact,undefined);
  const totals = await ask({user:administrator,body:{question:'制曲车间库存总量',workshopCode:'raw_grain'}});
  assert.equal(totals.workshopCode,'qu_making');
  assert.match(totals.answer,/27 个、4 套/);
  await ask({user:administrator,body:{question:'备件库内有多少种备件'}});
  assert.equal(calls.at(-1).exact,undefined);
  await ask({user:administrator,body:{question:'库存不足有哪些备件'}});
  assert.equal(calls.at(-1).filters.lowStock,'1');
  assert.equal(calls.at(-1).exact,undefined);
  const malformed = await ask({user:rawWorker,body:{question:'还有多少库存',context:{ kind:'inventory', shelf:{toString:null}, layer:{toString:null} }}});
  assert.equal(malformed.kind,'clarify');
  const two = await ask({user:administrator,body:{question:'原粮车间和制曲车间库存总量',workshopCode:'raw_grain'}});
  assert.equal(two.kind,'clarify');
  const choice = two.options.at(-1);
  const chosen = await ask({user:administrator,body:{question:'原粮车间和制曲车间库存总量',...choice}});
  assert.equal(chosen.workshopCode,'qu_making');
  assert.equal(calls.at(-1).exact,undefined);
  assert.equal(modelCalls,0);
});

test('stock inquiries use the authenticated employee workshop for rows and totals', async () => {
  const { inventory, calls } = ledgerFixture();
  const ask = createInquiry({ inventory, inquiryUsage:testUsage });
  const employee = { id:61, role:'viewer', workshopCode:'brewing', staffWorkshopCode:'brewing', staffPosition:'employee' };
  const unassigned = { id:62, role:'viewer', staffPosition:'employee' };
  await assert.rejects(ask({user:unassigned,body:{mode:'inventory',question:'库存总量'}}), {status:403});
  await assert.rejects(ask({user:employee,body:{mode:'inventory',question:'原粮车间库存总量'}}), {status:403});
  await assert.rejects(ask({user:employee,body:{mode:'inventory',question:'库存总量',workshopCode:'raw_grain'}}), {status:403});
  assert.equal(calls.length, 0);

  const result = await ask({user:employee,body:{mode:'inventory',question:'502000268还有多少库存',
    context:{ kind:'inventory', workshopCode:'raw_grain', subject:'502000269' }}});
  assert.equal(result.workshopCode, 'brewing');
  assert.deepEqual(result.items.map(item => item.workshopCode), ['brewing']);
  assert.deepEqual(calls.at(-1).exact, {code:'502000268'});
  const totals = await ask({user:employee,body:{mode:'inventory',question:'库存总量'}});
  assert.match(totals.answer, /^酿酒车间/);
  assert.ok(calls.every(call => call.filters?.workshopCode === 'brewing'));
});

test('inventory searches all workshops for an unqualified administrator query and links to the source workshop', async () => {
  const { inventory, calls } = ledgerFixture();
  const ask = createInquiry({inventory,inquiryUsage:testUsage});
  const result = await ask({user:administrator,body:{question:'502000268还有多少库存'}});
  assert.equal(result.workshopCode,'');
  assert.equal(calls.at(-1).filters.workshopCode,'');
  assert.deepEqual(calls.at(-1).exact,{code:'502000268'});
  assert.deepEqual(result.items.map(item=>[item.workshopCode,item.quantity]),[['raw_grain',7],['qu_making',6]]);
  assert.match(result.items[0].url,/workshopCode=raw_grain$/);
  assert.match(result.items[1].url,/workshopCode=qu_making$/);

  const focused = await ask({user:administrator,body:{question:'制曲车间502000268还有多少库存'}});
  assert.equal(focused.workshopCode,'qu_making');
  const followUp = await ask({user:administrator,body:{question:'那还有多少库存',context:focused.context}});
  assert.equal(followUp.workshopCode,'qu_making');
  assert.deepEqual(calls.at(-1).exact,{code:'502000268'});
  const newQuestion = await ask({user:administrator,body:{question:'502000268还有多少库存',context:focused.context}});
  assert.equal(newQuestion.workshopCode,'');

  const total = await ask({user:administrator,body:{question:'库存总量'}});
  assert.equal(total.workshopCode,'');
  assert.equal(calls.at(-1).filters.workshopCode,'');
  assert.match(total.answer,/全部车间/);
  assert.match(total.answer,/27 个、4 套/);

  const explicitlyAll = await ask({user:administrator,body:{question:'所有车间的库存总量',workshopCode:'raw_grain'}});
  assert.equal(explicitlyAll.workshopCode,'');
  assert.equal(calls.at(-1).filters.workshopCode,'');
  assert.equal(calls.at(-1).exact,undefined);
});

function fault(id,title,equipmentName,phenomenon) {
  return { id, title, equipmentName, entryType:'fault',workshopCode:'raw_grain',fault:phenomenon,
    cause:'轴承间隙过大',action:'按检修手册核查轴承间隙' };
}

test('inquiry endpoint resolves natural follow-ups against the same subject and scoped evidence', async t => {
  const saved = config.knowledgeAi;
  t.after(() => { config.knowledgeAi = saved; });
  config.knowledgeAi = {enabled:false};
  const { inventory, calls } = ledgerFixture();
  const dbCalls = [];
  const evidence = [
    fault(1,'刮板机异响故障','刮板机','运行异响'),
    fault(2,'刮板机漏油故障','刮板机','减速箱漏油'),
    fault(3,'循环泵异响故障','循环泵','运行异响'),
    {id:4,workshopCode:'raw_grain',title:'刮板机说明书',equipmentName:'刮板机',entryType:'document',summary:'刮板机操作资料'}
  ];
  const db = {query:async (sql,args) => {
    dbCalls.push({sql,args});
    return [sql.includes("k.entry_type='fault'") ? evidence.filter(row=>row.entryType==='fault') : evidence];
  }};
  const router = createRouter({db,inventory,inquiryUsage:testUsage});
  const post = (question,context,user=administrator) => new Promise((resolve,reject) => {
    router.handle({method:'POST',url:'/ai/inquiry',user,body:{question,context}}, {
      json(body) { assert.equal(body.success,true); resolve(body.data); }
    }, error => reject(error || new Error('Inquiry endpoint did not handle the request')));
  });

  const initialStock = await post('制曲车间502000268还有多少库存');
  for (const question of ['具体在哪个库位？','库存还剩几个？','制曲车间库存还剩几个？']) {
    const result = await post(question,initialStock.context);
    assert.equal(result.workshopCode,'qu_making',question);
    assert.deepEqual(calls.at(-1).exact,{code:'502000268'},question);
    assert.equal(result.items[0].location,'现场机旁柜',question);
    assert.equal(result.items[0].quantity,7,question);
    assert.match(result.answer,question.includes('库位')?/存放在现场机旁柜/:/当前库存 7 个/,question);
  }
  const checks = calls.length;
  assert.equal((await post('具体在哪个库位？')).kind,'clarify');
  assert.equal((await post('原粮车间具体在哪个库位？',initialStock.context)).kind,'clarify');
  await assert.rejects(post('制曲车间库存还剩几个？',initialStock.context,rawWorker),{status:403});
  await assert.rejects(post('还有哪些资料？',initialStock.context,rawWorker),{status:403});
  assert.equal(calls.length,checks);
  await post('500007058库存还剩几个',initialStock.context);
  assert.equal(calls.at(-1).filters.workshopCode,'');
  assert.deepEqual(calls.at(-1).exact,{code:'500007058'});

  const initialFault = await post('原粮车间刮板机异响');
  assert.deepEqual(initialFault.items.map(item=>item.id),['1']);
  let context = initialFault.context;
  for (const question of ['下一步该怎么检查？','检查后还是不行']) {
    const result = await post(question,context);
    assert.deepEqual(result.items.map(item=>item.id),['1'],question);
    assert.equal(result.context.topic,'异响',question);
    assert.equal(dbCalls.at(-1).args[0],'raw_grain',question);
    context = result.context;
  }
  const newSymptom = await post('它现在开始漏油',context);
  assert.deepEqual(newSymptom.items.map(item=>item.id),['2']);
  const documents = await post('还有哪些资料？',newSymptom.context);
  assert.equal(documents.kind,'knowledge');
  assert.ok(documents.items.some(item=>item.id==='4'));
  assert.ok(documents.items.every(item=>item.id!=='3'));
  await post('库存还剩几个？',{...documents.context,area:'五粮货区',shelf:'4',lowStock:true});
  assert.deepEqual(calls.at(-1).exact,{subject:'刮板机',modelPattern:''});
  assert.equal(calls.at(-1).filters.warehouseAreaName,'');
  assert.equal(calls.at(-1).filters.shelf,'');
  assert.equal(calls.at(-1).filters.lowStock,'');
  const newDevice = await post('循环泵怎么检查',context);
  assert.equal(newDevice.workshopCode,'');
  assert.deepEqual(newDevice.items.map(item=>item.id),['3']);
});

test('administrator equipment and fault searches use all workshops unless one is specified', async t => {
  const saved = config.knowledgeAi;
  t.after(() => { config.knowledgeAi = saved; });
  config.knowledgeAi = {enabled:false};
  const dbCalls = [];
  const workshopCodes = ['raw_grain','qu_making'];
  const rows = [
    ...workshopCodes.map((workshopCode,index) => ({id:index+1,workshopCode,entryType:'document',
      title:'刮板机说明书',equipmentName:'刮板机',summary:'刮板机设备资料'})),
    ...workshopCodes.map((workshopCode,index) => ({...fault(index+3,'刮板机异响故障','刮板机','运行异响'),workshopCode}))
  ];
  const db = {query: async (sql,args) => {
    dbCalls.push({sql,args});
    const candidates = sql.includes("k.entry_type='fault'") ? rows.filter(row=>row.entryType==='fault') : rows;
    return [/k\.workshop_code\s*=\s*\?/.test(sql) ? candidates.filter(row=>row.workshopCode===args[0]) : candidates];
  }};
  const { inventory } = ledgerFixture();
  const ask = createInquiry({db,inventory,inquiryUsage:testUsage,fetchImpl:() => assert.fail('Search must not fetch an AI model')});
  for (const [mode,question] of [['knowledge','找刮板机的资料'],['maintenance','查刮板机故障']]) {
    const result = await ask({user:administrator,body:{question,mode}});
    assert.equal(result.workshopCode,'');
    assert.deepEqual([...new Set(result.items.map(item=>item.workshopCode))],workshopCodes);
    assert.doesNotMatch(dbCalls.at(-1).sql,/k\.workshop_code\s*=\s*\?/);

    const focused = await ask({user:administrator,body:{question:'制曲车间'+question,mode}});
    assert.equal(focused.workshopCode,'qu_making');
    assert.deepEqual([...new Set(focused.items.map(item=>item.workshopCode))],['qu_making']);
    assert.match(dbCalls.at(-1).sql,/k\.workshop_code\s*=\s*\?/);
    assert.equal(dbCalls.at(-1).args[0],'qu_making');
  }
});

test('missing or mismatched device evidence never reaches model; output can only quote selected sources', async t => {
  const saved = config.knowledgeAi;
  t.after(() => { config.knowledgeAi = saved; });
  config.knowledgeAi = {enabled:true,token:'fixture-test-token',provider:'deepseek',model:'test-model',
    apiUrl:'https://api.deepseek.com/chat/completions',timeoutMs:1000};
  const dbCalls = [];
  const modelCalls = [];
  let returnedIds = ['2'];
  const db = {query: async (sql,args) => {
    dbCalls.push({sql,args});
    return [[fault(1,'潜伏式AGV异响','潜伏式AGV','异响'),
      fault(2,'刮板机异响故障','刮板机','运行异响'),
      fault(3,'刮板机堵料','刮板机','堵料'),
      fault(4,'AGV异响（非刮板机）','AGV','异响'),
      fault(5,'ABB ACS580X 报 F001','ABB ACS580X','报警 F001'),
      fault(6,'AGV转运刮板机期间的故障记录','潜伏式AGV','异响'),
      fault(7,'AGV转运刮板机期间的故障记录','','异响'),
      fault(8,'循环泵经过螺旋输送机时跳闸','循环泵','跳闸'),
      fault(9,'循环泵经过螺旋输送机时跳闸','','跳闸')]];
  }};
  const { inventory } = ledgerFixture();
  const ask = createInquiry({db,inventory,inquiryUsage:testUsage,fetchImpl:async (_url,options) => {
    modelCalls.push(JSON.parse(options.body));
    return new Response(JSON.stringify({ choices:[{ message: { content: JSON.stringify({ids:returnedIds,answer:'AGV 注入内容'}) } }] }));
  }});
  const context = {kind:'maintenance',subject:'AGV',topic:'异响',workshopCode:'raw_grain'};
  const ambiguous = await ask({user:rawManager,body:{question:'筛分振动器',context}});
  assert.deepEqual(ambiguous.options.map(option=>option.mode),['inventory','knowledge','maintenance']);
  assert.equal(dbCalls.length,0);
  const missing = await ask({user:rawManager,body:{question:'螺旋输送机跳闸',context}});
  assert.deepEqual(missing.items,[]);
  assert.match(missing.answer,/螺旋输送机/);
  assert.equal(modelCalls.length,0);
  const matching = await ask({user:rawManager,body:{question:'刮板机异响',context}});
  assert.deepEqual(matching.items.map(item=>item.id),['2']);
  assert.equal(modelCalls.length,1);
  assert.doesNotMatch(JSON.stringify(modelCalls[0]),/AGV/);
  assert.doesNotMatch(matching.answer,/注入/);
  assert.match(dbCalls.at(-1).sql,/k.workshop_code=\?/);
  assert.equal(dbCalls.at(-1).args[0],'raw_grain');
  assert.ok(!dbCalls.at(-1).args.some(arg=>arg.includes('AGV')));

  returnedIds = ['1'];
  const invalid = await ask({user:rawManager,body:{question:'刮板机异响'}});
  assert.equal(invalid.degraded,true);
  assert.deepEqual(invalid.items.map(item=>item.id),['2']);
  assert.doesNotMatch(invalid.answer,/AGV/);
  const mismatch = await ask({user:rawManager,body:{question:'ABB ACS580 报 F001',context}});
  assert.deepEqual(mismatch.items,[]);
  assert.equal(modelCalls.length,2);
});

async function quotaRoot(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(),'inquiry-quota-'));
  t.after(() => fs.rm(root,{recursive:true,force:true}));
  return root;
}

test('daily quota survives new request handlers, grants and Beijing midnight', async t => {
  const root = await quotaRoot(t);
  const saved = config.knowledgeAi;
  t.after(() => { config.knowledgeAi = saved; });
  config.knowledgeAi = {enabled:false};
  let now = new Date('2026-12-02T15:59:59Z');
  const { inventory,calls } = ledgerFixture();
  const db = {query:async () => [[fault(1,'刮板机异响故障','刮板机','运行异响')]]};
  const newUsage = () => createInquiryUsage(root,{now:() => now});
  const ask = createInquiry({inventory,db,inquiryUsage:newUsage()});
  const askAgain = createInquiry({inventory,db,inquiryUsage:newUsage()});
  const actor = rawManager;
  const query = (question,user=actor) => ({user,body:{question}});
  const exhausted = {date:'2026-12-02',unlimited:false,limit:3,used:3,remaining:0};

  for (const question of ['刮板机','查4号货架第2层有什么库存','你好']) {
    const result = await ask(query(question));
    assert.ok(['clarify','message'].includes(result.kind));
    assert.equal(result.quota.remaining,3);
  }
  await assert.rejects(ask(query('')),{status:400});
  await assert.rejects(ask(query('制曲车间的库存总量')),{status:403});
  const failing = createInquiry({inquiryUsage:newUsage(),inventory:{...inventory,inventoryMetrics:async () => {
    throw new Error('报表读取失败');
  }}});
  await assert.rejects(failing(query('库存总量')),/报表读取失败/);
  assert.equal((await newUsage().usage(actor)).remaining,3);

  assert.equal((await ask(query('库存总量'))).quota.remaining,2);
  const fallback = await askAgain(query('刮板机异响'));
  assert.equal(fallback.kind,'maintenance');
  assert.equal(fallback.degraded,true);
  assert.equal(fallback.quota.remaining,1);
  assert.deepEqual((await ask(query('502000268还有多少库存'))).quota,exhausted);
  const previousCalls = calls.length;
  const assertExhausted = error => {
    assert.equal(error.status,429);
    assert.deepEqual(error.details.quota,exhausted);
    return true;
  };
  await assert.rejects(askAgain(query('库存总量')),assertExhausted);
  assert.equal(calls.length,previousCalls);
  assert.equal((await ask(query('库存总量',rawWorker))).quota.remaining,2);

  for (const user of [administrator,{...actor,inquiryUnlimited:true}]) {
    for (let attempt=0; attempt<4; attempt++) {
      const result = await ask(query('库存总量',user));
      assert.equal(result.quota.unlimited,true);
      assert.equal(result.quota.remaining,null);
    }
  }
  await assert.rejects(askAgain(query('库存总量',{...actor,inquiryUnlimited:false})),assertExhausted);

  now = new Date('2026-12-02T16:00:00Z');
  assert.deepEqual((await askAgain(query('库存总量'))).quota,
    {date:'2026-12-03',unlimited:false,limit:3,used:1,remaining:2});
});

test('legacy WeChat maintenance and current clients share a daily inquiry quota', async t => {
  const root = await quotaRoot(t);
  const { inventory } = ledgerFixture();
  const express = require('express');
  const { pool } = require('../src/db');
  const { createRouter: createLegacyRouter } = require('../src/routes/ai');
  const savedModel = config.knowledgeAi;
  const savedQuery = pool.query;
  t.after(() => { config.knowledgeAi = savedModel; pool.query = savedQuery; });
  config.knowledgeAi = {enabled:false};
  pool.query = async sql => {
    assert.match(sql,/FROM fermentation_knowledge_entries/);
    return [[fault(1,'刮板机异响故障','刮板机','运行异响')]];
  };

  const app = express();
  app.use(express.json());
  app.use((req,_res,next) => { req.user=rawManager; next(); });
  const now = () => new Date('2026-12-02T06:00:00Z');
  const unexpectedFetch = () => assert.fail('Legacy fallback must stay local');
  app.use('/api',createRouter({inventory,inquiryUsage:createInquiryUsage(root,{now})}));
  app.use('/api',createLegacyRouter({inquiryUsage:createInquiryUsage(root,{now}),fetchImpl:unexpectedFetch}));
  app.use((error,_req,res,_next) => res.status(error.status || 500).json({msg:error.message,details:error.details}));
  const server = app.listen(0,'127.0.0.1');
  await new Promise(resolve => server.once('listening',resolve));
  t.after(() => { server.close(); server.closeAllConnections(); });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const post = async (endpoint,client,body) => {
    const response = await fetch(base+endpoint,{method:'POST',
      headers:{'Content-Type':'application/json','X-Client-Platform':client},body:JSON.stringify(body)});
    return {status:response.status,body:await response.json()};
  };
  const inventoryQuestion = {question:'库存总量'};
  const legacyQuestion = {messages:[{role:'user',content:'刮板机异响'}]};
  const web = await post('/ai/inquiry','web',inventoryQuestion);
  assert.equal(web.status,200);
  assert.equal(web.body.data.quota.remaining,2);
  const legacy = await post('/ai/chat','miniprogram',legacyQuestion);
  assert.equal(legacy.status,200);
  assert.equal(legacy.body.data.quota.remaining,1);
  assert.equal(legacy.body.data.evidence[0].sourceId,'1');
  assert.match(legacy.body.data.answer,/刮板机/);
  const appQuery = await post('/ai/inquiry','android',inventoryQuestion);
  assert.equal(appQuery.status,200);
  assert.equal(appQuery.body.data.quota.remaining,0);
  for (const [endpoint,client,body] of [
    ['/ai/chat','miniprogram',legacyQuestion],['/ai/inquiry','miniprogram',inventoryQuestion]
  ]) {
    const blocked = await post(endpoint,client,body);
    assert.equal(blocked.status,429);
    assert.equal(blocked.body.details.quota.remaining,0);
  }
});

test('shared inquiry audits maintenance follow-ups with or without a written workshop name', async () => {
  const captured = [];
  const { auditMiddleware } = require('../src/ai-call-audit');
  const audit = auditMiddleware({ write:async row=>captured.push(row), finish:async ()=>{} });
  for (const question of ['还是不行','制曲车间还是不行','一共有多少库存']) {
    const response = new EventEmitter();
    await new Promise((resolve,reject)=>audit({
      method:'POST', path:'/ai/inquiry', body:{question, context:{kind:'maintenance',subject:'循环泵',topic:'漏油'}},
      user:administrator, get:()=> 'android'
    }, response, error=>error ? reject(error) : resolve()));
  }
  assert.deepEqual(captured.map(row=>[row.client,row.feature]),[['android','knowledge_chat'],['android','knowledge_chat']]);
});
