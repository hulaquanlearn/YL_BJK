const express=require('express'),multer=require('multer'),sharp=require('sharp'),crypto=require('node:crypto');
const {asyncHandler}=require('../utils'),M=require('../maintenance-records');
const S=require('../repair-scope');
const canUseKnowledge=user=>M.canAssist(user)&&user.featurePermissions?.knowledge!=='deny';
const {referenceInput,searchInput}=require('../maintenance-references');
const {correctionInput}=require('../maintenance-corrections');
const {allowed:canReadInspection}=require('../professional-inspection');
const upload=multer({storage:multer.memoryStorage(),limits:{files:4,fileSize:5*1024*1024,fields:1,fieldSize:40000},fileFilter:(_req,f,done)=>['image/jpeg','image/png','image/webp'].includes(f.mimetype)?done(null,true):done(Object.assign(new Error('照片只支持JPG、PNG或WebP'),{status:400}))}).array('photos',4);
function createRouter(store=require('../maintenance-records-store').createStore(require('../db').pool)){
 const router=express.Router();router.use((req,res,next)=>{res.set('Cache-Control','private, no-store');if(!req.user)return next(Object.assign(new Error('请先登录'),{status:401}));if(!M.canRead(req.user))return next(Object.assign(new Error('当前账号没有维修记录权限'),{status:403}));next()});
 if(store.standards)router.use('/standards',require('../maintenance-standards').createRouter(store.standards));
 router.get('/context',asyncHandler(async(req,res)=>res.json({success:true,data:{workshops:S.options(req.user),recentSites:M.canWrite(req.user)&&store.recentSites?await store.recentSites(req.user):[],canUseKnowledge:canUseKnowledge(req.user),canWrite:M.canWrite(req.user),canDelete:req.user.role==='admin',userId:String(req.user.id),period:M.period(),types:M.typesFor(S.workshop(req.user)),results:M.RESULTS,...M.locationOptions(S.workshop(req.user)),people:await store.candidates(req.user)}})));
 router.get('/',asyncHandler(async(req,res)=>res.json({success:true,data:await store.list(req.user,M.filter(req.query,req.user))})));
 router.get('/export',asyncHandler(async(req,res)=>{const f=M.filter(req.query,req.user),data=await store.list(req.user,f,true);res.attachment(`maintenance-${f.from}-${f.to}.xlsx`);res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(await require('../maintenance-records-export').workbook(data,f))}));
 router.get('/photos/:id',asyncHandler(async(req,res)=>{const p=await store.photo(M.id(req.params.id),req.user);res.type(p.mime).set('X-Content-Type-Options','nosniff').send(p.image)}));
 router.get('/references',asyncHandler(async(req,res)=>{
  if(!M.canWrite(req.user))M.fail(403,'当前账号没有维修参考权限');
  const workshopCode=S.workshop(req.user,req.query.workshopCode,true);
  if(!S.kinds(workshopCode).includes(req.query.type))M.fail(400,'当前车间不支持该维修类别');
  if(req.query.kind==='knowledge'&&(!canUseKnowledge(req.user)||workshopCode!=='qu_making'))M.fail(403,'无权使用该知识库');
  res.json({success:true,data:await store.findReferences({...searchInput(req.query),workshopCode})});
 }));
 const detailView=(user,{inspectionId,hasInspectionSource=Boolean(inspectionId),...data})=>({...data,canOpenOrder:Boolean(data.sourceOrderId&&S.allowed(user,'repair-orders')&&user.featureVisibility?.['repair-orders']!=='hide'),...(inspectionId&&user.featurePermissions?.['professional-inspection']!=='deny'&&canReadInspection(user)?{inspectionId}:{}),canCorrect:M.canEdit(user,data),canComplete:(data.result==='temporary'||hasInspectionSource&&data.result==='pending')&&M.canComplete(user,data)});
 router.patch('/:id/correction',express.json({limit:'64kb'}),asyncHandler(async(req,res)=>{
  if(!M.canWrite(req.user))M.fail(403,'仅维修参与人或管理员可更正记录');
  const data=await store.correct(req.user,M.id(req.params.id),correctionInput(req.body));
  res.json({success:true,data:detailView(req.user,data)});
 }));
 router.patch('/:id/complete',express.json({limit:'16kb'}),asyncHandler(async(req,res)=>{if(!M.canWrite(req.user))M.fail(403,'仅维修参与人或管理员可确认修复');const data=await store.complete(req.user,M.id(req.params.id),M.completionInput(req.body));res.json({success:true,data:detailView(req.user,data)})}));
 router.delete('/:id',asyncHandler(async(req,res)=>{
  if(req.user.role!=='admin')M.fail(403,'仅系统管理员可以删除记录');
  await store.remove(req.user,M.id(req.params.id));
  res.json({success:true});
 }));
 router.get('/:id',asyncHandler(async(req,res)=>res.json({success:true,data:detailView(req.user,await store.detail(M.id(req.params.id),req.user))})));
 router.post('/',(req,res,next)=>{if(!M.canWrite(req.user))return next(Object.assign(new Error('当前账号没有维修填写权限'),{status:403}));upload(req,res,e=>{if(e)return next(Object.assign(new Error(e.status?e.message:e.code==='LIMIT_FILE_SIZE'?'每张照片不能超过5MB':'最多4张照片，或填写内容超出长度限制'),{status:400}));next()})},asyncHandler(async(req,res)=>{let body;try{body=JSON.parse(req.body.payload)}catch{M.fail(400,'记录格式无效')}const data=M.input(body,req.user),files=req.files||[];if(data.inspectionId&&(data.workshopCode!=='qu_making'||req.user.featurePermissions?.['professional-inspection']==='deny'||!canReadInspection(req.user)))M.fail(403,'无权使用该点检来源');const references=referenceInput(body.references);if(references.some(r=>r.kind==='knowledge')&&(!canUseKnowledge(req.user)||data.workshopCode!=='qu_making'))M.fail(403,'无权使用该知识库');if(references.length)data.references=references;if(files.reduce((s,f)=>s+f.size,0)>12*1024*1024)M.fail(400,'照片总大小不能超过12MB');if(!Number.isInteger(body.photoCount)||body.photoCount!==files.length)M.fail(400,'照片未完整上传，请重新选择');const hash=crypto.createHash('sha256').update(JSON.stringify(data));const photos=[];for(const f of files){hash.update(String(f.buffer.length)+':').update(f.buffer);let image;try{image=await sharp(f.buffer,{limitInputPixels:30000000}).rotate().resize({width:1600,height:1600,fit:'inside',withoutEnlargement:true}).jpeg({quality:85}).toBuffer()}catch{M.fail(400,'照片损坏或像素过大，请更换图片')}if(image.length>3*1024*1024)M.fail(400,'照片压缩后仍过大');photos.push({image})}res.status(201).json({success:true,data:await store.save(req.user,data,photos,hash.digest('hex'))})}));return router;
}
module.exports={createRouter};
