// Disposable preview identity and auth. No MySQL, production accounts or business records.
const express=require('express');
async function createFixture({extendApp}={}){
 const users=[{"id":1,"name":"本地预览管理员","role":"admin"},{"id":2,"name":"原粮预览管理员","role":"raw_grain"},{"id":11,"name":"示例人员甲","role":"viewer","staffWorkshopCode":"raw_grain","staffPosition":"shift_leader"},{"id":12,"name":"示例人员乙","role":"viewer","staffWorkshopCode":"raw_grain","staffPosition":"shift_leader"},{"id":13,"name":"示例人员丙","role":"viewer","staffWorkshopCode":"raw_grain","staffPosition":"shift_leader"},{"id":21,"name":"示例人员负责人","role":"viewer","staffWorkshopCode":"raw_grain","staffPosition":"shift_leader"},{"id":22,"name":"示例人员另一负责人","role":"viewer","staffWorkshopCode":"raw_grain","staffPosition":"shift_leader"},{"id":31,"name":"制曲示例人员","role":"viewer","staffWorkshopCode":"qu_making"}];
 const app=express();app.use(express.json({limit:'4mb'}));
 const accounts={admin:1,raw_grain:2,worker:11,worker2:12,reviewer:21,reviewer2:22,other:31};
 app.post('/api/auth/login',async(req,res)=>{const user=users.find(u=>u.id===accounts[req.body.username]),valid=user?.passwordHash?await require('../../src/password').verifyPassword(req.body.password,user.passwordHash):req.body.password==='preview';if(!user||!valid||user.enabled===false||user.enabled===0)return res.status(401).json({success:false,msg:'本地预览账号密码错误或账号已停用'});res.json({success:true,data:{token:'raw-preview-'+req.body.username,user:{...user,passwordHash:undefined,displayName:user.name}}})});
 app.get('/api/health',(_req,res)=>res.json({success:true,database:'preview-only',preview:true}));
 app.use('/api',(req,res,next)=>{const key=String(req.get('Authorization')||'').replace('Bearer raw-preview-',''),user=users.find(u=>u.id===accounts[key]);if(!user||user.enabled===false||user.enabled===0)return res.status(401).json({success:false,msg:'请登录本地预览账号'});const {passwordHash,...publicUser}=user;req.user={...publicUser,username:key,displayName:user.name};next()});
 app.get('/api/auth/me',(req,res)=>res.json({success:true,data:{user:req.user}}));app.post('/api/auth/logout',(_req,res)=>res.json({success:true}));
 app.patch('/api/auth/profile',(req,res,next)=>{try{const displayName=require('../../src/personal-profile').profileName(req.body);users.find(u=>u.id===req.user.id).name=displayName;res.json({success:true,data:{user:{...req.user,displayName}}})}catch(e){next(e)}});
 // Password changes are intentionally unavailable in the disposable preview;
 // the production endpoint has transaction/session-revocation coverage.
 app.post('/api/auth/change-password',(_req,res)=>res.status(400).json({success:false,msg:'本地演示账号密码固定为 preview，正式账号可正常修改密码'}));
 if(extendApp)await extendApp(app,{accounts,users});

 app.use('/api',(_req,res)=>res.status(404).json({success:false,msg:'接口不存在'}));
 app.use((error,_req,res,_next)=>res.status(error.status||500).json({success:false,msg:error.status?error.message:'本地预览内部错误'}));
 return {app,accounts};
}
module.exports={createFixture};
