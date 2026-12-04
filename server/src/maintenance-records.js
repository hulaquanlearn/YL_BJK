'use strict';
const {ApiError}=require('./utils');
const TYPES=Object.freeze({agv:'AGV维修',electrical:'电气维修'}),RESULTS=Object.freeze({restored:'已修复',temporary:'临时恢复',pending:'待处理'});
const FLOORS=[1,2,3,4,5],STATIONS=['S01','S02','S03','S04','S05','S06','BHL'];
const stationName=station=>station==='BHL'?'布勒设备':station;
const extraRepairerUsernames=['admin']; // Confirmed existing account: 程子硕. Names are never authorization keys.
const fail=(status,message)=>{throw new ApiError(status,message)};
const building=station=>['S01','S02'].includes(station)?'制曲楼':['S03','S04'].includes(station)?'曲库1':['S05','S06'].includes(station)?'曲库2':'';
function family(value){const n=Number(value);if(!Number.isInteger(n)||n<1||n>57)return '';if([18,19,20,21,39,40,41,42,53,54].includes(n))return '平衡重';if([15,16,17,36,37,38,51,52].includes(n))return '翻曲车';return '潜伏车'}
function locationOptions(){
 return {
  floors:FLOORS,
  stations:STATIONS.map(code=>({code,building:building(code),label:[stationName(code),building(code)].filter(Boolean).join(' · ')})),
  vehicles:Array.from({length:57},(_,index)=>({number:index+1,family:family(index+1)}))
 };
}
function canRead(u){return ['admin','qu_making'].includes(u?.role)||u?.role==='viewer'&&u.staffWorkshopCode==='qu_making'}
function canWrite(u){return ['admin','qu_making'].includes(u?.role)||u?.role==='viewer'&&u.staffWorkshopCode==='qu_making'&&['maintenance','manufacturer_maintenance'].includes(u.staffPosition)}
function candidate(u){return Number(u.enabled)===1&&(extraRepairerUsernames.includes(u.username)||u.role==='viewer'&&u.staff_workshop_code==='qu_making'&&['maintenance','manufacturer_maintenance'].includes(u.staff_position))}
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
 if(body.workshopCode&&body.workshopCode!=='qu_making')fail(403,'维修记录仅用于制曲车间');
 if(!Object.hasOwn(TYPES,body.type)||!Object.hasOwn(RESULTS,body.result))fail(400,'维修类别或结果无效');
 if(!/^[1-5]$/.test(String(body.floor)))fail(400,'请选择1至5楼');
 let vehicleNo=null,station='';if(body.type==='agv'){vehicleNo=vehicleNumber(body.vehicleNo);if(body.station)fail(400,'AGV维修不填写工作站')}else{station=String(body.station||'');if(!STATIONS.includes(station))fail(400,'请选择工作站');if(body.vehicleNo!=null&&body.vehicleNo!=='')fail(400,'电气维修不填写车号')}
 const ids=body.coRepairerIds??[];if(!Array.isArray(ids)||ids.length>10)fail(400,'共同维修人最多选择10人');
 return {requestId:body.requestId,type:body.type,result:body.result,floor:Number(body.floor),vehicleNo,station,equipmentName:body.type==='electrical'?text(body.equipmentName,'设备或部位',150):'',fault:text(body.fault,'故障现象',2000,true),cause:text(body.cause,'故障原因',2000,true),action:text(body.action,'维修处理',4000,true),coRepairerIds:[...new Set(ids.map(id))].filter(v=>v!==String(user.id)).sort((a,b)=>Number(a)-Number(b)),...(body.inspectionId==null?{}:{inspectionId:id(body.inspectionId)})};
}
function filter(q,user){
 if(!canRead(user))fail(403,'权限不足：维修记录仅供制曲车间人员使用');
 if(q.workshopCode&&q.workshopCode!=='qu_making')fail(403,'维修记录仅用于制曲车间');
 const week=period(),from=date(q.from||week.from),to=date(q.to||week.to);if(from>to||Date.parse(to)-Date.parse(from)>366*86400000)fail(400,'日期范围须在一年以内且开始不晚于结束');
 const type=q.type||'',result=q.result||'',station=q.station||'',floor=q.floor?Number(q.floor):null,vehicleNo=q.vehicleNo?Number(q.vehicleNo):null;
 if(type&&!Object.hasOwn(TYPES,type)||result&&!Object.hasOwn(RESULTS,result)||station&&!STATIONS.includes(station)||floor!==null&&!FLOORS.includes(floor)||vehicleNo!==null&&(!Number.isInteger(vehicleNo)||vehicleNo<1||vehicleNo>57))fail(400,'筛选条件无效');
 if(q.mine!==undefined&&!['true','false','1','0',true,false].includes(q.mine))fail(400,'人员筛选无效');
 const positive=(v,f,max)=>{if(v===undefined)return f;if(!/^\d+$/.test(String(v))||Number(v)<1||Number(v)>max)fail(400,'分页参数无效');return Number(v)};
 return {from,to,type,result,station,floor,vehicleNo,mine:['true','1',true].includes(q.mine),personId:q.personId?id(q.personId):'',q:text(q.q,'搜索词',100),page:positive(q.page,1,100000),pageSize:positive(q.pageSize,20,100)};
}
function canEdit(user,record){return canWrite(user)&&(['admin','qu_making'].includes(user.role)||String(record.actorId)===String(user.id)||record.people?.some(p=>String(p.id)===String(user.id)))}
function completionInput(body){if(!body||typeof body!=='object'||Array.isArray(body))fail(400,'修复说明格式无效');return {note:text(body.note,'修复说明',2000,true)}}
function timestamp(value){return value instanceof Date?value.toISOString():String(value).replace(' ','T')+'Z'}
module.exports={canComplete:canEdit,canEdit,timestamp,completionInput,TYPES,RESULTS,FLOORS,STATIONS,extraRepairerUsernames,fail,building,family,locationOptions,vehicleNumber,stationName,canRead,canWrite,candidate,userView,text,id,date,today,period,input,filter};
