// Opt-in local review: synthetic business records, isolated file storage, no MySQL.
const path=require('node:path'),{pathToFileURL}=require('node:url');
async function start(){
 require('../server/node_modules/dotenv').config({path:path.resolve(__dirname,'../server/.env'),quiet:true});
 const root=path.resolve(__dirname,'..'),data=path.join(root,'.local/review-20261018'),port=Number(process.env.REVIEW_PORT||8534);
 if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid preview port');
 process.env.ROBOT_LIBRARY_DIR=path.join(data,'robot-library');
 process.env.CODEX_USAGE_LOCAL_ENABLED='true';
 // Exercise the warehouse with bound GLBs and several hundred synthetic slots.
 process.env.PREVIEW_WAREHOUSE='1';
 const storage={pool:{query:async()=>[[]]}};
 // The account router imports the DB module directly. Keep its preview calls on
 // the same in-memory store as the fixture instead of opening the configured pool.
 const dbModule=require.resolve('../server/src/db');
 require.cache[dbModule]={id:dbModule,filename:dbModule,loaded:true,exports:storage};
 const originalQuery=storage.pool.query.bind(storage.pool);
 storage.pool.query=async(sql,args)=>{
  if(sql.includes('FROM fermentation_knowledge_entries')){
   if(sql.includes('WHERE id=?')){const row=require('../spare-parts-web-release/test/fixtures/preview-api.cjs').getKnowledgeFixture(args[0]);return [row?[{...row,revisionNo:row.revisionNo||1,indexStatus:row.indexStatus||'ready',contentText:row.contentText||'【本地模拟正文】设备旋转后线缆拉扯，检查线缆固定点和预留长度；按设备规程断电后核对接口与线路。'}]:[]]}
   return [[{id:1,title:'【本地演示】AGV接口检查',summary:'模拟资料：断电后按设备规程检查手操器接头与线路，记录排查结果。',category:'故障经验',revisionNo:1}]];
  }
  if(sql.includes('FROM inventory i INNER JOIN parts p'))return [[]];
  return originalQuery(sql,args);
 };
 const audit=require('../server/src/ai-call-audit'),auditStore=audit.createStore(path.join(data,'ai-call-logs'));
 const {app}=await require('../server/test/fixtures/review-app.cjs').createFixture({extendApp:async(app,{users,accounts})=>{
  for(const user of users)user.workshopCode=user.role==='raw_grain'?'raw_grain':user.staffWorkshopCode||null;
  accounts.qu_worker=31;
   if(process.env.PREVIEW_PROFESSIONAL_INSPECTION==='1'){
    app.use('/api/professional-inspection',require('../server/src/routes/professional-inspection').createRouter(require('../server/test/fixtures/professional-inspection-memory.cjs').createMemoryStore()));
    for(const [id,username,workshop] of [[35,'raw_maintenance','raw_grain'],[36,'brew_maintenance','brewing']]){users.push({id,name:'【本地合成】其他车间维修',role:'viewer',staffWorkshopCode:workshop,workshopCode:workshop,staffPosition:'maintenance',enabled:true});accounts[username]=id;}
   }
  let isolated, business=[];
  const fullReview=process.env.PREVIEW_FULL_REVIEW==='1';
  if(fullReview){
   accounts.qu_read=37;
   users.push({id:37,name:'【本地合成】盘点只读',role:'qu_making',workshopCode:'qu_making',featurePermissions:{'inventory-count':'read'},enabled:true});
   app.use('/api',require('../server/src/feature-permissions').enforceFeaturePermissions);
  }
  if(fullReview||process.env.PREVIEW_REPAIR_ORDERS==='1'){
   isolated=await require('../server/test/fixtures/repair-sql.cjs').fixture({preview:true});
   if(fullReview)business=await require('../server/test/fixtures/full-review.cjs').mountFullReview(app,isolated);
   await require('../server/src/messages').ensureSchema(isolated);
   app.use('/api/messages',require('../server/src/routes/messages').createRouter(isolated));
   app.use('/api/repair-orders',require('../server/src/routes/repair-orders').createRouter(isolated,()=>({})));
  }
  app.use('/api',require('../server/src/ai-channels').router());
  if(!users.some(u=>u.id===34)){users.push({id:34,name:'【本地合成】厂家维修人员',role:'viewer',staffWorkshopCode:'qu_making',workshopCode:'qu_making',staffPosition:'manufacturer_maintenance',enabled:true});accounts.qu_manufacturer=34;}
  if(!users.some(u=>u.id===33)){users.push({id:33,name:'【本地合成】制曲维修人员',role:'viewer',staffWorkshopCode:'qu_making',workshopCode:'qu_making',staffPosition:'maintenance',enabled:true});accounts.qu_maintenance=33;}
  if(!users.some(u=>u.id===32)){users.push({id:32,name:'【本地合成】制曲管理员',role:'qu_making',workshopCode:'qu_making',enabled:true});accounts.qu_admin=32;}
  if(process.env.PREVIEW_MAINTENANCE==='1'){
   const M=require('../server/src/maintenance-records');
   const candidates=users.map(u=>({...u,enabled:1,username:Object.keys(accounts).find(k=>accounts[k]===u.id)||'fixture_'+u.id,display_name:u.name,staff_workshop_code:u.staffWorkshopCode,staff_position:u.staffPosition}));
   const store=isolated?require('../server/src/maintenance-records-store').createStore(isolated):require('../server/test/fixtures/maintenance-records-memory.cjs').createMemoryStore(candidates),actor=M.userView(candidates.find(u=>u.id===33));
   const base={requestId:'preview_maintenance_0001',type:'agv',floor:1,vehicleNo:'51',result:'restored',fault:'【本地合成】行走报警',cause:'接头松动',action:'重新紧固后试运行',coRepairerIds:['1']};
   await store.save(actor,M.input(base,actor),[],'synthetic-1');
   await store.save(actor,M.input({...base,requestId:'preview_maintenance_0002',type:'electrical',floor:2,vehicleNo:null,station:'S02',equipmentName:'输送机变频器',fault:'【本地合成】变频器报警',coRepairerIds:['1','34']},actor),[],'synthetic-2');
   app.use('/api/maintenance-records',require('../server/src/routes/maintenance-records').createRouter(store));
  }
  const accountQuery=require('../server/test/fixtures/users-preview.cjs').usersQuery(users,accounts),previousQuery=storage.pool.query.bind(storage.pool);
  storage.pool.query=(sql,args)=>/^(?:SELECT [\s\S]* FROM app_users|INSERT INTO app_users|UPDATE app_users|DELETE FROM app_sessions)/.test(sql.replace(/\s+/g,' ').trim())?accountQuery.query(sql,args):previousQuery(sql,args);
  // Serve only bundled public model assets before the Vite middleware in
  // the loopback preview; never expose the private review/backup directories.
  app.use((await import(pathToFileURL(path.join(root,'spare-parts-web-release/tools/abb-model-assets.mjs')).href)).abbDevelopmentAssets(path.join(root,'spare-parts-web-release')));
  app.use('/models',require('../server/node_modules/express').static(path.join(root,'spare-parts-web-release/public/models'),{dotfiles:'deny',index:false}));
  app.use('/api',require('../server/src/data-protection').privateResponse);
  app.use('/api',audit.auditMiddleware(auditStore));
  if(process.env.PREVIEW_FIRE_SPLIT==='1'){
   await require('../server/test/fixtures/fire-review.cjs').mountFireReview(app,{users,accounts});
   require('../server/test/fixtures/model-review-preview.cjs').mountModelReviewPreview(app);
   app.get('/__fire-2d-review',(_req,res)=>res.redirect('/fire-inspection'));
   app.get('/api/data-management',require('../server/src/auth').requireRole('admin'),(_req,res)=>res.json({success:true,data:{categories:[...business,{id:'robot',title:'机器人备份',description:'本地合成资料，仅用于界面核验',count:1,bytes:8192,items:[{id:'qa-robot',title:'【本地合成】长代码阅读与调用树.zip',bytes:8192,annotationCount:6,updatedAt:new Date().toISOString(),revision:1}]},{id:'knowledge',title:'工程知识',count:0,bytes:0,items:[]},{id:'models',title:'模型资源',count:0,bytes:0,items:[]},{id:'images',title:'实物照片',count:0,bytes:0,items:[]},{id:'ai_logs',title:'调用记录',count:1,bytes:1024,items:[{id:'qa-logs',title:'【本地合成】调用记录',fileCount:2,eligibleCount:0,bytes:1024}]},{id:'robot_archives',title:'删除归档',count:0,bytes:0,items:[]}],database:{bytes:4096,tables:[]},protected:['业务数据库','私有配置','有效上传'],storageNote:'本地合成示例，不接生产数据库'}}));
  }
  const usagePreview={read:async()=>({checkedAt:new Date().toISOString(),cacheSeconds:30,deepseek:{status:'unconfigured',message:'本地预览不读取平台余额'},glm:{status:'unconfigured',message:'本地预览不读取平台余额'},codex:{status:'unavailable',message:'本地预览不读取个人账户'}})};
  app.use('/api/personal-usage',require('../server/src/routes/personal-usage').createRouter(usagePreview,{read:async()=>({status:'unconfigured',message:'本地预览不读取平台费用'})}));
  app.use('/api/robot-program',require('../server/src/routes/robot-program').createRouter());
  app.use('/api/users',require('../server/src/routes/users'));
  const controlPasswordStore=require('../server/src/control-passwords').createStore(path.join(data,'control-passwords'));
  app.use('/api/control-passwords',require('../server/src/routes/control-passwords').createRouter(controlPasswordStore));
  const {handler,previewInquiryInventory}=require('../spare-parts-web-release/test/fixtures/preview-api.cjs');
  app.use('/api',require('../server/src/routes/inquiry').createRouter({
   inventory:previewInquiryInventory,
   inquiryUsage:require('../server/src/inquiry-usage').createInquiryUsage(auditStore.root),
   fetchImpl:async()=>{throw new Error('External models are disabled for preview inquiry')}
  }));
  app.use('/api',require('../server/src/routes/ai').createRouter({usage:require('../server/src/knowledge-usage').createUsage(auditStore.root)}));
  app.get('/api/knowledge/:id/preview',(req,res,next)=>{const id=String(req.params.id),file=['12','17','19','20','26'].includes(id)?path.join(root,'spare-parts-web-release/public/documents/abb/irb6700-product.pdf'):null;if(!file||!require('fs').existsSync(file))return next();res.type('application/pdf').sendFile(file);});
  app.use('/api',(req,res,next)=>/^(?:\/knowledge|\/parts|\/part-models?|\/part-category-models|\/filters|\/stats|\/dashboard|\/replenishment|\/stock-movements|\/movement-reasons|\/warehouse|\/data-quality|\/inventory-orders|\/staging-points)(?:\/|$|-)/.test(req.path)?handler(req,res).catch(next):next());
  if(fullReview&&process.env.PREVIEW_ROLE_MATRIX==='1'){
    require('../server/test/fixtures/full-review.cjs').seedRoleMatrix({users,accounts});
  }
 }});
 // Optional isolated build review on the same loopback port. Serve only the
 // verified index/assets; never expose the private .local directory itself.
 if(process.env.REVIEW_DIST_DIR){
  const fs=require('node:fs'),dist=path.resolve(root,process.env.REVIEW_DIST_DIR),allowed=path.join(root,'.local')+path.sep;
  if(!dist.startsWith(allowed)||!fs.statSync(path.join(dist,'index.html')).isFile()||!fs.statSync(path.join(dist,'assets')).isDirectory())throw Error('Review build must be an index/assets directory within workspace .local');
  app.use('/assets',require('../server/node_modules/express').static(path.join(dist,'assets'),{dotfiles:'deny',index:false}));
  app.use((req,res,next)=>/^(GET|HEAD)$/.test(req.method)&&!/^\/(api|models|uploads)(?:\/|$)/.test(req.path)?res.sendFile(path.join(dist,'index.html')):next());
 }
 const backend=require('node:http').createServer(app),webRoot=path.join(root,'spare-parts-web-release');
 const {createServer}=await import(pathToFileURL(require.resolve('../spare-parts-web-release/node_modules/vite')).href);
 const config=(await import(pathToFileURL(path.join(webRoot,'vite.config.js')).href)).default;
 // Keep the existing plugins, but replace API proxies with this fixture and
 // attach HMR to the shared HTTP server so it cannot open another port.
 const vite=await createServer({...config,configFile:false,root:webRoot,server:{...config.server,host:'127.0.0.1',port,strictPort:true,proxy:undefined,middlewareMode:true,hmr:{server:backend,clientPort:port}}});
 // Preserve API-side asset misses instead of serving the SPA for missing files.
 app.use(['/models','/uploads'],(_req,res)=>res.sendStatus(404));
 app.use(vite.middlewares);
 await new Promise((resolve,reject)=>{backend.once('error',reject);backend.listen(port,'127.0.0.1',resolve)});
 console.log(`Local review: http://127.0.0.1:${port}/portal`);
 console.log('本地合成账号与隔离存储已启用，外部模型请求已禁用。');
 for(const signal of ['SIGINT','SIGTERM'])process.once(signal,async()=>{await vite.close();backend.close(()=>process.exit(0))});
}
start().catch(error=>{console.error(error.message);process.exit(1)});
