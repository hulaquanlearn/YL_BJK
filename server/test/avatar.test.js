const test=require('node:test');
const assert=require('node:assert/strict');
const sharp=require('sharp');
const avatar=require('../src/avatar');
test('private avatar validates JPEG, strips metadata, uses square 320px output and rejects oversized bytes',async()=>{
 const pic=await sharp({create:{width:452,height:270,channels:3,background:'#336699'}}).withMetadata().jpeg().toBuffer();
 const saved=await avatar.normalize(pic.toString('base64'));
 const meta=await sharp(saved).metadata();
 assert.equal(meta.width,320);assert.equal(meta.height,320);assert.equal(meta.format,'jpeg');assert.equal(meta.exif,undefined);
 for(const bad of ['!!!!','a'.repeat(400001),Buffer.from('<svg/>').toString('base64'),'/9gA'])await assert.rejects(avatar.normalize(bad),{status:400});
});
test('avatar belongs only to the current account, reset leaves the other account intact',async()=>{
 const saved=new Map();
 const r=avatar.router({async query(sql,[id,image]){
   if(sql.startsWith('SELECT'))return [saved.has(id)?[{image:saved.get(id)}]:[]];
   if(sql.startsWith('DELETE'))saved.delete(id);else saved.set(id,image);
 }});
 const call=(method,id,body={})=>new Promise((resolve,reject)=>{
   const h=r.stack.find(x=>x.route?.methods[method]).route.stack[0].handle;
   h({user:{id},body,query:{id:29}},{json:resolve},reject);
 });
 const image=(await sharp({create:{width:48,height:48,channels:3,background:'red'}}).jpeg().toBuffer()).toString('base64');
 const first=await call('put',18,{image,id:29});
 assert.ok(first.image);assert.equal((await call('get',29)).image,'');
 await call('delete',29);assert.equal((await call('get',18)).image,first.image);
 await call('delete',18);assert.equal((await call('get',18)).image,'');
});
