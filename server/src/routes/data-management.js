const express=require('express'),{asyncHandler,ApiError}=require('../utils');
const fireMonths=require('../fire-month-recycle');
const {isBusinessArchive}=require('../business-record-archive');
function requireStorageAdmin(req,_res,next){if(req.user?.role!=='admin')return next(new ApiError(403,'仅系统管理员可管理资料'));next()}
function createRouter({pool=require('../db').pool,library=require('../robot-library').defaultLibrary,config=require('../config'),manager=require('../data-management').createManager({pool,library,config}),stockRecords=require('../stock-record-management').createStockRecordManager({pool})}={}){
 const router=express.Router();router.use(requireStorageAdmin);router.use((_req,res,next)=>{res.set('Cache-Control','private, no-store');next()});const ok=(res,data)=>res.json({success:true,data});
 router.get('/',asyncHandler(async(_req,res)=>ok(res,await manager.catalog())));
 router.get('/fire-months',asyncHandler(async(req,res)=>ok(res,await fireMonths.months(pool,req.user))));
 router.post('/fire-months/:month/preview',asyncHandler(async(req,res)=>ok(res,await fireMonths.preview(pool,req.user,req.params.month))));
 router.post('/fire-months/:month/clear',asyncHandler(async(req,res)=>ok(res,await fireMonths.clear(pool,req.user,req.params.month,req.body?.revision))));
 router.get('/stock-records/:kind',asyncHandler(async(req,res)=>ok(res,await stockRecords.list(req.user,req.params.kind,req.query))));
 router.post('/stock-records/:kind/batch/preview',asyncHandler(async(req,res)=>ok(res,await stockRecords.previewBatch(req.user,req.params.kind,req.body?.ids,req.body))));
 router.post('/stock-records/:kind/batch/delete',asyncHandler(async(req,res)=>{
  const data=await stockRecords.removeBatch(req.user,req.params.kind,req.body);
  if(req.params.kind==='stock_movements')return res.json({success:true,msg:`已将 ${data.deletedCount} 条流水移入回收记录`,data});
  if(isBusinessArchive(req.params.kind))return res.json({success:true,msg:`已将 ${data.deletedCount} 条记录移入回收`,data});
  res.json({success:true,msg:`已删除 ${data.deletedCount} 条备件及 ${data.inventoryIds.length} 条关联库存`,data});
 }));
 router.post('/stock-records/:kind/:id/delete-preview',asyncHandler(async(req,res)=>ok(res,await stockRecords.preview(req.user,req.params.kind,req.params.id,req.body))));
 router.delete('/stock-records/:kind/:id',asyncHandler(async(req,res)=>{
  const data=await stockRecords.remove(req.user,req.params.kind,req.params.id,req.body);
  const msg=req.params.kind==='stock_movements'?'已将此流水移入回收记录':isBusinessArchive(req.params.kind)?'已将此记录移入回收':`已删除备件及 ${data.inventoryIds.length} 条关联库存`;
  res.json({success:true,msg,data});
 }));
 router.get('/cleanup-items/:kind',asyncHandler(async(req,res)=>ok(res,await manager.cleanupItems(req.params.kind))));
 router.post('/cleanup-preview',asyncHandler(async(req,res)=>ok(res,await manager.preview(req.body.kind,req.user.id,req.body.ids))));
 router.delete('/cleanup-preview/:id',asyncHandler(async(req,res)=>ok(res,await manager.releasePreview(req.params.id,req.user.id))));
 router.post('/cleanup',asyncHandler(async(req,res)=>ok(res,await manager.cleanup(req.body.previewId,req.user.id))));
 router.delete('/robot/:id/analysis',asyncHandler(async(req,res)=>ok(res,await library.clearAnalysis(req.params.id,req.body.revision))));
 return router;
}
module.exports={createRouter};
