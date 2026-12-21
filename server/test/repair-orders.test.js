const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {fixture}=require('./fixtures/repair-sql.cjs'),M=require('../src/repair-orders'),P=require('../src/repair-push');
const base={kind:'agv',location:'三楼',equipment:'AGV',description:'合成故障',priority:'normal',recipients:[33,34,33],requestId:'synthetic_order_001'};
const person=id=>({id,role:'viewer',staffPosition:'maintenance',staffWorkshopCode:'qu_making'});
const admin={role:'admin',username:'admin',id:1};
test('private inbox survives reconnect, reads do not accept, new arrivals survive read-all',async()=>{
 const db=await fixture(),order=M.input(base);
 const key=await M.create(db,admin,order,[]);
 await M.create(db,admin,order,[]);
 const first=await M.messages(db,person(33));
 assert.equal(first.items.length,1);
 assert.equal(first.notice.event_kind,'assigned');
 assert.equal(first.unread,1);
 assert.equal((await M.messages(db,admin)).unread,0);
 assert.equal((await M.messages(db,person(55))).items.length,0);
 assert.equal(await M.markRead(db,person(34),{id:first.notice.id}),0);
 await assert.rejects(M.markRead(db,person(33),{}),{status:400});
 await assert.rejects(M.markRead(db,person(33),{through:'-1'}),{status:400});
 const next=await M.create(db,admin,{...order,requestId:'synthetic_order_002'},[]);
 assert.equal(await M.markRead(db,person(33),{through:first.notice.id}),1);
 assert.equal(await M.markRead(db,person(33),{id:first.notice.id}),0);
 assert.equal((await M.list(db,person(33),{filter:'mine'})).pending,2);
 assert.equal(String((await M.messages(db,person(33),{unread:'1'})).notice.order_id),next);
 assert.equal((await M.messages(db,person(34))).unread,2);
 for(let i=0;i<2;i++)await M.action(db,person(33),key,'accept');
 assert.deepEqual((await M.messages(db,admin)).items.map(x=>x.event_kind),['accepted']);
 await M.action(db,person(33),key,'finish','合成数据');
 assert.deepEqual((await M.messages(db,admin)).items.map(x=>x.event_kind),['finished','accepted']);
 assert.deepEqual((await M.messages(db,person(34),{unread:'1'})).items.map(x=>x.event_kind),['finished','assigned']);
 assert.deepEqual((await M.messages(db,person(33),{unread:'1'})).items.map(x=>x.event_kind),['assigned']);
});
test('inbox cursor is stable across inserts and transaction failures leave no ghost messages',async()=>{
 const db=await fixture(),order=M.input({...base,recipients:[33]});
 for(let i=0;i<22;i++)await M.create(db,admin,{...order,requestId:'cursor_synthetic_'+i},[]);
 const page=await M.messages(db,person(33));
 assert.equal(page.items.length,20);assert.ok(page.more);
 await M.create(db,admin,order,[]);
 const older=await M.messages(db,person(33),{before:page.items.at(-1).id});
 assert.equal(older.items.length,2);assert.equal(older.more,false);
 await assert.rejects(M.messages(db,person(33),{before:'1 OR 1'}),{status:400});
 db.db.exec("CREATE TRIGGER fail_delivery BEFORE INSERT ON repair_delivery BEGIN SELECT RAISE(ABORT,'test rollback'); END");
 await assert.rejects(M.create(db,admin,{...order,requestId:'rollback_synthetic'},[]),/test rollback/);
 assert.equal((await M.summary(db,person(33))).unread,23);
});
test('work orders restrict actors and edits independently of historical records',()=>{
 for(const u of [null,{role:'viewer'},{...person(1),featurePermissions:{'repair-orders':'deny'}}])assert.equal(M.allowed(u),false);
 assert.ok(M.allowed(admin));
 assert.ok(!M.allowed({...person(33),featurePermissions:{'repair-orders':'read'}},true));
 for(const patch of [{recipients:[]},{recipients:['03']},{description:' '},{priority:'test'}])assert.throws(()=>M.input({...base,...patch}));
});
test('atomicity, retry key, distinct targets, visibility, ack and close',async()=>{
 const db=await fixture(),order=M.input(base);
 for(const v of [1,35,36,42])await assert.rejects(M.create(db,admin,{...order,recipients:['33',String(v)]},[]),{status:400});
 const k=await M.create(db,admin,order,[Buffer.from('img')]);
 assert.equal(await M.create(db,admin,order,[Buffer.from('img')]),k);
 await assert.rejects(M.create(db,admin,order,[]),{status:409});
 assert.equal((await M.list(db,admin,{q:'三楼'})).items[0].targets.length,2);
 assert.equal((await M.list(db,person(55))).total,1);
 assert.equal((await M.list(db,person(33),{filter:'mine'})).pending,1);
 await assert.rejects(M.action(db,person(34),k,'finish','先确认'),{status:403});
 for(let i=0;i<2;i++)await M.action(db,person(33),k,'accept');
 assert.equal((await M.list(db,person(34))).pending,1);
 assert.equal((await M.list(db,person(33))).pending,0);
 await M.action(db,person(33),k,'finish','试运行正常');
 assert.equal((await M.list(db,person(34))).pending,0);
 assert.equal((await M.list(db,person(33),{filter:'done'})).items[0].resolution,'试运行正常');
 assert.equal(db.db.prepare("SELECT COUNT(*) n FROM repair_delivery WHERE state='waiting'").get().n,1);
 await assert.rejects(M.action(db,person(34),k,'accept'),{status:409});
});
test('no default broadcast, revoked or acknowledged recipients get no notification',async()=>{
 const db=await fixture();const k=await M.create(db,admin,M.input(base),[]);
 const c={plusToken:'test',people:{33:{channels:['wechat'],friend:'a'.repeat(32)}}};
 const sent=[];
 db.db.exec("INSERT INTO repair_preferences VALUES(33,'wechat',''); UPDATE app_users SET enabled=0 WHERE id=34");
 for(let i=0;i<3;i++)await P.tick(db,c,async(c,j,ch)=>{sent.push([j.recipient,ch]);return true});
 assert.deepEqual(sent,[[33,'wechat']]);
 await M.action(db,person(33),k,'accept');
 db.db.exec("UPDATE repair_delivery SET due=CURRENT_TIMESTAMP");
 for(let i=0;i<4;i++)await P.tick(db,c,async()=>sent.push(false));
 assert.equal(sent.length,1);
});
test('PushPlus requires a friend, explicit channel, minimal data, 200 is submission only',async()=>{
 const c={plusToken:'test',people:{33:{channels:['wechat'],friend:'a'.repeat(32)}}};
 const j={recipient:33,order_id:5,description:'internal'};
 let requests=0;
 const mock=async(url,opts)=>{
  requests++;assert.equal(url,'https://www.pushplus.plus/send');const data=JSON.parse(opts.body);
  assert.equal(data.to,c.people[33].friend);assert.equal(data.channel,'wechat');assert.ok(!opts.body.includes(j.description));
  return {ok:true,json:async()=>({code:200,data:'synthetic'})};
 };
 assert.equal(await P.send(c,j,'wechat',null,mock),true);
 assert.equal(await P.send(c,j,'qq',null,mock),false);
 assert.equal(await P.send(c,{...j,recipient:34},'wechat',null,mock),false);
 assert.equal(await P.send(c,j,'app',null,mock),false);
 assert.equal(requests,1);
});
test('Huawei Android and Harmony use separate authenticated system notification requests',async()=>{
 const key=crypto.generateKeyPairSync('rsa',{modulusLength:2048});
 const c={deviceKey:'ab'.repeat(32),hms:{appId:'12',secret:'mock'},harmony:{projectId:'34',sub_account:'test',key_id:'t',private_key:key.privateKey}};
 const db=await fixture();db.db.exec('INSERT INTO app_sessions VALUES(10,33,NULL),(11,33,NULL)');
 for(const [i,platform] of ['hms','harmony'].entries()){
  const token='synthetic-device-'+platform;
  await P.bind(db,c,person(33),10+i,{platform,token});
  const device=(await P.options(db,c,33)).devices.find(d=>d.platform===platform);
  assert.ok(!device.sealed.includes(token));assert.throws(()=>P.unseal(c,'wrong',device.sealed));
  const post=async(url,opts)=>{
   if(url.includes('oauth2'))return {ok:true,json:async()=>({access_token:'fake'})};
   const data=JSON.parse(opts.body);
   if(platform==='hms'){
    assert.match(url,/v1\/12/);assert.equal(data.message.token[0],token);
    assert.match(data.message.android.notification.title,/维修工单/);
   }else{
    assert.match(url,/v3\/34/);assert.equal(data.target.token[0],token);
    assert.match(data.payload.notification.title,/维修工单/);assert.equal(opts.headers['push-type'],'0');
    const [h,p,s]=opts.headers.Authorization.slice(7).split('.');
    assert.ok(crypto.verify('sha256',Buffer.from(h+'.'+p),{key:key.publicKey,padding:crypto.constants.RSA_PKCS1_PSS_PADDING,saltLength:32},Buffer.from(s,'base64url')));
   }
   return {ok:true,json:async()=>({code:'80000000'})};
  };
  assert.equal(await P.send(c,{wave:'test'},platform,device,post),true);
 }
 db.db.exec('DELETE FROM app_sessions');assert.deepEqual((await P.options(db,c,33)).available,[]);
});
test('one subscribed order, one authorized account, no body or delivery to a different identity',async()=>{
 const db=await fixture();
 const mini={appId:'wx'+'a'.repeat(16),secret:'mock',templateId:'mock_template',titleKey:'thing1',idKey:'character_string2',timeKey:'time3'};
 const c={deviceKey:'dc'.repeat(32),mini};
 const grant={code:'wx_code',accepted:true,templateId:mini.templateId,openid:'untrusted'};
 let calls=0;
 const identity=async url=>{
   assert.equal(new URL(url).pathname,'/sns/jscode2session');
   return {ok:true,json:async()=>({openid:'verified_openid',session_key:'private'})};
 };
 const wx=async(url,opt)=>{
   if(url.includes('/stable_token'))return {ok:true,json:async()=>({access_token:'test'})};
   assert.equal(new URL(url).pathname,'/cgi-bin/message/subscribe/send');
   const body=JSON.parse(opt.body);calls++;
   assert.equal(body.touser,'verified_openid');assert.equal(body.template_id,mini.templateId);
   assert.match(body.page,/^pages\/repair\/repair\?id=\d+$/);
   assert.equal(body.data.thing1.value,'新维修工单');assert.match(body.data.time3.value,/^\d{4}-\d\d-\d\d \d\d:\d\d$/);
   for(const value of ['untrusted','private',base.description,base.location])assert.ok(!opt.body.includes(value));
   return {ok:true,json:async()=>({errcode:0})};
 };
 await assert.rejects(P.subscribe(db,{},33,grant,identity),{status:409});
 await assert.rejects(P.subscribe(db,c,33,{...grant,accepted:false},identity),{status:400});
 await assert.rejects(P.subscribe(db,c,33,grant,async()=>{throw Error('secret')}),{status:502});
 await P.subscribe(db,c,33,grant,identity);
 await assert.rejects(P.subscribe(db,c,34,grant,identity),{status:409});
 assert.equal((await P.miniStatus(db,c,33)).ready,true);
 assert.ok(!db.db.prepare('SELECT sealed FROM repair_mini').get().sealed.includes('verified_openid'));
 const send=(c,j,ch,d)=>P.send(c,j,ch,d,wx);
 for(let i=0;i<2;i++)await M.create(db,admin,M.input({...base,requestId:base.requestId+i}),[]);
 for(let i=0;i<14;i++)await P.tick(db,c,send);
 assert.equal(calls,1);assert.equal((await P.miniStatus(db,c,33)).ready,false);
 await P.subscribe(db,c,33,grant,identity);
 await M.create(db,admin,M.input(base),[]);
 await P.subscribe(db,c,33,{remove:true},identity);
 for(let i=0;i<7;i++)await P.tick(db,c,send);
 assert.equal(calls,1);assert.equal((await P.miniStatus(db,c,33)).bound,false);
});
test('QQ mailbox always uses its personal SMTP destination and a generic subject',async t=>{
 const c={people:{33:{email:'receiver@qq.com'}},smtp:{host:'smtp.qq.com',user:'sender@qq.com',password:'mock'}};
 let count=0;
 t.mock.method(require('nodemailer'),'createTransport',options=>{
   assert.equal(options.port,465);assert.equal(options.secure,true);
   return {sendMail:async mail=>{
     assert.equal(mail.to,c.people[33].email);assert.equal(mail.subject,'新维修工单 #6');
     assert.ok(!JSON.stringify(mail).includes(base.description));count++;
     return {accepted:[mail.to]};
   }};
 });
 assert.equal(await P.send(c,{recipient:33,order_id:6,description:base.description},'mail'),true);
 assert.equal(await P.send(c,{recipient:34},'mail'),false);
 assert.equal(count,1);
});

test('workshop reporting, management assignments, account moves and role caps',async()=>{
 const db=await fixture();
 db.db.exec(`INSERT INTO app_users VALUES
 (40,'employee','员工','viewer','employee','raw_grain',1),
 (41,'manager','车间管理员','raw_grain',NULL,NULL,1),
 (42,'leader','班长','viewer','shift_leader','raw_grain',1),
 (43,'othermanager','酿酒管理员','brewing',NULL,NULL,1),
 (44,'worker','维修','viewer','maintenance','raw_grain',1)`);
 const rawOrder={...base,kind:'mechanical'};
 const employee={id:40,role:'viewer',staffWorkshopCode:'raw_grain',staffPosition:'employee'};
 const manager={id:41,role:'raw_grain'};
 const recipients=(await M.people(db)).filter(M.eligible).map(p=>p.id);
 assert.deepEqual(recipients,['33','34','35','41','42','43','44']);
 for(const recipient of [1,33,40,43])await assert.rejects(M.create(db,employee,M.input({...rawOrder,recipients:[recipient]}),[]),{status:400});
 await assert.rejects(M.create(db,employee,M.input({...rawOrder,workshopCode:'brewing',recipients:[43]}),[]),{status:403});
 const key=await M.create(db,employee,M.input({...rawOrder,recipients:[41,42]}),[]);
 assert.equal((await M.list(db,{...employee,id:44})).total,1);
 assert.equal((await M.list(db,{id:43,role:'brewing'},{id:key})).total,0);
 assert.equal((await M.list(db,admin,{workshopCode:'raw_grain'})).total,1);
 await assert.rejects(M.list(db,manager,{workshopCode:'qu_making'}),{status:403});
 for(const id of [1,40,43,44])await assert.rejects(M.action(db,{id},key,'accept'),{status:404});
 await M.action(db,manager,key,'accept');
 assert.equal((await M.messages(db,employee)).items[0].event_kind,'accepted');
 db.db.exec("UPDATE app_users SET staff_workshop_code='brewing' WHERE id=42");
 const moved={...employee,id:42,staffWorkshopCode:'brewing',staffPosition:'shift_leader'};
 assert.equal((await M.list(db,moved)).pending,0);
 assert.equal((await M.messages(db,moved)).unread,0);
 await assert.rejects(M.action(db,moved,key,'accept'),{status:404});
 await M.action(db,manager,key,'finish','已恢复');
 assert.equal((await M.messages(db,moved)).items.length,0);
 db.db.exec("INSERT INTO app_feature_permissions(subject,rules) VALUES('account:41','{\"repair-orders\":\"read\"}')");
 assert.equal((await M.people(db,[41])).length,0);
});

test('finish archives once with real recipients, location, evidence and scoped lookup',async()=>{
 const db=await fixture({preview:true}),store=require('../src/maintenance-records-store').createStore(db);
 const R=require('../src/maintenance-records');
 const actor={role:'raw_grain',id:2},img=Buffer.from('synthetic');
 const id=await M.create(db,admin,M.input({...base,kind:'mechanical',equipment:'输送机',location:'进料口',workshopCode:'raw_grain',recipients:[2,11,35]}),[img]);
 await M.action(db,actor,id,'accept');
 await M.action(db,{id:11},id,'accept');
 for(let i=0;i<2;i++)await M.action(db,actor,id,'finish','更换皮带','磨损');
 await assert.rejects(M.action(db,actor,id,'finish','不同处理'),{status:409});
 const f=R.filter({mine:true,q:'进料口'},actor),result=await store.list(actor,f);
 assert.equal(result.total,1);
 assert.deepEqual(result.counts,{mechanical:1,electrical:0,other:0});
 const r=await store.detail(result.items[0].id,actor);
 assert.deepEqual([r.sourceOrderId,r.actorId,r.workshopCode,r.type,r.location,r.title,r.fault,r.cause,r.action,r.result,r.floor],
  [id,'2','raw_grain','mechanical','进料口','输送机',base.description,'磨损','更换皮带','restored',null]);
 assert.deepEqual(r.people.map(p=>p.id),['2','11']);
 assert.deepEqual(Buffer.from((await store.photo(r.photos[0].id,actor)).image),img);
 assert.equal(String((await M.list(db,actor,{})).items[0].recordId),r.id);
 const denied={...actor,featurePermissions:{'maintenance-records':'deny'}};
 assert.equal((await M.list(db,denied,{})).items[0].recordId,null);
 const refs=await store.findReferences({...require('../src/maintenance-references').searchInput({type:'mechanical',kind:'history',scope:'current',equipmentName:r.title}),workshopCode:r.workshopCode});
 assert.equal(refs.items[0].location,r.location);
 const book=new (require('exceljs').Workbook)();
 await book.xlsx.load(await require('../src/maintenance-records-export').workbook(result,f));
 const sheet=book.getWorksheet('维修明细');
 assert.equal(sheet.getCell('Q2').value,r.location);
 assert.equal(sheet.getCell('R2').value,id);
 assert.equal(sheet.getColumn(4).hidden,true);
 assert.deepEqual(book.getWorksheet('按维修类别').getColumn(1).values.slice(2),['机械维修','电气维修','其他']);
 await assert.rejects(store.detail(r.id,person(33)),{status:404});
 await assert.rejects(store.photo(r.photos[0].id,person(33)),{status:404});
});
test('a failed archive keeps the order open and retryable',async()=>{
 const db=await fixture(),actor=person(33);
 const id=await M.create(db,admin,M.input(base),[]);
 await M.action(db,actor,id,'accept');
 db.db.exec("CREATE TRIGGER fail_record BEFORE INSERT ON qu_maintenance_people BEGIN SELECT RAISE(ABORT,'archive failed'); END");
 await assert.rejects(M.action(db,actor,id,'finish','已修复'),/archive failed/);
 assert.equal(db.db.prepare('SELECT count(*) AS n FROM qu_maintenance_records').get().n,0);
 assert.equal((await M.list(db,actor,{})).items[0].state,'working');
 db.db.exec('DROP TRIGGER fail_record');
 await M.action(db,actor,id,'finish','已修复');
 assert.equal(db.db.prepare('SELECT cause FROM qu_maintenance_records').get().cause,'');
});
test('workshop kinds apply to orders and manual records',async()=>{
 const db=await fixture({preview:true}),R=require('../src/maintenance-records');
 for(const [code,id] of [['raw_grain',35],['brewing',36]]){
  const actor={...person(id),staffWorkshopCode:code};
  assert.deepEqual(Object.keys(R.typesFor(code)),['mechanical','electrical','other']);
  assert.deepEqual(R.locationOptions(code).floors,[]);
  await assert.rejects(M.create(db,actor,M.input({...base,recipients:[id]}),[]),{status:400});
  const data={...base,type:'agv',equipmentName:'提升机',fault:'卡顿',cause:'松动',action:'紧固',result:'restored'};
  assert.throws(()=>R.input(data,actor),{status:400});
  for(const type of Object.keys(R.typesFor(code)))assert.equal(R.input({...data,type},actor).location,base.location);
 }
 assert.deepEqual(Object.keys(R.typesFor('qu_making')),['agv','electrical','other']);
 await assert.rejects(M.create(db,admin,M.input({...base,kind:'mechanical'}),[]),{status:400});
});

test('old non-qu vehicle entries remain intact and count as other in list, detail, references and exports',async()=>{
 const db=await fixture({preview:true}),R=require('../src/maintenance-records'),store=require('../src/maintenance-records-store').createStore(db);
 const id=await M.create(db,admin,M.input(base),[]);
 await M.action(db,person(33),id,'accept');
 await M.action(db,person(33),id,'finish','复位');
 db.db.exec("UPDATE qu_maintenance_records SET workshop_code='raw_grain',vehicle_no=51,equipment_name='',source_order_id=NULL");
 const actor={role:'raw_grain',id:2};
 for(const user of [actor,admin]){
  const list=await store.list(user,R.filter({type:'other'},user),true);
  assert.equal(list.counts.other,1);
  assert.equal(list.items[0].type,'other');
  assert.equal((await store.detail(list.items[0].id,user)).title,'历史记录（原填车号 51）');
 }
 const refs=await store.findReferences({...require('../src/maintenance-references').searchInput({type:'other',kind:'history',scope:'all'}),workshopCode:'raw_grain'});
 assert.equal(refs.items[0].type,'other');
 assert.equal(db.db.prepare('SELECT repair_type FROM qu_maintenance_records').get().repair_type,'agv');
});

test('management tabs filter before pagination, and workload counts all authorized pages only',async()=>{
 const db=await fixture({preview:true}),R=require('../src/maintenance-records'),store=require('../src/maintenance-records-store').createStore(db);
 const actor=person(33),raw={id:2,role:'raw_grain'};
 for(let i=0;i<3;i++){
  const id=await M.create(db,admin,M.input({...base,requestId:'management_synthetic_'+i}),[]);
  assert.equal((await M.list(db,admin,{stage:'pending',filter:'submitted'})).total,1);
  await M.action(db,actor,id,'accept');
  assert.equal((await M.list(db,actor,{stage:'working',filter:'accepted'})).total,1);
  assert.equal((await M.list(db,person(34),{filter:'mine'})).total,1);
  if(i===0)await M.action(db,person(34),id,'accept');
  await M.action(db,actor,id,'finish','已修复');
 }
 assert.equal((await M.list(db,actor,{stage:'done',filter:'accepted'})).total,3);
 assert.equal((await M.list(db,raw,{stage:'done'})).total,0);
 await assert.rejects(M.list(db,actor,{stage:'mine'}),{status:400});
 const workload=u=>store.list(u,R.filter({workload:'1',pageSize:'1'},u));
 assert.deepEqual((await workload(actor)).workload.map(p=>[p.id,p.repairs]),[['33',3],['34',1]]);
 assert.deepEqual((await workload(raw)).workload,[]);
});

test('qu orders carry structured inspection coordinates into the archive without guessing old text',async()=>{
 const db=await fixture({preview:true}),R=require('../src/maintenance-records'),store=require('../src/maintenance-records-store').createStore(db);
 await M.ensureSiteColumn(db);
 for(const [kind,site] of [['agv',{floor:3,area:'东侧',vehicleNo:51}],['electrical',{floor:2,area:'南侧',station:'BHL',equipmentName:'驱动器'}]]){
  const input=M.input({...base,requestId:base.requestId+kind,kind,site});
  const key=await M.create(db,admin,input,[]);
  assert.equal(input.equipment,site.equipmentName||'51号车 · 翻曲车');
  await M.action(db,person(33),key,'accept');
  await M.action(db,person(33),key,'finish','处理完成');
  const records=await store.list(person(33),R.filter({type:kind,floor:site.floor,vehicleNo:site.vehicleNo,station:site.station},person(33)));
  assert.equal(records.total,1);
  const matched=await store.list(person(33),R.filter({q:site.vehicleNo?'51号车':'布勒设备'},person(33)));
  assert.equal(matched.total,1);
  const r=records.items[0];
  assert.deepEqual([r.floor,r.vehicleNo,r.station,r.location],[site.floor,site.vehicleNo||null,site.station||'',site.area]);
 }
 assert.throws(()=>M.input({...base,site:{floor:1,vehicleNo:58}}),{status:400});
 assert.throws(()=>M.input({...base,kind:'electrical',site:{floor:1,station:'S07'}}),{status:400});
 await assert.rejects(M.create(db,admin,M.input({...base,workshopCode:'raw_grain',kind:'electrical',site:{floor:1,station:'BHL'},recipients:[2]}),[]),{status:400});
});
test('repair suggestions stay in the permitted workshop and exclude hidden sources',async()=>{
 const db=await fixture({preview:true}),scope=require('../src/repair-scope'),user={id:2,role:'raw_grain'};
 await M.create(db,admin,M.input({...base,kind:'mechanical',workshopCode:'raw_grain',equipment:'提升机',location:'进料区',recipients:[2]}),[]);
 assert.equal((await scope.recentSites(db,user))[0].equipment,'提升机');
 assert.deepEqual(await scope.recentSites(db,{...user,featureVisibility:{'repair-orders':'hide'}}),[]);
 assert.deepEqual(await scope.recentSites(db,{id:36,role:'brewing'}),[]);
 assert.deepEqual(await scope.recentSites(db,person(33)),[]);
});
