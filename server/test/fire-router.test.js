const test=require('node:test');
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const Excel=require('exceljs');
const sharp=require('sharp');
const {createRouter}=require('../src/routes/fire-inspection');
// Invoke the Express router directly; these tests never allocate a listening port.
function request(router,{method='POST',url='/points/4/records',body={},user={id:5,role:'viewer',staffWorkshopCode:'raw_grain',displayName:'张三'},observeResponse}={}){
 return new Promise((resolve,reject)=>{
  const req={method,url,originalUrl:url,query:Object.fromEntries(new URL(url,'http://local').searchParams),body,user,headers:{}};
  const res=Object.assign(new EventEmitter(),{statusCode:200,headers:{},set(key,value){this.headers[key]=value;return this;},status(code){this.statusCode=code;return this;},json(data){resolve({status:this.statusCode,body:data});},type(value){return this.set('Content-Type',value);},send(data){resolve({status:this.statusCode,body:data,headers:this.headers});}});
  observeResponse?.(res);
  router.handle(req,res,error=>reject(error||new Error('No route matched')));
 });
}
function fixture({photoOwner=5,revoked=false,multi=false}={}){
 const assets=[{id:7,type:'extinguisher',name:'灭火器',quantity:1,status:'active'},...(multi?[{id:8,type:'extinguisher',name:'灭火器',quantity:1,status:'active'}]:[])];
 const state={records:[],mappings:[],photos:[{id:11,point_id:4,asset_id:multi?7:null,owner_id:photoOwner,record_id:null,issue_id:null,mime:'image/jpeg',filename:'现场.jpg'},...(multi?[{id:12,point_id:4,asset_id:8,owner_id:5,record_id:null,issue_id:null,mime:'image/jpeg',filename:'现场B.jpg'}]:[])],revoked};let backup;
 const db={beginTransaction:async()=>{backup=structuredClone(state);},commit:async()=>{},rollback:async()=>{Object.assign(state,backup);},release(){},getConnection:async()=>db,query:async(sql,args=[])=>{
  if(sql.startsWith('SELECT id FROM fire_areas'))return[state.revoked?[]:[{id:2}]];
  if(sql.startsWith('SELECT cp.*,c.status'))return[[{area_id:2,cycle_status:'open',snapshot_json:{id:args[1],areaId:2,code:'P4',name:'北门',assets}}]];
  if(sql.startsWith('SELECT id,point_id,cycle_id,items_json'))return[state.records.filter(r=>r.actor_id===args[0]&&r.request_id===args[1])];
  if(sql.startsWith('SELECT id FROM fire_records WHERE cycle_id'))return[state.records.filter(r=>r.cycle_id===args[0]&&r.point_id===args[1])];
  if(sql.startsWith('SELECT ra.asset_id,r.id AS record_id,'))return[state.mappings.filter(r=>r.cycle_id===args[0]&&r.point_id===args[1]).map(m=>({...m,...Object.fromEntries(['actor_name','actual_checked_at'].map(k=>[k,state.records.find(r=>r.id===m.record_id)?.[k]]))}))];
  if(sql.startsWith('INSERT INTO fire_records')){const keys=['cycle_id','point_id','area_id','actor_id','actor_name','actual_checked_at','backfill_reason','result','remark','items_json','point_snapshot','request_id'],r={id:state.records.length+1,submitted_at:'2026-10-26 04:01:00'};keys.forEach((k,i)=>r[k]=args[i]);state.records.push(r);return[{insertId:r.id}];}
  if(sql.startsWith('SELECT id,owner_id,point_id,'))return[state.photos.filter(p=>args.includes(p.id))];
  if(sql.startsWith('UPDATE fire_photos SET record_id')){for(const p of state.photos)if(args.slice(1).includes(p.id))p.record_id=args[0];return[{affectedRows:1}];}
  if(sql.startsWith('SELECT * FROM fire_records WHERE id'))return[state.records.filter(r=>r.id===args[0])];
  if(sql.startsWith('INSERT INTO fire_record_assets')){const keys=['cycle_id','point_id','asset_id','record_id','result'],row={};keys.forEach((k,i)=>row[k]=args[i]);state.mappings.push(row);return[{affectedRows:1}];}
  if(sql.includes('FROM fire_photos WHERE record_id'))return[state.photos.filter(p=>p.record_id===args[0])];
  throw new Error(`Unexpected query: ${sql}`);
 }};
 return{state,router:createRouter(db)};
}
const payload=()=>({cycleId:1,result:'normal',items:[{assetId:7,result:'normal',remark:''}],photoIds:[11],requestId:'idempotent_12345',actorId:999,actorName:'伪造'});




test('fire router rejects unrelated workshop roles before any business operation',async()=>{
 const {state,router}=fixture();await assert.rejects(()=>request(router,{body:payload(),user:{id:5,role:'viewer',staffWorkshopCode:'qu_making'}}),/未授权消防点检/);assert.equal(state.records.length,0);
});
test('fire scan opens the automatic current month and reports a replaced old object unassigned while explicit history remains available',async()=>{
 const asset=id=>({id,type:'extinguisher',name:'灭火器',quantity:1,status:'active'});
 const db={query:async(sql,args=[])=>{
  if(sql.startsWith('SELECT cp.cycle_id')){assert.ok(!sql.includes('JSON_CONTAINS'));return[[{cycle_id:2}]];}
  if(sql.startsWith('SELECT cp.*,c.status'))return[[{area_id:2,cycle_status:'open',cycle_name:args[0]===2?'新周期':'旧周期',snapshot_json:{id:4,areaId:2,code:'P4',name:'北门',assets:[asset(args[0]===2?8:7)]}}]];
  if(sql.startsWith('SELECT ra.asset_id,r.id AS record_id')){assert.match(sql,/r\.archived_at IS NULL/);return[[]];}
  if(sql.startsWith('SELECT r.id,r.result')){assert.match(sql,/r\.archived_at IS NULL/);return[[]];}
  if(sql.startsWith('SELECT p.*,a.name AS area_name'))return[[{id:4,area_id:2,area_name:'一区',code:'P4',name:'北门'}]];
  if(sql.startsWith('SELECT * FROM fire_assets WHERE point_id'))return[[{...asset(8),point_id:4}]];
  if(sql.startsWith('SELECT * FROM fire_assets WHERE id'))return[[{...asset(7),point_id:4,active:0}]];
  if(sql.startsWith('SELECT id FROM fire_records')){assert.match(sql,/archived_at IS NULL/);return[[]];}
  if(sql.startsWith('SELECT area_id,section_name FROM fire_points'))return[[{area_id:2}]];
  if(sql.startsWith('SELECT id,active FROM fire_assets'))return[[{id:7,active:0}]];
  if(sql.includes('FROM fire_photos WHERE point_id'))return[[]];
  if(sql.includes('FROM fire_issues i JOIN fire_records r'))return[[{id:9,point_id:4,record_id:16,cycle_id:1,status:'resolved',has_recognition:1}]];
  if(sql.includes('FROM fire_issue_events'))return[[{id:19,action:'resolve'}]];
  if(sql.includes('FROM fire_photos WHERE (issue_id=')){assert.deepEqual(args,[9,16]);return[[{id:11},{id:12,issue_event_id:19}]];}
  throw Error(`Unexpected query: ${sql}`);
 }};
 const router=createRouter(db,{currentPeriod:async()=>({id:2,automatic:true,inspectionMonth:'2026-10'})}),user={id:1,role:'admin',displayName:'管理员'};
 const current=await request(router,{method:'GET',url:'/points/4?assetId=7',user});assert.equal(current.body.data.cycleId,2);assert.equal(current.body.data.dispatchStatus,'unassigned');assert.equal(current.body.data.workOrder,null);assert.equal(current.body.data.targetAsset.id,7);assert.equal(current.body.data.targetAsset.status,'retired');
 const past=await request(router,{method:'GET',url:'/points/4?cycleId=1&assetId=7',user});assert.equal(past.body.data.workOrder.cycleId,1);assert.equal(past.body.data.workOrder.assetId,7);assert.equal(past.body.data.workOrder.status,'pending');
 const [issue]=past.body.data.issues;assert.equal(issue.source,'ai_photo');assert.deepEqual(issue.photos.map(p=>p.id),[11,12]);assert.deepEqual(issue.events[0].photos.map(p=>p.id),[12]);
});

test('standalone manual record endpoint is retired and cannot write a completion',async()=>{const {state,router}=fixture();const r=await request(router,{body:payload()});assert.equal(r.status,410);assert.match(r.body.msg,/先拍照/);assert.equal(state.records.length,0);assert.equal(state.mappings.length,0);});

test('rectification workbook exports all scoped issues and separates original and submitted evidence', async () => {
 const picture = await sharp({create:{width:80,height:100,channels:3,background:'#d5e4ff'}}).jpeg().toBuffer();
 const issues = [
  {id:5,cycle_id:3,cycle_name:'@monthly:2026-11',inspection_month:'2026-11',status:'resolved',remark:'压力不足',created_at:'2026-11-03 04:30:00',actor_name:'点检员',
   point_snapshot:{code:'P4',name:'北门',areaName:'二区',location:'北门通道'},section_name:'输送工段',
   items_json:[{result:'abnormal',remark:'压力不足',assetSnapshot:{code:'0009'}},{result:'normal',assetSnapshot:{code:'0010'}}],
   events_json:[{id:61,action:'resolve',actorName:'整改人',createdAt:'2026-11-03 05:00:00',remark:'已更换压力表'}]},
  {id:3,cycle_id:2,cycle_name:'旧周期',status:'open',remark:'箱体变形',created_at:'2026-10-01 01:00:00',point_snapshot:{code:'P2'},items_json:[]}
 ];
 const photoRows = [
  {id:51,export_issue_id:5,issue_event_id:null,stage:'inspection',filename:'原始照片.jpg',byte_size:picture.length},
  {id:52,export_issue_id:5,issue_event_id:61,stage:'rectification',filename:'整改照片.jpg',byte_size:picture.length},
  {id:53,export_issue_id:5,issue_event_id:99,stage:'rectification',filename:'导出开始后提交的照片.jpg',byte_size:picture.length}
 ];
 let indexes = 0, reads = 0;
 const db = { query: async (sql, args) => {
  if (sql.startsWith('SELECT id FROM fire_areas')) return [[{id:2}]];
  if (sql.startsWith('SELECT i.*')) {
   assert.match(sql, /i\.status<>'closed'/);
   assert.match(sql, /i\.area_id IN \(\?\).*i\.area_id=\?/s);
   assert.match(sql, /LIMIT 10001/);
   assert.doesNotMatch(sql, /i\.cycle_id=\?|OFFSET|archived_at IS NULL/);
   assert.deepEqual(args, [2,2,'%压力%']);
   return [issues];
  }
  if (sql.includes('UNION ALL')) {
   assert.match(sql, /r\.area_id=i\.area_id/);
   assert.match(sql, /e\.id=p\.issue_event_id AND e\.issue_id=i\.id/);
   assert.equal(sql.match(/p\.discarded_at IS NULL/g)?.length,2);
   if (sql.includes('p.image,')) {
    reads++;
    assert.deepEqual(args,[51,52,2,51,52,2]);
    return [photoRows.slice(0,2).map(row=>({...row,image:picture}))];
   }
   indexes++;
   assert.deepEqual(args,[5,3,2,5,3,2]);
   return [photoRows];
  }
  throw Error(sql);
 }};
 const router=createRouter(db),url='/issues/export?areaId=2&q=压力&page=99&pageSize=1';
 const result=await request(router,{method:'GET',url});
 assert.match(result.headers['Content-Disposition'],/fire-rectification-records\.xlsx/);
 const book=new Excel.Workbook();await book.xlsx.load(result.body);
 assert.equal(book.worksheets.length,1);
 const sheet=book.worksheets[0];
 assert.equal(sheet.getCell('A1').value,'消防异常整改记录');
 assert.equal(sheet.getCell('A3').value,'待复核');
 assert.equal(sheet.getCell('A4').value,'待整改');
 assert.equal(sheet.getCell('C3').value,'0009');
 assert.equal(sheet.getCell('G3').value,'压力不足');
 assert.match(sheet.getCell('H3').value,/整改人.*已更换压力表/);
 assert.deepEqual(sheet.getImages().map(image=>image.range.tl.nativeCol),[8,9]);
 assert.equal(sheet.getCell('K3').value,'2026年11月');
 assert.equal(sheet.getCell('K4').value,'旧周期');
 assert.equal(sheet.getCell('G3').alignment.horizontal,'center');
 assert.equal(sheet.getCell('G3').alignment.vertical,'middle');
 assert.ok(sheet.pageSetup.horizontalCentered);
 await request(router,{method:'GET',url});
 assert.equal(indexes,2);
 assert.equal(reads,1);
 await assert.rejects(()=>request(router,{method:'GET',url:'/issues/export?areaId=99'}),{status:403});
 await assert.rejects(()=>request(router,{method:'GET',url,user:{id:1,role:'qu_making'}}),{status:403});
});

test('fire record Excel export includes scoped normal and abnormal records with embedded photos beyond pagination', async () => {
 const makeImage = background => sharp({create:{width:800,height:1200,channels:3,background}}).jpeg().toBuffer();
 const photos = new Map([[51, await makeImage('#fa0000')], [52, await makeImage('#0000fa')], [53, Buffer.from('corrupt image')], [54, await makeImage('#00fa00')]]);
 const makeRow = (id, result, code, photoCount) => ({
  id, cycle_id:3, cycle_name:'@monthly:2026-11', inspection_month:'2026-11',
  area_id:2, point_snapshot:{code:'P4',name:'北门',areaName:'二区',location:'北门通道'},
  section_name:'输送工段', result, actor_name:'杨师傅', actual_checked_at:'2026-11-01 00:03:00',
  submitted_at:'2026-11-01 00:04:00', remark:result==='abnormal'?'检查卡异常':'拍照点检2026-11检查卡各项正常',
  items_json:[{assetId:id+20,result,remark:result==='abnormal'?'压力不足':'',assetSnapshot:{code,type:'extinguisher',name:'干粉灭火器'}}],
  photo_count:photoCount
 });
 const normal=makeRow(12,'normal','0012',1), abnormal=makeRow(9,'abnormal','0009',3);
 const photoRows=[
  {id:51,record_id:9,asset_id:29,filename:'异常照片.jpg'},
  {id:52,record_id:12,asset_id:32,filename:'正常照片.jpg'},
  {id:53,record_id:9,asset_id:null,filename:'旧照片.jpg'},
  {id:54,record_id:9,asset_id:29,filename:'同条记录的另一张.jpg'}
 ].map(photo=>({...photo,byte_size:photos.get(photo.id).length,created_at:'2026-11-01 00:04:00'}));
 let selectedArgs;
 const db={query:async(sql,args)=>{
  if(sql.startsWith('SELECT id FROM fire_areas')) return [[{id:2}]];
  assert.match(sql,/r\.area_id IN \(\?\)/);
  if(sql.includes('SELECT r.*')){
   selectedArgs=args;
   assert.match(sql,/p\.point_id=r\.point_id AND p\.discarded_at IS NULL/);
   assert.match(sql,/ORDER BY r\.actual_checked_at DESC,r\.id DESC LIMIT 10001/);
   return [[normal,abnormal].filter(r=>!sql.includes('r.result=?')||r.result===args[4])];
  }
  assert.match(sql,/p\.record_id=r\.id AND p\.point_id=r\.point_id AND p\.discarded_at IS NULL/);
  assert.equal(args.at(-1),2);
  if(sql.includes('SELECT p.id,p.record_id')) return [photoRows.filter(photo=>args.slice(0,-1).includes(photo.record_id))];
  if(sql.includes('SELECT p.id,p.image')) return [photoRows.filter(photo=>args.slice(0,-1).includes(photo.id)).map(photo=>({...photo,image:photos.get(photo.id)}))];
  throw Error(sql);
 }};
 const router=createRouter(db);
 const url='/records/export?cycleId=3&areaId=2&sectionName=输送工段&page=99&pageSize=1&from=2026-11-01&to=2026-11-30';
 const full=await request(router,{method:'GET',url});
 assert.equal(full.status,200);
 assert.match(full.headers['Content-Type'],/spreadsheetml/);
 assert.match(full.headers['Content-Disposition'],/fire-inspection-records\.xlsx/);
 assert.equal(full.headers['Cache-Control'],'no-store');
 assert.deepEqual(selectedArgs,[2,3,2,'输送工段','2026-10-31 16:00:00','2026-11-30 16:00:00']);
 const book=new Excel.Workbook();
 await book.xlsx.load(full.body);
 assert.deepEqual(book.worksheets.map(sheet=>sheet.name),['消防点检记录']);
 const summary=book.getWorksheet('消防点检记录');
 assert.equal(summary.rowCount,4);
 assert.equal(summary.getCell('A1').value,'2026年11月　消防点检记录');
 assert.deepEqual(summary.getRow(2).values.slice(1,10),['点检结果','点检时间','器材编号','点检位置','区域／工段','点检人','异常与现场说明','现场照片','记录编号']);
 assert.equal(summary.autoFilter,'A2:U4');
 assert.equal(summary.views[0].showGridLines,false);
 assert.deepEqual([summary.views[0].xSplit,summary.views[0].ySplit],[2,2]);
 assert.equal(summary.pageSetup.orientation,'landscape');
 assert.equal(summary.pageSetup.fitToWidth,1);
 assert.equal(summary.pageSetup.horizontalCentered,true);
 assert.ok([10,11,12,13,14,15,16,17,18,19,20,21].every(index=>summary.getColumn(index).hidden));
 assert.equal(summary.getCell('A3').value,'正常');
 assert.equal(summary.getCell('A4').value,'异常');
 assert.equal(summary.getCell('A3').fill.fgColor.argb,'FFE8F4ED');
 assert.equal(summary.getCell('A4').fill.fgColor.argb,'FFF9E9EC');
 assert.equal(summary.getCell('B3').value.toISOString(),'2026-11-01T08:03:00.000Z');
 assert.equal(summary.getCell('C4').value,'0009');
 assert.equal(summary.getCell('D4').value,'北门通道');
 assert.equal(summary.getCell('E4').value,'二区 / 输送工段');
 assert.equal(summary.getCell('G3').text,'');
 assert.match(summary.getCell('G4').value,/压力不足/);
 assert.match(summary.getCell('G4').value,/另有 1 张照片不可读取/);
 assert.ok(['A1','G3',...'ABCDEFGHI'.split('').flatMap(col=>[col+'2',col+'4'])]
  .every(address=>summary.getCell(address).alignment.horizontal==='center'&&summary.getCell(address).alignment.vertical==='middle'));
 assert.deepEqual([summary.getCell('I3').value,summary.getCell('I4').value],[12,9]);
 assert.equal(summary.getCell('L4').value,'北门');
 assert.equal(summary.getCell('R3').value,'拍照点检2026-11检查卡各项正常');
 assert.match(summary.getCell('S4').value,/器材编号 0009.*结果 异常.*说明 压力不足/);
 assert.match(summary.getCell('T4').value,/旧照片\.jpg.*照片不可读取/);
 const images=summary.getImages();
 assert.deepEqual(images.map(image=>image.range.tl.nativeRow),[2,3,3]);
 assert.deepEqual(images.map(image=>image.range.br.nativeRow),[2,3,3]);
 assert.ok(images.every(image=>image.range.tl.nativeCol===7&&image.range.br.nativeCol===7&&image.range.editAs==='twoCell'));
 assert.ok(images[1].range.br.nativeColOff<images[2].range.tl.nativeColOff);
 assert.ok([images[0].range.tl.nativeColOff+images[0].range.br.nativeColOff,
  images[1].range.tl.nativeColOff+images[2].range.br.nativeColOff].every(bounds=>Math.abs(bounds-245*9525)<=1));
 assert.ok(images.every(({range})=>range.br.nativeColOff-range.tl.nativeColOff<=160*9525
  && range.br.nativeRowOff-range.tl.nativeRowOff<=82*9525));
 assert.ok(images.every(image=>image.range.br.nativeRowOff/12700<summary.getRow(image.range.br.nativeRow+1).height));
 const media=images.map(image=>book.getImage(image.imageId).buffer);
 const metadata=await Promise.all(media.map(image=>sharp(image).metadata()));
 assert.deepEqual(metadata.map(image=>[image.width,image.height]),[[427,640],[427,640],[427,640]]);
 const pixels=await Promise.all(media.map(image=>sharp(image).stats()));
 assert.ok(pixels[0].channels[2].mean>200);
 assert.ok(pixels[1].channels[0].mean>200);
 assert.ok(pixels[2].channels[1].mean>200);
 const filtered=await request(router,{method:'GET',url:url+'&result=abnormal'});
 await book.xlsx.load(filtered.body);
 assert.equal(book.getWorksheet('消防点检记录').rowCount,3);
 assert.equal(book.getWorksheet('消防点检记录').getCell('A3').value,'异常');
 assert.equal(book.getWorksheet('消防点检记录').getImages().length,2);
 await assert.rejects(()=>request(router,{method:'GET',url:'/records/export?areaId=99'}),{status:403});
});

test('fire exports stop querying disconnected downloads and release both generation slots', async () => {
 const fetching = Promise.withResolvers(), continueQuery = Promise.withResolvers();
 const record={id:8,cycle_id:3,cycle_name:'本期',point_snapshot:{},items_json:[],photo_count:5};
 let photoQueries=0, sent=0;
 const db={query:async(sql,args)=>{
  if(sql.includes('SELECT r.*'))return[[record]];
  if(sql.includes('SELECT p.id,p.record_id'))return[[1,2,3,4,5].map(id=>({id,record_id:record.id,filename:'点检照片.jpg'}))];
  if(sql.includes('SELECT p.id,p.image')){
   assert.ok(args.length<=4);
   if(++photoQueries===2)fetching.resolve();
   await continueQuery.promise;
   return[[]];
  }
  throw Error(sql);
 }};
 const router=createRouter(db);
 const options={method:'GET',url:'/records/export',user:{id:1,role:'admin'}};
 const pending=Array.from({length:2},()=>{
  const cleaned=Promise.withResolvers();
  let response;
  const requestFinished=request(router,{...options,observeResponse(res){
   response=res;
   const off=res.off, send=res.send;
   res.off=function(event,listener){
    if(event==='close')cleaned.resolve();
    return off.call(this,event,listener);
   };
   res.send=function(data){sent++;return send.call(this,data);};
  }});
  return {abort:()=>response.emit('close'),finished:Promise.race([requestFinished,cleaned.promise])};
 });
 try {
  await fetching.promise;
  await assert.rejects(()=>request(router,options),{status:429});
 } finally {
  pending.forEach(job=>job.abort());
  continueQuery.resolve();
 }
 await Promise.all(pending.map(job=>job.finished));
 assert.equal(photoQueries,2);
 assert.equal(sent,0);
 const retry=await request(router,options);
 assert.equal(retry.status,200);
 assert.equal(photoQueries,4);
});

test('fire workbook cache skips photo BLOBs on retry after reauthorizing and rechecking current evidence', async () => {
 const jpeg=await sharp({create:{width:100,height:150,channels:3,background:'#061ff4'}}).jpeg().toBuffer();
 const jpeg2=await sharp({create:{width:100,height:150,channels:3,background:'#ee230b'}}).jpeg().toBuffer();
 const dbPhoto=(id,image)=>({id,record_id:8,asset_id:null,filename:`照片${id}.jpg`,
  byte_size:image.length,created_at:'2026-11-01 00:04:00',image});
 const state={area:true,photo:dbPhoto(21,jpeg),remark:'初次记录',vanishedAfterMetadata:false};
 let recordQueries=0, metadataQueries=0, photoQueries=0, scopeQueries=0;
 const db={query:async(sql,args)=>{
  if(sql.startsWith('SELECT id FROM fire_areas')){
   scopeQueries++;
   return [state.area?[{id:2}]:[]];
  }
  assert.match(sql,/r\.area_id IN \(\?\)/);
  if(sql.includes('SELECT r.*')){
   recordQueries++;
   return [[{id:8,cycle_id:3,cycle_name:'本期',result:'normal',remark:state.remark,
    point_snapshot:{},items_json:[],photo_count:Number(Boolean(state.photo))}]];
  }
  if(sql.includes('SELECT p.id,p.record_id')){
   metadataQueries++;
   const {image,...metadata}=state.photo;
   return [[metadata]];
  }
  if(sql.includes('SELECT p.id,p.image')){
   photoQueries++;
   assert.deepEqual(args,[state.photo.id,2]);
   return [state.vanishedAfterMetadata?[]:[state.photo]];
  }
  throw Error(sql);
 }};
 const router=createRouter(db);
 const download=()=>request(router,{method:'GET',url:'/records/export?areaId=2'});
 const first=await download(), warm=await download();
 assert.equal(warm.body,first.body);
 assert.deepEqual([scopeQueries,recordQueries,metadataQueries,photoQueries],[2,2,2,1]);

 state.remark='更新记录说明';
 const changed=await download();
 const book=new Excel.Workbook();
 await book.xlsx.load(changed.body);
 assert.equal(book.getWorksheet('消防点检记录').getCell('G3').value,'更新记录说明');
 assert.equal(photoQueries,2);

 state.photo=dbPhoto(22,jpeg2);
 const replaced=await download();
 await book.xlsx.load(replaced.body);
 assert.match(book.getWorksheet('消防点检记录').getCell('T3').value,/照片22\.jpg/);
 const media=book.getWorksheet('消防点检记录').getImages()[0];
 const pixels=await sharp(book.getImage(media.imageId).buffer).stats();
 assert.ok(pixels.channels[0].mean>200);
 assert.equal(photoQueries,3);

 state.photo=null;
 await book.xlsx.load((await download()).body);
 assert.equal(book.getWorksheet('消防点检记录').getImages().length,0);
 assert.equal(book.getWorksheet('消防点检记录').getCell('H3').value,'无现场照片');
 assert.equal(photoQueries,3);

 state.photo=dbPhoto(23,jpeg);
 state.vanishedAfterMetadata=true;
 await book.xlsx.load((await download()).body);
 assert.equal(book.getWorksheet('消防点检记录').getCell('H3').value,'照片不可读取');
 state.vanishedAfterMetadata=false;
 const restored=await download();
 assert.equal(photoQueries,5);
 await book.xlsx.load(restored.body);
 assert.equal(book.getWorksheet('消防点检记录').getImages().length,1);
 assert.equal((await download()).body,restored.body);

 state.area=false;
 await assert.rejects(download,{status:403});
 assert.equal(scopeQueries,9);
 assert.equal(recordQueries,8);
 assert.equal(photoQueries,5);
});
