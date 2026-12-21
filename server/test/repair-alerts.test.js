const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {fixture}=require('./fixtures/repair-sql.cjs'),M=require('../src/repair-orders'),P=require('../src/repair-push');
const {identity,grant,snapshot}=require('../src/repair-alerts');
const tech=id=>({id,role:'viewer',staffPosition:'maintenance',staffWorkshopCode:'qu_making'});
const reporter={id:1,role:'admin'};
const sample=M.input({requestId:'alerts_synthetic_001',kind:'agv',priority:'normal',equipment:'51号车',location:'三楼',description:'隐私故障',recipients:[33,34]});
const cfg={smtp:{host:'test.invalid',user:'test',password:'mock'},people:{1:{email:'one@qq.com'},33:{email:'tech@qq.com'},34:{email:'second@qq.com'}}};
async function drain(db,deliver){
  for(let i=0;i<30;i++)if(!await P.tick(db,cfg,deliver))return;
  assert.fail('worker failed to drain');
}
test('alert access cannot use the login credential and stops on logout, hide, deny, account or session expiry',async()=>{
 const db=await fixture();
 db.db.exec('ALTER TABLE app_sessions ADD COLUMN token_hash TEXT');
 const key=crypto.randomBytes(32).toString('base64url');
 db.db.prepare('INSERT INTO app_sessions VALUES(3,33,NULL,?)').run(crypto.createHash('sha256').update(key).digest('hex'));
 const issued=grant({get:()=> 'Bearer '+key,user:tech(33),sessionId:3});
 assert.equal(issued.owner,'33');assert(!JSON.stringify(issued).includes(key));
 const auth='Repair '+issued.access;
 assert.equal((await identity(db,auth)).id,'33');
 for(const invalid of ['Bearer '+key,'Repair '+key,auth.replace('3.','5.'),auth.slice(0,-1)+(auth.endsWith('1')?'0':'1')])
  await assert.rejects(identity(db,invalid),{status:401});
 await db.query('INSERT INTO app_feature_permissions VALUES(?,?,?)',['account:33','{}','{"repair-orders":"hide"}']);
 await assert.rejects(identity(db,auth),{status:403});
 await db.query('UPDATE app_feature_permissions SET rules=?,entry_visibility=NULL',['{"repair-orders":"deny"}']);
 await assert.rejects(identity(db,auth),{status:403});
 for(const sql of ['DELETE FROM app_feature_permissions; UPDATE app_users SET enabled=0','UPDATE app_users SET enabled=1;UPDATE app_sessions SET expires_at=0','DELETE FROM app_sessions']){
  db.db.exec(sql);await assert.rejects(identity(db,auth),{status:401});
 }
});
test('mail and app notify independently on assignment, acceptance and completion, without duplicates',async()=>{
 const db=await fixture(),sent=[];
 db.db.exec("INSERT INTO repair_preferences VALUES(1,'mail',''),(33,'mail',''),(34,'wechat','mail')");
 const deliver=async(c,j,ch)=>{sent.push([Number(j.recipient),ch,P.message(j).title]);return j.recipient!==33};
 const id=await M.create(db,reporter,sample,[]);
 await M.create(db,reporter,sample,[]);
 await drain(db,deliver);
 assert.deepEqual(sent,[[33,'mail','新维修工单 #'+id],[34,'mail','新维修工单 #'+id]]);
 const items=(await snapshot(db,tech(33))).alerts;
 assert.equal(items.length,1);assert.deepEqual(Object.keys(items[0]),['id','kind','urgent']);assert.equal(items[0].kind,'assigned');
 assert.deepEqual((await snapshot(db,{...tech(33),staffWorkshopCode:'brewing'})).alerts,[]);
 await M.action(db,tech(33),id,'accept');await M.action(db,tech(33),id,'accept');
 await drain(db,deliver);
 assert.deepEqual((await snapshot(db,tech(33))).alerts,[]);
 assert.equal((await snapshot(db,reporter)).alerts[0].kind,'accepted');
 assert.deepEqual(sent[2],[1,'mail','维修工单已接单 #'+id]);
 await M.action(db,tech(33),id,'finish','完成');await M.action(db,tech(33),id,'finish','完成');
 await drain(db,deliver);
 assert.equal((await snapshot(db,tech(34))).alerts[0].kind,'finished');
 assert.deepEqual(sent.slice(3),[[1,'mail','维修工单已完成 #'+id],[34,'mail','维修工单已完成 #'+id]]);
});
test('overdue app and backup mail reach the creator, no mail after opting out',async()=>{
 const db=await fixture(),sent=[];
 db.db.exec("INSERT INTO repair_preferences VALUES(1,'wechat','mail'),(33,'mail','')");
 const id=await M.create(db,reporter,sample,[]);
 db.db.exec("UPDATE repair_orders SET created_at=datetime('now','-31 minutes');UPDATE repair_delivery SET due=CURRENT_TIMESTAMP;DELETE FROM repair_preferences WHERE user_id=33");
 await drain(db,async(c,j,ch)=>{sent.push([Number(j.recipient),ch,P.message(j).title]);return true});
 assert.deepEqual(sent,[[1,'mail','维修工单仍有人未接单 #'+id]]);
 assert.equal((await snapshot(db,reporter)).alerts[0].kind,'overdue');
 await M.action(db,tech(33),id,'accept');await M.action(db,tech(34),id,'accept');
 assert(!(await snapshot(db,reporter)).alerts.some(r=>r.kind==='overdue'));
});
