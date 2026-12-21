'use strict';
const crypto = require('node:crypto');
const { ApiError } = require('./utils');
const { effectiveRules,effectiveVisibility } = require('./feature-permissions');
const maintenance=require('./maintenance-records');
const feature = 'repair-orders';
const scopeRules = require('./repair-scope');
const technician = u => u?.role === 'viewer' && ['maintenance','manufacturer_maintenance'].includes(u.staffPosition);
const eligible = u => Boolean(scopeRules.assigned(u)) && (u.role !== 'viewer' || technician(u) || ['group_leader','shift_leader'].includes(u.staffPosition));
const allowed = (u, write = false) => scopeRules.allowed(u, feature, write);
function check(ok, status, msg) { if (!ok) throw new ApiError(status, msg); }
function id(value) {
  check(['string','number'].includes(typeof value) && /^[1-9]\d{0,15}$/.test(String(value)) &&
    Number.isSafeInteger(+value),400,'编号无效');
  return String(value);
}
function field(v, size, name) {
  check(typeof v==='string' && v.trim() && v.trim().length<=size && !v.includes('\0'),400,name+'不能为空或过长');
  return v.trim();
}
function structuredSite(b) {
  if(b.site===undefined)return null; // older clients submitted equipment and location as plain text
  const v=b.site;
  check(v&&typeof v==='object'&&['agv','electrical'].includes(b.kind),400,'当前类别不支持工作站或车号');
  const floor=maintenance.FLOORS.find(f=>f===v.floor||String(f)===v.floor);
  check(floor,400,'请选择楼层');
  const area=maintenance.text(v.area,'具体区域',100);
  if(b.kind==='agv'){
    check(!v.station,400,'AGV不填写工作站');
    return {floor,area,vehicleNo:maintenance.vehicleNumber(v.vehicleNo)};
  }
  check(!v.vehicleNo&&maintenance.STATIONS.includes(v.station),400,'请选择工作站');
  return {floor,area,station:v.station,equipmentName:maintenance.text(v.equipmentName,'设备或部位',120)};
}
function input(b) {
  check(typeof b?.requestId==='string' && /^[\w-]{16,80}$/.test(b.requestId),400,'提交标识无效');
  check(['agv','mechanical','electrical','other'].includes(b.kind) && ['normal','urgent'].includes(b.priority),400,'请选择类别和紧急程度');
  check(Array.isArray(b.recipients) && b.recipients.length>=1 && b.recipients.length<=10,400,'请选择 1 至 10 名维修人员');
  const recipients = [...new Set(b.recipients.map(id))].sort();
  const site=structuredSite(b);
  const location=site?[site.floor+'楼',maintenance.stationName(site.station),site.area].filter(Boolean).join(' · '):b.location;
  const equipment=site?(site.vehicleNo?site.vehicleNo+'号车 · '+maintenance.family(site.vehicleNo):site.equipmentName||'电气设备'):b.equipment;
  return {...(site?{site}:{}),...(b.workshopCode ? {workshopCode:b.workshopCode} : {}),requestId:b.requestId,kind:b.kind,priority:b.priority,location:field(location,120,'位置'),
    equipment:field(equipment,120,'设备'),description:field(b.description,2000,'问题描述'),recipients};
}
const schema = [
  `CREATE TABLE IF NOT EXISTS repair_mailboxes (
    user_id BIGINT UNSIGNED PRIMARY KEY, fingerprint CHAR(64) NULL, sealed TEXT NULL, updated_at DATETIME NOT NULL,
    UNIQUE KEY repair_mail_owner(fingerprint))`,
  `CREATE TABLE IF NOT EXISTS repair_mail_codes (
    user_id BIGINT UNSIGNED PRIMARY KEY, fingerprint CHAR(64) NOT NULL, proof CHAR(64) NOT NULL,
    attempts TINYINT UNSIGNED NOT NULL, expires_at DATETIME NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS repair_mail_limits (
    bucket CHAR(64) PRIMARY KEY, used_count INT UNSIGNED NOT NULL, next_at DATETIME NOT NULL, reset_at DATETIME NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS repair_mini (
    user_id BIGINT UNSIGNED PRIMARY KEY, fingerprint CHAR(64) NOT NULL, sealed TEXT NOT NULL,
    template_hash CHAR(64) NOT NULL, grant_id CHAR(36) NOT NULL, ready TINYINT UNSIGNED NOT NULL, updated_at DATETIME NOT NULL,
    UNIQUE KEY repair_mini_owner(fingerprint))`,
  `CREATE TABLE IF NOT EXISTS repair_plus_slot (id TINYINT PRIMARY KEY,next_at DATETIME NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS repair_orders (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, workshop_code VARCHAR(30) NOT NULL DEFAULT 'qu_making', creator BIGINT UNSIGNED NOT NULL, creator_name VARCHAR(120) NOT NULL,
    request_id VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, digest CHAR(64) NOT NULL,
    site_json JSON NULL, kind VARCHAR(20) NOT NULL, priority VARCHAR(10) NOT NULL, location VARCHAR(120) NOT NULL,
    equipment VARCHAR(120) NOT NULL, description TEXT NOT NULL, created_at DATETIME NOT NULL,
    closed_at DATETIME NULL, closed_by BIGINT UNSIGNED NULL, closer_name VARCHAR(120), resolution TEXT,
    UNIQUE KEY repair_once(creator,request_id), KEY repair_open(closed_at,id))`,
  `CREATE TABLE IF NOT EXISTS repair_targets (
    order_id BIGINT UNSIGNED NOT NULL, recipient BIGINT UNSIGNED NOT NULL, person VARCHAR(120) NOT NULL,
    accepted_at DATETIME NULL, PRIMARY KEY(order_id,recipient),KEY repair_mine(recipient,accepted_at,order_id))`,
  `CREATE TABLE IF NOT EXISTS repair_messages (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, recipient BIGINT UNSIGNED NOT NULL,
    order_id BIGINT UNSIGNED NOT NULL, event_kind VARCHAR(12) NOT NULL,
    actor BIGINT UNSIGNED NOT NULL, actor_name VARCHAR(120) NOT NULL,
    created_at DATETIME NOT NULL, read_at DATETIME NULL,
    UNIQUE KEY repair_event(order_id,event_kind,actor,recipient),
    KEY repair_history(recipient,id), KEY repair_unread(recipient,read_at,id))`,
  `CREATE TABLE IF NOT EXISTS repair_images (
    order_id BIGINT UNSIGNED NOT NULL, slot TINYINT UNSIGNED NOT NULL, image MEDIUMBLOB NOT NULL,PRIMARY KEY(order_id,slot))`,
  `CREATE TABLE IF NOT EXISTS repair_delivery (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, order_id BIGINT UNSIGNED NULL, recipient BIGINT UNSIGNED NOT NULL,
    wave VARCHAR(16) NOT NULL, due DATETIME NOT NULL, state VARCHAR(20) NOT NULL DEFAULT 'waiting',
    channel VARCHAR(24), grant_id CHAR(36), updated_at DATETIME, UNIQUE KEY repair_wave(order_id,recipient,wave),KEY repair_due(state,due))`,
  `CREATE TABLE IF NOT EXISTS repair_preferences (
    user_id BIGINT UNSIGNED PRIMARY KEY, first_choice VARCHAR(20) NOT NULL, fallback VARCHAR(20) NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS repair_devices (
    fingerprint CHAR(64) PRIMARY KEY, owner BIGINT UNSIGNED NOT NULL, session_id BIGINT UNSIGNED NOT NULL,
    platform VARCHAR(12) NOT NULL, sealed TEXT NOT NULL, updated_at DATETIME NOT NULL,
    UNIQUE KEY repair_session(session_id,platform),KEY repair_device_owner(owner))`
];
async function ensureSiteColumn(db) {
  const [columns]=await db.query("SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=?",['repair_orders']);
  if(!columns.some(c=>c.name==='site_json')){
    try{await db.query('ALTER TABLE repair_orders ADD COLUMN site_json JSON NULL')}
    catch(e){if(e.code!=='ER_DUP_FIELDNAME')throw e}
  }
}
async function ensureSchema(db) {
  for (const ddl of schema) await db.query(ddl+' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
  await scopeRules.ensureWorkshop(db,'repair_orders');
  await ensureSiteColumn(db);
  await db.query("INSERT IGNORE INTO repair_plus_slot VALUES(1,UTC_TIMESTAMP())");
}
async function transaction(pool, fn) {
  const c=await pool.getConnection();
  try { await c.beginTransaction(); const result=await fn(c); await c.commit(); return result; }
  catch(e) { await c.rollback(); throw e; } finally { c.release(); }
}
async function people(db, ids=null, lock=false) {
  const [rows]=await db.query(`SELECT u.id,u.username,u.display_name,u.role,u.staff_position,u.staff_workshop_code,
    rf.rules AS role_feature_rules,af.rules AS account_feature_rules,
    rf.entry_visibility AS role_entry_visibility,af.entry_visibility AS account_entry_visibility
    FROM app_users u
    LEFT JOIN app_feature_permissions rf ON rf.subject=CAST(CONCAT('role:',u.role) AS CHAR CHARACTER SET ascii) COLLATE ascii_bin
    LEFT JOIN app_feature_permissions af ON af.subject=CAST(CONCAT('account:',u.id) AS CHAR CHARACTER SET ascii) COLLATE ascii_bin
    WHERE u.enabled=1
    ${ids?'AND u.id IN (?)':''} ORDER BY u.id ${lock?'FOR UPDATE':''}`,ids?[ids]:[]);
  return rows.map(r=>({id:String(r.id),role:r.role,username:r.username,name:String(r.display_name||r.username).slice(0,120),
    staffWorkshopCode:r.staff_workshop_code,staffPosition:r.staff_position,featurePermissions:effectiveRules(r),featureVisibility:effectiveVisibility(r)}))
    .filter(u=>allowed(u,true)&&u.featureVisibility?.[feature]!=='hide');
}
// Write with the order transaction. An external delivery retry never generates a second message.
async function message(c,key,recipient,kind,actor){
  const [saved]=await c.query(`INSERT INTO repair_messages(order_id,recipient,event_kind,actor,actor_name,created_at)
    VALUES(?,?,?,?,?,UTC_TIMESTAMP())`,[key,recipient,kind,actor.id,actor.name]);
  // App alerts consume the committed inbox. Mail never waits for device feedback.
  if(kind==='accepted')await mailForEvent(c,key,recipient,'ack'+BigInt(saved.insertId).toString(36));
}
async function mailForEvent(c,key,recipient,wave,backupOnly=false){
  await c.query(`INSERT INTO repair_delivery(order_id,recipient,wave,due,channel)
    SELECT ?,user_id,?,UTC_TIMESTAMP(),'mail' FROM repair_preferences
    WHERE user_id=? AND ${backupOnly?"fallback='mail'":"(first_choice='mail' OR fallback='mail')"}`,[key,wave,recipient]);
}
function messageScope(user) {
  const code=scopeRules.workshop(user);
  return code ? [' AND order_id IN (SELECT id FROM repair_orders WHERE workshop_code=?)',[code]] : ['',[]];
}
async function summary(db,user){
  const [condition,args]=messageScope(user);
  const [[row]]=await db.query('SELECT COUNT(*) AS unread,MAX(id) AS newest FROM repair_messages WHERE recipient=? AND read_at IS NULL'+condition,[user.id,...args]);
  if(!row.newest)return {unread:0,notice:null};
  const [[item]]=await db.query('SELECT id,order_id,event_kind FROM repair_messages WHERE recipient=? AND id=? AND read_at IS NULL'+condition,[user.id,row.newest,...args]);
  return {unread:Number(row.unread),notice:item||null};
}
async function messages(db,user,q={},includeSummary=true){
  const [condition,params]=scope(user);
  const args=[user.id,...params];
  let where='m.recipient=? AND '+condition;
  if(q.unread==='1')where+=' AND m.read_at IS NULL';
  if(q.before!==undefined){where+=' AND m.id<?';args.push(id(q.before));}
  const [items]=await db.query(`SELECT m.id,m.order_id,m.event_kind,m.actor_name,m.created_at,m.read_at,
    o.priority,o.equipment,o.location,o.closed_at FROM repair_messages m
    JOIN repair_orders o ON o.id=m.order_id WHERE ${where} ORDER BY m.id DESC LIMIT 21`,args);
  return {items:items.slice(0,20),more:items.length>20,...(includeSummary?await summary(db,user):{})};
}
async function markRead(db,user,body){
  const [condition,args]=messageScope(user);
  // Bound "all" to the newest message the user saw, even if another order arrives now.
  check((body.id!==undefined)!==(body.through!==undefined),400,'请选择消息');
  const single=body.id!==undefined;
  const [r]=await db.query('UPDATE repair_messages SET read_at=UTC_TIMESTAMP() WHERE recipient=? AND read_at IS NULL AND id'+
    (single?'=?':'<=?')+condition,[user.id,id(single?body.id:body.through),...args]);
  return r.affectedRows;
}
async function create(db,user,data,images) {
  const hash=crypto.createHash('sha256').update(JSON.stringify(data));
  for(const bytes of images) hash.update(String(bytes.length)+':').update(bytes);
  const digest=hash.digest('hex');
  return transaction(db,async c=>{
    const users=await people(c,[user.id,...data.recipients],true);
    const actor=users.find(u=>u.id===String(user.id));
    check(actor,403,'当前账号不能登记');
    const workshop=scopeRules.workshop(actor,data.workshopCode,true);
    const [[old]]=await c.query('SELECT id,digest,workshop_code FROM repair_orders WHERE creator=? AND request_id=?',[user.id,data.requestId]);
    if(old){check(old.workshop_code===workshop&&old.digest===digest,409,'同次提交已有其他内容，请先核对工单');return String(old.id);}
    check((!data.site||workshop==='qu_making')&&scopeRules.kinds(workshop).includes(data.kind),400,'当前车间不支持该维修类别，请重新选择');
    const selected=data.recipients.map(key=>users.find(u=>u.id===key&&eligible(u)&&scopeRules.assigned(u)===workshop));
    check(selected.every(Boolean),400,'所选人员已停用或不属于本车间或没有接单权限，请刷新');
    const [result]=await c.query(`INSERT INTO repair_orders(workshop_code,creator,creator_name,request_id,digest,kind,priority,location,equipment,description,site_json,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP())`,[workshop,actor.id,actor.name,data.requestId,digest,data.kind,data.priority,data.location,data.equipment,data.description,data.site?JSON.stringify(data.site):null]);
    const key=String(result.insertId);
    for(const [i,img] of images.entries())await c.query('INSERT INTO repair_images VALUES(?,?,?)',[key,i,img]);
    for(const person of selected){
      await c.query('INSERT INTO repair_targets(order_id,recipient,person) VALUES(?,?,?)',[key,person.id,person.name]);
      await message(c,key,person.id,'assigned',actor);
      await c.query(`INSERT INTO repair_delivery(order_id,recipient,wave,due) VALUES
        (?,?,'first',UTC_TIMESTAMP()),(?,?,'backup',DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? MINUTE))`,
        [key,person.id,key,person.id,data.priority==='urgent'?0:10]);
      await c.query("UPDATE repair_delivery SET due=UTC_TIMESTAMP() WHERE order_id=? AND recipient=? AND wave='backup' AND recipient IN (SELECT user_id FROM repair_preferences WHERE fallback='mail')",[key,person.id]);
      await c.query(`INSERT INTO repair_delivery(order_id,recipient,wave,due,channel,grant_id)
        SELECT ?,user_id,'mini',UTC_TIMESTAMP(),'mini',grant_id FROM repair_mini WHERE user_id=? AND ready=1`,[key,person.id]);
    }
    await c.query("INSERT INTO repair_delivery(order_id,recipient,wave,due) VALUES(?,?,'overdue',DATE_ADD(UTC_TIMESTAMP(),INTERVAL 30 MINUTE))",[key,actor.id]);
    await c.query("INSERT INTO repair_delivery(order_id,recipient,wave,due,channel) SELECT ?,user_id,'mail_late',DATE_ADD(UTC_TIMESTAMP(),INTERVAL 30 MINUTE),'mail' FROM repair_preferences WHERE user_id=? AND fallback='mail'",[key,actor.id]);
    return key;
  });
}
function scope(user, requested) {
  const code=scopeRules.workshop(user,requested);
  return code ? ['o.workshop_code=?',[code]] : ['1=1',[]];
}
const statusSql = "CASE WHEN o.closed_at IS NOT NULL THEN 'done' WHEN EXISTS(SELECT 1 FROM repair_targets t WHERE t.order_id=o.id AND t.accepted_at IS NOT NULL) THEN 'working' ELSE 'pending' END";
async function list(db,u,q={}) {
  const [where,args]=scope(u,q.workshopCode);
  const scopeArgs=[...args];
  const mine='o.closed_at IS NULL AND EXISTS(SELECT 1 FROM repair_targets t WHERE t.order_id=o.id AND t.recipient=? AND t.accepted_at IS NULL)';
  const filters={all:'1=1',mine,accepted:'EXISTS(SELECT 1 FROM repair_targets t WHERE t.order_id=o.id AND t.recipient=? AND t.accepted_at IS NOT NULL)',submitted:'o.creator=?',working:"("+statusSql+")='working'",done:'o.closed_at IS NOT NULL',pending:"("+statusSql+")='pending'"};
  const filter=q.filter||'all',page=Number(q.page||1);
  check(typeof filter==='string'&&Object.hasOwn(filters,filter)&&Number.isInteger(page)&&page>0&&page<=100000,400,'筛选条件无效');
  const conditions=[where,filters[filter]];
  if(['mine','submitted','accepted'].includes(filter))args.push(u.id);
  if(q.stage!==undefined){
    check(['pending','working','done'].includes(q.stage),400,'工单状态无效');
    conditions.push(filters[q.stage]);
  }
  if(q.id){conditions.push('o.id=?');args.push(id(q.id));}
  if(q.q){conditions.push("LOCATE(?,CONCAT_WS(' ',o.id,o.equipment,o.location,o.description,o.creator_name))");args.push(field(q.q,100,'搜索词'));}
  const sql=' FROM repair_orders o WHERE '+conditions.join(' AND ');
  const [[{total}]]=await db.query('SELECT COUNT(*) total'+sql,args);
  const linkRecord=scopeRules.allowed(u,'maintenance-records')&&u.featureVisibility?.['maintenance-records']!=='hide';
  const source=linkRecord?'(SELECT r.id FROM qu_maintenance_records r WHERE r.source_order_id=o.id AND r.workshop_code=o.workshop_code AND r.deleted_at IS NULL)':'NULL';
  const [items]=await db.query(`SELECT ${source} AS recordId,o.id,o.workshop_code,o.creator,o.creator_name,o.kind,o.priority,o.equipment,o.location,o.description,
    o.created_at,o.closed_at,o.resolution,o.closer_name,${statusSql} AS state,
    (SELECT COUNT(*) FROM repair_images p WHERE p.order_id=o.id) photos`+sql+
    " ORDER BY o.closed_at IS NULL DESC,o.priority='urgent' DESC,o.id DESC LIMIT 30 OFFSET ?",[...args,(page-1)*30]);
  if(items.length){
    const [targets]=await db.query(`SELECT t.order_id,t.recipient,t.person,t.accepted_at,
      d.state AS delivery,d.channel,b.state AS backup,b.channel AS backup_channel,m.state AS mini
      FROM repair_targets t LEFT JOIN repair_delivery d ON d.order_id=t.order_id AND d.recipient=t.recipient AND d.wave='first'
      LEFT JOIN repair_delivery b ON b.order_id=t.order_id AND b.recipient=t.recipient AND b.wave='backup'
      LEFT JOIN repair_delivery m ON m.order_id=t.order_id AND m.recipient=t.recipient AND m.wave='mini'
      WHERE t.order_id IN (?)`,[items.map(o=>o.id)]);
    for(const o of items){
      o.targets=targets.filter(t=>String(t.order_id)===String(o.id)).map(t=>({...t,mine:String(t.recipient)===String(u.id)}));
      o.workshopName=scopeRules.name(o.workshop_code);
      o.own=String(o.creator)===String(u.id);
      o.canFinish=allowed(u,true)&&!o.closed_at&&(u.role==='admin'||eligible(u)&&o.targets.some(t=>t.mine&&t.accepted_at));
    }
  }
  const [[{pending}]]=await db.query('SELECT COUNT(*) pending FROM repair_orders o WHERE '+where+' AND '+mine,[...scopeArgs,u.id]);
  return {items,total,pending};
}
// Caller holds the order lock. Archive and close must either both commit or both roll back.
async function archiveOrder(c,key,order,actor,resolution,cause,targets) {
  const now=new Date();
  const request='repair-order:'+key;
  const digest=crypto.createHash('sha256').update(JSON.stringify([request,resolution,cause])).digest('hex');
  const site=typeof order.site_json==='string'?JSON.parse(order.site_json):order.site_json;
  const equipment=site?(site.equipmentName||''):order.equipment;
  const [saved]=await c.query(`INSERT INTO qu_maintenance_records
    (source_order_id,workshop_code,actor_id,actor_name,request_id,payload_hash,repair_date,repair_type,result,
     floor,vehicle_no,station,location_text,equipment_name,fault,cause,action_text,created_at)
    VALUES (?,?,?,?,?,?,?,?,'restored',?,?,?,?,?,?,?,?,UTC_TIMESTAMP())`,
    [key,order.workshop_code,actor.id,actor.name.slice(0,80),request,digest,require('./maintenance-records').today(now),
      order.kind,site?.floor||0,site?.vehicleNo||null,site?.station||'',site?site.area:order.location,equipment,order.description,cause,resolution]);
  const people=new Map(targets.filter(t=>t.accepted_at).map(t=>[String(t.recipient),t.person]));
  people.set(actor.id,actor.name);
  for(const [id,name] of people)await c.query('INSERT INTO qu_maintenance_people(record_id,user_id,name) VALUES(?,?,?)',
    [saved.insertId,id,name.slice(0,80)]);
  await c.query(`INSERT INTO qu_maintenance_photos(record_id,image,mime,byte_size)
    SELECT ?,image,'image/jpeg',OCTET_LENGTH(image) FROM repair_images WHERE order_id=? ORDER BY slot`,[saved.insertId,key]);
}
async function action(db,u,key,op,note,cause=''){
  return transaction(db,async c=>{
    const [actor]=await people(c,[u.id],true);
    check(actor,403,'无操作权限');
    const [[order]]=await c.query('SELECT creator,closed_at,closed_by,resolution,workshop_code,kind,location,equipment,description,site_json FROM repair_orders WHERE id=? FOR UPDATE',[key]);
    const [[target]]=await c.query('SELECT accepted_at FROM repair_targets WHERE order_id=? AND recipient=?',[key,u.id]);
    check(order&&(target&&eligible(actor)&&scopeRules.assigned(actor)===order.workshop_code||actor.role==='admin'&&op==='finish'),404,'工单不存在或无权限');
    if(op==='finish'&&order.closed_at&&String(order.closed_by)===actor.id&&typeof note==='string'&&order.resolution===note.trim()){
      const [[saved]]=await c.query('SELECT cause FROM qu_maintenance_records WHERE source_order_id=? AND deleted_at IS NULL',[key]);
      if(saved&&saved.cause===require('./maintenance-records').text(cause,'故障原因',2000))return;
    }
    check(!order.closed_at,409,'该工单已经完成');
    if(op==='accept'){
      if(target.accepted_at)return;
      await c.query('UPDATE repair_targets SET accepted_at=COALESCE(accepted_at,UTC_TIMESTAMP()) WHERE order_id=? AND recipient=?',[key,u.id]);
      await c.query("UPDATE repair_messages SET read_at=UTC_TIMESTAMP() WHERE order_id=? AND recipient=? AND event_kind='assigned' AND read_at IS NULL",[key,u.id]);
      if(String(order.creator)!==actor.id)await message(c,key,order.creator,'accepted',actor);
      await c.query("UPDATE repair_delivery SET state='cancelled' WHERE order_id=? AND recipient=? AND wave IN ('first','backup','mini') AND state='waiting'",[key,u.id]);
    }else{
      check(op==='finish'&&(target?.accepted_at||actor.role==='admin'),403,'请先接单');
      const resolution=field(note,2000,'处理结果');
      const reason=require('./maintenance-records').text(cause,'故障原因',2000);
      const [targets]=await c.query('SELECT recipient,person,accepted_at FROM repair_targets WHERE order_id=?',[key]);
      await archiveOrder(c,key,order,actor,resolution,reason,targets);
      await c.query('UPDATE repair_orders SET closed_at=UTC_TIMESTAMP(),closed_by=?,closer_name=?,resolution=? WHERE id=?',[u.id,actor.name,resolution,key]);
      await c.query("UPDATE repair_messages SET read_at=UTC_TIMESTAMP() WHERE order_id=? AND event_kind='assigned' AND read_at IS NULL",[key]);
      const recipients=new Set([String(order.creator),...targets.map(t=>String(t.recipient))]);
      recipients.delete(actor.id);
      for(const uid of recipients)await message(c,key,uid,'finished',actor);
      await c.query("UPDATE repair_delivery SET state='cancelled' WHERE order_id=? AND state='waiting'",[key]);
      await c.query("INSERT INTO repair_delivery(order_id,recipient,wave,due) SELECT id,creator,'closed',UTC_TIMESTAMP() FROM repair_orders WHERE id=?",[key]);
      // The creator already receives the primary channel through 'closed'.
      await mailForEvent(c,key,order.creator,'mail_done',true);
      for(const uid of recipients)if(uid!==String(order.creator))await mailForEvent(c,key,uid,'mail_done');
    }
  });
}
module.exports={ensureSiteColumn,allowed,eligible,technician,check,id,input,transaction,people,create,scope,list,action,ensureSchema,schema,summary,messages,markRead};
