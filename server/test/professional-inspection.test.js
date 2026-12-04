const test=require('node:test'),assert=require('node:assert/strict'),{Readable}=require('node:stream'),Excel=require('exceljs'),sharp=require('sharp');
const M=require('../src/professional-inspection'),{createRouter}=require('../src/routes/professional-inspection'),{createStore,where}=require('../src/professional-inspection-store');
const actor={id:'10',role:'viewer',staffWorkshopCode:'qu_making',staffPosition:'maintenance'},base={requestId:'professional_test_0001',workshopCode:'qu_making',specialty:'agv',location:'三楼',equipment:'51号车',description:'本地合成问题',photoCount:1};
async function dispatch(router,{method='GET',url='/',user=actor,body=base,files=[]}={}){let data,headers={};if(method==='POST'){const form=new FormData();form.set('payload',JSON.stringify(body));for(const bytes of files)form.append('photos',new Blob([bytes],{type:'image/jpeg'}),'test.jpg');const r=new Response(form);headers={'content-type':r.headers.get('content-type')};data=Buffer.from(await r.arrayBuffer());headers['content-length']=String(data.length)}const req=Readable.from(data?[data]:[]);Object.assign(req,{method,url,headers,user,query:Object.fromEntries(new URL(url,'http://fixture.local').searchParams)});return new Promise(resolve=>{const res={code:200,set(){return this},status(v){this.code=v;return this},type(){return this},attachment(){return this},json(body){resolve({status:this.code,body})},send(body){resolve({status:this.code,body})}};router.handle(req,res,e=>resolve({status:e?.status||404,message:e?.message}))})}
test('fixed categories accept AGV and electrical only',()=>{assert.deepEqual(M.SPECIALTIES,{agv:'AGV专业点检',electrical:'电气专业点检'});for(const specialty of Object.keys(M.SPECIALTIES))assert.equal(M.input({...base,specialty},actor).specialty,specialty);for(const specialty of ['机械','other','','AGV专业点检','toString',['agv'],{toString:()=> 'agv'}])assert.throws(()=>M.input({...base,specialty},actor),{status:400})});
test('only qu maintenance and verified admin account can use professional inspection',()=>{assert.deepEqual(M.WORKSHOPS,{qu_making:'制曲车间'});for(const workshop of ['raw_grain','qu_making','brewing']){assert.equal(M.allowed({role:workshop}),false);for(const staffPosition of ['maintenance','manufacturer_maintenance','employee','group_leader','shift_leader'])assert.equal(M.allowed({role:'viewer',staffWorkshopCode:workshop,staffPosition}),workshop==='qu_making'&&['maintenance','manufacturer_maintenance'].includes(staffPosition))}assert.equal(M.scope({role:'admin',username:'admin'}),'qu_making');for(const workshop of ['raw_grain','brewing'])for(const u of [actor,{role:'admin',username:'admin'}])assert.throws(()=>M.scope(u,workshop),{status:403});for(const u of [null,{role:'viewer'},{role:'viewer',workshopCode:'qu_making'},{role:'admin',username:'other',displayName:'程子硕'},{role:'bogus'}])assert.equal(M.allowed(u),false)});
test('required text and identifiers reject invalid data',()=>{for(const patch of [{description:''},{location:' '},{description:'x'.repeat(4001)},{location:'bad\u0000'},{requestId:'x'},{requestId:['professional_test_0001']},{workshopCode:'brewing'}])assert.throws(()=>M.input({...base,...patch},actor));assert.throws(()=>M.input(null,actor));assert.throws(()=>M.id('0'))});
test('AGV inspection validates and persists a vehicle number while electrical keeps equipment text',()=>{
 for(const number of [1,57,'09'])assert.equal(M.input({...base,vehicleNo:number,equipment:'忽略旧设备'},actor).equipment,Number(number)+'号车');
 for(const number of ['',0,58,'29号','1.5',[29]])assert.throws(()=>M.input({...base,vehicleNo:number},actor),{status:400});
 assert.throws(()=>M.input({...base,equipment:'潜伏式AGV'},actor),{status:400});
 assert.equal(M.input(base,actor).equipment,'51号车');
 assert.equal(M.input({...base,specialty:'electrical',vehicleNo:1,equipment:'温控器'},actor).equipment,'温控器');
 assert.equal(M.storedVehicleNo('前输送辊电机'),null);
});
test('structured reports use maintenance floors and stations with optional area',()=>{
 const {location,equipment,...report}=base;
 const agv=M.input({...report,floor:4,vehicleNo:51},actor);
 assert.deepEqual([agv.location,agv.equipment,agv.floor,agv.station,agv.area],['4楼','51号车',4,null,'']);
 const electrical={...report,specialty:'electrical',floor:'2',station:'BHL',area:' 东侧通道 '};
 const saved=M.input(electrical,actor);
 assert.deepEqual([saved.location,saved.equipment,saved.floor,saved.station,saved.area],['2楼 · 布勒设备 · 东侧通道','',2,'BHL','东侧通道']);
 for(const patch of [{floor:0},{floor:[1]},{floor:null},{station:''},{station:'S07'},{area:'x'.repeat(151)}]){
  assert.throws(()=>M.input({...electrical,...patch},actor),{status:400});
 }
});
test('existing inspection schema adds only missing position columns',async()=>{
 const {tables,ensureProfessionalInspectionSchema}=require('../src/professional-inspection-schema');
 const columns=new Set(['floor']);
 const alterations=[];
 const db={query:async sql=>{
  if(tables.includes(sql))return;
  if(sql.includes('information_schema.COLUMNS'))return [[...columns].map(name=>({name}))];
  alterations.push(sql);
  for(const match of sql.matchAll(/ADD COLUMN (\w+)/g))columns.add(match[1]);
 }};
 await ensureProfessionalInspectionSchema(db);
 await ensureProfessionalInspectionSchema(db);
 assert.deepEqual([...columns],['floor','station','area']);
 assert.equal(alterations.length,1);
 assert.doesNotMatch(alterations[0],/ADD COLUMN floor/);
});
test('filters validate real dates, year bounds, category, paging and scope',()=>{for(const q of [{from:'2026-02-30'},{from:'2024-01-01',to:'2026-01-01'},{from:'2026-11-20',to:'2026-11-01'},{specialty:'mechanical'},{page:'1x'},{pageSize:101},{mine:'yes'},{workshopCode:'raw_grain'}])assert.throws(()=>M.filter(q,actor));const f=M.filter({from:'2026-11-01',to:'2026-11-20',specialty:'electrical',mine:'true',q:'%_\\'},actor),w=where(f,actor);assert.equal(f.workshopCode,'qu_making');assert.ok(w.args.includes('%_\\'));assert.ok(w.sql.includes('r.actor_id=?'));assert.ok(w.sql.includes('r.workshop_code=?'));assert.equal(M.today(new Date('2026-11-19T16:00:00Z')),'2026-11-20')});
test('context, login and unassigned users do not leak records',async()=>{const r=createRouter({});assert.equal((await dispatch(r,{user:null})).status,401);assert.equal((await dispatch(r,{user:{role:'viewer'}})).status,403);const c=await dispatch(r,{url:'/context'});assert.deepEqual(c.body.data.specialties,M.SPECIALTIES);assert.deepEqual(c.body.data.workshops,[{code:'qu_making',name:'制曲车间'}]);assert.deepEqual(c.body.data.floors,[1,2,3,4,5]);assert.deepEqual(c.body.data.stations.at(-1),{code:'BHL',label:'布勒设备',building:''});assert.deepEqual(c.body.data.vehicles[50],{number:51,family:'翻曲车'})});
test('only the designated system administrator can delete an inspection record',async()=>{
 const admin={id:'1',role:'admin',username:'admin'},calls=[];
 const router=createRouter({remove:async(user,id)=>calls.push([user,id])});
 for(const user of [null,actor,{role:'qu_making'},{role:'admin',username:'other'}]){
  assert.equal((await dispatch(router,{method:'DELETE',url:'/7',user})).status,user?403:401);
 }
 assert.equal((await dispatch(router,{url:'/context',user:actor})).body.data.canDelete,false);
 assert.equal((await dispatch(router,{url:'/context',user:admin})).body.data.canDelete,true);
 assert.equal((await dispatch(router,{method:'DELETE',url:'/bad',user:admin})).status,400);
 assert.deepEqual((await dispatch(router,{method:'DELETE',url:'/7',user:admin})).body,{success:true});
 assert.deepEqual(calls,[[admin,'7']]);
});
test('denied workshops and nonmaintenance accounts cannot use any route, including old photo links',async()=>{const r=createRouter({});for(const user of [{id:'2',role:'viewer',staffWorkshopCode:'raw_grain',staffPosition:'maintenance'},{id:'3',role:'viewer',staffWorkshopCode:'brewing',staffPosition:'manufacturer_maintenance'},{id:'4',role:'qu_making'},{id:'5',role:'viewer',staffWorkshopCode:'qu_making',staffPosition:'employee'},{id:'6',role:'admin',username:'not_admin',displayName:'程子硕'}]){for(const url of ['/context','/','/export','/1','/photos/1'])assert.equal((await dispatch(r,{url,user})).status,403);assert.equal((await dispatch(r,{method:'POST',user})).status,403)}});
test('route requires real complete photos, canonical categories and hashes retries',async()=>{let calls=0,last,firstHash;const r=createRouter({save:async(u,d,p,h)=>{calls++;assert.equal(p.length,1);assert.equal((await sharp(p[0].image).metadata()).format,'jpeg');if(firstHash)assert.equal(h,firstHash);firstHash=h;last=d;return {id:'1'}}});const bytes=await sharp({create:{width:20,height:20,channels:3,background:'red'}}).png().toBuffer();for(let n=0;n<2;n++)assert.equal((await dispatch(r,{method:'POST',files:[bytes]})).status,201);assert.equal(calls,2);assert.equal(last.specialty,'agv');for(const opts of [{files:[],body:{...base,photoCount:0}},{files:[Buffer.from('not image')]},{files:[bytes],body:{...base,photoCount:2}},{files:[bytes],body:{...base,specialty:'other'}}])assert.equal((await dispatch(r,{method:'POST',...opts})).status,400);assert.equal(calls,2)});
test('store detail and photo enforce workshop access on every lookup',async()=>{const row={id:1,actor_id:10,workshop_code:'raw_grain',inspection_date:'2026-11-20',created_at:'2026-11-20 00:00:00'};const store=createStore({query:async()=>[[row]]});for(const u of [actor,{role:'admin',username:'admin'}]){await assert.rejects(()=>store.detail(u,'1'),{status:403});await assert.rejects(()=>store.photo(u,'1'),{status:403})}assert.equal(M.filter({},{role:'admin',username:'admin'}).workshopCode,'qu_making')});
test('save rechecks enabled account and workshop inside transaction',async()=>{for(const row of [{id:10,enabled:0,role:'viewer',staff_workshop_code:'qu_making'},{id:10,enabled:1,role:'viewer',staff_workshop_code:'raw_grain',staff_position:'maintenance'},{id:10,enabled:1,role:'viewer',staff_workshop_code:'qu_making',staff_position:'operator'},{id:10,enabled:1,role:'admin',username:'renamed_admin'},{id:10,enabled:1,role:'admin'}]){let rolled=false,released=false;const c={beginTransaction:async()=>{},query:async sql=>{assert.ok(sql.startsWith('SELECT id,username'));return [[row]]},rollback:async()=>{rolled=true},release:()=>{released=true}};await assert.rejects(()=>createStore({getConnection:async()=>c}).save(actor,M.input(base,actor),[],'hash'),{status:403});assert.ok(rolled&&released)}});
test('export uses fixed Chinese categories and preserves user text as strings not formulas',async()=>{const f=M.filter({from:'2026-11-01',to:'2026-11-20',specialty:'agv'},actor),data={total:1,groups:[{workshopCode:'qu_making',specialty:'agv',count:1}],items:[{id:'1',inspectionDate:'2026-11-20',workshopCode:'qu_making',specialty:'agv',location:'三楼',description:'=HYPERLINK("bad")',createdAt:'2026-11-20T01:00:00Z',photoCount:2}]},bytes=await require('../src/professional-inspection-export').workbook(data,f),w=new Excel.Workbook();await w.xlsx.load(bytes);assert.equal(w.worksheets.length,3);assert.equal(w.worksheets[0].getCell('D2').value,'AGV专业点检');assert.equal(w.worksheets[0].getCell('G2').value,'=HYPERLINK("bad")');assert.equal(w.worksheets[0].getCell('I2').value,'2026-11-20 09:00:00');assert.equal(w.worksheets[1].getCell('B5').value,'AGV专业点检')});
test('inspection schema only adds tables and keeps routing ahead of inventory gates',()=>{const fs=require('fs'),sql=require('../src/professional-inspection-schema').tables.join('\n'),app=fs.readFileSync(require.resolve('../src/app'),'utf8');assert.doesNotMatch(sql,/\b(?:DROP|DELETE|TRUNCATE|ALTER)\b/);assert.equal((sql.match(/CREATE TABLE IF NOT EXISTS/g)||[]).length,3);assert.match(sql,/qu_maintenance_inspection_sources[\s\S]+issue_id BIGINT UNSIGNED NOT NULL PRIMARY KEY[\s\S]+record_id BIGINT UNSIGNED NOT NULL UNIQUE/);assert.ok(app.indexOf("app.use('/api/professional-inspection'")<app.indexOf('enforceRawEmployeeAccess'))});
