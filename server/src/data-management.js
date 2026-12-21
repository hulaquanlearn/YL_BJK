const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const {ApiError}=require('./utils');
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const logFile=/^(\d{4}-\d{2}-\d{2})[\\/][a-f0-9-]{36}\.json$/;
const archiveFile=/^([a-f0-9]{64}-[a-f0-9-]{36})[\\/](backup\.zip|record\.json)$/;
const finishedOutcomes=new Set(['success','failed','blocked','fallback','restricted','interrupted']);
function cleanupPattern(kind){
 if(kind==='ai_logs')return logFile;
 if(kind==='robot_archives')return archiveFile;
 throw new ApiError(400,'清理类型无效');
}
const cutoffDate=()=>new Date(Date.now()+8*3600000-90*86400000).toISOString().slice(0,10);
// Only fixed application stores are traversed. Links are never followed.
async function files(root){const out=[];async function walk(dir){let entries;try{entries=await fs.readdir(dir,{withFileTypes:true})}catch(e){if(e.code==='ENOENT')return;throw e}for(const entry of entries){if(entry.isSymbolicLink())continue;const full=path.join(dir,entry.name);if(entry.isDirectory())await walk(full);else if(entry.isFile()){const stat=await fs.lstat(full);if(stat.isFile()&&!stat.isSymbolicLink())out.push({full,relative:path.relative(root,full),bytes:stat.size,modified:stat.mtimeMs})}}}await walk(root);return out}
function createManager({pool,library,config,modelAssetRoots,auditRoot=process.env.AI_AUDIT_DIR||path.resolve(__dirname,'../uploads/ai-call-logs'),recycleRoot=process.env.DATA_RECYCLE_DIR||path.resolve(__dirname,'../../recycle-bin/data-management')}={}){
 const previews=new Map();let cleaning=false;
 const category=(id,title,rows,description)=>({id,title,count:rows.length,bytes:rows.reduce((n,r)=>n+(r.bytes||0),0),description,items:rows});
 async function catalog(){
  const [robots,robotFiles,logs,knowledgeResult,modelResult,imageResult]=await Promise.all([library.list(),files(library.root),files(auditRoot),pool.query('SELECT id,title,revision_no AS revision,updated_at AS updatedAt,COALESCE(file_size,0) AS bytes,(SELECT COUNT(*) FROM knowledge_entry_revisions r WHERE r.entry_id=k.id) AS historyCount FROM fermentation_knowledge_entries k WHERE status=\'active\' ORDER BY updated_at DESC'),pool.query('SELECT id,name AS title,model_url AS modelUrl,image_url AS imageUrl,updated_at AS updatedAt,built_in AS builtIn,(SELECT COUNT(*) FROM parts p WHERE p.bound_model_id=m.id AND COALESCE(p.active,1)=1) AS referenceCount FROM part_models m WHERE active=1 ORDER BY id'),pool.query("SELECT id,CONCAT(code,' · ',name) AS title,image_url AS imageUrl,updated_at AS updatedAt,COALESCE(active,1) AS active FROM parts WHERE image_url IS NOT NULL AND image_url<>'' ORDER BY id")]);
  const active=robots.map(r=>({id:r.id,title:r.displayName||r.filename,revision:r.revision,updatedAt:r.updatedAt,annotationCount:r.annotationCount,bytes:robotFiles.filter(f=>f.relative.split(path.sep)[0]===r.id).reduce((n,f)=>n+f.bytes,0)}));
  const archives=new Map();for(const file of robotFiles){const parts=file.relative.split(path.sep);if(parts.length===3&&parts[0]==='.deleted'&&/^[a-f0-9]{64}-[a-f0-9-]{36}$/.test(parts[1])){const row=archives.get(parts[1])||{id:parts[1],title:'已删除的机器人备份',bytes:0};row.bytes+=file.bytes;archives.set(parts[1],row)}}
  async function assetBytes(url){if(!url)return 0;if(url.startsWith('/models/')){for(const {root,list}of bundledFiles){const full=path.resolve(root,url.slice(8));if(full.startsWith(root+path.sep)){const item=list.find(f=>f.full===full);if(item)return item.bytes}}return 0}const prefix=url.startsWith('/uploads/part-models/')?'/uploads/part-models/':url.startsWith('/uploads/part-images/')?'/uploads/part-images/':null;if(!prefix)return 0;const root=path.resolve(prefix.includes('part-models')?config.parts.modelDir:config.parts.uploadDir),full=path.resolve(root,url.slice(prefix.length));if(!full.startsWith(root+path.sep))return 0;const list=prefix.includes('part-models')?modelFiles:imageFiles;return list.find(f=>f.full===full)?.bytes||0}
  const modelRoots=modelAssetRoots||(process.env.MODEL_ASSETS_DIR?[path.resolve(process.env.MODEL_ASSETS_DIR)]:[path.resolve(__dirname,'../../web/dist'),path.resolve(__dirname,'../../spare-parts-web-release/public')]);
  const [modelFiles,imageFiles,bundledFiles]=await Promise.all([files(config.parts.modelDir),files(config.parts.uploadDir),Promise.all(modelRoots.map(async base=>{const root=path.join(base,'models');return {root,list:await files(root)}}))]);
  const models=await Promise.all(modelResult[0].map(async r=>({...r,bytes:await assetBytes(r.modelUrl)+await assetBytes(r.imageUrl)}))),images=await Promise.all(imageResult[0].map(async r=>({...r,bytes:await assetBytes(r.imageUrl)})));
  const oldest=cutoffDate(),eligibleLogs=logs.filter(f=>logFile.test(f.relative)&&f.relative.slice(0,10)<oldest);
  const protectedResult=await pool.query("SELECT table_name AS name,table_rows AS rowCount,COALESCE(data_length,0)+COALESCE(index_length,0) AS bytes FROM information_schema.tables WHERE table_schema=DATABASE() ORDER BY data_length+index_length DESC");
  const business=await require('./business-data-catalog').businessCatalog(pool,protectedResult[0]);
  return {checkedAt:new Date().toISOString(),categories:[...business,category('robot','机器人备份与分析',active,'原ZIP与分析合并存储；可单独清除分析，删除备份先归档。'),category('robot_archives','机器人删除归档',[...archives.values()],'旧归档可移入私有回收目录；保留删除标记，防止浏览器旧记录自动复活。回收不会释放磁盘空间。'),category('knowledge','知识文档与案例',knowledgeResult[0].map(r=>({...r,bytes:Number(r.bytes)})),'删除条目会同步删除历史版本及附件；此处大小为当前附件登记大小。'),category('models','三维模型',models,'删除模型会解除备件绑定；内置资源由版本管理，不从这里删除。'),category('images','备件图片',images,'仅清除图片，保留备件及库存台账。'),category('ai_logs','AI 调用记录',[{id:'logs',title:`全部调用记录（可清理 ${oldest} 之前）`,bytes:logs.reduce((n,f)=>n+f.bytes,0),fileCount:logs.length,eligibleCount:eligibleLogs.length}],'保留近90天及未完成调用；清除旧记录会影响对应日期用量汇总，不影响每日配额。')],database:{bytes:protectedResult[0].reduce((n,r)=>n+Number(r.bytes),0),tables:protectedResult[0].map(r=>({...r,bytes:Number(r.bytes),rowCount:Number(r.rowCount)}))},protected:['库存、出入库、盘点、消防点检及照片','账号、楼层与区域授权、消息投递状态、配置和密钥','正在处理的任务、每日调用配额','系统模型资源、上线版本和必要回滚资料'],storageNote:'数据库大小为MySQL分配空间；附件大小与数据库不可简单相加。删除内容不会立即缩小MySQL数据文件。'};
 }
 async function scanCleanup(kind, selection, withHashes=false){
  const pattern=cleanupPattern(kind);
  const isLog=kind==='ai_logs',cutoff=cutoffDate();
  const root=isLog?auditRoot:path.join(library.root,'.deleted');
  const groups=new Map(),items=[];
  for(const file of await files(root)){
   const match=pattern.exec(file.relative);
   if(!match || selection && !selection.has(match[1]))continue;
   const [,key,filename]=match;
   const row=groups.get(key)||{id:key,title:isLog?key:'机器人备份归档 · '+key.slice(-8),bytes:0,recordCount:0,eligibleCount:0,unreadableCount:0};
   row.bytes+=file.bytes;
   row.recordCount++;
   groups.set(key,row);
   let bytes;
   try{
    if(isLog && key<cutoff){
     bytes=await fs.readFile(file.full);
     const log=JSON.parse(bytes);
     if(!finishedOutcomes.has(log?.outcome) || !log.finishedAt)continue;
    }else if(isLog)continue;
    else if(!withHashes && filename==='record.json'){
     const summary=JSON.parse(await fs.readFile(file.full,'utf8'));
     const title=summary?.displayName||summary?.filename;
     if(typeof title==='string'&&title.trim())row.title=title.slice(0,160)+' · '+key.slice(-8);
    }
    if(withHashes)items.push({...file,group:key,sha256:hash(bytes||await fs.readFile(file.full))});
    row.eligibleCount++;
   }catch(error){
    if(error.code&&error.code!=='ENOENT')throw error;
    if(isLog || error.code==='ENOENT')row.unreadableCount++;
    else row.eligibleCount++;
   }
   if(!isLog)row.updatedAt=new Date(Math.max(file.modified,Date.parse(row.updatedAt)||0)).toISOString();
  }
  return {groups:[...groups.values()],items,cutoff};
 }
 async function cleanupItems(kind){
  const {groups,cutoff}=await scanCleanup(kind);
  return groups.sort((a,b)=>kind==='ai_logs'?b.id.localeCompare(a.id):(b.updatedAt||'').localeCompare(a.updatedAt||'')).map(row=>({
   ...row,
   reason:row.eligibleCount?'':kind==='ai_logs'
    ? row.id>=cutoff?'近 90 天内的调用记录须保留':'调用尚未完成或记录无法核对'
    : '归档文件已移除或无法读到'
  }));
 }
 async function preview(kind,actorId,ids){
  cleanupPattern(kind);
  let selection;
  if(ids!==undefined){
   const idPattern=kind==='ai_logs'?/^\d{4}-\d{2}-\d{2}$/:/^[a-f0-9]{64}-[a-f0-9-]{36}$/;
   if(!Array.isArray(ids)||!ids.length||ids.length>200||ids.some(id=>typeof id!=='string'||!idPattern.test(id)))throw new ApiError(400,'请选择有效的清理项目');
   selection=new Set(ids);
  }
  const {items,groups,cutoff}=await scanCleanup(kind,selection,true);
  if(selection && (groups.length!==selection.size || groups.some(group=>!group.eligibleCount)))throw new ApiError(409,'所选项目已变化，请刷新清单后重新选择');
  const owner=String(actorId),expires=Date.now()+300000;
  for(const [id,p]of previews)if(p.expires<Date.now()||p.actorId===owner&&p.kind===kind)previews.delete(id);
  const id=items.length?crypto.randomUUID():null;
  if(id)previews.set(id,{kind,actorId:owner,items,expires});
  return {id,kind,itemCount:items.length,totalBytes:items.reduce((n,f)=>n+f.bytes,0),cutoff,
   ...(selection?{groups:groups.map(({id,recordCount,eligibleCount})=>({id,recordCount,eligibleCount}))}:{}),
   sample:items.slice(0,30).map(f=>({name:f.relative,bytes:f.bytes})),expiresAt:id?new Date(expires).toISOString():null};
 }
 async function releasePreview(id,actorId){const p=previews.get(id);if(!p)return {released:false};if(p.actorId!==String(actorId))throw new ApiError(409,'清理预览不属于当前账号');previews.delete(id);return {released:true}}
 async function cleanup(id,actorId){
  if(cleaning)throw new ApiError(409,'已有清理正在执行');const p=previews.get(id);if(!p||p.expires<Date.now()||p.actorId!==String(actorId))throw new ApiError(409,'清理预览已失效，请重新核对');cleaning=true;previews.delete(id);
  try{for(const file of p.items){const stat=await fs.lstat(file.full);if(!stat.isFile()||stat.isSymbolicLink()||stat.mtimeMs!==file.modified||hash(await fs.readFile(file.full))!==file.sha256)throw new ApiError(409,'待清理文件发生变化，请重新预览')}
   const receipt={id,kind:p.kind,actorId:String(actorId),createdAt:new Date().toISOString(),itemCount:p.items.length,releasedBytes:0,recycledBytes:0,action:'recycled',status:'started'};
   const destination=path.resolve(recycleRoot,id);await fs.mkdir(destination,{recursive:true,mode:0o700});const manifest=p.items.map(file=>({original:file.full,recycled:path.join(destination,p.kind,file.relative),bytes:file.bytes,sha256:file.sha256}));for(const item of manifest)if(!path.resolve(item.recycled).startsWith(destination+path.sep))throw new ApiError(409,'回收路径无效');await fs.writeFile(path.join(destination,'RESTORE.json'),JSON.stringify({id,createdAt:receipt.createdAt,files:manifest},null,2),{flag:'wx',mode:0o600});
   try{for(const item of manifest){await fs.mkdir(path.dirname(item.recycled),{recursive:true,mode:0o700});await fs.rename(item.original,item.recycled);receipt.recycledBytes+=item.bytes}receipt.status='complete'}catch(error){receipt.status='partial';throw error}return receipt;
  }finally{cleaning=false}
 }
 return {catalog,cleanupItems,preview,releasePreview,cleanup};
}
module.exports={createManager,files};
