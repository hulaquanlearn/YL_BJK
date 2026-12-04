const {readCodexUsage}=require('./codex-usage');
const fs = require('node:fs/promises');
const path = require('node:path');
const keySnapshotFile = path.resolve(__dirname, '../../server-private-usage/deepseek-keys.json');

async function readDeepseekKeys(file, now) {
  try {
    const stat = await fs.lstat(file);
    if (!stat.isFile() || stat.size > 65536 || (process.platform !== 'win32' && (stat.mode & 0o077))) return null;
    const snapshot = JSON.parse(await fs.readFile(file, 'utf8'));
    const checked = Date.parse(snapshot.checkedAt);
    if (snapshot.schema !== 1 || !Number.isFinite(checked) || checked > now + 300000 || !Array.isArray(snapshot.keys) || snapshot.keys.length > 300) return null;
    const keys = [];
    for (const item of snapshot.keys) {
      const label = typeof item?.label === 'string' ? item.label.trim() : '';
      if (!label || label.length > 80 || /[\x00-\x1f\x7f]|\bsk-[a-z0-9_-]{12,}|\bBearer\s/i.test(label)) return null;
      const last = item.lastUsedAt;
      if (last != null && (typeof last !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(last) || !Number.isFinite(Date.parse(last)) || new Date(last).toISOString().slice(0, 10) !== last || Date.parse(last) > checked + 86400000)) return null;
      keys.push({label, lastUsedAt:last ?? null});
    }
    return {keys, keysCheckedAt:new Date(checked).toISOString()};
  } catch {
    return null;
  }
}

const money=value=>typeof value==='string'&&/^-?\d+(?:\.\d+)?$/.test(value)?value:null;
const apiMoney=value=>money(typeof value==='number'&&Number.isFinite(value)?value.toLocaleString('en-US',{useGrouping:false,maximumFractionDigits:12}):value);
async function readJson(url,key,fetchImpl){
  const response=await fetchImpl(url,{headers:{Authorization:key,Accept:'application/json'},signal:AbortSignal.timeout(10000),redirect:'error'});
  if(!response.ok)throw Error('Provider unavailable');
  const content=await response.text();if(content.length>1024*1024)throw Error('Provider response too large');return JSON.parse(content);
}
function createUsageService({fetchImpl=(...args)=>fetch(...args),codexReader=readCodexUsage,env=process.env,now=()=>Date.now(),settingsReader=()=>require('./ai-settings').currentSettings(env),applicationsReader=require('./api-applications').createApplicationReader({env,now}),deepseekKeysFile=keySnapshotFile}={}){
 let cached=null,inFlight=null;
 async function read(){
  const settings=settingsReader(),cacheKey=JSON.stringify([settings.provider,settings.apiUrl,settings.model,settings.token,env.RAW_GRAIN_BJK_API_KEY]);
  if(cached&&cached.key===cacheKey&&now()-cached.at<30000)return cached.data;
  if(inFlight?.key===cacheKey)return inFlight.promise;
  const pending=(async()=>{
   const checkedAt=new Date(now()).toISOString();
   const rawGrainKey = env.RAW_GRAIN_BJK_API_KEY;
   const sameCredential = rawGrainKey && settings.provider === 'deepseek' && settings.apiUrl === 'https://api.deepseek.com/chat/completions' && settings.token === rawGrainKey;
   const safe=async(fn,message)=>{try{return await fn()}catch{return {status:'unavailable',checkedAt,message}}};
   const [deepseek,glm,codex,applications,rawGrainBjk,keyInventory]=await Promise.all([
    safe(async()=>{
     if(settings.provider!=='deepseek'||settings.apiUrl!=='https://api.deepseek.com/chat/completions')return {status:'unconfigured',message:'当前使用兼容模型服务，余额请在对应服务商后台查询'};
     if(!settings.token)return {status:'unconfigured',message:'尚未配置 DeepSeek Key'};
     const json=await readJson('https://api.deepseek.com/user/balance','Bearer '+settings.token,fetchImpl);
     if(!Array.isArray(json.balance_infos)||!json.balance_infos.length)throw Error('Missing balance');
     const balances=json.balance_infos.slice(0,5).filter(b=>['CNY','USD'].includes(b.currency)).map(b=>({currency:b.currency,total:money(b.total_balance),granted:money(b.granted_balance),toppedUp:money(b.topped_up_balance)}));
     if(!balances.length||balances.some(b=>b.total===null))throw Error('Invalid balance');
     return {status:'ok',checkedAt,available:json.is_available===true,balances};
    },'DeepSeek 余额暂时读取失败，请稍后刷新。'),
    safe(async()=>{
     if(!env.GLM_API_KEY)return {status:'unconfigured',message:'尚未配置 GLM Key'};
     const json=await readJson('https://open.bigmodel.cn/api/biz/account/query-customer-account-report',env.GLM_API_KEY,fetchImpl);
     if(json.success!==true||!json.data||apiMoney(json.data.availableBalance)===null)throw Error('Missing API balance');
     return {status:'ok',checkedAt,currency:'CNY',balance:apiMoney(json.data.availableBalance),totalSpent:apiMoney(json.data.totalSpendAmount),todaySpent:apiMoney(json.data.todaySpendAmount)};
    },'GLM API 账户余额暂时读取失败，请稍后刷新。'),
    safe(codexReader,'本机 Codex 用量暂时读取失败，请确认本机已登录 Codex。'),
    safe(()=>applicationsReader(settings),'应用模型配置暂时读取失败。'),
    safe(async()=>{if(!rawGrainKey||sameCredential)return {status:'unconfigured'};const json=await readJson('https://api.deepseek.com/user/balance','Bearer '+rawGrainKey,fetchImpl);if(!Array.isArray(json.balance_infos))throw Error('Missing balance');const balances=json.balance_infos.filter(b=>['CNY','USD'].includes(b.currency)).map(b=>({currency:b.currency,total:money(b.total_balance)}));if(!balances.length||balances.some(b=>b.total===null))throw Error('Invalid balance');return {status:'ok',checkedAt,available:json.is_available===true,balances,accountLabel:'原粮BJK'}},'原粮BJK 余额暂时读取失败。'),
    rawGrainKey ? readDeepseekKeys(deepseekKeysFile, now()) : null
   ]);
   const visibleApplications=applications?.rows ? {...applications,rows:applications.rows.filter(row=>row.provider!=='hunyuan')} : applications;
   const data={checkedAt,cacheSeconds:30,deepseek:keyInventory ? {...deepseek,...keyInventory} : deepseek,glm,codex,applications:visibleApplications,rawGrainBjk,activeProvider:settings.provider};
   if(settingsReader().token===settings.token&&settingsReader().apiUrl===settings.apiUrl)cached={at:now(),key:cacheKey,data};return data;
  })();inFlight={key:cacheKey,promise:pending};try{return await pending}finally{if(inFlight?.promise===pending)inFlight=null}
 }
 return {read};
}
module.exports={createUsageService};
