'use strict';
const express=require('express');
const sharp=require('sharp');
const multer=require('multer');
const {asyncHandler}=require('../utils');
const M=require('../repair-orders');
const S=require('../repair-scope');
const P=require('../repair-push');
const upload=multer({storage:multer.memoryStorage(),limits:{files:4,fileSize:5*1024*1024,fields:1,fieldSize:32000}}).array('photos',4);
function createRouter(db,settings=P.config,sendVerification=P.mailbox.send){
  const r=express.Router();
  const {publish,events}=require('../messages');
  // Waiting clients receive only an invalidation. Data always needs a fresh authenticated request.
  r.use((req,res,next)=>{if(req.method==='HEAD'&&req.path==='/events')return res.sendStatus(405);next();});
  r.use((req,res,next)=>{
    res.set('Cache-Control','private, no-store');
    M.check(req.user,401,'请登录');
    M.check(M.allowed(req.user,!['GET','HEAD'].includes(req.method)),403,'当前账号没有相应的维修工单权限');
    next();
  });
  const data=fn=>asyncHandler(async(req,res)=>res.json({success:true,data:await fn(req)}));
  r.get('/events',data(req=>events(req,async uid=>{
    const [where,args]=M.scope(req.user);
    const [[row]]=await db.query(`SELECT COUNT(*) AS pending, MAX(t.order_id) AS latest
      FROM repair_targets t JOIN repair_orders o ON o.id=t.order_id
      WHERE t.recipient=? AND t.accepted_at IS NULL AND o.closed_at IS NULL AND ${where}`,[uid,...args]);
    return {pending:Number(row.pending),latest:String(row.latest||''),...await M.summary(db,req.user)};
  })));
  r.get('/alert-access',data(req=>require('../repair-alerts').grant(req)));
  r.get('/messages',data(req=>M.messages(db,req.user,req.query)));
  r.post('/messages/read',data(async req=>{
    const changed=await M.markRead(db,req.user,req.body||{});
    if(changed)publish([req.user.id]);
    return {changed};
  }));
  r.get('/mail',data(req=>P.mailbox.status(db,settings(),req.user.id)));
  r.post('/mail/code',data(req=>P.mailbox.issue(db,settings(),req.user.id,req.body||{},sendVerification)));
  r.post('/mail/bind',data(req=>P.mailbox.bind(db,settings(),req.user.id,req.body||{})));
  r.post('/mail/unbind',data(req=>P.mailbox.remove(db,settings(),req.user.id)));
  r.get('/mini',data(req=>P.miniStatus(db,settings(),req.user.id)));
  r.post('/mini/subscribe',data(req=>P.subscribe(db,settings(),req.user.id,req.body||{})));
  r.get('/context',data(async req=>{
    const c=settings(),u=req.user;
    const {available,first,backup}=await P.options(db,c,u.id);
    const [tests]=await db.query("SELECT channel,state,updated_at FROM repair_delivery WHERE recipient=? AND wave='test' ORDER BY id DESC LIMIT 1",[u.id]);
    return {workshops:S.options(u),recentSites:M.allowed(u,true)?await S.recentSites(db,u):[],
      ...require('../maintenance-records').locationOptions(S.workshop(u)),mini:await P.miniStatus(db,c,u.id),canWrite:M.allowed(u,true),available,first,backup,test:tests[0],native:['hms','harmony'].filter(p=>P.configured(c,p)),
      people:M.allowed(u,true)?(await M.people(db)).filter(x=>M.eligible(x)&&(u.role==='admin'||S.assigned(x)===S.assigned(u))).map(x=>({id:x.id,name:x.name,workshopCode:S.assigned(x),position:x.staffPosition||'manager'})):[]};
  }));
  r.get('/',data(req=>M.list(db,req.user,req.query)));
  r.get('/:key/photos/:slot',asyncHandler(async(req,res)=>{
    const [where,args]=M.scope(req.user);
    M.check(/^[0-3]$/.test(req.params.slot),404,'照片不存在');
    const [[row]]=await db.query('SELECT p.image FROM repair_images p JOIN repair_orders o ON o.id=p.order_id WHERE '+where+' AND o.id=? AND p.slot=?',[...args,M.id(req.params.key),req.params.slot]);
    M.check(row,404,'照片不存在');
    res.set('X-Content-Type-Options','nosniff').type('image/jpeg').send(row.image);
  }));
  r.post('/',(req,res,next)=>upload(req,res,e=>{if(e) return res.status(400).json({success:false,msg:'最多4张照片，每张不超过5MB'});next();}),data(async req=>{
    let b;
    try{b=JSON.parse(req.body.payload);}catch{M.check(false,400,'提交格式有误');}
    const order=M.input(b), files=req.files||[],images=[];
    M.check(files.length===b.photoCount&&files.reduce((s,x)=>s+x.size,0)<=12*1024*1024,400,'照片不完整或超过12MB');
    for(const file of files){
      try{
        const img=sharp(file.buffer,{limitInputPixels:30000000});
        if(!['png','jpeg','webp'].includes((await img.metadata()).format))throw Error();
        images.push(await img.rotate().resize({width:1600,height:1600,fit:'inside',withoutEnlargement:true}).jpeg({quality:83}).toBuffer());
      }catch{M.check(false,400,'图片损坏或格式不支持');}
    }
    const id=await M.create(db,req.user,order,images);
    publish([req.user.id,...order.recipients]);
    return {id};
  }));
  for (const op of ['accept','finish']) r.post('/:key/'+op,data(async req=>{
    const id=M.id(req.params.key);
    await M.action(db,req.user,id,op,req.body?.note,req.body?.cause);
    const [participants]=await db.query('SELECT creator AS uid FROM repair_orders WHERE id=? UNION SELECT recipient AS uid FROM repair_targets WHERE order_id=?',[id,id]);
    publish([...participants.map(x=>x.uid),req.user.id]);
    return {ok:true};
  }));
  r.post('/device',data(async req=>{
    if(req.body?.remove)await db.query('DELETE FROM repair_devices WHERE owner=? AND session_id=?',[req.user.id,req.sessionId]);
    else await P.bind(db,settings(),req.user,req.sessionId,req.body||{});
    return {ok:true};
  }));
  r.post('/preferences',data(async req=>{
    const {first,backup}=req.body||{};
    const {available}=await P.options(db,settings(),req.user.id);
    M.check((first===''&&backup==='')||(available.includes(first)&&(backup===''||available.includes(backup)&&first!==backup)),400,'请选择已绑定且不同的渠道');
    await db.query('INSERT INTO repair_preferences VALUES(?,?,?) ON DUPLICATE KEY UPDATE first_choice=?,fallback=?',[req.user.id,first,backup,first,backup]);
    return {ok:true};
  }));
  r.post('/test',data(async req=>{
    const channel=req.body?.channel;
    const {available}=await P.options(db,settings(),req.user.id);
    M.check(available.includes(channel),400,'渠道尚未配置');
    await M.transaction(db,async c=>{
      await c.query('SELECT id FROM app_users WHERE id=? FOR UPDATE',[req.user.id]);
      const [[last]]=await c.query("SELECT id FROM repair_delivery WHERE recipient=? AND wave='test' AND due>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 MINUTE) LIMIT 1",[req.user.id]);
      M.check(!last,429,'刚刚申请过测试，请稍后重试');
      await c.query("INSERT INTO repair_delivery(recipient,wave,due,channel) VALUES(?,'test',DATE_ADD(UTC_TIMESTAMP(),INTERVAL 30 SECOND),?)",[req.user.id,channel]);
    });
    return {ok:true};
  }));
  return r;
}
module.exports={createRouter};
