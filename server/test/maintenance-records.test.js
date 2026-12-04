const test=require('node:test'),assert=require('node:assert/strict'),{Readable}=require('node:stream'),Excel=require('exceljs'),sharp=require('sharp');
const M=require('../src/maintenance-records'),{createRouter}=require('../src/routes/maintenance-records'),{createMemoryStore}=require('./fixtures/maintenance-records-memory.cjs'),{createStore}=require('../src/maintenance-records-store');
const users=[{id:1,username:'admin',display_name:'程子硕',role:'admin',enabled:1},{id:3,username:'qu',display_name:'制曲管理员',role:'qu_making',enabled:1},...['maintenance','manufacturer_maintenance','employee'].map((position,i)=>({id:10+i,username:'test'+i,display_name:['车间维修','厂家维修','普通员工'][i],role:'viewer',staff_workshop_code:'qu_making',staff_position:position,enabled:1})),{id:20,username:'raw',display_name:'原粮维修',role:'viewer',staff_workshop_code:'raw_grain',staff_position:'maintenance',enabled:1}];
const actor=M.userView(users[2]);const input=(extra={})=>({requestId:'test_submission_000001',type:'agv',result:'restored',floor:1,vehicleNo:'51',fault:'本地合成故障',cause:'接触不良',action:'紧固后试运行',coRepairerIds:[],photoCount:0,...extra});
async function dispatch(router,{method='GET',url='/',user=actor,body,files=[]}={}){let data,headers={};if(method==='POST'){const form=new FormData();form.set('payload',typeof body==='string'?body:JSON.stringify(body));for(const p of files)form.append('photos',new Blob([p.bytes],{type:p.mime||'image/jpeg'}),'test.jpg');const response=new Response(form);headers={'content-type':response.headers.get('content-type')};data=Buffer.from(await response.arrayBuffer());headers['content-length']=String(data.length)}const req=Readable.from(data?[data]:[]);Object.assign(req,{method,url,headers,user,query:Object.fromEntries(new URL(url,'http://fixture.local').searchParams)});return new Promise(resolve=>{const res={code:200,headers:{},set(k,v){this.headers[k]=v;return this},status(v){this.code=v;return this},type(v){this.headers.type=v;return this},attachment(v){this.headers.filename=v;return this},json(body){resolve({status:this.code,body,headers:this.headers})},send(body){resolve({status:this.code,body,headers:this.headers})}};router.handle(req,res,e=>resolve({status:e?.status||404,message:e?.message}))})}

test('qu read/write rights are independent of inventory and reject other workshops',()=>{for(const u of users){const v=M.userView(u);assert.equal(M.canRead(v),u.id!==20);assert.equal(M.canWrite(v),[1,3,10,11].includes(u.id))}assert.equal(M.canRead({role:'viewer',workshopCode:'qu_making'}),false);assert.equal(M.canRead(null),false)});
test('all 57 vehicle numbers accept every floor; families cover exactly the supplied groups',()=>{for(let n=1;n<=57;n++)for(let floor=1;floor<=5;floor++)assert.equal(M.input(input({vehicleNo:String(n),floor}),actor).vehicleNo,n);assert.equal(M.family(51),'翻曲车');assert.equal(M.family(53),'平衡重');assert.equal(M.family(55),'潜伏车');assert.equal(M.family(58),'')});
test('only electrical records contain stations; buildings are derived and no number is required for electrical',()=>{for(const station of M.STATIONS){const data=M.input(input({type:'electrical',vehicleNo:null,station}),actor);assert.equal(data.station,station);assert.ok(station==='BHL'?M.stationName(station)==='布勒设备':M.building(station))}for(const patch of [{vehicleNo:'0'},{vehicleNo:'58'},{vehicleNo:'51号车'},{vehicleNo:'1.2'},{floor:6},{floor:'1.0'},{station:'S01'},{type:'electrical',vehicleNo:null,station:'S07'}])assert.throws(()=>M.input(input(patch),actor),e=>e.status===400)});
test('required texts, input bounds and contributor IDs reject malformed bodies',()=>{for(const patch of [{cause:''},{action:''},{fault:' '},{cause:'x'.repeat(2001)},{coRepairerIds:['0']},{coRepairerIds:Array(11).fill('11')},{type:'other'},{result:'approved'},{requestId:'x'},{fault:'bad\u0000'}])assert.throws(()=>M.input(input(patch),actor),e=>e.status===400);assert.deepEqual(M.input(input({coRepairerIds:['10','11','11']}),actor).coRepairerIds,['11'])});
test('week boundaries use Beijing date and strict calendar validation',()=>{assert.equal(M.today(new Date('2026-11-17T16:00:00Z')),'2026-11-18');assert.deepEqual(M.period('2026-11-18'),{from:'2026-11-16',to:'2026-11-22'});for(const q of [{from:'2026-02-30'},{from:'2026-11-20',to:'2026-11-01'},{from:'2024-01-01',to:'2026-11-18'},{page:'1x'},{mine:'other'},{floor:7}])assert.throws(()=>M.filter(q,actor),e=>e.status===400)});
test('denied accounts cannot touch records, candidates, exports or photos',async()=>{let touched=0;const router=createRouter(new Proxy({},{get:()=>()=>{touched++;throw Error('must not reach store')}}));for(const user of [null,M.userView(users[5]),{id:5,role:'brewing'},{id:6,role:'viewer'}])for(const url of ['/','/context','/export','/1','/photos/1'])assert.equal((await dispatch(router,{url,user})).status,user?403:401);assert.equal(touched,0)});
test('candidate names include existing manufacturer and Cheng, exclude ordinary/other-workshop staff',async()=>{const router=createRouter(createMemoryStore(users)),r=await dispatch(router,{url:'/context'});assert.equal(r.status,200);assert.deepEqual(r.body.data.people.map(p=>p.name),['程子硕','车间维修','厂家维修']);assert.ok(r.body.data.people.every(p=>Object.keys(p).join(',')==='id,name'))});
test('ordinary qu staff can read but cannot submit, even multipart bodies are not parsed',async()=>{const router=createRouter(createMemoryStore(users)),r=await dispatch(router,{method:'POST',user:M.userView(users[4]),body:'bad json'});assert.equal(r.status,403)});
test('only system administrators can delete maintenance records, including records by other users',async()=>{
 const admin=M.userView(users[0]),calls=[];
 const router=createRouter({candidates:async()=>[],remove:async(user,id)=>calls.push([user,id])});
 for(const user of [null,...users.slice(1).map(M.userView)]){
  assert.equal((await dispatch(router,{method:'DELETE',url:'/7',user})).status,user?403:401);
 }
 assert.equal((await dispatch(router,{url:'/context',user:M.userView(users[1])})).body.data.canDelete,false);
 assert.equal((await dispatch(router,{url:'/context',user:admin})).body.data.canDelete,true);
 assert.equal((await dispatch(router,{method:'DELETE',url:'/bad',user:admin})).status,400);
 assert.deepEqual((await dispatch(router,{method:'DELETE',url:'/7',user:admin})).body,{success:true});
 assert.deepEqual(calls,[[admin,'7']]);
});
test('multipart save derives actor, preserves separate cause, supports self repair and replay without duplicates',async()=>{const store=createMemoryStore(users),router=createRouter(store);let r=await dispatch(router,{method:'POST',body:input({actorId:20,actorName:'伪造',repairDate:'2000-01-01'})});assert.equal(r.status,201);assert.equal(r.body.data.actorId,'10');assert.equal(r.body.data.actorName,'车间维修');assert.equal(r.body.data.repairDate,M.today());assert.equal(r.body.data.people.length,1);assert.equal(r.body.data.cause,'接触不良');r=await dispatch(router,{method:'POST',body:input()});assert.equal(r.status,201);assert.equal(store.records.length,1);assert.equal((await dispatch(router,{method:'POST',body:input({cause:'不同'})})).status,409)});
test('multiple contributors, own-participation filtering and disabled candidates follow existing accounts',async()=>{const local=structuredClone(users),store=createMemoryStore(local),router=createRouter(store);let r=await dispatch(router,{method:'POST',body:input({coRepairerIds:['1','11']})});assert.equal(r.status,201);assert.deepEqual(r.body.data.people.map(p=>p.id),['10','1','11']);const f=M.filter({mine:'true'},M.userView(local[3]));assert.equal((await store.list(M.userView(local[3]),f)).total,1);local[3].enabled=0;r=await dispatch(router,{method:'POST',body:input({requestId:'new_submission_00002',coRepairerIds:['11']})});assert.equal(r.status,400)});
test('repair list counts all matching categories across pages and uses the same SQL filters',async()=>{
 const query='/?mine=true&floor=2&result=restored&q=合成&pageSize=1';
 const store=createMemoryStore(users),router=createRouter(store);
 for(const [index,extra] of [{type:'electrical',vehicleNo:null,station:'BHL'},{},{floor:1}].entries()){
  const saved=await dispatch(router,{method:'POST',body:input({floor:2,requestId:'counts_submission_0000'+index,...extra})});
  assert.equal(saved.status,201);
 }
 for(const [page,type] of [[1,'agv'],[2,'electrical']]){
  const response=await dispatch(router,{url:query+'&page='+page});
  assert.equal(response.status,200);
  assert.deepEqual(response.body.data.items.map(item=>item.type),[type]);
  assert.equal(response.body.data.total,2);
  assert.deepEqual(response.body.data.counts,{agv:1,electrical:1});
 }
 const selected=await dispatch(router,{url:query+'&type=agv'});
 assert.equal(selected.body.data.total,1);
 assert.deepEqual(selected.body.data.counts,{agv:1,electrical:0});

 const calls=[];
 const sqlStore=createStore({query:async(sql,args)=>{
  calls.push({sql,args});
  return calls.length===1?[[{total:'16',agv:'9',electrical:'7'}]]:[[]];
 }});
 const filter=M.filter({from:'2026-11-16',to:'2026-11-22',mine:'true',floor:'2',result:'restored',q:'合成',pageSize:'5',page:'2'},actor);
 const summary=await sqlStore.list(actor,filter);
 assert.equal(summary.total,16);
 assert.deepEqual(summary.counts,{agv:9,electrical:7});
 assert.equal(calls.length,2);
 assert.match(calls[0].sql,/COUNT\(CASE WHEN r\.repair_type='agv' THEN 1 END\) AS agv/);
 assert.match(calls[0].sql,/COUNT\(CASE WHEN r\.repair_type='electrical' THEN 1 END\) AS electrical/);
 const table='FROM qu_maintenance_records r WHERE ';
 assert.equal(calls[0].sql.split(table)[1],calls[1].sql.split(table)[1].split(' ORDER BY ')[0]);
 assert.deepEqual(calls[0].args,['2026-11-16','2026-11-22',actor.id,'restored',2,...Array(5).fill('合成')]);
 assert.deepEqual(calls[1].args,[...calls[0].args,5,5]);
});
test('valid photos stay authenticated and malformed or missing attachments are rejected atomically',async()=>{const store=createMemoryStore(users),router=createRouter(store),bytes=await sharp({create:{width:20,height:12,channels:3,background:'#a03146'}}).png().toBuffer();let r=await dispatch(router,{method:'POST',body:input({photoCount:1}),files:[{bytes,mime:'image/png'}]});assert.equal(r.status,201);const photo=await dispatch(router,{url:'/photos/'+r.body.data.photos[0].id});assert.equal(photo.status,200);assert.equal(photo.body[0],255);assert.equal((await dispatch(router,{url:'/photos/1',user:null})).status,401);for(const [body,files]of [[input({requestId:'new_submission_00003',photoCount:1}),[]],[input({requestId:'new_submission_00004',photoCount:1}),[{bytes:Buffer.from('not image'),mime:'image/jpeg'}]],[input({requestId:'new_submission_00005',photoCount:1}),[{bytes,mime:'application/pdf'}]]])assert.equal((await dispatch(router,{method:'POST',body,files})).status,400);assert.equal(store.records.length,1)});
test('weekly workbook has real counts, cause and all participants, with text cells instead of formulas',async()=>{const store=createMemoryStore(users),router=createRouter(store);await dispatch(router,{method:'POST',body:input({fault:'=HYPERLINK("https://example.invalid")',coRepairerIds:['11']})});const r=await dispatch(router,{url:'/export?mine=true'});assert.equal(r.status,200);const book=await new Excel.Workbook().xlsx.load(r.body);assert.deepEqual(book.worksheets.map(s=>s.name),['维修明细','统计口径','按维修类别','按人员参与','按位置']);const sheet=book.getWorksheet('维修明细');assert.equal(sheet.getCell('J2').value,'接触不良');assert.equal(sheet.getCell('I2').type,Excel.ValueType.String);assert.equal(sheet.getCell('I2').value,'=HYPERLINK("https://example.invalid")');assert.match(sheet.getCell('N2').value,/厂家维修/);assert.equal(book.getWorksheet('按人员参与').rowCount,3);assert.ok(!JSON.stringify(book.model).includes('维修工时'))});

test('production SQL store rechecks account/collaborator permissions inside the transaction and rolls back',async()=>{for(const accounts of [[{...users[2],enabled:0}],[users[2],{...users[3],enabled:0}]] ){const writes=[];let rolled=false,released=false;const c={beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>rolled=true,release:()=>released=true,query:async(sql,args)=>{if(sql.includes('FROM app_users'))return [accounts];if(sql.startsWith('SELECT id,payload_hash'))return [[]];writes.push(sql);return [{insertId:1}]}};const store=createStore({getConnection:async()=>c});await assert.rejects(()=>store.save(actor,M.input(input({coRepairerIds:['11']}),actor),[],'hash'),e=>[400,403].includes(e.status));assert.equal(writes.length,0);assert.equal(rolled,true);assert.equal(released,true)}});
test('schema is only additive and API is mounted before inventory gates without reviving old work orders',()=>{const fs=require('fs'),sql=fs.readFileSync(require.resolve('../sql/migration_qu_maintenance_records_20261118.sql'),'utf8'),app=fs.readFileSync(require.resolve('../src/app'),'utf8');assert.doesNotMatch(sql,/\b(?:DROP|DELETE|TRUNCATE|ALTER)\b/);assert.equal((sql.match(/CREATE TABLE IF NOT EXISTS/g)||[]).length,3);assert.ok(app.indexOf("app.use('/api/maintenance-records'")<app.indexOf('enforceRawEmployeeAccess'));assert.doesNotMatch(sql,/maintenance_work_orders/)});

