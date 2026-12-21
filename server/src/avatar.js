const express=require('express');
const sharp=require('sharp');
const {ApiError,asyncHandler}=require('./utils');

async function ensureSchema(pool){
  await pool.query('CREATE TABLE IF NOT EXISTS app_user_avatars (user_id BIGINT UNSIGNED PRIMARY KEY, image MEDIUMBLOB NOT NULL, updated_at DATETIME NOT NULL, CONSTRAINT fk_avatar_user FOREIGN KEY (user_id) REFERENCES app_users(id) ON DELETE CASCADE) ENGINE=InnoDB');
}
async function normalize(value){
  if(typeof value!=='string'||value.length>400000||!/^[0-9A-Za-z+/]+={0,2}$/.test(value)) throw new ApiError(400,'头像文件无效或过大');
  const image=Buffer.from(value,'base64');
  if(image[0]!==255||image[1]!==216)throw new ApiError(400,'请选择有效照片');
  try{
    return await sharp(image,{limitInputPixels:1024*1024,failOn:'error'}).rotate().resize(320,320,{fit:'cover'}).jpeg({quality:86}).toBuffer();
  }catch{throw new ApiError(400,'头像无法读取，请换一张照片');}
}
function router(pool){
  const r=express.Router();
  r.use((req,res,next)=>{res.set('Cache-Control','private, no-store');next();});
  r.get('/',asyncHandler(async(req,res)=>{
    const [[row]]=await pool.query('SELECT image FROM app_user_avatars WHERE user_id=?',[req.user.id]);
    res.json({success:true,image:row?row.image.toString('base64'):''});
  }));
  r.put('/',asyncHandler(async(req,res)=>{
    const image=await normalize(req.body?.image);
    await pool.query('INSERT INTO app_user_avatars(user_id,image,updated_at) VALUES(?,?,UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE image=?,updated_at=UTC_TIMESTAMP()',[req.user.id,image,image]);
    res.json({success:true,image:image.toString('base64')});
  }));
  r.delete('/',asyncHandler(async(req,res)=>{
    await pool.query('DELETE FROM app_user_avatars WHERE user_id=?',[req.user.id]);
    res.json({success:true,image:''});
  }));
  return r;
}
module.exports={ensureSchema,normalize,router};
