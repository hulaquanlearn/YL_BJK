'use strict';
const {randomUUID}=require('node:crypto');
const {ApiError}=require('./utils');
const repair=require('./repair-orders');

// Each source owns its history. Never copy repair descriptions or recipient lists.
async function ensureSchema(db){
  await db.query(`CREATE TABLE IF NOT EXISTS platform_messages (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, recipient BIGINT UNSIGNED NOT NULL,
    event_kind VARCHAR(32) NOT NULL, created_at DATETIME NOT NULL, read_at DATETIME NULL,
    KEY platform_history(recipient,id), KEY platform_unread(recipient,read_at,id))
    ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
}
async function permissionsChanged(db,scope,key){
  const [rows]=await db.query('SELECT id FROM app_users WHERE enabled=1 AND '+(scope==='role'?'role':'id')+'=?',[key]);
  const ids=rows.map(row=>row.id);
  if(ids.length)await db.query(`INSERT INTO platform_messages(recipient,event_kind,created_at)
    SELECT id,?,UTC_TIMESTAMP() FROM app_users WHERE id IN (?)`,[scope==='role'?'role_updated':'access_updated',ids]);
  return ids;
}

// The long poll can wake only the requesting account. Reauthenticate on the next request.
const watchers=new Map(),versions=new Map(),boot=randomUUID();
function publish(users){
  for(const uid of new Set(users.map(String))){
    versions.set(uid,(versions.get(uid)||0)+1);
    for(const wake of watchers.get(uid)||[])wake();
  }
}
async function events(req,load){
  const uid=String(req.user.id),cursor=boot+'-'+(versions.get(uid)||0);
  if(req.query.cursor!==cursor)return {cursor,...await load(uid)};
  const waiting=watchers.get(uid)||new Set();
  if(waiting.size>=12)throw new ApiError(429,'打开的工作台过多');
  await new Promise(resolve=>{
    const wake=()=>{
      clearTimeout(timer);waiting.delete(wake);
      if(!waiting.size)watchers.delete(uid);
      req.res.removeListener('close',wake);resolve();
    };
    const timer=setTimeout(wake,20000);
    waiting.add(wake);watchers.set(uid,waiting);req.res.once('close',wake);
    if(req.res.destroyed)wake();
  });
  return {refresh:true};
}
function access(user){
  return repair.allowed(user)&&user.featureVisibility?.['repair-orders']!=='hide';
}
async function summary(db,user){
  const [[system]]=await db.query('SELECT COUNT(*) AS unread,MAX(id) AS newest FROM platform_messages WHERE recipient=? AND read_at IS NULL',[user.id]);
  const orders=access(user)?await repair.summary(db,user):{unread:0};
  return {unread:Number(system.unread)+orders.unread,systemId:String(system.newest||''),notice:orders.notice||null,
    canReadRepair:access(user),canMarkRepair:access(user)&&repair.allowed(user,true)};
}
async function list(db,user,q={}){
  const state=await summary(db,user);
  const where=['recipient=?'],args=[user.id];
  if(q.unread==='1')where.push('read_at IS NULL');
  if(q.system!==undefined){where.push('id<?');args.push(repair.id(q.system));}
  const [system]=await db.query(`SELECT id,event_kind,created_at,read_at FROM platform_messages
    WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT 21`,args);
  const orders=access(user)?await repair.messages(db,user,{unread:q.unread,before:q.repair},false):{items:[]};
  // Independent keyset cursors keep equal timestamps and concurrent inserts stable.
  const rows=[...orders.items.map(m=>({...m,source:'repair'})),...system.map(m=>({...m,source:'system'}))]
    .sort((a,b)=>a.created_at<b.created_at?1:a.created_at>b.created_at?-1:0);
  const items=rows.slice(0,20),next={};
  for(const source of ['system','repair']){
    const last=items.findLast(m=>m.source===source);
    if(last)next[source]=String(last.id);
    else if(q[source]!==undefined&&(source==='system'||access(user)))next[source]=repair.id(q[source]);
  }
  return {items,next,more:rows.length>20||!!orders.more,...state};
}
async function mark(db,user,body){
  const single=body.id!==undefined;
  if(single&&typeof body.source!=='string')throw new ApiError(400,'请选择消息');
  const selection=single?{[body.source]:body.id}:body.through;
  if(single&&body.through!==undefined||!selection||typeof selection!=='object'||!Object.keys(selection).length||
     Object.keys(selection).some(s=>!['system','repair'].includes(s)))throw new ApiError(400,'请选择消息');
  if(Object.hasOwn(selection,'repair')&&(!access(user)||!repair.allowed(user,true)))throw new ApiError(403,'没有操作权限');
  const count=await repair.transaction(db,async c=>{
    let changed=0;
    for(const [source,key] of Object.entries(selection)){
      const id=repair.id(key);
      if(source==='repair'){
        if(single&&body.order!==undefined){
          const [scope,params]=repair.scope(user);
          const [[match]]=await c.query('SELECT m.id FROM repair_messages m JOIN repair_orders o ON o.id=m.order_id WHERE m.recipient=? AND m.id=? AND m.order_id=? AND '+scope,[user.id,id,repair.id(body.order),...params]);
          if(!match)throw new ApiError(404,'工单消息不存在');
        }
        changed+=await repair.markRead(c,user,single?{id}:{through:id});
      }
      else{
        const [row]=await c.query('UPDATE platform_messages SET read_at=UTC_TIMESTAMP() WHERE recipient=? AND read_at IS NULL AND id'+(single?'=?':'<=?'),[user.id,id]);
        changed+=row.affectedRows;
      }
    }
    return changed;
  });
  if(count)publish([user.id]);
  return {changed:count};
}
module.exports={ensureSchema,permissionsChanged,publish,events,summary,list,mark};
