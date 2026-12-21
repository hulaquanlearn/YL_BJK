import { canReadFeature, featurePermissionLevel } from './feature-access.mjs'
import { equipmentSummary } from './fault-knowledge-content.mjs'

export const maintenanceTypes={agv:'AGV维修',mechanical:'机械维修',electrical:'电气维修',other:'其他'}
export const maintenanceResults={restored:'已修复',temporary:'临时恢复',pending:'待处理'}
export const maintenanceResultRequiredMessage='请选择本次维修结果'
export const validVehicleNo=value=>(typeof value==='number'||typeof value==='string')&&/^\d{1,2}$/.test(String(value))&&Number(value)>=1&&Number(value)<=57
export function canReadMaintenance(u){return canReadFeature(u,'/maintenance-records')}
export function canWriteMaintenance(u){return canReadMaintenance(u)&&featurePermissionLevel(u,'/maintenance-records')!=='read'}
export function maintenanceDay(now=Date.now()){
 const day=new Date(now+8*3600000).toISOString().slice(0,10)
 return {from:day,to:day}
}
export function maintenanceWeek(value=maintenanceDay().from){const d=new Date(value+'T00:00:00Z');if(!Number.isFinite(d.getTime()))throw Error('日期无效');d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);const from=d.toISOString().slice(0,10);d.setUTCDate(d.getUTCDate()+6);return {from,to:d.toISOString().slice(0,10)}}
export function shiftMaintenanceWeek(from,days){const d=new Date(from+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+days);return maintenanceWeek(d.toISOString().slice(0,10))}
export function isInstalledRecordApp(){
 if(window.__wxjs_environment==='miniprogram')return false
 return /DigitalWorkbench(?:Android|IOS)\//.test(navigator.userAgent)
  || navigator.standalone===true || window.matchMedia('(display-mode: standalone)').matches
}
export function downloadRecordWorkbook(blob,name){
 const url=URL.createObjectURL(blob)
 const android=/DigitalWorkbenchAndroid\//.test(navigator.userAgent)
 // The Android download listener may be unable to fetch a blob URL under the site's CSP.
 const cache=android?(window.__workbenchExportBlobs ||= new Map()):null
 cache?.set(url,blob)
 const release=()=>{
  cache?.delete(url)
  window.removeEventListener('auth-changed',release)
  clearTimeout(timer)
  URL.revokeObjectURL(url)
 }
 const timer=setTimeout(release,android?60000:1000)
 if(android)window.addEventListener('auth-changed',release,{once:true})
 const link=document.createElement('a')
 link.href=url
 link.download=name
 document.body.appendChild(link)
 try{link.click()}finally{link.remove()}
}
export const maintenanceStationName=value=>value==='BHL'?'布勒设备':value
export function maintenanceLocation(row){return [row.workshopName,row.floor?row.floor+'楼':'',maintenanceStationName(row.station),row.building,row.location].filter(Boolean).join(' · ')}
export function maintenanceDraft(){return {requestId:globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'_'+Math.random().toString(36).slice(2)+'_record',type:'agv',floor:1,location:'',vehicleNo:'',station:'',equipmentName:'',fault:'',cause:'',action:'',result:'',coRepairerIds:[],references:[],inspectionId:'',inspectionLocation:''}}
export function draftPayload({inspectionId,inspectionLocation,...form}){return {...form,...(inspectionId?{inspectionId}:{}),vehicleNo:form.type==='agv'?form.vehicleNo:null,station:form.type==='electrical'&&(!form.workshopCode||form.workshopCode==='qu_making')?form.station:'',equipmentName:form.type!=='agv'?form.equipmentName:'',coRepairerIds:[...form.coRepairerIds],references:(form.references||[]).map(({kind,id,revision,result})=>({kind,id,revision,result}))}}
export const maintenanceTextFields=[
 ['fault','故障现象',2000],['cause','故障原因',2000],['action','维修处理',4000]
]
export function maintenanceSourceMeta(source){
 if(source.kind==='knowledge'){
  const {name}=equipmentSummary(source.equipmentName)
  return [name&&!source.title?.includes(name)?name:'','第'+source.revision+'版'].filter(Boolean).join(' · ')
 }
 return [source.repairDate,source.floor?source.floor+'楼':'',maintenanceStationName(source.station),source.location,maintenanceResults[source.result]].filter(Boolean).join(' · ')
}
export function draftFromMaintenanceRecord(record, fields){
 const {id,title,revision,repairDate,result,type,floor,vehicleNo,station,equipmentName,fault,cause,action}=record
 const source={kind:'history',location:record.location,id,title,revision:revision||0,repairDate,result,type,floor,vehicleNo,station,
  equipmentName,fault,cause,action,completionNote:record.completion?.note}
 return {...maintenanceDraft(),type,vehicleNo:vehicleNo??'',equipmentName:equipmentName||'',floor:'',
  ...Object.fromEntries(fields.map(key=>[key,record[key]])),references:[source]}
}
export function isRepairRecordId(value){return typeof value==='string'&&/^[1-9]\d{0,15}$/.test(value)&&Number.isSafeInteger(Number(value))}
function singleValue(values){
 const distinct=[...new Set(values)]
 return distinct.length===1?distinct[0]:''
}
export function draftFromInspection(issue){
 const location=String(issue.location||'')
 const equipment=String(issue.equipment||'')
 const clues=(location+' '+equipment).normalize('NFKC')
 const floors=[...clues.matchAll(/(?<![0-9.-])([1-5])\s*(?:楼|层|F(?![A-Z0-9]))|(?<![A-Z0-9])F([1-5])(?![A-Z0-9])/gi)]
 const vehicles=[...clues.matchAll(/(?<![0-9.-])([1-9]\d?)\s*号车|\bAGV\s*[-#]?\s*([1-9]\d?)(?!\d)/gi)]
 const stations=[...clues.toUpperCase().matchAll(/\b(?:S0[1-6]|BHL)\b/g)].map(match=>match[0])
 if(/布勒|BÜHLER|BUHLER/i.test(clues))stations.push('BHL')
 const hasSelectedFloor=[1,2,3,4,5].includes(issue.floor)
 return {...maintenanceDraft(),inspectionId:String(issue.id),inspectionLocation:location,
  type:issue.specialty,floor:hasSelectedFloor?issue.floor:singleValue(floors.map(match=>Number(match[1]||match[2]))),
  vehicleNo:issue.specialty==='agv'?(validVehicleNo(issue.vehicleNo)?Number(issue.vehicleNo):singleValue(vehicles.map(match=>Number(match[1]||match[2])).filter(validVehicleNo))):'',
  station:issue.specialty==='electrical'?(hasSelectedFloor?issue.station||'':singleValue(stations)):'',
  equipmentName:issue.specialty==='electrical'?equipment:'',fault:issue.description||''}
}
export function validateMaintenanceForm(f){
 if(f.workshopCode&&f.workshopCode!=='qu_making'){
  if(!['mechanical','electrical','other'].includes(f.type))return '请选择维修类别'
  if(!f.location?.trim())return '请填写位置'
  if(!f.equipmentName?.trim())return '请填写设备或部位'
 }else{
  if(!['agv','electrical'].includes(f.type))return '请选择维修类别'
  if(![1,2,3,4,5].includes(Number(f.floor)))return '请选择楼层'
  if(f.type==='agv'&&!validVehicleNo(f.vehicleNo))return '车号只填写1至57之间的数字'
  if(f.type==='electrical'&&!/^(?:S0[1-6]|BHL)$/.test(f.station))return '请选择工作站'
 }
 if(!Object.hasOwn(maintenanceResults,f.result))return maintenanceResultRequiredMessage
 for(const[key,label,max]of maintenanceTextFields){
  if(!f[key]?.trim())return '请填写'+label
  if(f[key].length>max)return label+'请精简到'+max+'字以内'
 }
 return ''
}
