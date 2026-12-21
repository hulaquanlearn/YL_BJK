import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import * as helpers from '../src/utils/maintenance-records.mjs'
import {mobileModules,isMobileNavigationAllowed} from '../src/utils/mobile-workspace.mjs'
import {appPathAllowed} from '../src/app/surface.mjs'
const worker={id:'17',role:'viewer',staffWorkshopCode:'qu_making',staffPosition:'maintenance'}
test('every workshop sees the entry but the App only opens it for authorized accounts',()=>{
 const options={nativeAndroid:true,fullCatalog:true}
 for(const user of [worker,{role:'admin'},{role:'raw_grain'},{role:'brewing'},{role:'viewer',staffWorkshopCode:'raw_grain'}]){
  const link=mobileModules(user,options).flatMap(g=>g.links).find(l=>l.label==='维修管理')
  assert.equal(link.disabled,!helpers.canReadMaintenance(user))
  assert.equal(isMobileNavigationAllowed(user,link.path,options),helpers.canReadMaintenance(user))
 }
 assert.equal(helpers.canWriteMaintenance({...worker,staffPosition:'employee'}),true)
 assert.equal(appPathAllowed('/maintenance-records'),true)
})
test('numeric vehicle validation never binds vehicle number to the selected floor',()=>{const form={...helpers.maintenanceDraft(),vehicleNo:'51',floor:1,fault:'合成故障',cause:'待查',action:'紧固',result:'pending'};assert.equal(helpers.validateMaintenanceForm(form),'');for(const floor of [1,2,3,4,5])assert.equal(helpers.validateMaintenanceForm({...form,floor}),'');assert.match(helpers.validateMaintenanceForm({...form,vehicleNo:'58'}),/1至57/);assert.match(helpers.validateMaintenanceForm({...form,cause:''}),/故障原因/);assert.equal(helpers.draftPayload({...form,type:'electrical',station:'S02'}).vehicleNo,null);assert.equal(helpers.draftPayload({...form,station:'S02'}).station,'')})
test('current week is Monday-Sunday including cross-year dates',()=>{assert.deepEqual(helpers.maintenanceWeek('2026-11-18'),{from:'2026-11-16',to:'2026-11-22'});assert.deepEqual(helpers.maintenanceWeek('2027-01-01'),{from:'2026-12-28',to:'2027-01-03'});assert.deepEqual(helpers.shiftMaintenanceWeek('2026-11-16',-7),{from:'2026-11-09',to:'2026-11-15'})})
function subject({save=async()=>({repairDate:'2026-11-18'}),list=async()=>({items:[],total:0}),complete=async()=>({id:'1',result:'restored'}),detail=async()=>({id:'1',result:'temporary',canComplete:true,photos:[]})}={}){let leave,unmount;const events=new Map(),messages=[],calls=[],user={...worker};let token='token-one';const ctx=vm.createContext({...helpers,ref:value=>({value}),reactive:v=>v,computed:f=>({get value(){return f()}}),onMounted:f=>f(),onBeforeUnmount:f=>unmount=f,onBeforeRouteLeave:f=>leave=f,useRouter:()=>({replace(){}}),getUser:()=>user,getToken:()=>token,ElMessage:{success:m=>messages.push(m)},ElMessageBox:{confirm:async()=>{}},api:{save:async(...args)=>{calls.push(args);return save(...args)},list,complete,detail},AbortController,URL,Set,Map,Date,Math,crypto:{randomUUID:()=> 'fixed-submission-uuid'},window:{addEventListener:(k,f)=>events.set(k,f),removeEventListener:k=>events.delete(k)},document:{},setTimeout});const source=fs.readFileSync(new URL('../src/utils/maintenance-records-controller.mjs',import.meta.url),'utf8').replace(/^import .+$/gm,'').replace('export function useMaintenanceRecords','function useMaintenanceRecords');vm.runInContext(source+';this.f=useMaintenanceRecords();',ctx);const f=ctx.f;Object.assign(f.form,{vehicleNo:'51',floor:1,fault:'故障',cause:'接头松动',action:'紧固',result:'pending'});return {f,calls,messages,leave:()=>leave(),unmount:()=>unmount(),switch:()=>{token='token-two';events.get('auth-changed')?.()}}}
test('new repair requires an explicit result and treats a result-only draft as unsaved', async () => {
 const draft = helpers.maintenanceDraft()
 assert.equal(draft.result, '')
 const a = subject()
 a.f.form.result = draft.result
 await a.f.save()
 assert.equal(a.calls.length, 0)
 assert.equal(a.f.formError.value, helpers.maintenanceResultRequiredMessage)
 assert.equal(a.f.form.vehicleNo, '51')

 a.f.form.result = 'pending'
 await a.f.save()
 assert.equal(a.calls.length, 1)
 assert.equal(a.calls[0][0].result, 'pending')
 assert.equal(a.f.form.result, '')
 assert.equal(a.f.dirty.value, false)
 a.f.form.result = 'temporary'
 assert.equal(a.f.dirty.value, true)
 a.unmount()
})

test('copying a saved repair keeps its reference without selecting the new repair result', () => {
 const form = helpers.draftFromMaintenanceRecord({id:'1',type:'agv',vehicleNo:51,result:'restored',fault:'故障'}, ['fault'])
 assert.equal(form.result, '')
 assert.equal(form.references[0].result, 'restored')
 assert.equal(form.fault, '故障')
})

test('confirmed save unlocks without awaiting progress and failed saves retain their request and text',async()=>{const a=subject({list:()=>new Promise(()=>{})});const id=a.f.form.requestId;await a.f.save();assert.equal(a.f.busy.value,false);assert.equal(a.f.mode.value,'records');assert.equal(a.messages.length,1);const b=subject({save:async()=>{throw Error('timeout')}});const retryId=b.f.form.requestId;await b.f.save();assert.equal(b.f.form.requestId,retryId);assert.equal(b.f.form.cause,'接头松动');assert.match(b.f.formError.value,/已保留/);b.unmount();a.unmount()})
test('switching account during a pending save does not display the old account success or records',async()=>{let finish;const a=subject({save:()=>new Promise(r=>finish=r)});const pending=a.f.save();a.switch();finish({repairDate:'2026-11-18'});await pending;assert.equal(a.messages.length,0);assert.equal(a.f.form.fault,'');assert.equal(a.f.rows.value.length,0)})

test('completion validates notes, blocks duplicate saves and closing, refreshes current detail',async()=>{let finish,count=0;const a=subject({complete:()=>{count++;return new Promise(r=>finish=r)}});await a.f.openDetail({id:'1'});await a.f.completeRepair();assert.match(a.f.completionError.value,/修复说明/);a.f.completionNote.value='已更换并验证';const pending=a.f.completeRepair();await a.f.completeRepair();assert.equal(count,1);assert.equal(await a.leave(),false);let closed=false;await a.f.requestCloseDetail(()=>closed=true);assert.equal(closed,false);finish({id:'1',result:'restored',canComplete:false});await pending;assert.equal(a.f.detail.value.result,'restored');assert.equal(a.f.completionNote.value,'');assert.equal(a.messages.length,1);a.unmount()});
test('completion failures retain text and account changes suppress late success',async()=>{const a=subject({complete:async()=>{throw Error('网络中断')}});await a.f.openDetail({id:'1'});a.f.completionNote.value='更换并验证';await a.f.completeRepair();assert.equal(a.f.completionNote.value,'更换并验证');assert.match(a.f.completionError.value,/已保留/);a.unmount();let finish;const b=subject({complete:()=>new Promise(r=>finish=r)});await b.f.openDetail({id:'1'});b.f.completionNote.value='更换并验证';const pending=b.f.completeRepair();b.switch();finish({id:'1',result:'restored'});await pending;assert.equal(b.f.detail.value,null);assert.equal(b.messages.length,0);b.unmount()});

test('maintenance today rolls over at Beijing midnight',()=>{
 assert.deepEqual(helpers.maintenanceDay(Date.parse('2026-11-20T15:59:59.999Z')),{from:'2026-11-20',to:'2026-11-20'})
 assert.deepEqual(helpers.maintenanceDay(Date.parse('2026-11-20T16:00:00Z')),{from:'2026-11-21',to:'2026-11-21'})
})

test('failed week changes clear both row and counts, retry respects the selected scope',async()=>{
 let fail=false
 const {f}=subject({list:async q=>{if(fail)throw Error('timeout');return {items:[{repairDate:q.from}],total:1,counts:{agv:1}}}})
 await f.load()
 assert.equal(f.total.value,1)
 fail=true;f.query.from='2026-12-14';await f.load()
 assert.equal(f.listError.value,'timeout')
 assert.equal(f.rows.value.length,0)
 assert.equal(f.counts.value,null)
 assert.equal(f.total.value,0)
 fail=false;f.query.mine='false';f.query.q='unknown';await f.clearSearch()
 assert.equal(f.query.mine,'false')
 assert.equal(f.rows.value[0].repairDate,'2026-12-14')
 assert.equal(f.listError.value,'')
})

test('grain and brewing use local equipment and location while qu keeps vehicle and station validation',()=>{
 const base={...helpers.maintenanceDraft(),floor:'',equipmentName:'提升机',location:'投料口',fault:'卡住',cause:'松动',action:'紧固',result:'restored'}
 for(const workshopCode of ['raw_grain','brewing']){
  for(const type of ['mechanical','electrical','other']){
   const draft={...base,type,workshopCode}
   assert.equal(helpers.validateMaintenanceForm(draft),'')
   assert.equal(helpers.validateMaintenanceForm({...draft,location:''}),'请填写位置')
   const payload=helpers.draftPayload({...draft,vehicleNo:'10',station:'S01'})
   assert.deepEqual([payload.equipmentName,payload.location,payload.vehicleNo,payload.station],['提升机','投料口',null,''])
  }
  assert.equal(helpers.validateMaintenanceForm({...base,workshopCode}),'请选择维修类别')
 }
 assert.equal(helpers.maintenanceLocation({...base,floor:null,workshopName:'酿酒车间'}),'酿酒车间 · 投料口')
 assert.equal(helpers.validateMaintenanceForm({...base,workshopCode:'qu_making',floor:2,type:'electrical'}),'请选择工作站')
})

test('structured order archive and manual repair use the same floor, station and area',()=>{
 const detail={workshopName:'制曲车间',floor:2,station:'BHL',location:'东侧'}
 assert.equal(helpers.maintenanceLocation(detail),'制曲车间 · 2楼 · 布勒设备 · 东侧')
 assert.equal(helpers.maintenanceSourceMeta(detail),'2楼 · 布勒设备 · 东侧')
})
