const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const {ensureSessionSchema}=require('../src/session-schema');
function fixture(){
 let now=Date.parse('2026-11-17T00:00:00Z'),nextId=0;const sessions=[],queries=[];
 const user={id:7,username:'fixture',display_name:'Fixture',role:'viewer',enabled:1};
 const pool={async query(sql,args=[]){
  queries.push(sql);
  if(sql.startsWith('DELETE')){for(let i=sessions.length-1;i>=0;i--)if(sessions[i].expires_at!==null&&sessions[i].expires_at<=now)sessions.splice(i,1);return [{affectedRows:0}];}
  if(sql.startsWith('INSERT')){sessions.push({id:++nextId,user_id:args[0],token_hash:args[1],expires_at:args[2]===null?null:args[2].getTime()});return [{insertId:nextId}];}
  if(sql.startsWith('UPDATE')){const row=sessions.find(r=>r.id===args[0]&&r.token_hash===args[1]&&r.expires_at>now&&user.enabled);if(row)row.expires_at=null;return [{affectedRows:row?1:0}];}
  if(sql.includes('SELECT s.id'))return [sessions.filter(r=>r.id===args[0]&&r.token_hash===args[1]&&r.expires_at===null&&user.enabled).map(r=>({id:r.id}))];
  const row=sessions.find(r=>r.token_hash===args[0]&&(r.expires_at===null||r.expires_at>now));return [row?[{...user,session_id:row.id,session_expires_at:row.expires_at}]:[]];
 }};
 const module={exports:{}},mocks={crypto,'./config':{env:'production',auth:{sessionHours:8}},'./db':{pool},'./utils':{...require('../src/utils'),asyncHandler:fn=>fn},'./feature-permissions':require('../src/feature-permissions'),'./workshop-scope':require('../src/workshop-scope')};
 class Clock extends Date{static now(){return now;}}
 vm.runInNewContext(fs.readFileSync(require.resolve('../src/auth'),'utf8'),{module,Date:Clock,require:n=>{assert.ok(n in mocks,n);return mocks[n];}});
 const request=(token,platform='web')=>({get:header=>header==='authorization'?'Bearer '+token:header==='user-agent'?platform==='android'?'Mozilla/5.0 DigitalWorkbenchAndroid/1.9.10-android.24':platform==='ios'?'Mozilla/5.0 DigitalWorkbenchIOS/1.9.10':'Mozilla/5.0':header==='X-Client-Platform'?platform:''});
 return {auth:module.exports,pool,user,sessions,queries,request,advance:hours=>now+=hours*3600000,async allowed(token,platform){let called=false;await module.exports.requireAuth(request(token,platform),{},()=>called=true);assert.equal(called,true);}};
}
test('native Android and iOS logins have no time expiry while browser and mini logins keep their configured lifetime',async()=>{
 const f=fixture();for(const platform of ['android','ios','web','miniprogram']){const token=await f.auth.createSession(7,f.pool,f.request('',platform));assert.match(token,/^[A-Za-z0-9_-]{43}$/);assert.notEqual(f.sessions.at(-1).token_hash,token);assert.equal(f.sessions.at(-1).expires_at===null,['android','ios'].includes(platform));}
 assert.equal(f.sessions.length,4);f.advance(24*365);await f.allowed('', 'web').then(()=>assert.fail('unknown token accepted'),e=>assert.equal(e.status,401));
});
test('App sessions survive time passage and concurrent browser cleanup; timed browser sessions still expire',async()=>{
 const f=fixture(),app=await f.auth.createSession(7,f.pool,f.request('','android')),web=await f.auth.createSession(7,f.pool);f.advance(24*365);await f.allowed(app,'android');await assert.rejects(()=>f.allowed(web,'web'),e=>e.status===401);await f.auth.createSession(7,f.pool);assert.ok(f.sessions.some(r=>r.token_hash===crypto.createHash('sha256').update(app).digest('hex')));await f.allowed(app,'android');
});
test('a still-valid existing session upgrades on App access without changing token or touching browser sessions',async()=>{
 const f=fixture(),token=await f.auth.createSession(7,f.pool);f.advance(7);await f.allowed(token,'web');assert.notEqual(f.sessions[0].expires_at,null);const hash=f.sessions[0].token_hash;await f.allowed(token,'android');assert.equal(f.sessions[0].expires_at,null);assert.equal(f.sessions[0].token_hash,hash);f.advance(24*400);await f.allowed(token,'android');
});
test('expired, deleted and disabled sessions cannot be revived by App headers',async()=>{
 const f=fixture(),expired=await f.auth.createSession(7,f.pool);f.advance(9);await assert.rejects(()=>f.allowed(expired,'android'),e=>e.status===401);assert.notEqual(f.sessions[0].expires_at,null);const app=await f.auth.createSession(7,f.pool,f.request('','android'));f.user.enabled=0;await assert.rejects(()=>f.allowed(app,'android'),e=>e.status===401);f.user.enabled=1;f.sessions.length=0;await assert.rejects(()=>f.allowed(app,'android'),e=>e.status===401);
});
test('promotion tolerates another request promoting first but rejects concurrent revocation',async()=>{
 for(const action of ['promoted','revoked','disabled']){const f=fixture(),token=await f.auth.createSession(7,f.pool),original=f.pool.query;f.pool.query=async(sql,args)=>{if(sql.startsWith('UPDATE')){if(action==='promoted')f.sessions[0].expires_at=null;else if(action==='revoked')f.sessions.length=0;else f.user.enabled=0;return [{affectedRows:0}];}return original(sql,args);};if(action==='promoted')await f.allowed(token,'android');else await assert.rejects(()=>f.allowed(token,'android'),e=>e.status===401);}
});
test('session expiry migration is idempotent and does not change existing timestamps or rows',async()=>{
 let nullable='NO',alters=0;const connection={query:async sql=>{if(sql.startsWith('SELECT'))return [[{nullable}]];assert.equal(sql,'ALTER TABLE app_sessions MODIFY COLUMN expires_at DATETIME NULL DEFAULT NULL');alters++;nullable='YES';return [];}};await ensureSessionSchema(connection);await ensureSessionSchema(connection);assert.equal(alters,1);
});
