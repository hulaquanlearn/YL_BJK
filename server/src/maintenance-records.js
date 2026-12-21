'use strict';
const {ApiError}=require('./utils');
const scope=require('./repair-scope');
const TYPES=Object.freeze({agv:'AGV维修',mechanical:'机械维修',electrical:'电气维修',other:'其他'}),RESULTS=Object.freeze({restored:'已修复',temporary:'临时恢复',pending:'待处理'});
const FLOORS=[1,2,3,4,5],STATIONS=['S01','S02','S03','S04','S05','S06','BHL'];
const stationName=station=>station==='BHL'?'布勒设备':station;
const extraRepairerUsernames=['admin']; // Confirmed existing account: 程子硕. Names are never authorization keys.
const fail=(status,message)=>{throw new ApiError(status,message)};
const building=station=>['S01','S02'].includes(station)?'制曲楼':['S03','S04'].includes(station)?'曲库1':['S05','S06'].includes(station)?'曲库2':'';
function family(value){const n=Number(value);if(!Number.isInteger(n)||n<1||n>57)return '';if([18,19,20,21,39,40,41,42,53,54].includes(n))return '平衡重';if([15,16,17,36,37,38,51,52].includes(n))return '翻曲车';return '潜伏车'}
// Older forms defaulted to AGV in every workshop. Keep the original row intact.
function typeColumn(code){
 return code==='qu_making'?'r.repair_type':"(CASE WHEN r.workshop_code IN ('raw_grain','brewing') AND r.repair_type='agv' THEN 'other' ELSE r.repair_type END)"
}
function legacyEquipment(code,type,number){
 if(type!=='agv'||!['raw_grain','brewing'].includes(code))return ''
 return number?'历史记录（原填车号 '+number+'）':'历史记录'
}
function typesFor(code){return Object.fromEntries((code?scope.kinds(code):Object.keys(TYPES)).map(key=>[key,TYPES[key]]))}
function locationOptions(code){
 if(code&&code!=='qu_making')return {floors:[],stations:[],vehicles:[]};
 return {
  floors:FLOORS,
  stations:STATIONS.map(code=>({code,building:building(code),label:[stationName(code),building(code)].filter(Boolean).join(' · ')})),
  vehicles:Array.from({length:57},(_,index)=>({number:index+1,family:family(index+1)}))
 };
}
function canRead(u){return scope.allowed(u,'maintenance-records')}
function canWrite(u){return scope.allowed(u,'maintenance-records',true)}
function canAssist(u){return require('./knowledge-fault-access').canMaintainFaults(u,'qu_making')}
function candidate(u,code='qu_making'){return Number(u.enabled)===1&&(
 u.role==='admin'&&extraRepairerUsernames.includes(u.username)||
 u.role==='viewer'&&(!code||u.staff_workshop_code===code)&&['maintenance','manufacturer_maintenance'].includes(u.staff_position))}
function userView(row){return {id:String(row.id),username:row.username,displayName:row.display_name,role:row.role,staffWorkshopCode:row.staff_workshop_code,staffPosition:row.staff_position}}
function text(v,label,max,required=false){if(v==null)v='';if(typeof v!=='string'||v.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v)||required&&!v.trim())fail(400,`${label}请填写1至${max}字`);return v.trim()}
function vehicleNumber(value){if((typeof value!=='string'&&typeof value!=='number')||!/^\d{1,2}$/.test(String(value))||!family(value))fail(400,'车号只填写1至57之间的数字');return Number(value)}
function id(v){if(!/^[1-9]\d{0,15}$/.test(String(v))||!Number.isSafeInteger(Number(v)))fail(400,'记录或人员编号无效');return String(v)}
function date(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v+'T00:00:00Z'))||new Date(v+'T00:00:00Z').toISOString().slice(0,10)!==v)fail(400,'日期无效');return v}
function today(now=new Date()){return new Date(now.getTime()+8*3600000).toISOString().slice(0,10)}
function period(v=today()){const d=new Date(date(v)+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);const from=d.toISOString().slice(0,10);d.setUTCDate(d.getUTCDate()+6);return {from,to:d.toISOString().slice(0,10)}}
function input(body,user){
 if(!body||typeof body!=='object'||Array.isArray(body))fail(400,'记录格式无效');
 if(!/^[A-Za-z0-9_-]{16,80}$/.test(body.requestId||''))fail(400,'提交标识无效，请重新打开填写');
 const workshopCode=scope.workshop(user,body.workshopCode,true);
 const qu=workshopCode==='qu_making';
 if(!scope.manualKinds(workshopCode).includes(body.type)||!Object.hasOwn(RESULTS,body.result))fail(400,'维修类别或结果无效');
 const location=text(body.location,'位置',120);
 // Older mobile forms submitted only a numbered floor.
 const floor=!qu&&location?0:Number(body.floor);
 if((qu||!location)&&!/^[1-5]$/.test(String(body.floor)))fail(400,qu?'请选择1至5楼':'请填写位置');
 let vehicleNo=null,station='';
 if(body.type==='agv'){
  vehicleNo=vehicleNumber(body.vehicleNo);
  if(body.station)fail(400,'AGV维修不填写工作站');
 }else{
  station=String(body.station||'');
  if(qu?!STATIONS.includes(station):station!=='')fail(400,'工作站无效');
  if(body.vehicleNo!=null&&body.vehicleNo!=='')fail(400,'该维修类别不填写车号');
 }
 const ids=body.coRepairerIds??[];if(!Array.isArray(ids)||ids.length>10)fail(400,'共同维修人最多选择10人');
 return {workshopCode,requestId:body.requestId,type:body.type,result:body.result,floor,...(location?{location}:{}),vehicleNo,station,equipmentName:body.type!=='agv'?text(body.equipmentName,'设备或部位',150,workshopCode!=='qu_making'):'',fault:text(body.fault,'故障现象',2000,true),cause:text(body.cause,'故障原因',2000,true),action:text(body.action,'维修处理',4000,true),coRepairerIds:[...new Set(ids.map(id))].filter(v=>v!==String(user.id)).sort((a,b)=>Number(a)-Number(b)),...(body.inspectionId==null?{}:{inspectionId:id(body.inspectionId)})};
}
function filter(q,user){
 if(!canRead(user))fail(403,'当前账号没有维修记录权限');
 const workshopCode=scope.workshop(user,q.workshopCode);
 const week=period(),from=date(q.from||week.from),to=date(q.to||week.to);if(from>to||Date.parse(to)-Date.parse(from)>366*86400000)fail(400,'日期范围须在一年以内且开始不晚于结束');
 const type=q.type||'',result=q.result||'',station=q.station||'',floor=q.floor?Number(q.floor):null,vehicleNo=q.vehicleNo?Number(q.vehicleNo):null;
 if(type&&!Object.hasOwn(typesFor(workshopCode),type)||workshopCode&&workshopCode!=='qu_making'&&(vehicleNo!==null||station)||result&&!Object.hasOwn(RESULTS,result)||station&&!STATIONS.includes(station)||floor!==null&&!FLOORS.includes(floor)||vehicleNo!==null&&(!Number.isInteger(vehicleNo)||vehicleNo<1||vehicleNo>57))fail(400,'筛选条件无效');
 if(q.mine!==undefined&&!['true','false','1','0',true,false].includes(q.mine))fail(400,'人员筛选无效');
 const positive=(v,f,max)=>{if(v===undefined)return f;if(!/^\d+$/.test(String(v))||Number(v)<1||Number(v)>max)fail(400,'分页参数无效');return Number(v)};
 return {workshopCode,from,to,type,result,station,floor,vehicleNo,...(q.workload==='1'?{workload:true}:{}),mine:['true','1',true].includes(q.mine),personId:q.personId?id(q.personId):'',q:text(q.q,'搜索词',100),page:positive(q.page,1,100000),pageSize:positive(q.pageSize,20,100)};
}
function canEdit(user,record){return canWrite(user)&&(user.role==='admin'||scope.assigned(user)===(record.workshopCode||'qu_making'))&&(user.role!=='viewer'||String(record.actorId)===String(user.id)||record.people?.some(p=>String(p.id)===String(user.id)))}
function completionInput(body){if(!body||typeof body!=='object'||Array.isArray(body))fail(400,'修复说明格式无效');return {note:text(body.note,'修复说明',2000,true)}}
function timestamp(value){return value instanceof Date?value.toISOString():String(value).replace(' ','T')+'Z'}
module.exports={typeColumn,legacyEquipment,typesFor,canAssist,canComplete:canEdit,canEdit,timestamp,completionInput,TYPES,RESULTS,FLOORS,STATIONS,extraRepairerUsernames,fail,building,family,locationOptions,vehicleNumber,stationName,canRead,canWrite,candidate,userView,text,id,date,today,period,input,filter};
