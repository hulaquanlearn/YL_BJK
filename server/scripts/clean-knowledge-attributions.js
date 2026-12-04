/* Explicit cleanup of internal editorial names. Dry-run unless --apply is supplied. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const digest=value=>crypto.createHash('sha256').update(value).digest('hex');
const clean=value=>typeof value==='string'?value.replace(/\b(?:Codex|DSH)[ \t]*(?=已|实际)/gi,''):value;
const fields=['summary','content_text','reference_metadata'];
function planRow(row){
 const after={...row};
 for(const field of fields)after[field]=typeof row[field]==='object'&&row[field]!==null?JSON.parse(clean(JSON.stringify(row[field]))):clean(row[field]);
 if(Object.hasOwn(row,'uploaded_by')&&!row.uploaded_by)after.uploaded_by_name=null;
 return after;
}
async function cleanup({connection,uploadDir,backupDir,apply=false}){
 if(apply&&(!backupDir||fs.existsSync(backupDir)))throw Error('Apply requires a new private backup directory');
 const entries=(await connection.query("SELECT * FROM fermentation_knowledge_entries WHERE category='备件资料' ORDER BY id"))[0];
 const revisions=(await connection.query("SELECT r.* FROM knowledge_entry_revisions r JOIN fermentation_knowledge_entries k ON k.id=r.entry_id WHERE k.category='备件资料' ORDER BY r.id"))[0];
 const fileChanges=new Map(),changes=[];
 for(const [table,rows] of [['fermentation_knowledge_entries',entries],['knowledge_entry_revisions',revisions]])for(const before of rows){
  const after=planRow(before),filename=before.stored_filename;
  if(filename&&/\.md$/i.test(filename)){
   if(path.basename(filename)!==filename)throw Error('Invalid attachment path');
   const source=path.resolve(uploadDir,filename);if(!fs.lstatSync(source).isFile()||fs.lstatSync(source).isSymbolicLink())throw Error('Invalid attachment');
   const original=fs.readFileSync(source),updated=Buffer.from(clean(original.toString('utf8')));
   if(!original.equals(updated)){
    const sha=digest(updated),destination='ref-'+sha+'.md',meta=typeof after.reference_metadata==='string'?JSON.parse(after.reference_metadata):after.reference_metadata;
    if(meta)meta.fileSha256=sha;
    after.reference_metadata=meta?(typeof before.reference_metadata==='string'?JSON.stringify(meta):meta):null;after.stored_filename=destination;after.file_size=updated.length;
    fileChanges.set(filename,{source,destination,original,updated});
   }
  }
  if(JSON.stringify(before)!==JSON.stringify(after))changes.push({table,before,after});
 }
 const result={apply,entries:changes.filter(c=>c.table==='fermentation_knowledge_entries').length,revisions:changes.filter(c=>c.table==='knowledge_entry_revisions').length,files:fileChanges.size,status:'dry-run'};
 if(!apply)return result;
 fs.mkdirSync(backupDir,{recursive:true,mode:0o700});
 fs.writeFileSync(path.join(backupDir,'database-before.json'),JSON.stringify(changes.map(({table,before,after})=>({table,before,after})),null,2),{mode:0o600});
 const created=[];
 for(const [name,file]of fileChanges){
  fs.mkdirSync(path.join(backupDir,'attachments-before'),{recursive:true,mode:0o700});fs.copyFileSync(file.source,path.join(backupDir,'attachments-before',name));
  const dest=path.join(uploadDir,file.destination);
  if(fs.existsSync(dest)){if(digest(fs.readFileSync(dest))!==digest(file.updated))throw Error('New attachment hash conflict');}
  else{fs.writeFileSync(dest,file.updated,{flag:'wx',mode:0o640});created.push(dest);}
 }
 fs.writeFileSync(path.join(backupDir,'RESTORE.json'),JSON.stringify({instructions:'Restore only rows whose current fields match after in database-before.json, in a transaction. Old attachments are retained in uploads and attachments-before. Recycle new attachments only after confirming no entry or revision references them. Do not restore the whole business database.',created,files:[...fileChanges].map(([name,f])=>({before:name,after:f.destination,sha256:digest(f.updated)}))},null,2),{mode:0o600});
 await connection.beginTransaction();
 try{
  for(const {table,before,after}of changes){
   const [[current]]=await connection.query(`SELECT * FROM ${table} WHERE id=? FOR UPDATE`,[before.id]);
   if(JSON.stringify(current)!==JSON.stringify(before))throw Error('Knowledge changed during cleanup');
   const keys=[...fields,'stored_filename','file_size',...(table==='fermentation_knowledge_entries'?['uploaded_by_name']:[])];
   // Keep original business timestamps and revision numbers for this editorial cleanup.
   const timestamp=table==='fermentation_knowledge_entries'?',updated_at=?':'';
   await connection.query(`UPDATE ${table} SET ${keys.map(k=>k+'=?').join(',')}${timestamp} WHERE id=?`,[...keys.map(k=>k==='reference_metadata'&&after[k]&&typeof after[k]==='object'?JSON.stringify(after[k]):after[k]),...(timestamp?[before.updated_at]:[]),before.id]);
  }
  await connection.commit();result.status='cleaned';
 }catch(error){await connection.rollback();throw error;}
 fs.writeFileSync(path.join(backupDir,'result.json'),JSON.stringify(result,null,2),{mode:0o600});return result;
}
module.exports={clean,planRow,cleanup};
if(require.main===module)(async()=>{
 const root=path.resolve(__dirname,'..');require('dotenv').config({path:path.join(root,'.env'),quiet:true});
 const config=require('../src/config'),connection=await require('mysql2/promise').createConnection(config.mysql);
 try{console.log(JSON.stringify(await cleanup({connection,uploadDir:config.knowledge.uploadDir,apply:process.argv.includes('--apply'),backupDir:process.argv.find(a=>a.startsWith('--backup='))?.slice(9)})));}finally{await connection.end();}
})().catch(error=>{console.error(error.message);process.exitCode=1});
