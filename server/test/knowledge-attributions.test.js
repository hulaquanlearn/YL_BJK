const test=require('node:test'),assert=require('node:assert/strict');
const {clean,planRow,cleanup}=require('../scripts/clean-knowledge-attributions');
test('editorial names are removed without altering dimensions, source links or uncertainty',()=>{
 assert.equal(clean('Codex已查看PDF第3页；DSH已提取UCP208：40×54mm；内部待核实'),'已查看PDF第3页；已提取UCP208：40×54mm；内部待核实');
 assert.equal(clean('Codex实际查看原手册第123页'),'实际查看原手册第123页');
 assert.equal(clean('https://example.com/DSH40.pdf 型号DSH40'),'https://example.com/DSH40.pdf 型号DSH40');
 const original={summary:'DSH已提取尺寸表',uploaded_by:null,uploaded_by_name:'资料整理（Codex与DSH）',reference_metadata:{sourceUrl:'https://example.com/original.pdf',verifiedScope:'Codex已查看第3页',limitations:'品牌差异待核'}};
 const after=planRow(original);assert.equal(after.uploaded_by_name,null);assert.equal(after.summary,'已提取尺寸表');assert.equal(after.reference_metadata.verifiedScope,'已查看第3页');assert.equal(after.reference_metadata.sourceUrl,original.reference_metadata.sourceUrl);assert.equal(after.reference_metadata.limitations,original.reference_metadata.limitations);assert.equal(original.reference_metadata.verifiedScope,'Codex已查看第3页');
 assert.equal(planRow({uploaded_by:7,uploaded_by_name:'张工'}).uploaded_by_name,'张工');
 assert.equal(planRow({reference_metadata:null}).reference_metadata,null);
});
test('cleanup dry-run preserves files and apply rewrites research bytes, hash and rows after backing up originals',async t=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'knowledge-editorial-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const bytes=Buffer.from('DSH已提取尺寸：40×54mm，内部待核'),filename='original.md';fs.writeFileSync(path.join(dir,filename),bytes);
 const original={id:41,summary:'DSH已提取尺寸表',content_text:'Codex已查看第3页',reference_metadata:{sourceUrl:'https://example.com/a.pdf',fileSha256:'old'},uploaded_by:null,uploaded_by_name:'资料整理（Codex与DSH）',stored_filename:filename,file_size:bytes.length,updated_at:'2026-11-01 12:00:00'};
 let row=structuredClone(original),committed=false;const connection={async beginTransaction(){},async commit(){committed=true},async rollback(){throw Error('unexpected rollback')},async query(sql,params){
  if(sql.includes('JOIN fermentation'))return [[]];if(sql.includes('FOR UPDATE'))return [[row]];
  if(sql.startsWith('SELECT'))return [[row]];
  const keys=[...sql.matchAll(/(\w+)=\?/g)].map(m=>m[1]).slice(0,-1);for(let i=0;i<keys.length;i++)row[keys[i]]=keys[i]==='reference_metadata'?JSON.parse(params[i]):params[i];return [{affectedRows:1}];
 }};
 const backup=path.join(dir,'private-backup'),dry=await cleanup({connection,uploadDir:dir});assert.equal(dry.files,1);assert.equal(dry.entries,1);assert.equal(committed,false);assert.deepEqual(fs.readFileSync(path.join(dir,filename)),bytes);
 const result=await cleanup({connection,uploadDir:dir,backupDir:backup,apply:true});assert.equal(result.status,'cleaned');assert.equal(committed,true);assert.equal(row.uploaded_by_name,null);assert.equal(row.updated_at,original.updated_at);assert.equal(row.content_text,'已查看第3页');assert.equal(row.reference_metadata.sourceUrl,original.reference_metadata.sourceUrl);
 const changed=fs.readFileSync(path.join(dir,row.stored_filename));assert.equal(changed.toString(),'已提取尺寸：40×54mm，内部待核');assert.equal(row.reference_metadata.fileSha256,crypto.createHash('sha256').update(changed).digest('hex'));assert.equal(row.file_size,changed.length);
 assert.deepEqual(fs.readFileSync(path.join(backup,'attachments-before',filename)),bytes);assert.deepEqual(JSON.parse(fs.readFileSync(path.join(backup,'database-before.json')))[0].before,original);assert.deepEqual(fs.readFileSync(path.join(dir,filename)),bytes);
 assert.equal((await cleanup({connection,uploadDir:dir})).entries,0);
});
