const express=require('express'),multer=require('multer'),sharp=require('sharp'),crypto=require('node:crypto');
const {asyncHandler}=require('../utils'),M=require('../professional-inspection');
const upload=multer({storage:multer.memoryStorage(),limits:{files:4,fileSize:5*1024*1024,fields:1,fieldSize:40000},fileFilter:(_req,f,done)=>['image/jpeg','image/png','image/webp'].includes(f.mimetype)?done(null,true):done(Object.assign(new Error('仅支持JPG、PNG或WebP照片'),{status:400}))}).array('photos',4);
function createRouter(store=require('../professional-inspection-store').createStore(require('../db').pool)){
 const r=express.Router();r.use((req,res,next)=>{res.set('Cache-Control','private, no-store');if(!req.user)return next(Object.assign(new Error('请先登录'),{status:401}));if(!M.allowed(req.user))return next(Object.assign(new Error('专业点检仅供制曲车间维修人员及指定账号使用'),{status:403}));next()});
 r.get('/context',(req,res)=>res.json({success:true,data:{canDelete:req.user.role==='admin',workshops:Object.entries(M.WORKSHOPS).filter(([code])=>req.user.role==='admin'||code===M.assigned(req.user)).map(([code,name])=>({code,name})),specialties:M.SPECIALTIES,workshopCode:M.assigned(req.user),...M.locationOptions()}}));
 r.get('/',asyncHandler(async(req,res)=>res.json({success:true,data:await store.list(req.user,M.filter(req.query,req.user))})));
 r.get('/export',asyncHandler(async(req,res)=>{const f=M.filter(req.query,req.user),d=await store.list(req.user,f,true);res.attachment('professional-inspection-'+f.from+'-'+f.to+'.xlsx').type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(await require('../professional-inspection-export').workbook(d,f))}));
 r.get('/photos/:id',asyncHandler(async(req,res)=>{const p=await store.photo(req.user,M.id(req.params.id));res.type(p.mime).set('X-Content-Type-Options','nosniff').send(p.image)}));
 r.delete('/:id',asyncHandler(async(req,res)=>{
  if(req.user.role!=='admin')M.fail(403,'仅系统管理员可以删除记录');
  await store.remove(req.user,M.id(req.params.id));
  res.json({success:true});
 }));
 r.get('/:id',asyncHandler(async(req,res)=>res.json({success:true,data:await store.detail(req.user,M.id(req.params.id))})));
 r.post('/',(req,res,next)=>upload(req,res,e=>{if(e)return next(Object.assign(new Error(e.status?e.message:e.code==='LIMIT_FILE_SIZE'?'每张照片不能超过5MB':'最多4张照片，或内容超出限制'),{status:400}));next()}),asyncHandler(async(req,res)=>{let b;try{b=JSON.parse(req.body.payload)}catch{M.fail(400,'提交格式无效')}const d=M.input(b,req.user),files=req.files||[];if(!files.length)M.fail(400,'请至少拍摄一张问题照片');if(!Number.isInteger(b.photoCount)||b.photoCount!==files.length)M.fail(400,'照片未完整上传');if(files.reduce((n,f)=>n+f.size,0)>12*1024*1024)M.fail(400,'照片合计不能超过12MB');const hash=crypto.createHash('sha256').update(JSON.stringify(d)),photos=[];for(const f of files){hash.update(String(f.buffer.length)+':').update(f.buffer);let image;try{image=await sharp(f.buffer,{limitInputPixels:30000000}).rotate().resize({width:1600,height:1600,fit:'inside',withoutEnlargement:true}).jpeg({quality:85}).toBuffer()}catch{M.fail(400,'照片损坏或像素过大，请重新拍摄')}if(image.length>3*1024*1024)M.fail(400,'照片压缩后仍过大');photos.push({image})}res.status(201).json({success:true,data:await store.save(req.user,d,photos,hash.digest('hex'))})}));return r;
}
module.exports={createRouter};
