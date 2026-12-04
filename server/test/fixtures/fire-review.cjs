'use strict';
const {recordsWorkbook}=require('../../src/fire-records-export');
const {asyncHandler}=require('../../src/utils');
// Explicit opt-in UI evidence only. Never imported by production app.js.
async function mountFireReview(app,{users,accounts}){
 const express=require('express'),S=require('../../src/fire-store'),R=require('../../src/fire-recognition'),C=require('../../src/fire-photo-confirmation'),router=express.Router();
 const now=new Date().toISOString(),month=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit'}).format(new Date());
 const areas=[{id:1,name:'【本地合成】三车间'},{id:2,name:'【本地合成】六车间'}];
 const cycle={id:1,name:'【本地合成】'+month+'月消防点检',status:'open',automatic:true,createdAt:now,deadline:null,inspectionMonth:month};
 const admin={canRead:true,canManage:true,areaIds:[]};
 for(const u of users)u.fireAccess=['admin','raw_grain'].includes(u.role)?admin:u.role==='viewer'&&u.staffWorkshopCode==='raw_grain'?{canRead:true,canManage:false,areaIds:[1,2]}:[11,12].includes(u.id)?{canRead:true,canManage:false,areaIds:[u.id===11?1:2]}:{canRead:false,canManage:false,areaIds:[]};
 accounts.fire_empty=999;users.push({id:999,name:'【本地合成】首次设置',username:'fire_empty',role:'admin',enabled:true,fireAccess:admin});
 const points=Array.from({length:12},(_,i)=>({id:i+1,areaId:i<7?1:2,areaName:areas[i<7?0:1].name,code:'P-'+String(i+1).padStart(3,'0'),name:'【合成】'+(i+1)+'号消防点',location:'东侧通道'+(i+1)+'号',building:'合成厂房',floor:'1层',room:'',revision:1,assets:Array.from({length:i===0?2:1},(_,j)=>({id:(i+1)*10+j,type:i%4===3?'hydrant':'extinguisher',code:(i%4===3?'X':'')+String((i+1)*10+j).padStart(3,'0'),name:i%4===3?'室内消火栓':'干粉灭火器',spec:'4kg',quantity:1,status:'active',source:null}))}));
 let next=10;const records=[],issues=[];
 const image=await require('sharp')({create:{width:800,height:500,channels:3,background:'#f1f6f2'}}).composite([{input:Buffer.from('<svg width="800" height="500"><rect x="85" y="55" width="630" height="390" rx="20" fill="white"/><text x="130" y="145" font-size="32" fill="#26764f">SYNTHETIC FIRE INSPECTION</text><text x="130" y="225" font-size="26" fill="#333">Local UI verification material only</text><text x="130" y="310" font-size="26" fill="#26764f">Device / inspector / time recorded</text></svg>')}]).jpeg().toBuffer();
 const photo=(id,assetId)=>({id,assetId,filename:'【合成】检查卡.jpg',mime:'image/jpeg',url:'/api/fire-inspection/photos/'+id,createdAt:now});
 for(const p of points.slice(0,5)){
  const selected=p.id===1?[p.assets[0]]:p.assets,abnormal=p.id===2;
  const r={id:next++,pointId:p.id,cycleId:1,cycleName:cycle.name,actorId:p.id%2?11:12,actorName:p.id%2?'【合成】张师傅':'【合成】李师傅',actualCheckedAt:now,submittedAt:now,backfillReason:'',result:abnormal?'abnormal':'normal',remark:abnormal?'【合成】箱身锈蚀，待整改':'',pointSnapshot:JSON.parse(JSON.stringify(p)),items:selected.map(a=>({assetId:a.id,result:abnormal?'abnormal':'normal',remark:abnormal?'箱身锈蚀':'',assetSnapshot:a})),targetAssetId:selected.length===1?selected[0].id:null,assetIds:selected.map(a=>a.id),photos:[photo(next,selected[0].id)]};
  if(!abnormal)r.pointSnapshot.recognition={source:'ai_photo',deviceCode:selected[0].code,deviceType:selected[0].type,year:Number(month.slice(0,4)),month:Number(month.slice(5)),recognizedAt:now,result:'normal',checks:require('../../src/fire-recognition').CHECKS[selected[0].type].map(([key,name])=>({key,name,mark:'√',result:'normal'}))};
  records.push(r);if(abnormal)issues.push({id:1,pointId:p.id,areaId:p.areaId,recordId:r.id,cycleId:1,cycleName:cycle.name,status:'open',remark:r.remark,createdAt:now,pointSnapshot:r.pointSnapshot,assets:selected,actorName:r.actorName,actualCheckedAt:now,photos:r.photos,events:[{id:1,action:'created',actorId:12,actorName:r.actorName,createdAt:now,remark:r.remark,photos:[]}]});
 }
 const visible=req=>req.user.id===999?[]:points.filter(p=>req.user.fireAccess.canManage||req.user.fireAccess.areaIds.includes(p.areaId));
 const state=p=>{const rr=records.filter(r=>r.pointId===p.id),mappings=rr.flatMap(r=>r.items.map(a=>({assetId:a.assetId,recordId:r.id,result:a.result,actor_name:r.actorName,actual_checked_at:r.actualCheckedAt})));return {...S.inspectionPoint(p,mappings),hasIssue:issues.some(i=>i.pointId===p.id&&i.status!=='closed'),openIssueCount:issues.filter(i=>i.pointId===p.id&&i.status!=='closed').length,lastCheckedAt:rr.at(-1)?.actualCheckedAt||null,lastCheckedBy:rr.at(-1)?.actorName||''}};
 const page=(rows,q)=>{const p=Number(q.page)||1,size=Number(q.pageSize)||30;return {items:rows.slice((p-1)*size,p*size),total:rows.length,page:p,pageSize:size}};
 const ok=(res,data)=>res.json({success:true,data});
 router.use((req,res,next)=>req.user.fireAccess.canRead?next():res.status(403).json({success:false,msg:'未授权消防区域'}));
 router.get('/bootstrap',(req,res)=>ok(res,{areas:areas.filter(a=>req.user.fireAccess.canManage||req.user.fireAccess.areaIds.includes(a.id)),cycles:[cycle],selectedCycleId:1,currentPeriod:cycle,permissions:req.user.fireAccess,users:req.user.fireAccess.canManage?users.map(u=>({id:u.id,displayName:u.name,username:u.username||'preview',enabled:true})):[],members:[{userId:11,areaIds:[1]},{userId:12,areaIds:[2]}],pendingImports:req.user.fireAccess.canManage?[{id:'synthetic-preview',filename:'【合成】消防台账.xlsx',counts:{rows:3,warningCount:2},expiresAt:now}]:[],photoRecognition:{enabled:true,model:'deepseek-flash',periodMonth:month,version:R.VERSION}}));
 router.get('/dashboard',(req,res)=>{const pp=visible(req).map(state),rr=records.filter(r=>pp.some(p=>p.id===r.pointId));const counts=list=>{const totalAssets=list.reduce((n,p)=>n+p.assets.length,0),checkedAssets=list.reduce((n,p)=>n+(p.checkedAssetCount||0),0);return {totalAssets,checkedAssets,pendingAssets:totalAssets-checkedAssets,progress:totalAssets?Math.round(checkedAssets*100/totalAssets):0,totalPoints:list.length,checkedPoints:list.filter(p=>p.status==='checked').length,pendingPoints:list.filter(p=>p.status!=='checked').length,abnormalPoints:list.filter(p=>p.hasIssue).length,openIssues:list.reduce((n,p)=>n+p.openIssueCount,0)}};ok(res,{cycle,dispatchStatus:'assigned',overall:counts(pp),areas:areas.filter(a=>pp.some(p=>p.areaId===a.id)).map(a=>({...counts(pp.filter(p=>p.areaId===a.id)),areaId:a.id,name:a.name,lastCheckedAt:rr.at(-1)?.actualCheckedAt,lastCheckedBy:rr.at(-1)?.actorName}))})});
 router.get('/points',(req,res)=>{let rows=S.searchPoints(visible(req).map(state),req.query);const stats={total:rows.length,pending:rows.filter(p=>p.status!=='checked').length,checked:rows.filter(p=>p.status==='checked').length,abnormal:rows.filter(p=>p.hasIssue).length};if(req.query.status)rows=rows.filter(p=>req.query.status==='abnormal'?p.hasIssue:p.status===req.query.status);ok(res,{items:rows,stats,cycle})});
 router.get('/points/:id',(req,res)=>{const p=visible(req).find(p=>String(p.id)===req.params.id);if(!p)return res.status(404).json({success:false,msg:'点位不在授权范围'});const point=state(p),target=point.assets.find(a=>String(a.id)===req.query.assetId);ok(res,{point,assets:point.assets,targetAssetId:target?.id||null,targetAsset:target||null,dispatchStatus:'assigned',cycleId:1,workOrder:{cycleId:1,pointId:p.id,assetId:target?.id||null,status:target?.inspectionStatus||point.status,cycleName:cycle.name},records:records.filter(r=>r.pointId===p.id),issues:issues.filter(i=>i.pointId===p.id),draftPhotos:[]})});
 const matchingRecords=req=>{
  const ids=new Set(visible(req).map(p=>p.id)),q=req.query;
  return records.filter(r=>ids.has(r.pointId) && (!q.cycleId||Number(q.cycleId)===r.cycleId)
   && (!q.areaId||Number(q.areaId)===r.pointSnapshot.areaId) && (!q.sectionName||q.sectionName===r.pointSnapshot.sectionName)
   && (!q.result||q.result===r.result) && (!q.actorId||Number(q.actorId)===r.actorId)
   && (!q.type||r.items.some(item=>item.assetSnapshot.type===q.type)) && (!q.q||JSON.stringify(r).includes(q.q))
   && (!q.from||Date.parse(r.actualCheckedAt)>=Date.parse(q.from+'T00:00:00+08:00'))
   && (!q.to||Date.parse(r.actualCheckedAt)<Date.parse(q.to+'T00:00:00+08:00')+86400000));
 };
 router.get('/records',(req,res)=>ok(res,page(matchingRecords(req),req.query)));
 router.get('/records/export',asyncHandler(async(req,res)=>{
  const rows=matchingRecords(req).map(record=>({...record,photoCount:record.photos.length}));
  const photos=rows.flatMap(record=>record.photos.map(photo=>({id:photo.id,record_id:record.id,asset_id:photo.assetId,filename:photo.filename,image})));
  res.set('Cache-Control','no-store').attachment('fire-inspection-records.xlsx').send(await recordsWorkbook(rows,photos));
 }));
 router.get('/issues',(req,res)=>{let rows=issues.filter(i=>visible(req).some(p=>p.id===i.pointId));if(req.query.areaId)rows=rows.filter(i=>String(i.areaId)===req.query.areaId);if(req.query.status==='pending')rows=rows.filter(i=>i.status!=='closed');else if(req.query.status&&req.query.status!=='all')rows=rows.filter(i=>i.status===req.query.status);ok(res,page(rows,req.query))});
 router.get('/photos/:id',(_req,res)=>res.type('jpeg').send(image));
 const imported=new Set(),importRows=Array.from({length:3},(_,i)=>({sourceKey:'synthetic-row-'+i,sheet:'灭火器',row:i+2,area:areas[0].name,location:'【合成】核对位置'+i,code:i?'E912':'E911',type:'extinguisher',quantity:1,warnings:i?['【合成】编码重复，请核对是否为不同实物']:[]}));
 router.get('/import/:id',(_req,res)=>ok(res,{previewId:'synthetic-preview',filename:'【合成】消防台账.xlsx',status:imported.size===3?'committed':'pending',counts:{rows:3,warningCount:2},rows:importRows.map(r=>({...r,alreadyImported:imported.has(r.sourceKey)})),warnings:importRows.slice(1).map(r=>({sheet:r.sheet,row:r.row,code:'duplicate_code',message:r.warnings[0]})),expiresAt:now}));
 router.post('/import/commit',require('express').json(),(req,res)=>{for(const key of req.body.selectedSourceKeys||[])imported.add(key);ok(res,{pointsCreated:req.body.selectedSourceKeys.length,assetsCreated:req.body.selectedSourceKeys.length,remainingRows:3-imported.size,skipped:0})});
 const pendingRecognitions=new Map();
 router.post('/photo-recognitions',require('multer')({storage:require('multer').memoryStorage(),limits:{fileSize:8*1024*1024}}).array('photo',3),(req,res)=>{
  const target=visible(req).flatMap(p=>p.assets.map(a=>({p,a}))).find(({p,a})=>req.body.assetId&&a.id===Number(req.body.assetId)&&p.id===Number(req.body.pointId)),type=target?.a.type||'extinguisher';
  const choices=visible(req).flatMap(p=>p.assets.filter(a=>a.type===type&&(!req.body.pointId||p.id===Number(req.body.pointId))&&(!req.body.assetId||a.id===Number(req.body.assetId))).map(a=>({assetId:a.id,pointId:p.id,deviceCode:a.code,areaName:p.areaName,location:p.location})));
  if(!req.body.confirmationToken){
   const suggested=choices.find(c=>!records.some(r=>r.items.some(i=>i.assetId===c.assetId)))||choices[0],token=require('crypto').randomUUID();
   const recognition=R.validateRecognition({cardCount:1,cardComplete:true,deviceCode:suggested?.deviceCode||'',deviceType:type,typeConfidence:.99,codeConfidence:.99,month:Number(month.slice(5)),rowLabel:Number(month.slice(5))+'月',checks:R.CHECKS[type].map(([key,name],i)=>({key,name,mark:i===2||i===3?'unclear':'√',confidence:i===2||i===3?.3:.99,note:i===2||i===3?'【本地合成】模拟本格未识别，请人工确认':''})),concerns:[]},month);
   pendingRecognitions.set(token,{actorId:req.user.id,recognition});return ok(res,{status:'awaiting_confirmation',confirmationToken:token,recognition,candidates:choices,message:'【本地合成】本月行已确认，模拟个别结果未识别；不调用真实模型，不写生产数据'});
  }
  const preview=pendingRecognitions.get(req.body.confirmationToken),chosen=choices.find(c=>c.assetId===Number(req.body.confirmedAssetId)&&c.deviceCode===req.body.deviceCode);
  if(!preview||preview.actorId!==req.user.id||!chosen)return res.status(409).json({success:false,msg:'合成核对信息无效'});
  let correction,checkConfirmations,recognition=JSON.parse(JSON.stringify(preview.recognition));try{correction=C.corrections(req.body);checkConfirmations=C.confirmChecks(recognition,correction)}catch(e){return res.status(e.status||400).json({success:false,msg:e.message})}
  if(preview.saved){if(JSON.stringify(preview.input)!==JSON.stringify(correction))return res.status(409).json({success:false,msg:'本次合成记录已保存，不能重复修改'});return ok(res,preview.saved)}
  const p=points.find(p=>p.id===chosen.pointId),a=p.assets.find(a=>a.id===chosen.assetId);recognition={...recognition,deviceCode:chosen.deviceCode,location:req.body.location,confirmation:{actorId:req.user.id,confirmedAt:new Date().toISOString(),originalDeviceCode:preview.recognition.deviceCode,checks:checkConfirmations,ledgerLocation:chosen.location,input:correction}};
  const r={id:next++,pointId:p.id,cycleId:1,cycleName:cycle.name,actorId:req.user.id,actorName:req.user.displayName||req.user.name||'【合成】点检员',actualCheckedAt:now,submittedAt:now,result:recognition.result,remark:'【本地合成】拍照后人工确认保存',pointSnapshot:{...p,location:req.body.location,recognition},items:[{assetId:a.id,result:recognition.result,assetSnapshot:a}],recognition,photos:[photo(next,a.id)]};records.push(r);
  if(recognition.result==='abnormal'){const remark='【本地合成】'+recognition.checks.filter(c=>c.result==='abnormal').map(c=>c.name+'×').join('、');issues.push({id:Math.max(0,...issues.map(i=>i.id))+1,pointId:p.id,areaId:p.areaId,recordId:r.id,cycleId:1,cycleName:cycle.name,status:'open',remark,createdAt:now,pointSnapshot:r.pointSnapshot,assets:[a],actorName:r.actorName,actualCheckedAt:now,photos:r.photos,events:[]})}
  preview.saved={status:'completed',record:r,recognition,pointId:p.id,assetId:a.id};preview.input=correction;ok(res,preview.saved);
 });
 app.use('/api/fire-inspection',router);
}
module.exports={mountFireReview};
