'use strict';
const crypto=require('node:crypto');
const {check,transaction,people}=require('./repair-orders');

const valid=value=>typeof value==='string'&&/^[a-z0-9][a-z0-9._+-]{0,63}@qq\.com$/i.test(value);
function normalize(value){
  const email=typeof value==='string'?value.trim().toLowerCase():'';
  check(valid(email)&&!email.includes('..')&&!email.includes('.@'),400,'请输入完整的 QQ 邮箱地址');
  return email;
}
function enabled(c){return !!(c.smtp?.host&&c.smtp.user&&c.smtp.password);}
function requireSetup(c){
  check(enabled(c)&&/^[a-f0-9]{64}$/i.test(c.deviceKey||''),503,'邮箱服务暂不可用，请联系管理员');
}
function digest(c,...values){
  return crypto.createHmac('sha256',Buffer.from(c.deviceKey,'hex')).update(JSON.stringify(['repair-mail',...values])).digest('hex');
}
async function send(c,to,subject,text){
  if(!enabled(c)||!valid(to))return false;
  const s=c.smtp;
  const transport=require('nodemailer').createTransport({host:s.host,port:465,secure:true,
    auth:{user:s.user,pass:s.password},connectionTimeout:8000,socketTimeout:10000,greetingTimeout:8000});
  const result=await transport.sendMail({from:s.user,to,subject,text});
  return result.accepted.length===1;
}
async function lock(tx,uid){
  check((await people(tx,[uid],true)).some(p=>p.id===String(uid)),403,'当前账号无法管理工单邮箱');
}
async function reserve(tx,bucket){
  await tx.query('INSERT IGNORE INTO repair_mail_limits VALUES(?,0,UTC_TIMESTAMP(),DATE_ADD(UTC_TIMESTAMP(),INTERVAL 60 MINUTE))',[bucket]);
  const [[row]]=await tx.query('SELECT used_count,next_at<=UTC_TIMESTAMP() AS ready,reset_at<=UTC_TIMESTAMP() AS expired FROM repair_mail_limits WHERE bucket=? FOR UPDATE',[bucket]);
  check(row?.ready,429,'请在上次发送满 60 秒后重试');
  check(row.expired||row.used_count<5,429,'验证码发送次数过多，请稍后重试');
  if(row.expired)await tx.query('UPDATE repair_mail_limits SET used_count=0,reset_at=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 60 MINUTE) WHERE bucket=?',[bucket]);
  await tx.query('UPDATE repair_mail_limits SET used_count=used_count+1,next_at=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 60 SECOND) WHERE bucket=?',[bucket]);
}
async function clearPending(tx,uid){
  await tx.query('DELETE FROM repair_mail_codes WHERE user_id=?',[uid]);
  await tx.query("UPDATE repair_delivery SET state='cancelled' WHERE recipient=? AND channel='mail' AND wave='test' AND state='waiting'",[uid]);
}
module.exports=function createMailbox({seal,unseal}){
  async function address(db,c,uid){
    const [[row]]=await db.query('SELECT sealed FROM repair_mailboxes WHERE user_id=?',[uid]);
    // An explicit unbind overrides even a legacy administrator-supplied destination.
    if(!row)return valid(c.people?.[uid]?.email)?c.people[uid].email:'';
    if(!row.sealed)return '';
    try{return unseal(c,'mail:'+uid,row.sealed);}catch{return '';}
  }
  async function status(db,c,uid){
    const email=await address(db,c,uid);
    const [[pref]]=await db.query('SELECT first_choice,fallback FROM repair_preferences WHERE user_id=?',[uid]);
    const name=email.split('@')[0];
    return {enabled:enabled(c)&&/^[a-f0-9]{64}$/i.test(c.deviceKey||''),bound:!!email,
      masked:name?name.slice(0,2)+'***'+(name.length>5?name.slice(-2):'')+'@qq.com':'',
      hasPrimary:!!pref?.first_choice,primary:pref?.first_choice==='mail',backup:pref?.fallback==='mail'};
  }
  async function issue(db,c,uid,body,deliver=send){
    requireSetup(c);
    const email=normalize(body.email),key=digest(c,'address',email);
    const code=String(crypto.randomInt(1000000)).padStart(6,'0');
    const proof=digest(c,'code',String(uid),key,code);
    await transaction(db,async tx=>{
      await lock(tx,uid);
      await reserve(tx,digest(c,'account',String(uid)));
      await reserve(tx,key);
      await tx.query('DELETE FROM repair_mail_codes WHERE user_id=?',[uid]);
      await tx.query('INSERT INTO repair_mail_codes VALUES(?,?,?,0,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 5 MINUTE))',[uid,key,proof]);
    });
    let sent=false;
    try{
      sent=await deliver(c,email,'数字工作台 · 绑定工单邮箱','你的验证码为 '+code+'，5 分钟内有效。仅用于绑定维修工单提醒邮箱，请勿转发。如非本人操作，请忽略。');
    }catch{ /* Never expose provider text, addresses or credentials. */ }
    if(!sent){
      await db.query('DELETE FROM repair_mail_codes WHERE user_id=? AND proof=?',[uid,proof]);
      check(false,502,'验证码邮件发送失败，请稍后重试');
    }
    return {retryAfter:60};
  }
  async function bind(db,c,uid,body){
    requireSetup(c);
    const email=normalize(body.email),key=digest(c,'address',email);
    check(typeof body.code==='string'&&/^\d{6}$/.test(body.code),400,'请输入 6 位验证码');
    const expected=digest(c,'code',String(uid),key,body.code);
    let result;
    try{
      result=await transaction(db,async tx=>{
        await lock(tx,uid);
        const [[grant]]=await tx.query('SELECT fingerprint,proof,attempts FROM repair_mail_codes WHERE user_id=? AND expires_at>UTC_TIMESTAMP() FOR UPDATE',[uid]);
        if(!grant||grant.attempts>=5)return 'expired';
        if(grant.fingerprint!==key||!crypto.timingSafeEqual(Buffer.from(grant.proof),Buffer.from(expected))){
          await tx.query('UPDATE repair_mail_codes SET attempts=attempts+1 WHERE user_id=?',[uid]);
          return grant.attempts>=4?'expired':'wrong';
        }
        const [[owner]]=await tx.query('SELECT user_id FROM repair_mailboxes WHERE fingerprint=? FOR UPDATE',[key]);
        const duplicate=Object.entries(c.people||{}).some(([id,p])=>id!==String(uid)&&String(p.email||'').toLowerCase()===email);
        if(owner&&String(owner.user_id)!==String(uid)||duplicate)return 'duplicate';
        await clearPending(tx,uid);
        await tx.query('DELETE FROM repair_mailboxes WHERE user_id=?',[uid]);
        await tx.query('INSERT INTO repair_mailboxes VALUES(?,?,?,UTC_TIMESTAMP())',[uid,key,seal(c,'mail:'+uid,email)]);
        if(body.makePrimary===true){
          await tx.query("INSERT IGNORE INTO repair_preferences VALUES(?,'mail','')",[uid]);
          await tx.query("UPDATE repair_preferences SET first_choice='mail',fallback=CASE WHEN fallback='mail' THEN '' ELSE fallback END WHERE user_id=? AND first_choice=''",[uid]);
        }
        return 'ok';
      });
    }catch(e){
      if(e.code==='ER_DUP_ENTRY')result='duplicate';else throw e;
    }
    check(result!=='duplicate',409,'该邮箱已绑定其他账号，请先在原账号解绑');
    check(result==='ok',400,result==='wrong'?'邮箱或验证码不正确':'验证码已失效，请重新获取');
    return status(db,c,uid);
  }
  async function remove(db,c,uid){
    await transaction(db,async tx=>{
      await lock(tx,uid);
      await clearPending(tx,uid);
      await tx.query('INSERT INTO repair_mailboxes VALUES(?,NULL,NULL,UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE fingerprint=NULL,sealed=NULL,updated_at=UTC_TIMESTAMP()',[uid]);
      await tx.query("UPDATE repair_preferences SET first_choice=fallback,fallback='' WHERE user_id=? AND first_choice='mail'",[uid]);
      await tx.query("UPDATE repair_preferences SET fallback='' WHERE user_id=? AND fallback='mail'",[uid]);
    });
    return status(db,c,uid);
  }
  return {status,address,enabled,issue,bind,remove,send};
};
