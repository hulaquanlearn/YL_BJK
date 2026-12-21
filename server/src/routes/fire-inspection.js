const express = require('express');
const multer = require('multer');
const sharp = require('sharp');
const crypto = require('node:crypto');
const { asyncHandler, parseJson } = require('../utils');
const F = require('../fire-inspection');
const S = require('../fire-store');
const Q = require('../fire-query');
const { recordsWorkbook, issuesWorkbook, createWorkbookCache } = require('../fire-records-export');
const { XLSX, exportEquipmentLedger, retireLedgerAssets } = require('../fire-equipment-ledger');
const { compareBusinessNames } = require('../business-order');
const R = require('../fire-recognition');
const { ensureCurrentPeriod } = require('../fire-period');
const { processPhoto } = require('../fire-photo-workflow');
const { parseFireWorkbook, validateFireImport, fireCorrectionWorkbook } = require('../fire-import');
function createRouter(pool = require('../db').pool, { recognize = R.recognizePhoto, photoConfig = R.configuration, now = () => new Date(), currentPeriod = ensureCurrentPeriod } = {}) {
 const router = express.Router(), ok = (res,data,status=200)=>res.status(status).json({success:true,data});
 const audit = (db,user,action,detail)=>db.query('INSERT INTO fire_admin_events(actor_id,action,detail_json) VALUES(?,?,?)',[user.id,action,JSON.stringify(detail)]);
 router.use(asyncHandler(async(req,res,next)=>{
  res.set('Cache-Control','no-store'); req.fireAccess=await F.loadFireAccess(req.user,pool);
  if(!req.fireAccess.canRead)F.fail(403,'当前账号未授权消防点检'); next();
 }));
 router.get('/bootstrap',asyncHandler(async(req,res)=>{
  const selectedPeriod=await currentPeriod(pool,req.user,req.fireAccess,now());
  const args=[],[areas]=await pool.query(`SELECT id,name FROM fire_areas WHERE active=1 AND ${S.scope(req.fireAccess,'id',args)} ORDER BY name`,args);
  const cycleArgs=[],[cycles]=await pool.query(`SELECT DISTINCT c.* FROM fire_cycles c JOIN fire_cycle_points cp ON cp.cycle_id=c.id WHERE ${S.scope(req.fireAccess,'cp.area_id',cycleArgs)} ORDER BY c.id DESC LIMIT 100`,cycleArgs);
  const periods=[selectedPeriod,...cycles.filter(c=>Number(c.id)!==selectedPeriod.id).map(Q.cycleView)];
  const sectionArgs=[],[sectionRows]=await pool.query(`SELECT DISTINCT section_name FROM fire_points WHERE active=1 AND section_name<>'' AND ${S.scope(req.fireAccess,'area_id',sectionArgs)} ORDER BY section_name`,sectionArgs);
  const result={sections:sectionRows.map(r=>r.section_name).sort(compareBusinessNames),areas:areas.map(a=>({id:Number(a.id),name:a.name})).sort((a,b)=>compareBusinessNames(a.name,b.name)||a.id-b.id),cycles:periods,currentPeriod:selectedPeriod,selectedCycleId:selectedPeriod.id,permissions:req.fireAccess,photoRecognition:R.capability(now(),photoConfig())};
  if(req.fireAccess.canManage){
   const [pendingImports]=await pool.query("SELECT id,filename,preview_json,created_at,expires_at FROM fire_imports WHERE status='pending' AND expires_at>UTC_TIMESTAMP() ORDER BY created_at DESC LIMIT 8");
   result.pendingImports=pendingImports.map(p=>({id:p.id,previewId:p.id,filename:p.filename,counts:parseJson(p.preview_json,{}).counts,createdAt:F.isoTime(p.created_at),expiresAt:F.isoTime(p.expires_at)}));
  }
  ok(res,result);
 }));
 router.get('/dashboard',asyncHandler(async(req,res)=>{const query={...req.query};if(!query.cycleId)query.cycleId=(await currentPeriod(pool,req.user,req.fireAccess,now())).id;ok(res,await Q.dashboard(pool,req.fireAccess,query));}));
 function recordQuery(req){
  const {from,to,...query}=req.query;
  const instant=now();
  return {...query,requiredMonth:F.beijingMonth(instant)};
 }
 router.get('/records',asyncHandler(async(req,res)=>ok(res,await Q.records(pool,req.fireAccess,recordQuery(req)))));
 router.get('/issues',asyncHandler(async(req,res)=>ok(res,await Q.issues(pool,req.fireAccess,req.query))));
 router.get('/points',asyncHandler(async(req,res)=>ok(res,await S.points(pool,req.fireAccess,req.query))));
 router.get('/ledger/export',asyncHandler(async(req,res)=>{
  const workbook = await exportEquipmentLedger(pool, req.fireAccess, req.query);
  res.set('Content-Disposition','attachment; filename="fire-inspection-ledger.xlsx"').type(XLSX).send(workbook);
 }));
 router.post('/ledger/batch-delete',asyncHandler(async(req,res)=>{
  ok(res,await retireLedgerAssets(pool,req.user,req.body?.assetIds,now()));
 }));
 router.get('/points/:id',asyncHandler(async(req,res)=>{
  const pointId=F.id(req.params.id),targetAssetId=req.query.assetId?F.id(req.query.assetId):null;let point,cycleId=req.query.cycleId?F.id(req.query.cycleId):null,assigned=false,cycle=null;
  if(!cycleId&&targetAssetId)cycleId=(await currentPeriod(pool,req.user,req.fireAccess,now())).id;
  if(cycleId){
   const [matching]=await pool.query('SELECT cp.*,c.status AS cycle_status,c.name AS cycle_name,c.deadline,c.inspection_month,c.created_at AS cycle_created_at FROM fire_cycle_points cp JOIN fire_cycles c ON c.id=cp.cycle_id WHERE cp.cycle_id=? AND cp.point_id=?',[cycleId,pointId]);
   if(matching.length){const cp=matching[0];F.assertArea(req.fireAccess,cp.area_id);point=S.inspectionPoint(parseJson(cp.snapshot_json,{}),await S.assetMappings(pool,cycleId,pointId));cycle=Q.cycleView({id:cycleId,name:cp.cycle_name,deadline:cp.deadline,status:cp.cycle_status,inspection_month:cp.inspection_month,created_at:cp.cycle_created_at});assigned=cp.cycle_status==='open';const [[r]]=await pool.query('SELECT r.id,r.result,r.actor_name,r.actual_checked_at FROM fire_records r WHERE r.cycle_id=? AND r.point_id=? AND r.archived_at IS NULL ORDER BY r.id DESC LIMIT 1',[cycleId,pointId]);Object.assign(point,{recordId:r?Number(r.id):null,lastResult:r?.result||null,lastCheckedAt:F.isoTime(r?.actual_checked_at),lastCheckedBy:r?.actor_name||''});}
   else {if(!req.fireAccess.canManage){const args=[cycleId],[visible]=await pool.query(`SELECT point_id FROM fire_cycle_points WHERE cycle_id=? AND ${S.scope(req.fireAccess,'area_id',args)} LIMIT 1`,args);if(!visible.length)F.fail(404,'点检月份不存在');}}
  }
  if(!point){point=S.inspectionPoint(await S.activePoint(pool,pointId));F.assertArea(req.fireAccess,point.areaId);}
  let targetAsset=targetAssetId?point.assets.find(a=>Number(a.id)===targetAssetId):null;
  if(targetAssetId&&!targetAsset){const current=await S.activePoint(pool,pointId);F.assertArea(req.fireAccess,current.areaId);const[[asset]]=await pool.query('SELECT * FROM fire_assets WHERE id=? AND point_id=?',[targetAssetId,pointId]);if(!asset)F.fail(404,'二维码器材不属于该点位');
   if(Number(asset.active)!==1&&!req.fireAccess.canManage){const args=[pointId,targetAssetId],[past]=await pool.query(`SELECT cp.snapshot_json FROM fire_cycle_points cp WHERE cp.point_id=? AND JSON_CONTAINS(cp.snapshot_json,JSON_OBJECT('id',?),'$.assets') AND ${S.scope(req.fireAccess,'cp.area_id',args)} ORDER BY cp.cycle_id DESC LIMIT 1`,args);if(!past.length)F.fail(404,'二维码器材不在授权范围');targetAsset=parseJson(past[0].snapshot_json,{}).assets?.find(a=>Number(a.id)===targetAssetId);}else targetAsset=F.assetRow(asset);
   targetAsset={...targetAsset,status:Number(asset.active)===0?'retired':targetAsset.status,inspectionStatus:'pending'};assigned=false;
  }
  const args=[pointId],recordConditions=['point_id=?','archived_at IS NULL',S.scope(req.fireAccess,'area_id',args)];if(targetAssetId){recordConditions.push('id IN (SELECT record_id FROM fire_record_assets WHERE asset_id=?)');args.push(targetAssetId);}
  const [records]=await pool.query(`SELECT id FROM fire_records WHERE ${recordConditions.join(' AND ')} ORDER BY id DESC LIMIT 100`,args);
  const [[current]]=await pool.query('SELECT area_id,section_name FROM fire_points WHERE id=?',[pointId]);
  point.sectionName=point.sectionName||current?.section_name||'';
  const draftArgs=[pointId,req.user.id];if(targetAssetId)draftArgs.push(targetAssetId);
  let canReadDrafts=await S.canPhotoPointAccess(pool,req.fireAccess,pointId,current?.area_id);if(targetAssetId&&canReadDrafts){try{await S.assertPhotoAssetAccess(pool,req.fireAccess,pointId,current?.area_id,targetAssetId);}catch(e){if(e.status!==403)throw e;canReadDrafts=false;}}
  const [drafts]=canReadDrafts?await pool.query(`SELECT id,asset_id,mime,filename,created_at FROM fire_photos WHERE point_id=? AND owner_id=? AND ${targetAssetId?'asset_id=?':'asset_id IS NULL'} AND record_id IS NULL AND issue_id IS NULL AND discarded_at IS NULL ORDER BY id`,draftArgs):[[]];
  const issues=await Q.pointIssues(pool,req.fireAccess,pointId);point.openIssueCount=issues.filter(i=>!cycleId||i.cycleId===cycleId).length;point.hasIssue=point.openIssueCount>0;
  const workOrder=assigned&&(!targetAssetId||point.assets.some(a=>Number(a.id)===targetAssetId))?{cycleId,cycleName:cycle.name,inspectionMonth:cycle.inspectionMonth,inspectionMonthSource:cycle.inspectionMonthSource,pointId,assetId:targetAssetId,status:targetAsset?targetAsset.inspectionStatus:point.status,asset:targetAsset,deadline:cycle.deadline}:null;
  const history=(await Promise.all(records.map(r=>S.record(pool,r.id,{includeArchived:false})))).filter(Boolean);
  ok(res,{point,assets:point.assets,targetAssetId,targetAsset,workOrder,dispatchStatus:workOrder?'assigned':'unassigned',cycleId,records:history,issues,draftPhotos:drafts.map(F.photoRow)});
 }));
 router.post('/areas',asyncHandler(async(req,res)=>{
  F.assertManager(req.fireAccess);const name=F.text(req.body.name,120);if(!name)F.fail(400,'请填写消防区域名称');
  const data=await F.transaction(pool,async db=>{const [r]=await db.query('INSERT INTO fire_areas(name) VALUES(?)',[name]);await audit(db,req.user,'area_created',{areaId:Number(r.insertId),name});return{id:Number(r.insertId),name};});ok(res,data,201);
 }));
 router.post('/points',asyncHandler(async(req,res)=>{
  F.assertManager(req.fireAccess);const point=await F.transaction(pool,async db=>{const point=await S.savePoint(db,req.user,req.body);await audit(db,req.user,'point_created',{point});return point;});ok(res,point,201);
 }));
 router.put('/points/:id',asyncHandler(async(req,res)=>{
  F.assertManager(req.fireAccess);const pointId=F.id(req.params.id),point=await F.transaction(pool,async db=>{const before=await S.activePoint(db,pointId,true);const point=await S.savePoint(db,req.user,req.body,pointId);await audit(db,req.user,'point_changed',{before,after:point});return point;});ok(res,point);
 }));
 const photoUpload=multer({storage:multer.memoryStorage(),limits:{fileSize:8*1024*1024,files:1,fields:2,fieldSize:1000}}).single('file');
 const cardUpload=multer({storage:multer.memoryStorage(),limits:{fileSize:8*1024*1024,files:3,fields:9,fieldSize:22000}}).array('photo',3);
 router.post('/photo-recognitions',(req,res,next)=>cardUpload(req,res,e=>e?next(new (require('../utils').ApiError)(400,'识别照片上传失败，请选择8MB以内的图片')):next()),asyncHandler(async(req,res)=>{
  if(req.body?.aiProvider&&req.body.aiProvider!=='deepseek')F.fail(400,'消防拍照识别使用默认服务，不支持选择模型');
  if(req.body?.aiProvider&&req.body.aiProvider!==(req.get('X-AI-Channel')||'deepseek'))F.fail(400,'AI通道选择不一致，请重新选择');
  const period=await currentPeriod(pool,req.user,req.fireAccess,now());
  const file=req.files?.length?{...req.files[0],views:req.files}:null;
  const result=await processPhoto(pool,req.user,file,{...req.body,cycleId:req.body.cycleId||period.id},{recognize,config:photoConfig(),now:now()});ok(res,result,result.status==='completed'?201:200);
 }));
 function receivePhoto(req,res,next){photoUpload(req,res,e=>e?next(new (require('../utils').ApiError)(400,'照片上传失败，请选择8MB以内的图片')):next());}
 router.post('/photos',receivePhoto,asyncHandler(async(req,res)=>{
  const pointId=F.id(req.body.pointId),assetId=req.body.assetId?F.id(req.body.assetId):null;if(!req.file)F.fail(400,'请选择现场照片');const point=await S.activePoint(pool,pointId);await S.assertPhotoPointAccess(pool,req.fireAccess,pointId,point.areaId);
  if(assetId)await S.assertPhotoAssetAccess(pool,req.fireAccess,pointId,point.areaId,assetId);
  let image;try{image=await sharp(req.file.buffer,{limitInputPixels:30000000}).rotate().resize({width:1600,height:1600,fit:'inside',withoutEnlargement:true}).jpeg({quality:82}).toBuffer();}catch{F.fail(400,'无法读取照片，请使用有效图片');}if(image.length>3*1024*1024)F.fail(400,'压缩后的照片仍过大');
  const saved=await F.transaction(pool,async db=>{
   const currentAccess=await F.loadFireAccess(req.user,db),current=await S.activePoint(db,pointId,true);await S.assertPhotoPointAccess(db,currentAccess,pointId,current.areaId);if(assetId)await S.assertPhotoAssetAccess(db,currentAccess,pointId,current.areaId,assetId);
   const [[usage]]=await db.query('SELECT COUNT(*) AS total,COALESCE(SUM(byte_size),0) AS bytes FROM fire_photos WHERE point_id=? AND owner_id=? AND record_id IS NULL AND issue_id IS NULL AND discarded_at IS NULL',[pointId,req.user.id]);
   if(Number(usage.total)>=24||Number(usage.bytes)+image.length>30*1024*1024)F.fail(400,'该点位待提交照片已达上限，请先完成提交');
   const filename=F.text(F.uploadFilename(req.file.originalname),180)||'现场照片.jpg',[r]=await db.query('INSERT INTO fire_photos(point_id,owner_id,asset_id,image,mime,filename,byte_size,created_at) VALUES(?,?,?,?,?,?,?,UTC_TIMESTAMP())',[pointId,req.user.id,assetId,image,'image/jpeg',filename,image.length]);return F.photoRow({id:r.insertId,asset_id:assetId,mime:'image/jpeg',filename});
  });ok(res,saved,201);
 }));
 router.get('/photos/:id',asyncHandler(async(req,res)=>{
  const [[photo]]=await pool.query('SELECT p.*,r.area_id AS record_area,i.area_id AS issue_area,fp.area_id AS point_area FROM fire_photos p LEFT JOIN fire_records r ON r.id=p.record_id LEFT JOIN fire_issues i ON i.id=p.issue_id JOIN fire_points fp ON fp.id=p.point_id WHERE p.id=?',[F.id(req.params.id)]);
  if(!photo)F.fail(404,'照片不存在');if(photo.discarded_at)F.fail(410,'照片已撤回');
  if(photo.record_id||photo.issue_id)F.assertArea(req.fireAccess,photo.record_area||photo.issue_area);
  else{if(Number(photo.owner_id)!==Number(req.user.id))F.fail(403,'未提交照片仅上传人可查看');await S.assertPhotoPointAccess(pool,req.fireAccess,photo.point_id,photo.point_area);if(photo.asset_id)await S.assertPhotoAssetAccess(pool,req.fireAccess,photo.point_id,photo.point_area,photo.asset_id);}
  res.set('X-Content-Type-Options','nosniff').type(photo.mime).send(photo.image);
 }));
 router.post('/photos/:id/discard',asyncHandler(async(req,res)=>{
  const photoId=F.id(req.params.id);await F.transaction(pool,async db=>{
   const [[photo]]=await db.query('SELECT p.*,fp.area_id FROM fire_photos p JOIN fire_points fp ON fp.id=p.point_id WHERE p.id=? FOR UPDATE',[photoId]);
   if(!photo)F.fail(404,'照片不存在');const access=await F.loadFireAccess(req.user,db);await S.assertPhotoPointAccess(db,access,photo.point_id,photo.area_id);if(photo.asset_id)await S.assertPhotoAssetAccess(db,access,photo.point_id,photo.area_id,photo.asset_id);
   if(Number(photo.owner_id)!==Number(req.user.id))F.fail(403,'只能撤回本人待提交照片');if(photo.record_id||photo.issue_id)F.fail(409,'已提交照片是历史凭证，不能撤回');
   await db.query('UPDATE fire_photos SET discarded_at=COALESCE(discarded_at,UTC_TIMESTAMP()) WHERE id=?',[photoId]);await audit(db,req.user,'draft_photo_discarded',{photoId,pointId:Number(photo.point_id)});
  });ok(res,{id:photoId,discarded:true});
 }));
 router.post('/points/:id/records',(_req,res)=>res.status(410).json({success:false,msg:'请先拍照识别本月检查表，再确认未识别的结果并保存'}));
 router.put('/issues/:id',(_req,res)=>res.status(410).json({success:false,msg:'异常记录仅供查看'}));
 const workbookUpload=multer({storage:multer.memoryStorage(),limits:{fileSize:12*1024*1024,files:1,fields:1}}).single('file');
 router.post('/import/preview',(req,res,next)=>{try{F.assertManager(req.fireAccess);}catch(e){return next(e);}workbookUpload(req,res,e=>e?next(new (require('../utils').ApiError)(400,'台账上传失败，请使用12MB以内的xlsx文件')):next());},asyncHandler(async(req,res)=>{
  if(!req.file||!req.file.originalname.toLowerCase().endsWith('.xlsx'))F.fail(400,'请选择xlsx消防台账');
  const [[pending]]=await pool.query("SELECT COUNT(*) AS total FROM fire_imports WHERE status='pending' AND expires_at>UTC_TIMESTAMP()");if(Number(pending.total)>=8)F.fail(429,'待确认导入较多，请先核对现有预览');
  const parsed=await parseFireWorkbook(req.file.buffer),previewId=crypto.randomUUID(),filename=F.text(F.uploadFilename(req.file.originalname),180),expiresAt=new Date(Date.now()+7*86400000);
  await validateFireImport(pool,parsed);
  await pool.query('INSERT INTO fire_imports(id,owner_id,filename,file_hash,source,preview_json,expires_at,status,created_at) VALUES(?,?,?,?,?,?,?,?,UTC_TIMESTAMP())',[previewId,req.user.id,filename,parsed.fileHash,req.file.buffer,JSON.stringify(parsed),F.dbTime(expiresAt),parsed.counts.ready?'pending':'review']);
  ok(res,{previewId,filename,...parsed,fileHash:undefined,expiresAt:expiresAt.toISOString()});
 }));
 router.get('/import/:id',asyncHandler(async(req,res)=>{
  F.assertManager(req.fireAccess);const [[preview]]=await pool.query('SELECT id,filename,preview_json,status,expires_at,result_json FROM fire_imports WHERE id=?',[F.text(req.params.id,80)]);if(!preview)F.fail(404,'导入预览不存在');
  const data=parseJson(preview.preview_json,{});
  if(preview.status==='pending') {
   data.legacy=data.counts?.ready===undefined;
   await validateFireImport(pool,data);
  }
  ok(res,{previewId:preview.id,filename:preview.filename,...data,status:preview.status,expiresAt:F.isoTime(preview.expires_at),result:parseJson(preview.result_json,null),fileHash:undefined});
 }));
 router.get('/import/:id/corrections',asyncHandler(async(req,res)=>{
  F.assertManager(req.fireAccess);
  const [[saved]]=await pool.query('SELECT preview_json,status FROM fire_imports WHERE id=? AND expires_at>UTC_TIMESTAMP()',[F.text(req.params.id,80)]);
  if(!saved)F.fail(404,'预览不存在或已过期，请重新上传');
  const data=parseJson(saved.preview_json,{});
  if(saved.status==='pending'){
   data.legacy=data.counts?.ready===undefined;
   await validateFireImport(pool,data);
  }
  res.set('Content-Disposition','attachment; filename="fire-corrections.xlsx"').type(XLSX).send(await fireCorrectionWorkbook(data));
 }));
 router.post('/import/commit',asyncHandler(async(req,res)=>{
  F.assertManager(req.fireAccess);const previewId=F.text(req.body.previewId,80);
  const result=await F.transaction(pool,async db=>{
   const [[saved]]=await db.query('SELECT * FROM fire_imports WHERE id=? FOR UPDATE',[previewId]);
   if(!saved)F.fail(409,'导入预览不存在，请重新上传核对');if(saved.status==='committed')return parseJson(saved.result_json,{});
   if(new Date(F.isoTime(saved.expires_at))<Date.now())F.fail(409,'导入预览已过期，请重新上传核对');
   const preview={...parseJson(saved.preview_json,{}),filename:saved.filename};
   preview.legacy=preview.counts?.ready===undefined;
   await validateFireImport(db,preview,true);
   let selected=null;
   if(req.body.selectedSourceKeys!==undefined){if(!Array.isArray(req.body.selectedSourceKeys)||req.body.selectedSourceKeys.length>5000)F.fail(400,'导入行选择无效');selected=new Set(req.body.selectedSourceKeys);if(!selected.size||[...selected].some(k=>typeof k!=='string'||!preview.rows.some(r=>r.sourceKey===k)))F.fail(400,'请选择预览内的有效台账行');}
   const summary={imported:0,skipped:0,areasCreated:0,pointsCreated:0,assetsCreated:0},areaMap=new Map();
   for(const row of preview.rows){
    if(selected&&!selected.has(row.sourceKey)){summary.skipped++;continue;}
    if(row.completedHere||row.issues.length){summary.skipped++;continue;}
    let areaId=areaMap.get(row.area);if(!areaId){const [[area]]=await db.query('SELECT id FROM fire_areas WHERE name=? FOR UPDATE',[row.area]);if(area)areaId=Number(area.id);else{const[r]=await db.query('INSERT INTO fire_areas(name) VALUES(?)',[row.area]);areaId=Number(r.insertId);summary.areasCreated++;}areaMap.set(row.area,areaId);}
    const point=await S.savePoint(db,req.user,{areaId,sectionName:row.sectionName||'',code:row.pointCode,name:row.location||`${row.name}${row.code?' '+row.code:''}`,location:row.location,assets:[{type:row.type,code:row.code,name:row.name,spec:row.spec,quantity:row.quantity,status:row.status,notes:row.notes,manufacturedDate:row.manufacturedDate,manufacturer:row.manufacturer,source:{...row.source,filename:preview.filename}}]},null,row.sourceKey);summary.imported++;summary.pointsCreated++;summary.assetsCreated+=point.assets.length;row.completedHere=row.alreadyImported=true;
   }
   summary.remainingRows=preview.rows.filter(r=>!r.alreadyImported&&!r.issues.length).length;
   summary.rejected=preview.counts.rejected;
   preview.counts.ready=summary.remainingRows;
   await audit(db,req.user,'workbook_imported',{previewId,filename:preview.filename,fileHash:preview.fileHash,counts:preview.counts,warnings:preview.warnings,summary});
   await db.query("UPDATE fire_imports SET preview_json=?,status=?,result_json=? WHERE id=?",[JSON.stringify(preview),summary.remainingRows?'pending':'committed',JSON.stringify(summary),previewId]);return summary;
  },{serializeImport:true});ok(res,result,201);
 }));
 let activeFireExports = 0;
 const fireExportCache = createWorkbookCache();
 function exportWorkbook({filename, readRows, readPhotoIndex, streamPhotos, buildWorkbook, canCache}) {
  return asyncHandler(async(req,res)=>{
  if (res.destroyed) return;
  const controller = new AbortController(), { signal } = controller;
  const disconnect = () => controller.abort();
  res.once('close', disconnect);
  let active = false;
  try {
   const filters = readRows===Q.recordsForExport ? recordQuery(req) : req.query;
   const rows = await readRows(pool, req.fireAccess, filters, signal);
   signal.throwIfAborted();
   if(req.query.assetState==='pending' && readRows===Q.recordsForExport){
     const file=await require('../fire-records-export').pendingWorkbook(rows);
     signal.throwIfAborted();
     return res.set('Content-Disposition','attachment; filename="fire-pending.xlsx"').type(XLSX).send(file);
   }
   const photos = await readPhotoIndex(pool, req.fireAccess, rows, signal);
   signal.throwIfAborted();
   const cacheable = canCache(rows, photos);
   const scope = req.fireAccess.canManage ? 'all' : [...req.fireAccess.areaIds].sort((a,b)=>a-b);
   const key = cacheable ? crypto.createHash('sha256').update(JSON.stringify([filename,scope,rows,photos])).digest('hex') : '';
   let workbook = cacheable && fireExportCache.get(key);
   if (!workbook) {
    if (activeFireExports >= 2) F.fail(429,'有其他消防点检表格正在生成，请稍后重试');
    activeFireExports++;
    active = true;
    const stats = {};
    workbook = await buildWorkbook(rows, streamPhotos(pool, req.fireAccess, rows, signal, photos), signal, stats);
    signal.throwIfAborted();
    if (cacheable && !stats.unreadablePhotos) fireExportCache.set(key,workbook);
   }
   signal.throwIfAborted();
   res.set('Content-Disposition',`attachment; filename="${filename}"`).type(XLSX).send(workbook);
  } catch (error) {
   if (!signal.aborted) throw error;
  } finally {
   if (active) activeFireExports--;
   res.off('close', disconnect);
  }
  });
 }
 router.get('/records/export', exportWorkbook({
  filename:'fire-inspection-records.xlsx', readRows:Q.recordsForExport, readPhotoIndex:Q.listRecordPhotosForExport,
  streamPhotos:Q.recordPhotosForExport, buildWorkbook:recordsWorkbook,
  canCache:(rows,photos)=>photos.length > 0 && photos.length === rows.reduce((sum,record)=>sum+record.photoCount,0)
 }));
 router.get('/issues/export', exportWorkbook({
  filename:'fire-issue-records.xlsx', readRows:Q.issuesForExport, readPhotoIndex:Q.listIssuePhotosForExport,
  streamPhotos:Q.issuePhotosForExport, buildWorkbook:issuesWorkbook, canCache:(_rows,photos)=>photos.length > 0
 }));
 return router;
}
module.exports={createRouter};
