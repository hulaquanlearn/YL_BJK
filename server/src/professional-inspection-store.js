const M=require('./professional-inspection');
const {deleteWorkRecord}=require('./maintenance-inspection-deletion');
function where(f,u){const parts=['r.inspection_date BETWEEN ? AND ?','r.deleted_at IS NULL'],args=[f.from,f.to];if(f.workshopCode){parts.push('r.workshop_code=?');args.push(f.workshopCode)}if(f.specialty){parts.push('r.specialty=?');args.push(f.specialty)}if(f.mine){parts.push('r.actor_id=?');args.push(u.id)}if(f.q){parts.push('(LOCATE(?,r.location)>0 OR LOCATE(?,r.equipment)>0 OR LOCATE(?,r.description)>0 OR LOCATE(?,r.actor_name)>0)');args.push(...Array(4).fill(f.q))}return {sql:parts.join(' AND '),args}}
function view(r){return {id:String(r.id),actorId:String(r.actor_id),actorName:r.actor_name,workshopCode:r.workshop_code,inspectionDate:String(r.inspection_date).slice(0,10),specialty:r.specialty,location:r.location,equipment:r.equipment,floor:r.floor??null,station:r.station??null,area:r.area??'',vehicleNo:r.specialty==='agv'?M.storedVehicleNo(r.equipment):null,description:r.description,photoCount:Number(r.photo_count||0),createdAt:r.created_at instanceof Date?r.created_at.toISOString():String(r.created_at).replace(' ','T')+'Z'}}
function createStore(pool){return {
 async remove(user,id){await deleteWorkRecord(pool,'inspection',user,id)},
 async list(u,f,exporting=false){const w=where(f,u);const [groups]=await pool.query(`SELECT r.workshop_code AS workshopCode,r.specialty,COUNT(*) AS count FROM professional_inspection_issues r WHERE ${w.sql} GROUP BY r.workshop_code,r.specialty ORDER BY r.workshop_code,r.specialty`,w.args);const total=groups.reduce((n,g)=>n+Number(g.count),0);if(exporting&&total>10000)M.fail(400,'导出超过10000条，请缩小范围');const [rows]=await pool.query(`SELECT r.*,(SELECT COUNT(*) FROM professional_inspection_photos p WHERE p.issue_id=r.id) AS photo_count FROM professional_inspection_issues r WHERE ${w.sql} ORDER BY r.inspection_date DESC,r.id DESC LIMIT ? OFFSET ?`,[...w.args,exporting?10001:f.pageSize,exporting?0:(f.page-1)*f.pageSize]);if(exporting&&rows.length>10000)M.fail(400,'导出超过10000条，请缩小范围');return {items:rows.map(view),total,groups:groups.map(g=>({...g,count:Number(g.count)})),page:f.page,pageSize:f.pageSize}},
 async detail(u,id){const [[r]]=await pool.query('SELECT i.*,(SELECT record_id FROM qu_maintenance_inspection_sources WHERE issue_id=i.id) AS maintenanceRecordId FROM professional_inspection_issues i WHERE i.id=? AND i.deleted_at IS NULL',[id]);if(!r)M.fail(404,'点检问题不存在');M.scope(u,r.workshop_code);const [p]=await pool.query('SELECT id,byte_size AS bytes FROM professional_inspection_photos WHERE issue_id=? ORDER BY id',[id]);return {...view(r),...(r.maintenanceRecordId?{maintenanceRecordId:String(r.maintenanceRecordId)}:{}),photoCount:p.length,photos:p.map(x=>({id:String(x.id),bytes:Number(x.bytes),url:'/api/professional-inspection/photos/'+x.id}))}},
 async photo(u,id){const [[p]]=await pool.query('SELECT p.image,p.mime,r.workshop_code FROM professional_inspection_photos p JOIN professional_inspection_issues r ON r.id=p.issue_id WHERE p.id=? AND r.deleted_at IS NULL',[id]);if(!p)M.fail(404,'照片不存在');M.scope(u,p.workshop_code);return p},
 async save(u,d,photos,hash){
  const c=await pool.getConnection();
  let saved;
  try{
   await c.beginTransaction();
   const [[actor]]=await c.query('SELECT id,username,display_name,role,staff_workshop_code,staff_position,enabled FROM app_users WHERE id=? FOR UPDATE',[u.id]);
   if(!actor||!Number(actor.enabled))M.fail(403,'账号已停用');
   M.scope({role:actor.role,username:actor.username,staffWorkshopCode:actor.staff_workshop_code,staffPosition:actor.staff_position},d.workshopCode,true);
   const [[old]]=await c.query('SELECT id,payload_hash,deleted_at FROM professional_inspection_issues WHERE actor_id=? AND request_id=?',[u.id,d.requestId]);
   if(old){
    if(old.deleted_at)M.fail(409,'此提交已被管理员删除，如需上报请新建一条记录');
    if(old.payload_hash!==hash)M.fail(409,'此提交已保存其他内容，请先查看原记录');
    saved=old.id;
   }else{
    const [result]=await c.query(
     `INSERT INTO professional_inspection_issues
      (actor_id,actor_name,request_id,payload_hash,workshop_code,inspection_date,specialty,location,equipment,description,floor,station,area,created_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP())`,
     [u.id,String(actor.display_name||actor.username).slice(0,80),d.requestId,hash,d.workshopCode,M.today(),d.specialty,d.location,d.equipment,d.description,d.floor??null,d.station??null,d.area??null]
    );
    saved=result.insertId;
    for(const p of photos)await c.query('INSERT INTO professional_inspection_photos(issue_id,image,mime,byte_size) VALUES(?,?,?,?)',[saved,p.image,'image/jpeg',p.image.length]);
   }
   await c.commit();
  }catch(e){await c.rollback();throw e}
  finally{c.release()}
  return this.detail(u,saved);
 }
}}
module.exports={createStore,where,view};
