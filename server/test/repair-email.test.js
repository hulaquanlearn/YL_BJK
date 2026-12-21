const test=require('node:test');
const assert=require('node:assert/strict');
const P=require('../src/repair-push'),M=require('../src/repair-orders'),mail=P.mailbox;
const {fixture}=require('./fixtures/repair-sql.cjs');
const c={deviceKey:'ab'.repeat(32),smtp:{host:'mock.invalid',user:'mock',password:'mock'}};
const email='123456789@qq.com';
async function grant(db,uid,address=email){
  let code;
  const r=await mail.issue(db,c,uid,{email:address},async(_cfg,to,subject,text)=>{
    assert.equal(to,address);assert.match(subject,/绑定/);code=text.match(/\d{6}/)[0];return true;
  });
  assert.equal(r.retryAfter,60);
  return {email:address,code,makePrimary:true};
}
function advance(db){db.db.exec("UPDATE repair_mail_limits SET next_at=datetime('now','-1 second')");}
test('verified destination is encrypted, masked, scoped, selected for actual work orders, and removable',async()=>{
 const db=await fixture(),grant33=await grant(db,33);
 assert.equal((await mail.status(db,c,33)).bound,false);
 await assert.rejects(mail.bind(db,c,34,grant33),{status:400});
 await assert.rejects(mail.bind(db,c,33,{...grant33,email:'diff@qq.com'}),{status:400});
 const state=await mail.bind(db,c,33,{...grant33,user_id:34});
 assert.equal(state.masked,'12***89@qq.com');assert.equal(state.primary,true);
 assert.ok(!JSON.stringify(state).includes(email));assert.equal((await mail.status(db,c,34)).bound,false);
 assert.ok(!JSON.stringify(db.db.prepare('SELECT * FROM repair_mailboxes').get()).includes(email));
 await assert.rejects(mail.bind(db,c,33,grant33),{status:400});
 const order=M.input({requestId:'mail_sample_12345',kind:'other',priority:'normal',location:'test',equipment:'test',description:'test',recipients:[33]});
 await M.create(db,{id:1},order,[]);
 let destination;
 await P.tick(db,c,async(cfg,j,ch)=>{assert.equal(ch,'mail');destination=cfg.people[j.recipient].email;return true;});
 assert.equal(destination,email);
 db.db.exec("INSERT INTO repair_delivery(recipient,wave,channel,due) VALUES(33,'test','mail',CURRENT_TIMESTAMP)");
 await mail.remove(db,c,33);
 assert.deepEqual((await P.options(db,c,33)).available,[]);
 assert.equal((await mail.status(db,c,33)).primary,false);
 assert.equal(db.db.prepare("SELECT state FROM repair_delivery WHERE wave='test'").get().state,'cancelled');
});
test('throttle by account and address, invalid code limit, expiry and resend',async()=>{
 const db=await fixture(),g=await grant(db,33);
 await assert.rejects(grant(db,33,'another@qq.com'),{status:429});
 await assert.rejects(grant(db,34),{status:429});
 for(let i=0;i<5;i++)await assert.rejects(mail.bind(db,c,33,{...g,code:g.code==='000000'?'111111':'000000'}),{status:400});
 await assert.rejects(mail.bind(db,c,33,g),{status:400});
 advance(db);const fresh=await grant(db,33);
 db.db.exec("UPDATE repair_mail_codes SET expires_at=CURRENT_TIMESTAMP");
 await assert.rejects(mail.bind(db,c,33,fresh),{status:400});
 for(let i=0;i<3;i++){advance(db);await grant(db,33);}
 advance(db);await assert.rejects(grant(db,33),{status:429});
});
test('verified changes keep existing preferences, reject duplicate assignments and invalidate old codes',async()=>{
 const db=await fixture();
 db.db.exec("INSERT INTO repair_preferences VALUES(33,'hms','mail')");
 await mail.bind(db,c,33,await grant(db,33));
 assert.equal((await P.options(db,c,33)).first,'hms');
 advance(db);const dup=await grant(db,34);
 await assert.rejects(mail.bind(db,c,34,dup),{status:409});
 advance(db);const next=await grant(db,33,'new@qq.com');
 assert.equal(await mail.address(db,c,33),email);
 await mail.bind(db,c,33,next);
 assert.equal(await mail.address(db,c,33),'new@qq.com');
 await mail.remove(db,c,33);
 const p=await P.options(db,c,33);
 assert.equal(p.first,'hms');assert.equal(p.backup,'');
 const legacy={...c,people:{33:{email}}};
 assert.equal(await mail.address(db,legacy,33),'');
});
test('invalid destination, ineligible accounts and SMTP failure leave no valid grant',async()=>{
 const db=await fixture();
 for(const bad of ['one@notqq.com','a@qq.com\nBcc:other@qq.com','a..b@qq.com','a@qq.com,b@qq.com']){
  await assert.rejects(grant(db,33,bad),{status:400});
 }
 db.db.exec("INSERT INTO app_feature_permissions(subject,rules) VALUES('account:35','{\"repair-orders\":\"read\"}')");
 for(const uid of [35,36])await assert.rejects(grant(db,uid),{status:403});
 await assert.rejects(mail.issue(db,{},33,{email}),{status:503});
 await assert.rejects(mail.issue(db,c,33,{email},async()=>{throw Error('provider-secret')}),e=>e.status===502&&!e.message.includes('secret'));
 assert.equal(db.db.prepare('SELECT count(*) n FROM repair_mail_codes').get().n,0);
});
