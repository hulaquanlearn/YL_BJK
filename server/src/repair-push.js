'use strict';
const crypto=require('node:crypto');
const fs=require('node:fs');
const orders=require('./repair-orders');
const plus=new Set(['wechat']);
const native=new Set(['hms','harmony']);
function config(env=process.env) {
  // Runtime-only file is outside web root and excluded from releases.
  try {
    const file=env.REPAIR_CHANNEL_FILE||require('node:path').resolve(__dirname,'../.private/repair-channels.json');
    if(process.platform!=='win32'&&(fs.statSync(file).mode&0o077))throw Error();
    const c=JSON.parse(fs.readFileSync(file,'utf8'));
    if(c.harmony?.accountFile){
      try{
        const f=c.harmony.accountFile;
        if(process.platform!=='win32'&&(fs.statSync(f).mode&0o077))throw Error();
        const sa=JSON.parse(fs.readFileSync(f,'utf8'));
        Object.assign(c.harmony,{key_id:sa.key_id,sub_account:sa.sub_account,private_key:sa.private_key});
      }catch{delete c.harmony;}
    }
    return c;
  }catch{ return {}; }
}
function key(c){return Buffer.from(c.deviceKey||'','hex');}
function seal(c,platform,value) {
  const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv('aes-256-gcm',key(c),iv);
  cipher.setAAD(Buffer.from(platform));
  return Buffer.concat([iv,cipher.update(value,'utf8'),cipher.final(),cipher.getAuthTag()]).toString('base64');
}
function unseal(c,platform,value) {
  const buf=Buffer.from(value,'base64'),dec=crypto.createDecipheriv('aes-256-gcm',key(c),buf.subarray(0,12));
  dec.setAAD(Buffer.from(platform));dec.setAuthTag(buf.subarray(-16));
  return Buffer.concat([dec.update(buf.subarray(12,-16)),dec.final()]).toString();
}
function configured(c,p) {
  if(p==='mini'){
    const m=c.mini;
    return key(c).length===32 && !!(m&&/^wx[\da-z]{16}$/i.test(m.appId)&&m.secret&&/^[\w-]{10,128}$/.test(m.templateId)
      &&/^thing\d+$/.test(m.titleKey)&&(!m.idKey||/^character_string\d+$/.test(m.idKey))&&(!m.timeKey||/^time\d+$/.test(m.timeKey)));
  }
  return key(c).length===32 && (p==='hms'?!!(c.hms?.appId&&c.hms.secret):
    p==='harmony'&&!!(c.harmony?.projectId&&c.harmony.key_id&&c.harmony.sub_account&&c.harmony.private_key));
}
const digest=s=>crypto.createHash('sha256').update(s).digest('hex');
const templateHash=c=>digest(c.mini.appId+':'+c.mini.templateId);
async function miniStatus(db,c,uid){
  const [[row]]=await db.query('SELECT template_hash,ready FROM repair_mini WHERE user_id=?',[uid]);
  const ok=configured(c,'mini');
  return {templateId:ok?c.mini.templateId:'',bound:!!row,ready:!!(ok&&row?.ready&&row.template_hash===templateHash(c))};
}
const wxBase='https://api.weixin.qq.com/';
async function subscribe(db,c,uid,b,post=fetch){
  if(b.remove===true){
    await db.query('DELETE FROM repair_mini WHERE user_id=?',[uid]);return {ok:true};
  }
  orders.check(configured(c,'mini'),409,'小程序订阅尚未配置');
  const m=c.mini;
  orders.check(b.accepted===true&&b.templateId===m.templateId&&typeof b.code==='string'&&/^[\w-]{6,160}$/.test(b.code),400,'请重新授权当前模板');
  let openid;
  try{
    const query=new URLSearchParams({appid:m.appId,secret:m.secret,js_code:b.code,grant_type:'authorization_code'});
    const r=await post(wxBase+'sns/jscode2session?'+query,{redirect:'error',signal:AbortSignal.timeout(9000)});
    if(r.ok)openid=(await r.json()).openid;
  }catch{}
  orders.check(typeof openid==='string'&&/^[\w-]{10,100}$/.test(openid),502,'微信身份校验失败，请重试');
  const fingerprint=digest(m.appId+':'+openid);
  try{
    await orders.transaction(db,async tx=>{
      const [rows]=await tx.query('SELECT user_id,fingerprint FROM repair_mini WHERE user_id=? OR fingerprint=? FOR UPDATE',[uid,fingerprint]);
      orders.check(rows.every(r=>String(r.user_id)===String(uid)&&r.fingerprint===fingerprint),409,'已有其他绑定，请先在原账号解除');
      await tx.query('DELETE FROM repair_mini WHERE user_id=?',[uid]);
      await tx.query('INSERT INTO repair_mini VALUES(?,?,?,?,?,1,UTC_TIMESTAMP())',[uid,fingerprint,seal(c,'mini:'+uid,openid),templateHash(c),crypto.randomUUID()]);
    });
  }catch(e){if(e.status===409)throw e;orders.check(false,503,'绑定失败，请重试');}
  return {ok:true};
}
async function claimMini(db,c,j){
  if(!configured(c,'mini'))return null;
  const [[m]]=await db.query('SELECT sealed FROM repair_mini WHERE user_id=? AND grant_id=? AND template_hash=? AND ready=1',[j.recipient,j.grant_id,templateHash(c)]);
  if(!m)return null;
  const [r]=await db.query('UPDATE repair_mini SET ready=0,updated_at=UTC_TIMESTAMP() WHERE user_id=? AND grant_id=? AND ready=1',[j.recipient,j.grant_id]);
  return r.affectedRows?m:null;
}
const mailbox=require('./repair-email')({seal,unseal});
function personal(c,uid){
  const r=c.people?.[uid]||{};
  return [...plus].filter(ch=>c.plusToken&&/^[0-9a-z]{32}$/i.test(r.friend||'')&&r.channels?.includes(ch))
    .concat(c.smtp?.host&&c.smtp.user&&c.smtp.password&&/^[\w.+-]+@qq\.com$/i.test(r.email||'')?['mail']:[]);
}
async function options(db,c,uid){
  const [devices]=await db.query(`SELECT d.sealed,d.platform FROM repair_devices d JOIN app_sessions s
    ON s.id=d.session_id AND s.user_id=d.owner WHERE d.owner=? AND (s.expires_at IS NULL OR s.expires_at>NOW())`,[uid]);
  const [[pref]]=await db.query('SELECT first_choice,fallback FROM repair_preferences WHERE user_id=?',[uid]);
  const email=await mailbox.address(db,c,uid);
  const channels=personal(c,uid).filter(ch=>ch!=='mail');
  if(email&&mailbox.enabled(c))channels.push('mail');
  const available=[...new Set([...devices.filter(d=>configured(c,d.platform)).map(d=>d.platform),...channels])];
  return {devices,available,first:pref?.first_choice||'',backup:pref?.fallback||''};
}
async function bind(db,c,user,sessionId,b){
  orders.check(native.has(b.platform)&&configured(c,b.platform),409,'该平台推送尚未配置');
  orders.check(typeof b.token==='string'&&/^[!-~]{16,4096}$/.test(b.token),400,'设备标识无效');
  const fingerprint=crypto.createHash('sha256').update(b.platform+':'+b.token).digest('hex');
  try{
    await orders.transaction(db,async tx=>{
      await tx.query('DELETE FROM repair_devices WHERE fingerprint=? OR (session_id=? AND platform=?)',[fingerprint,sessionId,b.platform]);
      await tx.query('INSERT INTO repair_devices VALUES(?,?,?,?,?,UTC_TIMESTAMP())',[fingerprint,user.id,sessionId,b.platform,seal(c,b.platform,b.token)]);
      await tx.query("INSERT IGNORE INTO repair_preferences VALUES(?,?,'')",[user.id,b.platform]);
    });
  }catch{throw new (require('./utils').ApiError)(503,'设备绑定失败，请重试');}
}
function jwt(sa,now=Math.floor(Date.now()/1000)){
  const encode=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
  const msg=encode({alg:'PS256',typ:'JWT',kid:sa.key_id})+'.'+encode({iss:sa.sub_account,
    aud:'https://oauth-login.cloud.huawei.com/oauth2/v3/token',iat:now,exp:now+3600});
  return msg+'.'+crypto.sign('sha256',Buffer.from(msg),{key:sa.private_key,padding:crypto.constants.RSA_PKCS1_PSS_PADDING,saltLength:32}).toString('base64url');
}
function message(job){
  const title=job.wave?.startsWith('ack')?'维修工单已接单':
    ['closed','mail_done'].includes(job.wave)?'维修工单已完成':['overdue','mail_late'].includes(job.wave)?'维修工单仍有人未接单':
    job.wave==='test'?'新维修工单 · 测试':job.priority==='urgent'?'紧急维修工单':'新维修工单';
  return {title:title+(job.order_id?' #'+job.order_id:''),body:job.wave==='test'?'仅用于锁屏测试':'请登录数字工作台查看'};
}
async function send(c,job,channel,device,post=fetch){
  const {title,body}=message(job);
  const request=async(url,data,headers={})=>{
    const res=await post(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(9000),
      headers:{'Content-Type':'application/json',...headers},body:data instanceof URLSearchParams?data:JSON.stringify(data)});
    if(!res.ok)return {};
    return res.json();
  };
  if(channel==='mini'){
    if(job.wave!=='mini'||!device||!configured(c,'mini'))return false;
    const m=c.mini;
    const auth=await request(wxBase+'cgi-bin/stable_token',{grant_type:'client_credential',appid:m.appId,secret:m.secret,force_refresh:false});
    if(!auth.access_token)return false;
    const data={[m.titleKey]:{value:job.priority==='urgent'?'紧急维修工单':'新维修工单'}};
    if(m.idKey)data[m.idKey]={value:String(job.order_id)};
    if(m.timeKey)data[m.timeKey]={value:new Date(Date.parse(job.created_at.replace(' ','T')+'Z')+28800000).toISOString().slice(0,16).replace('T',' ')};
    const r=await request(wxBase+'cgi-bin/message/subscribe/send?access_token='+encodeURIComponent(auth.access_token),
      {touser:unseal(c,'mini:'+job.recipient,device.sealed),template_id:m.templateId,
       page:'pages/repair/repair?id='+job.order_id,miniprogram_state:'formal',data});
    return r.errcode===0;
  }
  if(plus.has(channel)){
    if(!personal(c,job.recipient).includes(channel))return false;
    const r=await request('https://www.pushplus.plus/send',{token:c.plusToken,to:c.people[job.recipient].friend,
      channel,title,content:title+'，'+body,template:'txt'});
    return r.code===200&&!!r.data;
  }
  if(channel==='mail'){
    if(!personal(c,job.recipient).includes(channel))return false;
    return mailbox.send(c,c.people[job.recipient].email,title,body);
  }
  if(!native.has(channel)||!configured(c,channel)||!device)return false;
  const token=unseal(c,channel,device.sealed);
  const url='https://push-api.cloud.huawei.com/';
  if(channel==='harmony'){
    const sa=c.harmony;
    const r=await request(url+'v3/'+encodeURIComponent(sa.projectId)+'/messages:send',
      {payload:{notification:{title,body,...(sa.category?{category:sa.category}:{}),clickAction:{actionType:0}}},target:{token:[token]},pushOptions:{ttl:600}},
      {Authorization:'Bearer '+jwt(sa),'push-type':'0'});
    return String(r.code)==='80000000';
  }
  const auth=await request('https://oauth-login.cloud.huawei.com/oauth2/v3/token',
    new URLSearchParams({grant_type:'client_credentials',client_id:c.hms.appId,client_secret:c.hms.secret}),
    {'Content-Type':'application/x-www-form-urlencoded'});
  if(!auth.access_token)return false;
  const r=await request(url+'v1/'+encodeURIComponent(c.hms.appId)+'/messages:send',
    {validate_only:false,message:{token:[token],android:{ttl:'600s',notification:{title,body,...(c.hms.category?{category:c.hms.category}:{}),channel_id:'repair_orders_v1',click_action:{type:3}}}}},
    {Authorization:'Bearer '+auth.access_token});
  return String(r.code)==='80000000';
}
async function current(db,j){
  if(j.wave==='test')return true;
  const [[o]]=await db.query(`SELECT o.workshop_code,o.priority,o.created_at,o.closed_at,o.creator,
      EXISTS(SELECT 1 FROM repair_targets WHERE order_id=o.id AND recipient=?) targeted,
      EXISTS(SELECT 1 FROM repair_targets WHERE order_id=o.id AND recipient=? AND accepted_at IS NULL) mine,
      EXISTS(SELECT 1 FROM repair_targets WHERE order_id=o.id AND accepted_at IS NULL) pending
      FROM repair_orders o WHERE id=?`,[j.recipient,j.recipient,j.order_id]);
  if(!o)return false;
  j.creator=String(o.creator)===String(j.recipient);
  j.workshopCode=o.workshop_code;j.priority=o.priority;j.created_at=o.created_at;
  if(j.wave.startsWith('ack'))return !o.closed_at&&String(o.creator)===String(j.recipient);
  if(j.wave==='mail_done')return !!o.closed_at&&(o.targeted||String(o.creator)===String(j.recipient));
  if(j.wave==='closed')return !!o.closed_at&&String(o.creator)===String(j.recipient);
  return !o.closed_at&&(['overdue','mail_late'].includes(j.wave)?o.pending&&String(o.creator)===String(j.recipient):o.mine);
}
async function tick(db,c=config(),deliver=send){
  const [[job]]=await db.query(`SELECT * FROM repair_delivery WHERE state='waiting' AND due<=UTC_TIMESTAMP() ORDER BY due,id LIMIT 1`);
  if(!job)return false;
  const [claim]=await db.query("UPDATE repair_delivery SET state='sending',updated_at=UTC_TIMESTAMP() WHERE id=? AND state='waiting'",[job.id]);
  if(!claim.affectedRows)return false;
  let channel=null,state='cancelled';
  try{
    const [user]=await orders.people(db,[job.recipient]);
    if(user && await current(db,job) && (job.wave==='test'||(
      (user.role==='admin'||require('./repair-scope').assigned(user)===job.workshopCode) &&
      (['closed','overdue','mail_late','mail_done'].includes(job.wave)||job.wave.startsWith('ack')||orders.eligible(user)) ))){
      const p=await options(db,c,job.recipient);
      const mailOnly=job.wave.startsWith('ack')||job.wave==='mail_done'||job.wave==='mail_late';
      if(mailOnly){
        const additional=job.wave==='mail_late'||(job.wave==='mail_done'&&job.creator);
        if(p.backup==='mail'||(!additional&&p.first==='mail'))channel='mail';
      }else if(job.wave==='mini')channel='mini';
      else if(job.wave==='test')channel=job.channel;
      else channel=(job.wave==='backup'?p.backup:p.first)||null;
      state='unbound';
      if(channel==='mini'&&job.wave==='mini'){
        const target=await claimMini(db,c,job);
        if(target)state=await deliver(c,job,channel,target)?'submitted':'failed';
      }else if(channel&&p.available.includes(channel)){
        if(plus.has(channel)){
          // Reserve one API request per 13 seconds even across PM2 processes.
          const [slot]=await db.query("UPDATE repair_plus_slot SET next_at=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 13 SECOND) WHERE id=1 AND next_at<=UTC_TIMESTAMP()");
          if(!slot.affectedRows){
            await db.query("UPDATE repair_delivery SET state='waiting',due=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 13 SECOND) WHERE id=?",[job.id]);
            return true;
          }
        }
        const destinations=native.has(channel)?p.devices.filter(d=>d.platform===channel):[null];
        // Resolve the recipient again just before submission. Never persist addresses in the job queue.
        const configForJob=channel==='mail'?{...c,people:{[job.recipient]:{email:await mailbox.address(db,c,job.recipient)}}}:c;
        const results=await Promise.allSettled(destinations.map(d=>deliver(configForJob,job,channel,d)));
        state=results.some(r=>r.value===true)?'submitted':results.some(r=>r.status==='rejected')?'unknown':'failed';
      }
    }
  }catch{state='unknown';}
  await db.query('UPDATE repair_delivery SET state=?,channel=?,updated_at=UTC_TIMESTAMP() WHERE id=?',[state,channel,job.id]);
  if(job.wave==='first'&&['failed','unbound'].includes(state))
    await db.query("UPDATE repair_delivery SET due=UTC_TIMESTAMP() WHERE order_id=? AND recipient=? AND wave='backup' AND state='waiting'",[job.order_id,job.recipient]);
  return true;
}
function start(pool){
  let busy=false;
  let cycle=0;
  const timer=setInterval(async()=>{
    if(busy)return;
    busy=true;
    try{
      if(cycle++%60===0){
        await pool.query('DELETE FROM repair_mail_codes WHERE expires_at<=UTC_TIMESTAMP()');
        await pool.query('DELETE FROM repair_mail_limits WHERE reset_at<=UTC_TIMESTAMP() AND next_at<=UTC_TIMESTAMP()');
        await pool.query('DELETE d FROM repair_devices d LEFT JOIN app_sessions s ON s.id=d.session_id AND s.user_id=d.owner WHERE s.id IS NULL OR s.expires_at<=NOW()');
      }
      await pool.query("UPDATE repair_delivery SET state='unknown' WHERE state='sending' AND updated_at<DATE_SUB(UTC_TIMESTAMP(),INTERVAL 3 MINUTE)");
      await pool.query("UPDATE repair_delivery SET state='expired' WHERE state='waiting' AND due<DATE_SUB(UTC_TIMESTAMP(),INTERVAL 30 MINUTE)");
      for(let i=0;i<10&&await tick(pool);i++){}
    }catch{console.error('Repair notification worker unavailable');}
    finally{busy=false;}
  },5000);
  timer.unref();return ()=>clearInterval(timer);
}
module.exports={mailbox,subscribe,miniStatus,config,configured,personal,options,bind,jwt,seal,unseal,send,message,tick,start};
