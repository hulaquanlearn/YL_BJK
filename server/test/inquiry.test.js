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
    readInquiryParts: async (filters,exact) => {
      calls.push({filters,exact});
      const workshops = filters.workshopCode ? [filters.workshopCode] : ['raw_grain','qu_making'];
      const rows = workshops.map((workshopCode,index) => ({id:index+1, materialCode:'502000268',
        materialDesc:'测试备件', totalStock:7-index, unit:'个', workshopCode, locationType:'free_text',
        locationNote:'现场机旁柜', price:88}));
      return rows;
    },
    inventoryMetrics: async (filters,exact) => {
      calls.push({filters,exact});
      return {partTypes:20,lowStock:2,unitTotals:[{unit:'个',total:27},{unit:'套',total:4}]};
    }
  };
  return { inventory, calls };
}

test('guided stock lookup remembers whether the user asked for quantity or location', async () => {
  const { inventory, calls } = ledgerFixture();
  const ask = createInquiry({ inventory, inquiryUsage:testUsage });
  for (const [question,reply,expected] of [['查库存','轴承',/库存 7/],['库位','502000268',/现场机旁柜/]]) {
    const first = await ask({user:rawManager,body:{question,guided:true}});
    assert.equal(first.context.missing,'part');
    const result = await ask({user:rawManager,body:{question:reply,guided:true,context:first.context}});
    assert.match(result.answer,expected);
    assert.equal(result.context.subject,reply);
  }
  assert.equal(calls.length,2);
  assert.deepEqual(calls[1].exact,{code:'502000268'});
});

test('inquiry returns every matching stock row and gives quantity totals by unit', async () => {
  const { inventory } = ledgerFixture();
  const rows = Array.from({ length: 13 }, (_, index) => ({
    id: index + 1, materialCode: '502000304', materialDesc: '交流接触器',
    totalStock: index === 12 ? 2 : 1, unit: index === 12 ? '套' : '个',
    workshopCode: 'qu_making', brand: '正泰', spec: 'CJX2s-3210'
  }));
  inventory.readInquiryParts = async (filters, exact) => {
    assert.equal(filters.workshopCode, 'qu_making');
    assert.equal(filters.pageSize, undefined);
    assert.deepEqual(exact, { code: '502000304' });
    return rows;
  };
  const ask = createInquiry({ inventory, inquiryUsage: testUsage });
  const result = await ask({ user: administrator, body: {
    question: '制曲车间物料编码 502000304 的交流接触器还剩多少库存'
  } });
  assert.equal(result.total, 13);
  assert.deepEqual(result.items.map(item => item.id), rows.map(row => String(row.id)));
  assert.equal(result.items.at(-1).brand, '正泰');
  assert.match(result.answer, /13 条实时库存记录。库存按单位合计 12 个、2 套。/);
});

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

test('ordinary AGV fault reports automatically look up the device and keep explicit stock or document requests', async () => {
  const agv = fault(1,'潜伏式AGV行走故障','潜伏式AGV','车辆无法行走');
  const unrelated = fault(2,'循环泵故障','循环泵','循环泵不动');
  const ask = createInquiry({ db:{query:async () => [[agv,unrelated]]},inquiryUsage:testUsage });
  for (const question of ['AGV故障','AGV出问题了','AGV出现异常','AGV有问题','想查一下AGV相关故障','AGV报故障']) {
    const result = await ask({user:rawManager,body:{question}});
    assert.equal(result.kind,'maintenance',question);
    assert.equal(result.context.subject,'AGV',question);
    assert.deepEqual(result.items.map(item=>item.id),['1'],question);
    assert.equal(result.options,undefined,question);
  }
  for (const question of ['AGV不动了','AGV走不了','AGV走不动']) {
    const parsed = parseInquiry(question);
    assert.equal(parsed.kind,'maintenance',question);
    assert.equal(parsed.subject,'AGV',question);
    assert.ok(identifyTopic(parsed.topic).includes('无法行走'),question);
  }
  assert.equal(parseInquiry('AGV故障资料').kind,'knowledge');
  assert.equal(parseInquiry('AGV备件库存').kind,'inventory');
  assert.equal(parseInquiry('AGV').kind,'clarify');
});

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

test('mismatched evidence never reaches the model and source-based replies only quote selected sources', async t => {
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
  assert.equal(modelCalls.length,1);
  assert.deepEqual(JSON.parse(modelCalls[0].messages[1].content),{question:'螺旋输送机跳闸',subject:'螺旋输送机',topic:'跳闸',kind:'maintenance'});
  const matching = await ask({user:rawManager,body:{question:'刮板机异响',context}});
  assert.deepEqual(matching.items.map(item=>item.id),['2']);
  assert.equal(modelCalls.length,2);
  assert.doesNotMatch(JSON.stringify(modelCalls[1]),/AGV/);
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
  assert.equal(modelCalls.length,4);
  assert.doesNotMatch(JSON.stringify(modelCalls.at(-1)),/ACS580X/);
});

test('device questions use AI only after a knowledge or ledger miss and unrelated questions are rejected locally', async t => {
  const saved = config.knowledgeAi;
  t.after(() => { config.knowledgeAi = saved; });
  config.knowledgeAi = {enabled:true,token:'fixture-test-token',provider:'deepseek',model:'fixture',
    apiUrl:'https://api.deepseek.com/chat/completions',timeoutMs:1000};
  const calls = [];
  let entries = [];
  let inventoryRows = [];
  const {inventory} = ledgerFixture();
  const ask = createInquiry({
    db:{query:async()=>{calls.push('knowledge'); return [entries];}},
    inventory:{...inventory,readInquiryParts:async()=>{calls.push('inventory'); return inventoryRows;}},
    inquiryUsage:testUsage,
    fetchImpl:async (_url,options)=>{
      const body=JSON.parse(options.body);
      calls.push(JSON.parse(body.messages[1].content));
      return Response.json({choices:[{message:{content:JSON.stringify({answer:'可先核对设备型号和现场报警记录。'})}}]});
    }
  });
  const question = (text, mode = 'auto', user = rawManager) => ask({user,body:{question:text,mode}});
  for (const [text,mode] of [['给我讲个笑话','auto'],['法国首都是哪里','auto'],['手机故障怎么修','maintenance'],['把AGV写成一首诗','knowledge']]) {
    const rejected = await question(text,mode);
    assert.equal(rejected.restricted,true,text);
    assert.equal(rejected.options,undefined,text);
  }
  assert.deepEqual(calls,[]);

  const result = await question('AGV走不了');
  assert.equal(result.ai.source,'general');
  assert.deepEqual(result.items,[]);
  assert.match(result.answer,/AI 通用参考.*\n可先核对设备型号/);
  // First exact symptom retrieval, then same-device manual recall before general AI.
  assert.deepEqual(calls.splice(0),['knowledge','knowledge',{question:'AGV走不了',subject:'AGV',topic:'走不了',kind:'maintenance'}]);

  entries = [fault(1,'AGV故障','AGV','无法行走')];
  const knowledge = await question('AGV故障');
  assert.deepEqual(knowledge.items.map(item=>item.id),['1']);
  const evidenceCalls = calls.splice(0);
  assert.equal(evidenceCalls[0],'knowledge');
  assert.equal(evidenceCalls.length,2,'generic fault knowledge also requests cited AI analysis');
  assert.deepEqual(evidenceCalls[1].sources.map(source=>source.id),['1']);

  const stock = await question('AGV备件库存');
  assert.equal(stock.ai.source,'general');
  assert.match(stock.answer,/没有找到.*库存记录/);
  assert.deepEqual(calls.splice(0),['inventory',{question:'AGV备件库存',subject:'AGV',kind:'inventory'}]);
  const code = await question('502000268还有多少库存');
  assert.equal(code.ai,undefined);
  assert.deepEqual(calls.splice(0),['inventory']);
  inventoryRows = [{id:1,materialDesc:'AGV零件',totalStock:6}];
  assert.equal((await question('AGV备件库存')).items[0].quantity,6);
  assert.deepEqual(calls.splice(0),['inventory']);
  await assert.rejects(question('AGV走不了','auto',rawWorker),{status:403});
  assert.deepEqual(calls,[]);
});

test('new equipment classes, identifiers and authorized local aliases do not require a name list', async t => {
  const saved = config.knowledgeAi;
  t.after(() => { config.knowledgeAi = saved; });
  config.knowledgeAi = {enabled:true,token:'fixture-test-token',model:'fixture',timeoutMs:1000,
    apiUrl:'https://api.deepseek.com/chat/completions'};
  const modelSubjects = [];
  let authLookups = 0;
  const ask = createInquiry({
    db:{query:async (sql,args)=>{
      if (!args.includes('青鸾') || sql.includes("k.entry_type='fault'")) return [[]];
      assert.match(sql,/k.workshop_code=\?/);
      assert.equal(args[0],'raw_grain');
      authLookups++;
      return [[{...fault(81,'青鸾使用手册','青鸾',''),entryType:'document'}]];
    }},inquiryUsage:testUsage,
    fetchImpl:async (_url,options)=>{
      const request = JSON.parse(options.body);
      modelSubjects.push(JSON.parse(request.messages[1].content).subject);
      return Response.json({choices:[{message:{content:JSON.stringify({answer:'先核对设备型号和现场记录。'})}}]});
    }
  });
  for (const title of ['马弗炉为什么跳闸','磁粉离合器如何选型','VRC校准怎么做','青鸾异响怎么办']) {
    const result = await ask({user:rawManager,body:{question:title}});
    assert.equal(result.ai?.source,'general',title);
    assert.deepEqual(result.items,[],title);
  }
  assert.deepEqual(modelSubjects,['马弗炉','磁粉离合器','VRC','青鸾']);
  assert.equal(authLookups,1);
  assert.equal((await ask({user:rawManager,body:{question:'小明异响怎么办'}})).kind,'clarify');
  assert.equal((await ask({user:rawManager,body:{question:'某明星有哪些作品'}})).restricted,true);
  assert.equal(modelSubjects.length,5,'an unrecognized name is semantically checked, not rejected by the name rules');
  assert.equal(modelSubjects.at(-1),undefined,'the classifier receives a question, not an assumed device');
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

test('equipment counts search authorized manuals for the component without reading inventory',async t=>{
  const saved=config.knowledgeAi;
  t.after(()=>{config.knowledgeAi=saved;});
  config.knowledgeAi={enabled:false};
  const {inventory,calls}=ledgerFixture();
  let device,component,queries=0;
  const ask=createInquiry({inventory,inquiryUsage:testUsage,db:{query:async(sql,args)=>{
    queries++;
    assert.equal(args[0],'raw_grain');
    assert.equal(args.at(-1),device);
    return [[{id:81,entryType:'document',workshopCode:'raw_grain',title:device+'使用说明书',equipmentName:device,
      contentText:'其他信息。\n\n'+component+'数量见装配图。'}]];
  }}});
  for(const [question,name,part] of [
    ['一台AGV有几个轮子','AGV','轮子'],['请问一台 AGV 有几个轮子？','AGV','轮子'],
    ['电机有几个轴承','电机','轴承'],['变频器有几个风扇','变频器','风扇'],
    ['原粮车间的电机有几根线','电机','线'],['变频器最多能带几台电机','变频器','电机'],
    ['每台潜伏式AGV配有多少个驱动轮','潜伏式AGV','驱动轮']
  ]){
    device=name;component=part;
    const result=await ask({user:rawManager,body:{question,mode:'auto'}});
    assert.equal(result.kind,'knowledge',question);
    assert.equal(result.context.subject,name);
    assert.equal(result.context.topic,part);
    assert.ok(result.items[0].excerpt.includes(part),question);
    assert.doesNotMatch(result.items[0].excerpt,/其他信息/);
  }
  const before=queries;
  await assert.rejects(ask({user:{...rawManager,featurePermissions:{knowledge:'deny'}},body:{question:'电机有几个轴承'}}),e=>e.status===403);
  await assert.rejects(ask({user:rawManager,body:{question:'制曲车间的电机有几个轴承'}}),e=>e.status===403);
  assert.equal(queries,before);
  assert.equal(calls.length,0);
});

test('plain counts, explicit stock mode and stock follow-ups keep inventory scope',async()=>{
  const {inventory,calls}=ledgerFixture();
  const ask=createInquiry({inventory,inquiryUsage:testUsage});
  for(const question of ['有多少台变频器','请问原粮车间有几台变频器','仓库里还有多少台变频器','变频器还剩几台','变频器有几台','目前还有多少台变频器']){
    const result=await ask({user:rawWorker,body:{question}});
    assert.equal(result.kind,'inventory',question);
    assert.equal(calls.at(-1).exact.subject,'变频器',question);
    assert.equal(calls.at(-1).filters.workshopCode,'raw_grain');
  }
  const follow=await ask({user:rawWorker,body:{question:'还剩几个',context:{kind:'inventory',subject:'轴承'}}});
  assert.equal(follow.context.subject,'轴承');
  for(const question of ['电缆有多少米','电缆还有几米','电缆有几盒']){
    assert.equal((await ask({user:rawWorker,body:{question}})).context.subject,'电缆');
  }
  for(const question of ['有几台变频器坏了','变频器有几台可用']){
    assert.equal(require('../src/inquiry-quantity').request({question}),undefined);
  }
  assert.equal((await ask({user:rawWorker,body:{question:'电机有几个轴承',mode:'inventory'}})).kind,'inventory');
});

test('natural quantity questions use scoped stock and leave technical questions alone',async()=>{
  const {inventory,calls}=ledgerFixture()
  const ask=createInquiry({inventory,inquiryUsage:testUsage})
  const result=await ask({user:rawWorker,body:{question:'有多少台变频器？'}})
  assert.equal(calls[0].filters.workshopCode,'raw_grain')
  assert.equal(calls[0].exact.subject,'变频器')
  assert.match(result.answer,/7 个/)
  inventory.readInquiryParts=async()=>[]
  assert.match((await ask({user:administrator,body:{question:'有多少变频器'}})).answer,/没查到/)
  await assert.rejects(ask({user:{...rawWorker,featurePermissions:{inventory:'deny'}},body:{question:'有多少变频器'}}),/无权/)
  const {request}=require('../src/inquiry-quantity')
  for(const question of ['变频器有多少个端子','电机有多少千瓦','变频器有多少次报警'])assert.equal(request({question}),undefined)
})

test('guided clarification accepts the device after the symptom and keeps stock queries separate', async () => {
  const {inventory}=ledgerFixture();
  const ask=createInquiry({db:{query:async()=>[[]]},inventory,inquiryUsage:testUsage});
  const first=await ask({user:rawManager,body:{question:'设备故障',guided:true}});
  assert.equal(first.context.awaitingDevice,true);
  const second=await ask({user:rawManager,body:{question:'AGV',guided:true,context:first.context}});
  assert.equal(second.context.awaitingSymptom,true);
  const device=await ask({user:rawManager,body:{question:'AGV',guided:true}});
  const stock=await ask({user:rawManager,body:{question:'库存',guided:true,context:device.context}});
  assert.equal(stock.kind,'inventory');
  assert.equal(stock.context.subject,'AGV');
  const fresh=await ask({user:rawManager,body:{question:'502000268库存',guided:true,context:second.context}});
  assert.equal(fresh.context.subject,'502000268');
});
