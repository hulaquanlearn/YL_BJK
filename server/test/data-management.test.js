const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {createManager,files}=require('../src/data-management');
async function setup(t){const root=await fs.mkdtemp(path.join(os.tmpdir(),'workbench-data-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));const library={root:path.join(root,'robot'),list:async()=>[]};const manager=createManager({pool:{query:async()=>[[]]},library,config:{parts:{uploadDir:path.join(root,'images'),modelDir:path.join(root,'models')}},auditRoot:path.join(root,'logs'),recycleRoot:path.join(root,'recycle'),receiptRoot:path.join(root,'receipts')});return {root,library,manager,write:async(relative,object)=>{const full=path.join(root,relative);await fs.mkdir(path.dirname(full),{recursive:true});await fs.writeFile(full,JSON.stringify(object));return full}}}
test('cleanup preserves recent and unfinished calls; preview belongs to actor and is single-use',async t=>{const {root,manager,write}=await setup(t),uuid='11111111-1111-4111-8111-111111111111';await write(`logs/2020-01-01/${uuid}.json`,{outcome:'success',finishedAt:'2020-01-01'});await write(`logs/2020-01-02/${uuid}.json`,{outcome:'pending',finishedAt:null});await write(`logs/2099-01-01/${uuid}.json`,{outcome:'success',finishedAt:'2099-01-01'});const p=await manager.preview('ai_logs',2);assert.equal(p.itemCount,1);await assert.rejects(manager.cleanup(p.id,3),e=>e.status===409);const done=await manager.cleanup(p.id,2);assert.equal(done.status,'complete');assert.equal(done.releasedBytes,0);assert.ok(done.recycledBytes>0);const recovery=JSON.parse(await fs.readFile(path.join(root,'recycle',p.id,'RESTORE.json'),'utf8'));assert.equal(recovery.files.length,1);assert.equal((await fs.readFile(recovery.files[0].recycled,'utf8')).includes('success'),true);await assert.rejects(manager.cleanup(p.id,2),e=>e.status===409);assert.equal((await files(path.join(root,'logs'))).length,2);assert.equal(typeof manager.audit,'undefined')});
test('a changed reviewed file aborts before deleting any file',async t=>{const {manager,write}=await setup(t),id='11111111-1111-4111-8111-111111111111';const first=await write(`logs/2020-01-01/${id}.json`,{outcome:'success',finishedAt:'2020'}),second=await write(`logs/2020-01-02/${id}.json`,{outcome:'success',finishedAt:'2020'});const p=await manager.preview('ai_logs',2);await fs.writeFile(second,'changed');await assert.rejects(manager.cleanup(p.id,2),e=>e.status===409);await fs.access(first);assert.equal(typeof manager.audit,'undefined')});
test('archive cleanup keeps deletion tombstones, quotas, active backup and foreign files',async t=>{const {root,manager,write}=await setup(t),hash='a'.repeat(64),archive=hash+'-11111111-1111-4111-8111-111111111111';await write(`robot/.deleted/${archive}/record.json`,{analysis:'old'});await write(`robot/.deleted/${archive}/backup.zip`,{bytes:'archive'});for(const p of [`robot/.deleted/${hash}.json`,`robot/${hash}/backup.zip`,`robot/.usage/quota.json`,`robot/.deleted/foreign.txt`])await write(p,{keep:true});const p=await manager.preview('robot_archives',2);assert.equal(p.itemCount,2);await manager.cleanup(p.id,2);assert.equal((await files(path.join(root,'robot'))).length,4);await assert.rejects(manager.preview('../robot',2),e=>e.status===400)});
test('data management HTTP denies non-admin before reading inventory or mutating',async t=>{const express=require('express'),app=express();let reads=0,clears=0,releases=0;app.use(express.json());app.use((req,_res,next)=>{req.user={id:2,role:req.get('X-Test-Role')||'viewer'};next()});app.use('/data',require('../src/routes/data-management').createRouter({pool:{},library:{clearAnalysis:async()=>{clears++;return true}},config:{},manager:{catalog:async()=>{reads++;return {categories:[]}},releasePreview:async()=>{releases++;return {released:true}}}}));app.use((e,_req,res,_next)=>res.status(e.status||500).json({msg:e.message}));const server=app.listen(0);await new Promise(r=>server.once('listening',r));t.after(()=>{server.closeAllConnections();server.close()});for(const role of ['viewer','raw_grain','qu_making','brewing'])for(const [suffix,method]of [['','GET'],['/robot/a/analysis','DELETE'],['/cleanup','POST'],['/cleanup-preview/a','DELETE']]){const r=await fetch(`http://127.0.0.1:${server.address().port}/data${suffix}`,{method,headers:{'X-Test-Role':role}});assert.equal(r.status,403)}assert.equal(reads,0);assert.equal(clears,0);assert.equal(releases,0);assert.equal((await fetch(`http://127.0.0.1:${server.address().port}/data`,{headers:{'X-Test-Role':'admin'}})).status,200);assert.equal(reads,1);assert.equal((await fetch(`http://127.0.0.1:${server.address().port}/data/cleanup-preview/a`,{method:'DELETE',headers:{'X-Test-Role':'admin'}})).status,200);assert.equal(releases,1)});

test('catalog counts packaged model and reference-image bytes without treating them as removable uploads',async t=>{const {root,write}=await setup(t);await write('web/models/a.glb',{model:1});await write('web/models/reference.png',{image:1});const config={parts:{modelDir:path.join(root,'models'),uploadDir:path.join(root,'images')}},manager=createManager({library:{root:path.join(root,'robot'),list:async()=>[]},config,modelAssetRoots:[path.join(root,'web')],auditRoot:path.join(root,'logs'),pool:{query:async sql=>[sql.includes('FROM part_models')?[{id:1,title:'内置模型',modelUrl:'/models/a.glb',imageUrl:'/models/reference.png',builtIn:1}]:sql.includes('FROM parts WHERE')?[{id:2,title:'实物图',imageUrl:'/models/reference.png'}]:[]]}});const c=await manager.catalog(),models=c.categories.find(r=>r.id==='models'),images=c.categories.find(r=>r.id==='images');assert.ok(models.bytes>0);assert.ok(images.bytes>0);assert.equal(models.items[0].builtIn,1);assert.ok(models.bytes>images.bytes)});

test('empty cleanup previews never allocate a token and repeated checks cannot consume another account capacity',async t=>{
 const {manager}=await setup(t)
 for(let i=0;i<30;i++){const p=await manager.preview('ai_logs',2);assert.equal(p.id,null);assert.equal(p.expiresAt,null);assert.equal(p.itemCount,0)}
 const other=await manager.preview('robot_archives',3);assert.equal(other.id,null)
 await assert.rejects(manager.cleanup(null,2),e=>e.status===409)
})

test('cancellation is idempotent, actor-bound and never removes a file',async t=>{
 const {manager,write}=await setup(t),file=await write('logs/2020-01-01/11111111-1111-4111-8111-111111111111.json',{outcome:'success',finishedAt:'2020'})
 const p=await manager.preview('ai_logs',2);await assert.rejects(manager.releasePreview(p.id,3),e=>e.status===409)
 assert.deepEqual(await manager.releasePreview(p.id,2),{released:true});assert.deepEqual(await manager.releasePreview(p.id,2),{released:false})
 await assert.rejects(manager.cleanup(p.id,2),e=>e.status===409);await fs.access(file);assert.equal(typeof manager.audit,'undefined')
 for(let i=0;i<30;i++){const next=await manager.preview('ai_logs',2);await manager.releasePreview(next.id,2)}
 assert.ok((await manager.preview('ai_logs',3)).id);await fs.access(file)
})

test('new previews replace only the same actor and kind, without a global twenty-preview limit',async t=>{
 const {manager,write}=await setup(t)
 await write('logs/2020-01-01/11111111-1111-4111-8111-111111111111.json',{outcome:'success',finishedAt:'2020'})
 await write('robot/.deleted/'+'a'.repeat(64)+'-11111111-1111-4111-8111-111111111111/record.json',{keep:true})
 const first=await manager.preview('ai_logs',2),archive=await manager.preview('robot_archives',2),second=await manager.preview('ai_logs',2)
 await assert.rejects(manager.cleanup(first.id,2),e=>e.status===409)
 assert.deepEqual(await manager.releasePreview(archive.id,2),{released:true});assert.deepEqual(await manager.releasePreview(second.id,2),{released:true})
 const others=[];for(let i=10;i<35;i++)others.push([i,await manager.preview('ai_logs',i)])
 assert.equal(others.length,25);for(const [actor,p]of others)assert.deepEqual(await manager.releasePreview(p.id,actor),{released:true})
})

test('selected call dates recycle only completed entries in the selected groups',async t=>{
 const {manager,write}=await setup(t),id='11111111-1111-4111-8111-111111111111';
 const done={outcome:'success',finishedAt:'2020-01-01'};
 const chosen=await write(`logs/2020-01-01/${id}.json`,done);
 const pending=await write('logs/2020-01-01/22222222-2222-4222-8222-222222222222.json',{outcome:'pending'});
 const other=await write(`logs/2020-01-02/${id}.json`,done);
 const fresh=await write(`logs/2099-01-01/${id}.json`,done);
 const groups=await manager.cleanupItems('ai_logs');
 assert.deepEqual(groups.map(group=>[group.id,group.recordCount,group.eligibleCount]),[
  ['2099-01-01',1,0],['2020-01-02',1,1],['2020-01-01',2,1]
 ]);
 await assert.rejects(manager.preview('ai_logs',2,['2099-01-01','2020-01-01']),e=>e.status===409);
 const selection=await manager.preview('ai_logs',2,['2020-01-01']);
 assert.deepEqual(selection.groups,[{id:'2020-01-01',recordCount:2,eligibleCount:1}]);
 await manager.cleanup(selection.id,2);
 await assert.rejects(fs.access(chosen),{code:'ENOENT'});
 for(const kept of [pending,other,fresh])await fs.access(kept);
})

test('archive selection accepts only exact archive IDs and keeps the other archives and tombstones',async t=>{
 const {manager,write}=await setup(t);
 const suffix='11111111-1111-4111-8111-111111111111',a='a'.repeat(64),b='b'.repeat(64);
 const wanted=a+'-'+suffix,other=b+'-'+suffix;
 const selected=await write(`robot/.deleted/${wanted}/backup.zip`,{content:'old'});
 await write(`robot/.deleted/${wanted}/record.json`,{filename:'测试备份.zip'});
 const retained=await write(`robot/.deleted/${other}/record.json`,{filename:'保留.zip'});
 const tombstone=await write(`robot/.deleted/${a}.json`,{archiveName:wanted});
 const groups=await manager.cleanupItems('robot_archives');
 assert.match(groups.find(group=>group.id===wanted).title,/测试备份/);
 await assert.rejects(manager.preview('robot_archives',2,['../'+wanted]),e=>e.status===400);
 const selection=await manager.preview('robot_archives',2,[wanted]);
 assert.equal(selection.itemCount,2);
 await manager.cleanup(selection.id,2);
 await assert.rejects(fs.access(selected),{code:'ENOENT'});
 await fs.access(retained);
 await fs.access(tombstone);
})
