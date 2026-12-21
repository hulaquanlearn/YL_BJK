const scope=require('../../src/repair-scope');
const M=require('../../src/maintenance-records');
function createMemoryStore(users){const records=[],images=new Map(),deleted=new Set();let next=1,nextPhoto=1;const copy=v=>structuredClone(v);
 return {records,
 async findReferences(f){
  if(f.kind!=='history')return {items:[],hasMore:false};
  const all=records.filter(r=>!deleted.has(r.id)&&r.workshopCode===f.workshopCode&&r.type===f.type&&
    (!f.q||[r.equipmentName,r.fault,r.cause,r.action].join(' ').includes(f.q))&&
    (f.scope!=='current'||(f.type==='agv'?r.vehicleNo===f.vehicleNo:r.station===f.station)));
  return {items:all.slice((f.page-1)*20,f.page*20).map(r=>({...copy(r),kind:'history',revision:0})),hasMore:all.length>f.page*20};
 },
 async remove(_user,id){const key=String(id);if(!records.some(r=>r.id===key))M.fail(404,'维修记录不存在');deleted.add(key)},
 async candidates(user){const code=scope.workshop(user);return users.filter(u=>M.candidate(u,code)).map(u=>({id:String(u.id),name:u.display_name||u.name||u.username,...(!code?{workshopCode:u.staff_workshop_code}:{})}))},
 async list(user,f,exporting=false){
  const all=records.filter(r=>(!f.workshopCode||r.workshopCode===f.workshopCode)&&!deleted.has(r.id)&&r.repairDate>=f.from&&r.repairDate<=f.to&&(!f.mine||r.people.some(p=>p.id===String(user.id)))&&(!f.personId||r.people.some(p=>p.id===f.personId))&&(!f.type||r.type===f.type)&&(!f.floor||r.floor===f.floor)&&(!f.station||r.station===f.station)&&(!f.vehicleNo||r.vehicleNo===f.vehicleNo)&&(!f.result||r.result===f.result)&&(!f.q||[r.equipmentName,r.fault,r.cause,r.action,...r.people.map(p=>p.name)].join(' ').includes(f.q))).sort((a,b)=>Number(b.id)-Number(a.id));
  if(exporting&&all.length>10000)M.fail(400,'导出记录过多');
  return {
   items:copy(exporting?all:all.slice((f.page-1)*f.pageSize,f.page*f.pageSize)),total:all.length,page:f.page,pageSize:f.pageSize,
   counts:Object.fromEntries(Object.keys(M.typesFor(f.workshopCode)).map(k=>[k,all.filter(r=>r.type===k).length]))
  };
 },
 async detail(id,user){const r=records.find(r=>r.id===String(id));if(!r||deleted.has(r.id)||user&&user.role!=='admin'&&r.workshopCode!==scope.assigned(user))M.fail(404,'维修记录不存在');return copy(r)},async photo(id,user){const photo=images.get(String(id));if(!photo||deleted.has(photo.recordId))M.fail(404,'照片不存在');await this.detail(photo.recordId,user);return photo},
 async complete(user,id,data){const actor=users.find(u=>String(u.id)===String(user.id));if(!actor||!Number(actor.enabled)||!M.canWrite(M.userView(actor)))M.fail(403,'维修权限已变化');const r=records.find(r=>r.id===String(id));if(!r||deleted.has(r.id))M.fail(404,'维修记录不存在');if(!M.canComplete(M.userView(actor),r))M.fail(403,'仅维修参与人或管理员可确认修复');if(r.result==='restored'&&r.completion){if(r.completion.actorId!==String(user.id)||r.completion.note!==data.note)M.fail(409,'此记录已确认修复');return copy(r)}if(r.result!=='temporary')M.fail(409,'仅临时恢复的记录可确认修复');r.completion={actorId:String(user.id),actorName:actor.display_name||actor.username,previousResult:r.result,note:data.note,completedAt:new Date().toISOString()};r.result='restored';return copy(r)},
 async save(user,data,photos,hash){const actor=users.find(u=>String(u.id)===String(user.id));if(!actor||!Number(actor.enabled)||!M.canWrite(M.userView(actor)))M.fail(403,'维修权限已变化');const old=records.find(r=>r.actorId===String(user.id)&&r.requestId===data.requestId);if(old){if(deleted.has(old.id))M.fail(409,'此提交已被管理员删除');if(old.hash!==hash)M.fail(409,'本次提交已保存其他内容');return copy(old)}for(const id of data.coRepairerIds)if(!users.some(u=>String(u.id)===id&&M.candidate(u,data.workshopCode)))M.fail(400,'共同维修人名单已变化');const people=[actor,...data.coRepairerIds.map(id=>users.find(u=>String(u.id)===id))].map(u=>({id:String(u.id),name:u.display_name||u.name||u.username}));const recordId=String(next++);const record={...data,workshopName:scope.name(data.workshopCode),id:recordId,hash,actorId:String(user.id),actorName:actor.display_name||actor.name||actor.username,repairDate:M.today(),createdAt:new Date().toISOString(),vehicleFamily:M.family(data.vehicleNo),building:M.building(data.station),title:data.type==='agv'?data.vehicleNo+'号车 · '+M.family(data.vehicleNo):data.equipmentName||'电气维修',people,photos:photos.map(p=>{const id=String(nextPhoto++);images.set(id,{recordId,image:p.image,mime:'image/jpeg'});return {id,bytes:p.image.length,url:'/api/maintenance-records/photos/'+id}})};records.push(record);return copy(record)}
 };
}
module.exports={createMemoryStore};
