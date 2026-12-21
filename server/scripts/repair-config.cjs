'use strict';
// Run locally to the API, from a private terminal. Never pass credentials as arguments.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {stdin,stdout}=process;
const file=process.env.REPAIR_CHANNEL_FILE||path.resolve(__dirname,'../.private/repair-channels.json');
const action=process.argv[2];
function ask(label,secret=false){
  if(!secret){
    const rl=require('node:readline').createInterface({input:stdin,output:stdout});
    return new Promise(resolve=>rl.question(label+' > ',value=>{rl.close();resolve(value.trim());}));
  }
  return new Promise((resolve,reject)=>{
    stdout.write(label+'（隐藏输入） > ');
    let value='';
    function read(buf){
      for(const ch of buf.toString()){
        if(ch==='\r'||ch==='\n'||ch==='\x03'){
          stdin.removeListener('data',read);stdin.setRawMode(false);stdin.pause();stdout.write('\n');
          if(ch==='\x03')reject(Error());else resolve(value.trim());
          return;
        }
        if(ch==='\b'||ch==='\x7f')value=value.slice(0,-1);
        else if(ch>=' ')value+=ch;
      }
    }
    stdin.setRawMode(true);stdin.on('data',read);stdin.resume();
  });
}
async function main(){
  if(action==='status'){
    const P=require('../src/repair-push'),c=P.config();
    console.log({hms:P.configured(c,'hms'),harmony:P.configured(c,'harmony'),mini:P.configured(c,'mini'),pushplus:!!c.plusToken,smtp:!!c.smtp?.password,people:Object.keys(c.people||{}).length});
    return;
  }
  if(!['plus','person','unbind','mini','smtp','hms','harmony'].includes(action)||!stdin.isTTY||!stdout.isTTY){
    console.log('node scripts/repair-config.cjs status|plus|person|unbind|mini|smtp|hms|harmony');return;
  }
  const before=fs.existsSync(file)?fs.statSync(file).mtimeMs:null;
  const c=before===null?{deviceKey:crypto.randomBytes(32).toString('hex'),people:{}}:JSON.parse(fs.readFileSync(file,'utf8'));
  if(action==='plus'){
    const token=await ask('PushPlus 专用消息令牌',true);
    if(!/^[a-z0-9_-]{16,128}$/i.test(token))throw Error();
    c.plusToken=token;
  }
  if(action==='person'||action==='unbind'){
    const id=await ask('数字工作台接收人数字 ID');
    if(!/^[1-9]\d{0,15}$/.test(id))throw Error();
    if(action==='unbind')delete c.people[id];
    else{
      const friend=await ask('该人员好友令牌（仅用邮件可留空）',true);
      if(friend&&(!/^[a-z0-9]{32}$/i.test(friend)||Object.entries(c.people).some(([k,p])=>k!==id&&p.friend===friend)))throw Error();
      const channels=friend?['wechat']:[];
      const email=await ask('已当面核对的 QQ 邮箱，可留空',true);
      if(email&&!/^[\w.+-]+@qq\.com$/i.test(email)||!email&&!friend)throw Error();
      c.people[id]={friend,channels,email};
    }
  }
  if(action==='mini'){
    const appId=await ask('微信小程序 AppID'), secret=await ask('小程序 AppSecret',true);
    const templateId=await ask('新工单一次性订阅模板 ID');
    const titleKey=await ask('工单标题或事项字段，如 thing1');
    const idKey=await ask('工单编号字段，如 character_string2，可留空');
    const timeKey=await ask('登记时间字段，如 time3，可留空');
    c.mini={appId,secret,templateId,titleKey,idKey,timeKey};
    if(!require('../src/repair-push').configured(c,'mini'))throw Error();
  }
  if(action==='smtp'){
    const host=await ask('获准使用的 SMTP 主机（TLS 465）');
    const user=await ask('发件账号',true),password=await ask('SMTP 授权码',true);
    if(!/^[a-z0-9.-]+$/i.test(host)||!user||!password)throw Error();
    c.smtp={host,user,password};
  }
  if(action==='hms'){
    const appId=await ask('Android App ID'),secret=await ask('Android 客户端密钥',true);
    if(!/^\d+$/.test(appId)||!secret)throw Error();
    c.hms={appId,secret,category:await ask('已获批的消息分类，未获批留空')};
  }
  if(action==='harmony'){
    const projectId=await ask('鸿蒙项目 ID'),accountFile=await ask('服务器私有服务账号 JSON 绝对路径');
    if(!/^\d+$/.test(projectId)||!path.isAbsolute(accountFile)||(fs.statSync(accountFile).mode&0o077))throw Error();
    const sa=JSON.parse(fs.readFileSync(accountFile,'utf8'));
    if(!sa.key_id||!sa.sub_account||!crypto.createPrivateKey(sa.private_key))throw Error();
    c.harmony={projectId,accountFile,category:await ask('已获批的消息分类，未获批留空')};
  }
  if(await ask('输入 YES 确认更新')!=='YES')return;
  fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});
  if((fs.existsSync(file)?fs.statSync(file).mtimeMs:null)!==before)throw Error();
  const tmp=file+'.'+crypto.randomUUID();
  fs.writeFileSync(tmp,JSON.stringify(c),{flag:'wx',mode:0o600});
  fs.renameSync(tmp,file);console.log('配置已更新，接收人可在通知设置选择已绑定的渠道。');
}
main().catch(()=>{console.error('未完成配置，请检查输入、文件权限和并发变更。');process.exitCode=1;});
