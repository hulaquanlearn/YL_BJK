'use strict';
// The Android duty service gets a session-bound, read-only capability. It cannot
// call the business API or read message contents, names or workshop details.
const crypto=require('node:crypto');
const orders=require('./repair-orders');
const {events}=require('./messages');
const {effectiveVisibility,effectiveRules}=require('./feature-permissions');
const {asyncHandler,ApiError}=require('./utils');

function signature(id,hash){
  return crypto.createHmac('sha256',hash).update('repair-alerts:v1:'+id).digest('base64url');
}
function permitted(user){
  return orders.allowed(user)&&user.featureVisibility?.['repair-orders']!=='hide';
}
function grant(req){
  if(!permitted(req.user))throw new ApiError(403,'无工单通知权限');
  const token=String(req.get('authorization')||'').match(/^Bearer\s+([A-Za-z0-9_-]{40,100})$/);
  if(!token||!req.sessionId)throw new ApiError(401,'请重新登录');
  const hash=crypto.createHash('sha256').update(token[1]).digest('hex');
  return {owner:String(req.user.id),access:req.sessionId+'.'+signature(req.sessionId,hash)};
}
async function identity(db,auth){
  const parts=String(auth||'').match(/^Repair ([1-9]\d{0,19})\.([A-Za-z0-9_-]{43})$/);
  if(!parts)throw new ApiError(401,'工单通知未授权');
  const [[row]]=await db.query(`SELECT s.token_hash,u.id,u.role,u.staff_workshop_code,u.staff_position,
    rf.rules AS role_feature_rules,af.rules AS account_feature_rules,
    rf.entry_visibility AS role_entry_visibility,af.entry_visibility AS account_entry_visibility
    FROM app_sessions s JOIN app_users u ON u.id=s.user_id
    LEFT JOIN app_feature_permissions rf ON rf.subject=CAST(CONCAT('role:',u.role) AS CHAR CHARACTER SET ascii) COLLATE ascii_bin
    LEFT JOIN app_feature_permissions af ON af.subject=CAST(CONCAT('account:',u.id) AS CHAR CHARACTER SET ascii) COLLATE ascii_bin
    WHERE s.id=? AND u.enabled=1 AND (s.expires_at IS NULL OR s.expires_at>NOW())`,[parts[1]]);
  if(!row||!crypto.timingSafeEqual(Buffer.from(parts[2]),Buffer.from(signature(parts[1],row.token_hash))))
    throw new ApiError(401,'工单通知授权已失效');
  const user={id:String(row.id),role:row.role,staffPosition:row.staff_position,staffWorkshopCode:row.staff_workshop_code,
    featurePermissions:effectiveRules(row),featureVisibility:effectiveVisibility(row)};
  if(!permitted(user))throw new ApiError(403,'无工单通知权限');
  return user;
}
async function snapshot(db,user){
  const [scope,args]=orders.scope(user);
  const [items]=await db.query(`SELECT m.id,m.event_kind,o.priority FROM repair_messages m
    JOIN repair_orders o ON o.id=m.order_id WHERE m.recipient=? AND m.read_at IS NULL AND ${scope}
    AND (m.event_kind='assigned' OR m.created_at>=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1440 MINUTE))
    ORDER BY m.id DESC LIMIT 50`,[user.id,...args]);
  const [late]=await db.query(`SELECT o.id,o.priority FROM repair_orders o
    WHERE o.creator=? AND o.closed_at IS NULL AND ${scope}
    AND o.created_at<=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 30 MINUTE)
    AND EXISTS(SELECT 1 FROM repair_targets t WHERE t.order_id=o.id AND t.accepted_at IS NULL)
    ORDER BY o.id DESC LIMIT 50`,[user.id,...args]);
  return {alerts:[...items,...late.map(row=>({...row,event_kind:'overdue'}))].map(r=>({
    id:String(r.id),kind:r.event_kind,urgent:r.priority==='urgent'
  }))};
}
function mount(app,db,limits){
  // Dedicated route only. Never attach this capability to the general auth middleware.
  app.get('/api/repair-alerts',asyncHandler(async(req,res,next)=>{
    res.set('Cache-Control','private, no-store');
    req.user=await identity(db,req.get('authorization'));
    next();
  }),limits.account,limits.hourly,asyncHandler(async(req,res)=>{
    const data=await events(req,()=>snapshot(db,req.user));
    res.json({success:true,data});
  }));
}
module.exports={mount,grant,identity,snapshot};
