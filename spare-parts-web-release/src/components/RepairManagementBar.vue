<template>
 <div class="repair-hub">
  <nav aria-label="维修进度">
   <template v-if="orders">
    <router-link v-if="!app||report" :to="target('/repair-orders')" :class="{selected:active==='pending'}" :aria-current="active==='pending'?'page':null">{{app?'故障上报':'待接单'}}</router-link>
    <router-link :to="target('/repair-orders?tab=working')" :class="{selected:active==='working'}" :aria-current="active==='working'?'page':null">维修中</router-link>
    <router-link v-if="!records" :to="target('/repair-orders?tab=done')" :class="{selected:active==='done'}">已完成</router-link>
   </template>
   <router-link v-if="records" :to="target('/maintenance-records')" :class="{selected:active==='records'}">维修记录</router-link>
  </nav>
  <slot/>
  <select v-if="!mobileRecords&&workshops?.length>1&&(!app||active!=='pending')" class="hub-scope" aria-label="筛选车间" :value="scope||''" @change="$emit('scope',$event.target.value)">
   <option value="">全部车间</option><option v-for="w in workshops" :key="w.code" :value="w.code">{{w.name}}</option>
  </select>
  <div v-if="!mobileRecords&&(app ? active==='records'&&supplement : report||supplement)" class="repair-hub-actions">
   <button v-if="!app&&report" type="button" class="new-order" @click="inOrders?$emit('create'):router.push(target('/repair-orders?report=1'))"><el-icon><Plus/></el-icon>故障报修</button>
   <button v-if="supplement" type="button" @click="inOrders?router.push(target('/maintenance-records?new=1')):$emit('create')"><el-icon><Plus/></el-icon>添加维修记录</button>
  </div>
 </div>
</template>
<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { getUser } from '../auth'
import { isAppSurface } from '../app/surface.mjs'
import { canReadFeature, isFeatureEntryVisible, featurePermissionLevel } from '../utils/feature-access.mjs'
const props=defineProps({active:{type:String,required:true},canWrite:Boolean,mobileRecords:Boolean,workshops:Array,scope:String})
defineEmits(['create','scope'])
const user=getUser(),router=useRouter()
const app=isAppSurface()
const target=path=>props.scope?path+(path.includes('?')?'&':'?')+'workshopCode='+encodeURIComponent(props.scope):path
const available=path=>isFeatureEntryVisible(user,path)&&canReadFeature(user,path)
const orders=available('/repair-orders'),records=available('/maintenance-records')
const inOrders=computed(()=>props.active!=='records')
const report=computed(()=>orders&&(inOrders.value?props.canWrite:featurePermissionLevel(user,'/repair-orders')!=='read'))
const supplement=computed(()=>records&&(!inOrders.value?props.canWrite:featurePermissionLevel(user,'/maintenance-records')!=='read'))
</script>
<style>
.repair-hub{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:0 0 14px;border-bottom:1px solid #e7eaf1;--hub-accent:#5b55a5}
.order-desk .repair-hub{padding:14px 20px}
.repair-hub nav,.repair-hub-actions{display:flex;gap:8px;align-items:center}
.repair-hub nav a,.repair-hub .repair-hub-actions button{display:inline-flex;align-items:center;justify-content:center;gap:5px;height:38px;box-sizing:border-box;padding:0 16px;font:500 14px/1.4 var(--repair-font);color:#465369;white-space:nowrap;background:transparent;border-radius:7px;text-decoration:none;cursor:pointer}
.repair-hub nav a.selected{color:var(--hub-accent);font-weight:600;background:#eeedf9}
.repair-hub .repair-hub-actions button{border:1px solid #d8dce8;background:white;color:var(--hub-accent)}
.repair-hub .repair-hub-actions button:first-child{background:var(--hub-accent);color:#fff;border-color:transparent}
.repair-hub :is(button,a):hover{filter:brightness(.95)}
.mr-app-nav .repair-heading{margin:auto;text-align:center;font-size:16px;font-weight:600}
.mr-app-nav button.mr-app-back{border:0;background:transparent;color:white}
.mr-workload{max-height:300px;overflow:auto}
.mr-workload div{display:flex;justify-content:space-between;gap:16px;padding:7px 0;border-bottom:1px solid #ebedf3}
.mr-mobile .repair-hub{margin-bottom:12px}
@media(max-width:760px){
 .order-desk .repair-hub,.mr-mobile .repair-hub{padding:0 0 12px;display:grid;grid-template-columns:100%;gap:12px;border:0;--hub-accent:#aa263d}
 .order-desk .repair-hub{padding-top:0}
 .repair-hub nav a,.repair-hub .repair-hub-actions button{height:40px;flex:1;padding:0 6px}
 .mr-mobile .mr-app-nav+.repair-hub{padding-bottom:0}
}

.repair-site .site-pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.repair-site .site-pair.area-only{grid-template-columns:1fr}
.repair-site .site-pair>label{display:grid;gap:6px;min-width:0;font-size:14px;font-weight:600}
.repair-site .el-autocomplete{width:100%;min-width:0}
.repair-site-location{display:block;color:#637386;overflow:hidden;text-overflow:ellipsis;line-height:20px;padding-bottom:6px}
.repair-site .mr-location-row:has(input[placeholder="1—57"]:placeholder-shown) .mr-family{display:none}
.repair-site .mr-location-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 12px}
.order-form .repair-site .mr-location-row>.el-select:first-of-type{width:78px}
.order-form .repair-site .mr-location-row>.el-select:last-child{flex:1;min-width:108px}
.order-form .repair-site .mr-location-row>.el-input{width:70px}
.repair-hub .hub-scope,.order-tools .hub-scope{font:500 14px var(--repair-font);color:#35475c;background:white;border:1px solid #dce2ea;border-radius:7px;height:38px;padding:0 9px;min-width:100px}
.repair-hub .hub-scope{margin-right:auto}
.order-tools .hub-scope{min-width:108px;margin-right:auto}
.order-desk .order-tools form{flex:1;max-width:390px}
.maintenance-page .repair-hub{margin-bottom:12px}
@media(max-width:760px){
 .repair-hub:has(.hub-scope){grid-template-columns:1fr auto;gap:8px}
 .repair-hub:has(.hub-scope) nav{grid-column:1/-1}
 .repair-hub .hub-scope{grid-column:2;grid-row:2;min-width:82px;max-width:96px;height:40px;font-size:13px}
 .repair-hub .hub-scope+.repair-hub-actions{grid-column:1;grid-row:2;gap:6px}
 .repair-hub .hub-scope+.repair-hub-actions button{font-size:13px;padding:0 3px}
 .order-desk .order-tools{display:flex;align-items:center;gap:7px}
 .order-desk .order-tools .hub-scope{min-width:0;max-width:112px}
 .repair-site .site-pair{gap:9px}
 .repair-site .site-pair>label{font-size:13px}
}

/* 工单与维修记录共享文字层级、控件和间距。 */
:is(.order-desk,.order-form,.maintenance-page,.mr-overlay-panel,.order-modal,.repair-hub){
 --repair-font:"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",system-ui,sans-serif;
 font-family:var(--repair-font);font-variant-numeric:tabular-nums
}
.repair-hub nav a,.repair-hub .repair-hub-actions button,.order-desk .hub-scope,.maintenance-page .hub-scope,
:is(.order-form,.mr-form) :is(button,input,textarea,.el-select__wrapper){font-family:var(--repair-font)}
.repair-hub nav a{position:relative;font-size:15px;color:#536277}
.repair-hub .repair-hub-actions button{border-radius:9px;font-weight:500}
.repair-hub .hub-scope,.order-tools .hub-scope{
 appearance:none;cursor:pointer;line-height:1.4;padding:0 28px 0 12px;
 background:#fff;background-size:5px 5px;background-repeat:no-repeat;
 background-image:linear-gradient(45deg,transparent 49%,#68788e 50%),linear-gradient(135deg,#68788e 50%,transparent 51%);
 background-position:right 14px center,right 9px center
}
:is(.order-modal,.mr-overlay-panel) :is(.el-dialog__title,.mr-detail-title h2){font-size:18px;font-weight:600;line-height:1.45}
:is(.mr-form,.order-form) :is(.site-pair>label,.mr-location-row>label,.mr-field>label,.mr-reference-field-head label),
.order-modal .order-form>label{color:#2c3d53;font-size:14px;font-weight:500}
.repair-site label small,.mr-form .mr-field>label span{font-weight:400;font-size:12px;color:#758298;margin-left:5px}
.mr-form .mr-field label .mr-required{color:#ac3046;font-size:13px;margin-left:3px}
:is(.mr-form,.order-form) :is(.el-input__inner,.el-textarea__inner,.el-select__wrapper,.el-select__selected-item,.el-tag__content){
 font-weight:400;letter-spacing:normal
}
:is(.mr-form,.order-form) :is(.el-input__inner,.el-textarea__inner){font-size:14px;color:#253449}
:is(.mr-form,.order-form) :is(.el-input__inner,.el-textarea__inner)::placeholder{color:#8995a6;font-size:13px}
.mr-form .repair-site{margin-bottom:12px}
.mr-form .mr-type{display:flex;gap:3px;border:0;padding:3px;background:#f1f4f7;border-radius:10px}
.mr-form .mr-type button{flex:1;min-height:38px;font-size:14px;color:#536277;font-weight:400;background:transparent;border:0}
.mr-form .mr-type button.active{color:var(--mr-accent,#5b55a5);background:white;border-radius:7px;box-shadow:0 1px 4px #112a431a;font-weight:600}
.mr-mobile .mr-list-fault{margin:5px 0 7px;color:#405168;line-height:1.5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:14px}
.mr-mobile .mr-record-row .mr-record-meta b{display:inline-block;margin-right:4px;background:#f1f4f7;color:#52647d;font-weight:500;padding:1px 6px;border-radius:4px;font-size:12px}
.mr-mobile .mr-record-row .mr-record-title strong{font-size:16px;font-weight:600}
@media(min-width:761px){
 .order-desk,.order-modal .order-form{--accent:#5b55a5}
}
@media(max-width:760px){
 body.workbench-mobile #app .app-task-page .page-content[data-page="/repair-orders"]{background:white;min-height:100vh;min-height:100dvh;padding:0 0 16px}
 body:has(.mr-mobile .mr-form)>.message-live{top:0;bottom:auto!important;right:50%!important;transform:translateX(50%);white-space:nowrap}
 .repair-hub nav{padding:0;gap:0;background:transparent;border-bottom:1px solid #e6eaf0;border-radius:0}
 .repair-hub nav a{height:44px;font-size:15px}
 .repair-hub nav a.selected{background:transparent}
 .repair-hub nav a.selected::after{content:"";position:absolute;bottom:-1px;width:28px;height:3px;border-radius:3px;background:currentColor}
 .repair-hub .hub-scope,.order-desk .order-tools .hub-scope{font-size:13px;padding:0 23px 0 9px}
 .mr-mobile .mr-app-nav:has(+.repair-hub){margin-bottom:0}
 .mr-mobile .mr-form{--mr-surface:#fff}
 .mr-mobile .mr-form .mr-save>.el-button{min-height:44px;font-size:15px}
 .mr-mobile .mr-form .mr-field{margin-bottom:12px}
 .mr-mobile .mr-form .mr-add-photo{height:46px;width:auto;min-width:80px;flex-direction:row;gap:6px;font-size:13px}
 .mr-mobile .mr-form .mr-add-photo .el-icon{font-size:19px}
 .mr-mobile .mr-form .mr-results .el-radio-button__inner{min-height:42px;border-width:1px}
 .order-modal .order-form .choices>div button,.order-modal .order-form .mr-location-row>label{font-size:14px}
 .order-desk .no-orders{color:#64748b;gap:12px}
}
</style>
<style src="./repair-mobile.css"></style>
