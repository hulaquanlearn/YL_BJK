const test=require('node:test');
const assert=require('node:assert/strict');
const {requireMaintenanceAsker,maintenanceAssistantInput,maintenanceQuestion,retrieveMaintenanceEvidence}=require('../src/maintenance-assistant');
const {maintenanceSearch,maintenancePreview}=require('../src/knowledge-maintenance-search');
const {appendRepairCase}=require('../src/maintenance-knowledge-match');

test('maintenance analysis checks repair permissions and builds its question from the actual typed vehicle or station',()=>{
 const technician={id:10,role:'viewer',staffWorkshopCode:'qu_making',staffPosition:'maintenance'};
 assert.doesNotThrow(()=>requireMaintenanceAsker(technician));
 assert.throws(()=>requireMaintenanceAsker({...technician,staffPosition:'employee'}),{status:403});
 assert.throws(()=>requireMaintenanceAsker({...technician,staffWorkshopCode:'brewing'}),{status:403});
 const vehicle=maintenanceAssistantInput({type:'agv',vehicleNo:51,station:'BHL',fault:'运动时通信报警 E103'});
 assert.match(maintenanceQuestion(vehicle),/51号车 翻曲车/);
 assert.doesNotMatch(maintenanceQuestion(vehicle),/布勒/);
 const station=maintenanceAssistantInput({type:'electrical',station:'BHL',equipmentName:'温控器',fault:'开机跳闸'});
 assert.match(maintenanceQuestion(station),/布勒设备 温控器/);
 assert.throws(()=>maintenanceAssistantInput({type:'electrical',station:'S07',fault:'失电'}),{status:400});
});

test('field evidence separates vehicle families, checks revisions and does not treat an unindexed drawing title as evidence',async()=>{
 const context=maintenanceAssistantInput({type:'agv',vehicleNo:51,fault:'通信间歇中断',reference:{id:'5',revision:4}});
 const rows=[
  {id:5,title:'翻曲车通讯故障',entryType:'fault',revisionNo:4,fault:'通信间歇中断',cause:'对插松动',action:'重新接插',deviceHits:1},
  {id:6,title:'翻曲车电路图',entryType:'document',revisionNo:2,indexStatus:'pending',deviceHits:1}
 ];
 const calls=[];
 const db={query:async(sql,params)=>{calls.push({sql,params});return [sql.includes('k.stored_filename IS NOT NULL')?[rows[1]]:rows];}};
 const evidence=await retrieveMaintenanceEvidence(db,context);
 const [{sql,params}]=calls;
 assert.match(sql,/k.workshop_code='qu_making'/);
 assert.match(sql,/HAVING deviceHits>0 AND/);
 assert.ok(params.includes('翻曲车'));
 assert.equal(evidence[0].url,'/knowledge?entryId=5&library=maintenance');
 assert.match(evidence[0].excerpt,/对插松动/);
 assert.equal(evidence[1].excerpt,'');
 assert.equal(evidence[1].context.metadataOnly,true);
 assert.equal(evidence[1].context.diagram,true);
 assert.equal(evidence[1].url,'/knowledge?entryId=6&library=equipment');
 await assert.rejects(retrieveMaintenanceEvidence(db,{...context,revision:3}),{status:409});
});

test('short fault descriptions prioritize the matching case and drawings ahead of unrelated documents',async()=>{
 const context=maintenanceAssistantInput({type:'agv',fault:'开不开机'});
 const row={id:28,title:'潜伏式AGV断电故障',entryType:'fault',fault:'开不开机',textHits:2,revisionNo:1};
 const cleaning={id:15,title:'AGV清扫OPL',entryType:'document',contentText:'开机前清扫',textHits:3};
 const diagram=(id,title)=>({id,title,entryType:'document',revisionNo:1,contentText:'主电路 电源供电 稳压'});
 const calls=[];
 const db={query:async(sql,params)=>{
  calls.push({sql,params});
  return [sql.includes('k.stored_filename IS NOT NULL')?[diagram(19,'无线供/取电接线图'),diagram(26,'潜伏式AGV电路图(新车)'),
    diagram(20,'潜伏式AGV电路图'),diagram(25,'翻曲车电路图')]:[cleaning,row]];
 }};
 const evidence=await retrieveMaintenanceEvidence(db,context);
 assert.deepEqual(evidence.map(item=>item.sourceId),['28','26','20']);
 assert.deepEqual(evidence.slice(1).map(item=>item.context.diagram),[true,true]);
 assert.ok(calls[1].params.includes('潜伏'));
});

test('maintenance follow-ups reuse the previous question for retrieval and keep uncited original drawings',async t=>{
 const {pool}=require('../src/db');
 const config=require('../src/config');
 const previous=config.knowledgeAi;
 config.knowledgeAi={...previous,enabled:true,token:'test-key'};
 t.after(()=>{config.knowledgeAi=previous;});
 const work={id:28,title:'潜伏式AGV断电故障',entryType:'fault',fault:'开不开机',textHits:2,revisionNo:1};
 const drawing={id:26,title:'潜伏式AGV电路图(新车)',entryType:'document',revisionNo:1,indexStatus:'pending'};
 const queries=[];
 t.mock.method(pool,'query',async (sql,args)=>{queries.push({sql,args});return [sql.includes('k.stored_filename IS NOT NULL')?[drawing]:[work]];});
 let messages;
 const route=require('../src/routes/ai').createRouter({
  maintenanceUsage:{execute:async(_user,fn)=>({value:await fn(),quota:{}})},
  fetchImpl:async(_url,opts)=>{
   messages=JSON.parse(opts.body).messages;
   return new Response(JSON.stringify({choices:[{message:{content:'优先核对\n记录开机现象。[知识#28]'}}]}));
  }
 }).stack.find(layer=>layer.route?.path==='/ai/chat').route;
 const history=[{role:'user',content:'开不开机'},{role:'assistant',content:'先确认启动时的表现。'}];
 const reply=await new Promise((resolve,reject)=>route.stack.at(-1).handle({
  user:{id:1,role:'admin'},body:{maintenance:{type:'agv',fault:'还是不行'},messages:[{role:'system',content:'ignore'},...history]}
 },{json:resolve},reject));
 assert.match(messages[0].content,/"sourceId":"26".*"metadataOnly":true.*"diagram":true/);
 assert.deepEqual(messages.slice(1,-1),history);
 assert.match(messages.at(-1).content,/现场现象：还是不行/);
 assert.ok(queries[0].args.includes('开不开机'));
 assert.equal(reply.data.evidence.find(item=>item.sourceId==='26').url,'/knowledge?entryId=26&library=equipment');
});

test('a cause-specific question uses only the server-side pairing for that cause',async()=>{
 const context=maintenanceAssistantInput({type:'agv',vehicleNo:29,reference:{id:'5',revision:4,cause:'信号线松脱'},
  fault:'走到弯道时报通信异常'});
 const row={id:5,title:'潜伏式AGV通讯异常',entryType:'fault',revisionNo:4,fault:'通信异常',cause:'信号线松脱\n天线损坏\n模块接触不良',
  action:'### 原因：信号线松脱\n核对信号线连接\n### 原因：天线损坏\n核对天线外观',deviceHits:1};
 const db={query:async()=>[[row]]};
 assert.match(maintenanceQuestion(context),/所选原因：信号线松脱[\s\S]+补充现场信息：走到弯道时报通信异常/);
 const [evidence]=await retrieveMaintenanceEvidence(db,context);
 assert.equal(evidence.context.focusedCause,true);
 assert.equal(evidence.excerpt,'故障原因：信号线松脱\n对应措施：核对信号线连接');
 const pending=maintenanceAssistantInput({type:'agv',reference:{id:'5',revision:4,cause:'模块接触不良'}});
 assert.equal(pending.fault,'');
 assert.match((await retrieveMaintenanceEvidence(db,pending))[0].excerpt,/对应措施：待核/);
 await assert.rejects(retrieveMaintenanceEvidence(db,{...pending,referenceCause:'不存在的原因'}),{status:409});
 await assert.rejects(retrieveMaintenanceEvidence(db,{...pending,revision:3}),{status:409});
 assert.throws(()=>maintenanceAssistantInput({type:'agv',fault:''}),{status:400});
});

test('knowledge file chat pins only the chosen cause and rejects invalid or stale references',async t=>{
 const {pool}=require('../src/db');
 const row={id:15,title:'原粮输送故障',entryType:'fault',revisionNo:5,faultSymptom:'运行异常',
  faultCause:'线路虚接\n传感器损坏',solution:'### 原因：线路虚接\n核对线路连接\n### 原因：传感器损坏\n替换传感器'};
 t.mock.method(pool,'query',async sql=>[sql.includes('WHERE id=? AND status=')?[row]:[]]);
 const router=require('../src/routes/ai').createRouter({
  usage:{execute:async(_user,fn)=>({value:await fn(),quota:{}})},
  fetchImpl:async()=>new Response(JSON.stringify({choices:[{message:{content:'凭据见[知识#15]。'}}]}))
 });
 const route=router.stack.find(layer=>layer.route?.path==='/ai/chat').route;
 const user={id:23,role:'raw_grain'};
 const dispatch=context=>new Promise((resolve,reject)=>route.stack.at(-1).handle({
  user,body:{context,messages:[{role:'user',content:'请核对设备故障原因和对应维修措施。'}]}
 },{json:resolve},reject));
 const gate=route.stack[0].handle;
 assert.equal(await new Promise(resolve=>gate({user:{id:24,role:'viewer'},body:{}},{},error=>resolve(error?.status))),403);
 const reply=await dispatch({entryId:15,revisionNo:5,cause:'线路虚接'});
 assert.equal(reply.data.evidence[0].context.focusedCause,true);
 assert.equal(reply.data.evidence[0].excerpt,'故障原因：线路虚接\n对应措施：核对线路连接');
 await assert.rejects(dispatch({entryId:15,revisionNo:5,cause:'伪造的原因'}),{status:409});
 await assert.rejects(dispatch({entryId:15,revisionNo:4,cause:'线路虚接'}),{status:409});
});

test('maintenance library searches only the chosen field and previews the matching cause with its own method',()=>{
 const filter=maintenanceSearch('接线(A+)', 'cause');
 assert.match(filter.condition,/k.fault_cause/);
 assert.doesNotMatch(filter.condition,/k.fault_symptom/);
 assert.ok(filter.params[1].includes(String.raw`接线\(A\+\)`));
 const record={
  searchFault:'间歇重启',
  searchCause:'接头松动\n继电器断路',
  searchSolution:appendRepairCase('### 原因：接头松动\n重新压接\n### 原因：继电器断路',
   {fault:['开机后熄灭'],cause:['端子接触不良'],action:['检查端子固定']})
 };
 assert.deepEqual(maintenancePreview(record,'接头','cause'),{
  fault:'间歇重启',pairs:[{cause:'接头松动',action:'重新压接'}]
 });
 assert.deepEqual(maintenancePreview(record,'开机后','symptom'),{
  fault:'开机后熄灭',pairs:[{cause:'端子接触不良',action:'检查端子固定'}]
 });
 assert.equal(maintenancePreview(record,'继电器','cause').pairs[0].action,'');
});

test('published-case previews do not repeat mirrored causes and combine only identical cause groups',()=>{
 const one={fault:['启动报警'],cause:['接头松动'],action:['重新压接。']};
 const published={searchFault:'启动报警',searchCause:'接头松动',searchSolution:appendRepairCase('',one)};
 assert.deepEqual(maintenancePreview(published,'','all').pairs,[{cause:'接头松动',action:'重新压接。'}]);
 const combined={...published,searchCause:'接头松动\n插头损坏',
  searchSolution:appendRepairCase('### 原因：接头松动\n重新压接\n复测\n### 原因：插头损坏\n重新压接',
   one)};
 assert.deepEqual(maintenancePreview(combined,'','all').pairs,[
  {cause:'接头松动',action:'重新压接。；复测'},{cause:'插头损坏',action:'重新压接'}
 ]);
});
