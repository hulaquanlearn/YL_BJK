const M=require('./maintenance-records');
const references=require('./maintenance-references');
const corrections=require('./maintenance-corrections');
const {deleteWorkRecord}=require('./maintenance-inspection-deletion');
const {assertInspectionSource}=require('./maintenance-inspection-source');
const actorColumns='id,username,display_name,role,staff_workshop_code,staff_position,enabled';
function view(r,people=[]){return {id:String(r.id),actorId:String(r.actor_id),actorName:r.actor_name,repairDate:String(r.repair_date).slice(0,10),type:r.repair_type,result:r.result,floor:Number(r.floor),vehicleNo:r.vehicle_no==null?null:Number(r.vehicle_no),vehicleFamily:M.family(r.vehicle_no),station:r.station,building:M.building(r.station),equipmentName:r.equipment_name,title:r.repair_type==='agv'?`${r.vehicle_no}号车 · ${M.family(r.vehicle_no)}`:r.equipment_name||'电气维修',fault:r.fault,cause:r.cause,action:r.action_text,createdAt:r.created_at instanceof Date?r.created_at.toISOString():String(r.created_at).replace(' ','T')+'Z',people:people.map(p=>({id:String(p.user_id),name:p.name}))}}
function where(f,user){const args=[f.from,f.to],parts=['r.repair_date BETWEEN ? AND ?','r.deleted_at IS NULL'];if(f.mine){parts.push('EXISTS(SELECT 1 FROM qu_maintenance_people mp WHERE mp.record_id=r.id AND mp.user_id=?)');args.push(user.id)}if(f.personId){parts.push('EXISTS(SELECT 1 FROM qu_maintenance_people pp WHERE pp.record_id=r.id AND pp.user_id=?)');args.push(f.personId)}for(const[k,col]of [['type','repair_type'],['result','result'],['floor','floor'],['station','station'],['vehicleNo','vehicle_no']])if(f[k]){parts.push('r.'+col+'=?');args.push(f[k])}if(f.q){parts.push('(LOCATE(?,r.equipment_name)>0 OR LOCATE(?,r.fault)>0 OR LOCATE(?,r.cause)>0 OR LOCATE(?,r.action_text)>0 OR EXISTS(SELECT 1 FROM qu_maintenance_people sp WHERE sp.record_id=r.id AND LOCATE(?,sp.name)>0))');args.push(...Array(5).fill(f.q))}return {sql:parts.join(' AND '),args}}
function createStore(pool,{now=()=>new Date()}={}){
 async function hydrate(rows){if(!rows.length)return [];const [people]=await pool.query('SELECT record_id,user_id,name FROM qu_maintenance_people WHERE record_id IN (?) ORDER BY user_id',[rows.map(r=>r.id)]);return rows.map(r=>view(r,people.filter(p=>String(p.record_id)===String(r.id))))}
 return {
 async remove(user,id){await deleteWorkRecord(pool,'maintenance',user,id)},
 async candidates(){const [rows]=await pool.query(`SELECT ${actorColumns} FROM app_users WHERE enabled=1 AND ((role='viewer' AND staff_workshop_code='qu_making' AND staff_position IN ('maintenance','manufacturer_maintenance')) OR username IN (?)) ORDER BY display_name,id`,[M.extraRepairerUsernames]);return rows.filter(M.candidate).map(r=>({id:String(r.id),name:r.display_name||r.username}))},
 async list(user,f,exporting=false){
  const w=where(f,user);
  const [[stat]]=await pool.query(
   `SELECT COUNT(*) AS total,
     COUNT(CASE WHEN r.repair_type='agv' THEN 1 END) AS agv,
     COUNT(CASE WHEN r.repair_type='electrical' THEN 1 END) AS electrical
     FROM qu_maintenance_records r WHERE ${w.sql}`,w.args);
  const total=Number(stat.total);
  if(exporting&&total>10000)M.fail(400,'导出超过10000条，请缩小日期范围');
  const [rows]=await pool.query(
   `SELECT r.* FROM qu_maintenance_records r WHERE ${w.sql} ORDER BY r.repair_date DESC,r.id DESC LIMIT ? OFFSET ?`,
   [...w.args,exporting?10001:f.pageSize,exporting?0:(f.page-1)*f.pageSize]);
  if(exporting&&rows.length>10000)M.fail(400,'导出记录过多，请缩小范围');
  return {
   items:await hydrate(rows),total,page:f.page,pageSize:f.pageSize,
   counts:{agv:Number(stat.agv),electrical:Number(stat.electrical)}
  };
 },
 async findReferences(filter){return references.findReferences(pool,filter)},
 async correct(user,id,data){await corrections.correct(pool,user,id,data);return this.detail(id)},
 async detail(id){const [[r]]=await pool.query('SELECT r.*,(SELECT COALESCE(MAX(revision),0) FROM qu_maintenance_corrections WHERE record_id=r.id) AS revision,i.id AS inspectionId,s.issue_id IS NOT NULL AS hasInspectionSource FROM qu_maintenance_records r LEFT JOIN qu_maintenance_inspection_sources s ON s.record_id=r.id LEFT JOIN professional_inspection_issues i ON i.id=s.issue_id AND i.deleted_at IS NULL WHERE r.id=? AND r.deleted_at IS NULL',[id]);if(!r)M.fail(404,'维修记录不存在');const [photos]=await pool.query('SELECT id,byte_size AS bytes FROM qu_maintenance_photos WHERE record_id=? ORDER BY id',[id]);const [record]=await hydrate([r]);const [[completion]]=await pool.query('SELECT actor_id AS actorId,actor_name AS actorName,previous_result AS previousResult,note,completed_at AS completedAt FROM qu_maintenance_completions WHERE record_id=?',[id]);return {...record,...await corrections.details(pool,id,Number(r.revision)||0),...(r.inspectionId?{inspectionId:String(r.inspectionId)}:{}),hasInspectionSource:Boolean(r.hasInspectionSource||r.inspectionId),completion:completion?{...completion,actorId:String(completion.actorId),completedAt:completion.completedAt instanceof Date?completion.completedAt.toISOString():String(completion.completedAt).replace(' ','T')+'Z'}:null,photos:photos.map(p=>({id:String(p.id),bytes:Number(p.bytes),url:`/api/maintenance-records/photos/${p.id}`}))}},
 async complete(user,id,data){
  const c=await pool.getConnection();
  try{
   await c.beginTransaction();
   const [[actor]]=await c.query(`SELECT ${actorColumns} FROM app_users WHERE id=? FOR UPDATE`,[user.id]);
   if(!actor||!Number(actor.enabled)||!M.canWrite(M.userView(actor)))M.fail(403,'维修权限已变化，请重新登录核对');
   const [[row]]=await c.query('SELECT * FROM qu_maintenance_records WHERE id=? AND deleted_at IS NULL FOR UPDATE',[id]);
   if(!row)M.fail(404,'维修记录不存在');
   const [people]=await c.query('SELECT user_id,name FROM qu_maintenance_people WHERE record_id=?',[id]);
   if(!M.canComplete(M.userView(actor),view(row,people)))M.fail(403,'仅维修参与人或管理员可确认修复');
   const [[old]]=await c.query('SELECT actor_id,note FROM qu_maintenance_completions WHERE record_id=?',[id]);
   if(old&&row.result==='restored'){
    if(String(old.actor_id)!==String(user.id)||old.note!==data.note)M.fail(409,'此记录已确认修复，请重新查看');
   }else{
    if(row.result!=='temporary'){
     const [[source]]=row.result==='pending'
      ? await c.query('SELECT issue_id FROM qu_maintenance_inspection_sources WHERE record_id=?',[id])
      : [[]];
     if(!source)M.fail(409,'此维修记录当前不可确认修复，请重新查看');
    }
    await c.query('INSERT INTO qu_maintenance_completions(record_id,actor_id,actor_name,previous_result,note,completed_at) VALUES(?,?,?,?,?,UTC_TIMESTAMP())',[id,actor.id,String(actor.display_name||actor.username).slice(0,80),row.result,data.note]);
    await c.query("UPDATE qu_maintenance_records SET result='restored' WHERE id=? AND result=?",[id,row.result]);
   }
   await c.commit();
  }catch(e){await c.rollback();throw e}finally{c.release()}
  return this.detail(id);
 },
 async photo(id){const [[p]]=await pool.query('SELECT p.image,p.mime FROM qu_maintenance_photos p JOIN qu_maintenance_records r ON r.id=p.record_id WHERE p.id=? AND r.deleted_at IS NULL',[id]);if(!p)M.fail(404,'照片不存在');return p},
 async save(user,data,photos,payloadHash){
  const c=await pool.getConnection();
  let savedId;
  try{
   await c.beginTransaction();
   const ids=[String(user.id),...data.coRepairerIds].sort((a,b)=>Number(a)-Number(b));
   const [accounts]=await c.query(`SELECT ${actorColumns} FROM app_users WHERE id IN (?) ORDER BY id FOR UPDATE`,[ids]);
   const actor=accounts.find(a=>String(a.id)===String(user.id));
   if(!actor||!Number(actor.enabled)||!M.canWrite(M.userView(actor)))M.fail(403,'维修填写权限已变化，请重新登录核对');
   const [[old]]=await c.query('SELECT id,payload_hash,deleted_at FROM qu_maintenance_records WHERE actor_id=? AND request_id=?',[user.id,data.requestId]);
   if(old){
    if(old.deleted_at)M.fail(409,'此提交已被管理员删除，如需上报请新建一条记录');
    if(old.payload_hash!==payloadHash)M.fail(409,'本次提交已保存其他内容，请核对原记录');
    savedId=old.id;
   }else{
    for(const id of data.coRepairerIds)if(!accounts.some(a=>String(a.id)===id&&M.candidate(a)))M.fail(400,'共同维修人名单已变化，请重新选择');
    if(data.inspectionId)await assertInspectionSource(c,actor,data);
    const [result]=await c.query(`INSERT INTO qu_maintenance_records(actor_id,actor_name,request_id,payload_hash,repair_date,repair_type,result,floor,vehicle_no,station,equipment_name,fault,cause,action_text,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP())`,
     [actor.id,String(actor.display_name||actor.username).slice(0,80),data.requestId,payloadHash,M.today(now()),data.type,data.result,data.floor,data.vehicleNo,data.station,data.equipmentName,data.fault,data.cause,data.action]);
    savedId=result.insertId;
    if(data.inspectionId)await c.query('INSERT INTO qu_maintenance_inspection_sources(issue_id,record_id) VALUES(?,?)',[data.inspectionId,savedId]);
    if(data.references?.length)await references.saveReferences(c,savedId,data.references);
    for(const a of accounts)await c.query('INSERT INTO qu_maintenance_people(record_id,user_id,name) VALUES(?,?,?)',[savedId,a.id,String(a.display_name||a.username).slice(0,80)]);
    for(const p of photos)await c.query('INSERT INTO qu_maintenance_photos(record_id,image,mime,byte_size) VALUES(?,?,?,?)',[savedId,p.image,'image/jpeg',p.image.length]);
   }
   await c.commit();
  }catch(e){await c.rollback();throw e}
  finally{c.release()}
  return this.detail(savedId);
 }
 };
}
module.exports={createStore,view,where};
