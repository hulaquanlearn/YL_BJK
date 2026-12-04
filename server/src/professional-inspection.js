'use strict';
const {ApiError}=require('./utils');
const {text,id,date,today,family,vehicleNumber,FLOORS,STATIONS,stationName,locationOptions}=require('./maintenance-records');
const SPECIALTIES=Object.freeze({agv:'AGV专业点检',electrical:'电气专业点检'});
const WORKSHOPS=Object.freeze({qu_making:'制曲车间'});
const fail=(s,m)=>{throw new ApiError(s,m)};
function assigned(u){return u?.role==='admin'&&u.username==='admin'||u?.role==='viewer'&&u.staffWorkshopCode==='qu_making'?'qu_making':''}
// 程子硕使用已核验的admin账号；不使用可重名的显示姓名作为授权依据。
function allowed(u){return u?.role==='admin'&&u.username==='admin'||u?.role==='viewer'&&u.staffWorkshopCode==='qu_making'&&['maintenance','manufacturer_maintenance'].includes(u.staffPosition)}
function scope(u,requested='',required=false){if(!allowed(u))fail(403,'专业点检仅供制曲车间维修人员及指定账号使用');if(typeof requested!=='string')fail(400,'车间无效');if(requested&&requested!=='qu_making')fail(403,'专业点检仅开放制曲车间');return 'qu_making'}
function specialty(v,optional=false){if(optional&&(v===undefined||v===''))return '';if(typeof v!=='string'||!Object.hasOwn(SPECIALTIES,v))fail(400,'请选择AGV专业点检或电气专业点检');return v}
function storedVehicleNo(value){
 const digits=String(value||'').trim().match(/^(\d{1,2})(?:\s*号车?)?$/)?.[1];
 return family(digits)?Number(digits):null;
}
function input(b,u){
 if(!b||typeof b!=='object'||Array.isArray(b))fail(400,'问题格式无效');
 if(typeof b.requestId!=='string'||!/^[A-Za-z0-9_-]{16,80}$/.test(b.requestId))fail(400,'提交标识无效');
 const workshopCode=scope(u,b.workshopCode,true),type=specialty(b.specialty);
 if (!Object.hasOwn(b,'floor')&&!Object.hasOwn(b,'station')&&!Object.hasOwn(b,'area')) {
  // Keep the normalized payload and retry hash compatible with clients already filling the old form.
  const equipment=type==='agv'
   ? vehicleNumber(b.vehicleNo ?? storedVehicleNo(b.equipment))+'号车'
   : text(b.equipment,'设备或部位',150);
  return {requestId:b.requestId,workshopCode,specialty:type,location:text(b.location,'点检位置',200,true),equipment,description:text(b.description,'问题描述',4000,true)};
 }
 const floor=FLOORS.find(option=>b.floor===option||b.floor===String(option));
 if(!floor)fail(400,'请选择楼层');
 const station=type==='electrical'?b.station:null;
 if(type==='electrical'&&!STATIONS.includes(station))fail(400,'请选择工作站');
 const equipment=type==='agv'?vehicleNumber(b.vehicleNo)+'号车':'';
 const area=text(b.area,'具体区域',150);
 const location=[floor+'楼',station&&stationName(station),area].filter(Boolean).join(' · ');
 return {requestId:b.requestId,workshopCode,specialty:type,location,equipment,description:text(b.description,'问题描述',4000,true),floor,station,area};
}
function filter(q,u){const now=today(),from=date(q.from||now.slice(0,8)+'01'),to=date(q.to||now);if(from>to||Date.parse(to)-Date.parse(from)>366*86400000)fail(400,'日期范围须在一年以内');const positive=(v,d,max)=>{if(v===undefined)return d;if(!/^\d+$/.test(String(v))||Number(v)<1||Number(v)>max)fail(400,'分页无效');return Number(v)};if(q.mine!==undefined&&!['true','false'].includes(q.mine))fail(400,'人员筛选无效');return {workshopCode:scope(u,q.workshopCode),from,to,specialty:specialty(q.specialty,true),q:text(q.q,'搜索词',100),mine:q.mine==='true',page:positive(q.page,1,100000),pageSize:positive(q.pageSize,20,100)}}
module.exports={SPECIALTIES,WORKSHOPS,allowed,assigned,scope,input,filter,fail,id,today,storedVehicleNo,locationOptions};
