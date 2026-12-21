import {computed,reactive,ref,onMounted,onBeforeUnmount} from 'vue'
import {onBeforeRouteLeave,useRouter} from 'vue-router'
import {ElMessage,ElMessageBox} from 'element-plus'
import {getToken,getUser} from '../auth'
import {maintenanceApi as api} from '../api-maintenance-records'
import {professionalInspectionApi} from '../api-professional-inspection'
import {canReadMaintenance,maintenanceDay,maintenanceWeek,shiftMaintenanceWeek,maintenanceDraft,draftPayload,validateMaintenanceForm,draftFromMaintenanceRecord,draftFromInspection,isRepairRecordId,maintenanceTextFields,downloadRecordWorkbook} from './maintenance-records.mjs'

import {prepareFieldPhotos} from './field-photos.mjs'

export function useMaintenanceRecords({dailyDefault=false,includeWorkload=false}={}){
 const recordRange=ref(dailyDefault?'today':'week');
 const allTypes=ref({})
 const workload=ref([]),counts=ref(null),listError=ref('');
 function clearResults(){
  rows.value=[];total.value=0;counts.value=null;workload.value=[]
 }
 function clearSearch(){
  Object.assign(query,{q:'',floor:'',result:'',type:'',station:'',vehicleNo:''})
  return load(true)
 }
 const user=getUser(),token=getToken(),router=useRouter(),allowed=canReadMaintenance(user),context=ref(null),contextError=ref(''),loading=ref(false),error=ref(''),rows=ref([]),total=ref(0),mode=ref('records'),formVisible=ref(false),busy=ref(false),formError=ref(''),exporting=ref(false),photos=ref([]),form=reactive(maintenanceDraft()),query=reactive({...(dailyDefault?maintenanceDay():maintenanceWeek()),type:'',result:'',floor:'',station:'',vehicleNo:'',q:'',mine:'true',page:1,pageSize:20});
 const detail=ref(null),detailVisible=ref(false),detailLoading=ref(false),detailError=ref(''),photoUrls=ref({}),deleting=ref(false),dirty=computed(()=>Boolean(form.location||form.vehicleNo||form.station||form.equipmentName||form.fault||form.cause||form.action||form.result||form.coRepairerIds.length||photos.value.length||form.references.length));
 const correction=ref(null),correcting=ref(false),correctionError=ref('');
 const correctionDirty=computed(()=>correction.value&&(correction.value.note.trim()||maintenanceTextFields.some(([key])=>correction.value[key]!==detail.value?.[key])));
 function resetCorrection(){correction.value=null;correctionError.value=''}
 function startCorrection(){
  if(!detail.value?.canCorrect||completing.value)return;
  const {revision=0,fault,cause,action}=detail.value;
  correction.value={revision,fault,cause,action,note:''};correctionError.value='';
 }
 async function discardCorrection(){
  if(correcting.value)return false;
  if(correctionDirty.value){
   try{await ElMessageBox.confirm('更正尚未提交，继续将放弃本次填写。','放弃更正',{confirmButtonText:'放弃',cancelButtonText:'继续填写',type:'warning',customClass:'mr-overlay-panel'})}
   catch{return false}
  }
  return active();
 }
 async function cancelCorrection(){if(await discardCorrection())resetCorrection()}
 async function submitCorrection(){
  if(correcting.value||!active()||!detail.value?.canCorrect||!correction.value)return;
  const data={...correction.value};
  for(const [key,label,max] of [...maintenanceTextFields,['note','更正说明',500]]){
   data[key]=data[key].trim();
   if(!data[key]||data[key].length>max){correctionError.value=label+'请填写1至'+max+'字';return}
  }
  if(maintenanceTextFields.every(([key])=>data[key]===detail.value[key])){
   correctionError.value='至少更正一项内容';return
  }
  const {id}=detail.value,current=detailRequest;
  correcting.value=true;correctionError.value='';
  try{
   const updated=await api.correct(id,data);
   if(!active()||current!==detailRequest)return;
   detail.value=updated;resetCorrection();ElMessage.success('更正已保存');void load()
  }catch(e){if(active()&&current===detailRequest)correctionError.value=e.message+'；填写内容已保留'}
  finally{correcting.value=false}
 }
 function resetDraft(){
  Object.assign(form,maintenanceDraft())
  const choices=context.value?.workshops
  if(choices?.length>1)form.workshopCode=query.workshopCode||''
  if(form.workshopCode&&form.workshopCode!=='qu_making')Object.assign(form,{type:'mechanical',floor:''})
 }
 function selectScope(code,refresh=true){
  const c=context.value
  const selected=c.workshops?.find(w=>w.code===code)
  if(code&&!selected)return
  Object.assign(query,{workshopCode:code,type:'',floor:'',station:'',vehicleNo:'',q:'',page:1})
  c.types=selected?Object.fromEntries(selected.kinds.map(k=>[k,allTypes.value[k]])):allTypes.value
  resetDraft()
  if(refresh)void load(true)
 }
 async function cloneRecord(fields){
  const source=detail.value;
  if(!source||!context.value?.canWrite||busy.value||preparingPhotos.value||completing.value||correcting.value)return;
  if(dirty.value){
   try{await ElMessageBox.confirm('当前上报有未保存内容，照此新建将替换填写内容和照片。','照此新建',{confirmButtonText:'替换并新建',cancelButtonText:'取消',type:'warning',customClass:'mr-overlay-panel'})}
   catch{return}
  }
  if(!active()||detail.value!==source||!detailVisible.value)return;
  releaseInputs();Object.assign(form,draftFromMaintenanceRecord(source,fields),{workshopCode:source.workshopCode||form.workshopCode});formError.value='';
  detailVisible.value=false;startRecord()
 }
 const completing=ref(false),completionOpen=ref(false),completionNote=ref(''),completionError=ref('');
 async function completeRepair(){
  if(completing.value||!active()||!detail.value?.canComplete)return;
  const note=completionNote.value.trim();
  if(!note||note.length>2000){completionError.value='请填写1至2000字修复说明';return}
  const id=detail.value.id,current=detailRequest;
  completing.value=true;completionError.value='';
  try{const value=await api.complete(id,note);if(!active()||current!==detailRequest)return;detail.value=value;completionOpen.value=false;completionNote.value='';ElMessage.success('已确认修复');void load()}
  catch(e){if(active()&&current===detailRequest)completionError.value=e.message+'；说明已保留，请核对后重试'}
  finally{completing.value=false}
 }
 async function requestCloseDetail(done){if(completing.value||deleting.value||!await discardCorrection())return;if(completionNote.value.trim()){try{await ElMessageBox.confirm('修复说明尚未提交，关闭将放弃本次填写。','关闭维修详情',{confirmButtonText:'放弃并关闭',cancelButtonText:'继续填写',type:'warning',customClass:'mr-overlay-panel'})}catch{return}}if(typeof done==='function')done();else detailVisible.value=false}
 const preparingPhotos=ref(false);
 let disposed=false,listRequest=0,detailRequest=0,listController,detailController,photoControllers=[];
 const active=()=>!disposed&&token===getToken();
 function releasePhotos(){photoControllers.forEach(c=>c.abort());photoControllers=[];Object.values(photoUrls.value).forEach(URL.revokeObjectURL);photoUrls.value={}}
 function releaseInputs(){photos.value.forEach(p=>URL.revokeObjectURL(p.url));photos.value=[]}
 let launchHandled=false
 async function bootstrap(){
  if(!allowed||!active())return;
  contextError.value='';
  try{
   const c=await api.context();
   if(!active())return;
   const launch=router.currentRoute?.value?.query || {};
   let recordId=isRepairRecordId(launch.recordId)?launch.recordId:'';
   let inspection=null;
   if(!launchHandled && c.canWrite && isRepairRecordId(launch.inspectionId)){
    const issue=await professionalInspectionApi.detail(launch.inspectionId);
    if(!active())return;
    if(issue.maintenanceRecordId)recordId=issue.maintenanceRecordId;
    else inspection=issue;
   }
   context.value=c;
   allTypes.value=c.types||{}
   if(c.workshops?.length>1){
    const code=c.workshops.some(w=>w.code===launch.workshopCode)?launch.workshopCode:''
    selectScope(code,false)
   }else if(!form.workshopCode){form.workshopCode=c.workshops?.[0]?.code||'qu_making';resetDraft()}
   if(!c.canWrite||recordId)mode.value='records';
   if(!launchHandled){
    launchHandled=true;
    if(recordId)void openDetail({id:recordId});
    else if(!inspection&&c.canWrite&&launch.new==='1'){
     startRecord()
     void router.replace({path:'/maintenance-records'})
    }
    if(inspection&&!dirty.value){
     Object.assign(form,draftFromInspection(inspection),{workshopCode:'qu_making',location:inspection.area?.length<=120?inspection.area:''});
     startRecord();
    }
   }
   await load();
  }catch(e){if(active())contextError.value=e.message}
 }
 async function load(reset=false){if(!active()||!allowed)return;if(reset===true)query.page=1;const request=++listRequest
  listController?.abort()
  const controller=new AbortController()
  listController=controller
  loading.value=true;error.value='';listError.value=''
  try{
   const data=await api.list({...query,...(includeWorkload?{workload:'1'}:{})},controller.signal)
   if(!active()||request!==listRequest)return
   rows.value=data.items||[];total.value=data.total||0;counts.value=data.counts??null;workload.value=data.workload||[]
  }catch(e){
   if(active()&&request===listRequest&&!controller.signal.aborted){
    clearResults()
    listError.value=e.message||'请检查网络连接'
   }
  }finally{if(request===listRequest)loading.value=false}
 }
 function selectToday(){recordRange.value='today';Object.assign(query,maintenanceDay(),{page:1});void load()}
 function showRecords(){mode.value='records';if(recordRange.value==='today'&&query.from!==maintenanceDay().from)selectToday()}
 function selectWeek(value){if(!value)return;recordRange.value='week';Object.assign(query,maintenanceWeek(value),{page:1});void load()}
 function shiftWeek(days){Object.assign(query,shiftMaintenanceWeek(query.from,days),{page:1});void load()}
 async function addPhotos(event) {
  const files=Array.from(event.target.files||[])
  event.target.value=''
  if(!files.length||busy.value||preparingPhotos.value||!active())return
  preparingPhotos.value=true
  formError.value=''
  try{
   const ready=await prepareFieldPhotos(files,photos.value,'维修现场',active)
   if(active())photos.value.push(...ready.map(file=>({file,url:URL.createObjectURL(file)})))
  }catch(e){if(active())formError.value=e.message||'照片处理失败'}
  finally{preparingPhotos.value=false}
 }
 function removePhoto(index){if(busy.value||preparingPhotos.value)return;const [p]=photos.value.splice(index,1);if(p)URL.revokeObjectURL(p.url)}
 async function save(){if(busy.value||preparingPhotos.value||!active())return;formError.value=validateMaintenanceForm(form);if(formError.value)return;busy.value=true;try{const saved=await api.save(draftPayload(form),photos.value);if(!active())return;releaseInputs();resetDraft();formVisible.value=false;mode.value='records';ElMessage.success('维修记录已保存');if(saved.repairDate<query.from||saved.repairDate>query.to)Object.assign(query,recordRange.value==='today'?{from:saved.repairDate,to:saved.repairDate}:maintenanceWeek(saved.repairDate));query.page=1;void load()}catch(e){if(active())formError.value='保存结果尚未确认，填写内容已保留。'+e.message}finally{busy.value=false}}
 async function confirmLeave(){if(busy.value||preparingPhotos.value||completing.value||deleting.value||!await discardCorrection())return false;if(completionNote.value.trim()){try{await ElMessageBox.confirm('修复说明尚未提交，离开将放弃本次填写。','离开维修详情',{confirmButtonText:'放弃并离开',cancelButtonText:'继续填写',type:'warning',customClass:'mr-overlay-panel'})}catch{return false}}if(!dirty.value)return true;try{await ElMessageBox.confirm('维修记录尚未保存，离开将放弃本次填写和照片。','保留维修填写',{confirmButtonText:'放弃并离开',cancelButtonText:'继续填写',type:'warning',customClass:'mr-overlay-panel'});return active()}catch{return false}}
 async function closeForm(done){if(!await confirmLeave())return;releaseInputs();resetDraft();formError.value='';formVisible.value=false;showRecords();if(typeof done==='function')done()}
 function startRecord(){if(!context.value?.canWrite)return;mode.value='write';formVisible.value=true}
 function closeDetail(){resetCorrection();completionOpen.value=false;completionNote.value='';completionError.value='';detailRequest++;detailController?.abort();releasePhotos();detail.value=null;detailLoading.value=false}
 async function removeRecord(){
  const record=detail.value;
  if(!record||!context.value?.canDelete||deleting.value)return;
  try{
   await ElMessageBox.confirm('确定删除这条维修记录？删除后将从台账、统计和导出中移除。','删除维修记录',{confirmButtonText:'删除记录',cancelButtonText:'取消',type:'warning',customClass:'mr-overlay-panel'});
  }catch{return}
  if(!active()||detail.value!==record||!detailVisible.value||deleting.value)return;
  deleting.value=true;
  try{
   await api.remove(record.id);
   if(!active())return;
   detailVisible.value=false;
   if(query.page>1&&rows.value.length===1&&rows.value[0].id===record.id)query.page--;
   ElMessage.success('维修记录已删除');
   void load();
  }catch(e){if(active())detailError.value=e.message}
  finally{deleting.value=false}
 }
 async function openDetail(row){if(!active()||completing.value||correcting.value||deleting.value)return;resetCorrection();completionOpen.value=false;completionNote.value='';completionError.value='';detailController?.abort();releasePhotos();const current=++detailRequest,controller=new AbortController();detailController=controller;detailVisible.value=true;detail.value=null;detailError.value='';detailLoading.value=true;try{const value=await api.detail(row.id,controller.signal);if(!active()||current!==detailRequest)return;detail.value=value;const all=value.photos||[];let index=0;const workers=Array.from({length:Math.min(4,all.length)},async()=>{while(active()&&current===detailRequest&&index<all.length){const photo=all[index++],c=new AbortController();photoControllers.push(c);try{const blob=await api.photo(photo.url,c.signal);if(active()&&current===detailRequest&&!c.signal.aborted)photoUrls.value[photo.id]=URL.createObjectURL(blob)}catch(e){if(active()&&current===detailRequest&&!c.signal.aborted)detailError.value='部分照片未能加载，可关闭后重试'}}});void Promise.allSettled(workers)}catch(e){if(active()&&current===detailRequest&&!controller.signal.aborted)detailError.value=e.message}finally{if(current===detailRequest)detailLoading.value=false}}
 async function exportRecords({ from = query.from, to = query.to } = {}) {
  if (exporting.value || !active()) return false;
  const filters = { ...query, from, to };
  exporting.value = true;
  error.value = '';
  try {
   const blob = await api.export(filters);
   if (!active()) return false;
   downloadRecordWorkbook(blob, `维修记录-${from}-${to}.xlsx`);
   return true;
  } catch (e) {
   if (active()) error.value = e.message;
   return false;
  } finally {
   exporting.value = false;
  }
 }
 function beforeUnload(event){if(dirty.value||busy.value||preparingPhotos.value||completing.value||completionNote.value.trim()||correcting.value||correctionDirty.value){event.preventDefault();event.returnValue=''}}
 function sessionChanged(){if(token===getToken()&&JSON.stringify(user)===JSON.stringify(getUser()))return;disposed=true;listRequest++;detailRequest++;listController?.abort();detailController?.abort();releasePhotos();releaseInputs();resetDraft();rows.value=[];detail.value=null;resetCorrection();completionNote.value='';completionError.value='';completionOpen.value=false;context.value=null;formVisible.value=false;detailVisible.value=false;router.replace('/portal')}
 onBeforeRouteLeave(confirmLeave);onMounted(()=>{window.addEventListener('beforeunload',beforeUnload);window.addEventListener('auth-changed',sessionChanged);void bootstrap()});onBeforeUnmount(()=>{disposed=true;listRequest++;detailRequest++;listController?.abort();detailController?.abort();releasePhotos();releaseInputs();window.removeEventListener('beforeunload',beforeUnload);window.removeEventListener('auth-changed',sessionChanged)});
 return {selectScope,workload,listError,clearSearch,deleting,removeRecord,correction,correcting,correctionError,startCorrection,cancelCorrection,submitCorrection,cloneRecord,completing,completionOpen,completionNote,completionError,completeRepair,requestCloseDetail,user,allowed,context,contextError,loading,error,rows,total,counts,mode,recordRange,formVisible,busy,preparingPhotos,formError,exporting,photos,form,query,detail,detailVisible,detailLoading,detailError,photoUrls,dirty,bootstrap,load,showRecords,selectToday,selectWeek,shiftWeek,addPhotos,removePhoto,save,closeForm,startRecord,openDetail,closeDetail,exportRecords,confirmLeave}
}
