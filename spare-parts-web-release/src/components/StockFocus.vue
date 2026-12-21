<template>
<section class="stock-focus" aria-label="备件定位">
  <header>
    <strong><el-icon><Aim/></el-icon> 库位预览</strong>
    <span v-if="total>1" class="sf-nav">
      <button aria-label="上一件" :disabled="number===1" @click="step(-1)"><el-icon><ArrowLeft/></el-icon></button>
      <el-popover v-model:visible="choosing" placement="bottom-start" trigger="click" :width="460" popper-class="sf-options" :persistent="false">
        <template #reference><button class="sf-choice" aria-label="选择匹配备件">第 {{number}} 件 / 共 {{total}} 条 <el-icon><ArrowDown/></el-icon></button></template>
        <div class="sf-list">
          <button v-for="r in rows" :key="r._id" :aria-pressed="String(r._id)===String(part._id)" @click="choose(r)">
            <span><b>{{r.materialDesc||'未命名备件'}}</b> {{r.spec}}<small>{{r.materialCode}} · {{r.workshopName}} · {{r.locationCode||textPartLocation(r)||'未设库位'}}</small></span>
            <strong>{{r.totalStock??'—'}} {{r.unit}}</strong>
          </button>
        </div>
        <div v-if="total>pageSize" class="sf-pages"><button :disabled="page===1" @click="$emit('page',page-1)">上一页</button>第 {{page}} / {{Math.ceil(total/pageSize)}} 页<button :disabled="page*pageSize>=total" @click="$emit('page',page+1)">下一页</button></div>
      </el-popover>
      <button aria-label="下一件" :disabled="number===total" @click="step(1)"><el-icon><ArrowRight/></el-icon></button>
    </span>
    <span v-if="part.workshopName">{{part.workshopName}}<template v-if="part.warehouseAreaName"> · {{part.warehouseAreaName}}</template></span>
    <button class="sf-fold" @click="open=!open" :aria-expanded="open">{{open?'收起':'展开'}}<el-icon><ArrowUp v-if="open"/><ArrowDown v-else/></el-icon></button>
  </header>
  <div v-if="open" class="sf-body">
    <div class="sf-visual">
      <ModelPreview v-if="displayedPartModel(part)" :key="part._id" :model-url="displayedPartModel(part)" :front-rotation-y="Number(part.categoryFrontRotationY)||0" :initial-angle=".45" height="100%" object-only allow-unreviewed/>
      <img v-else-if="partPhotoUrl(part)" :src="partPhotoUrl(part)" alt="备件照片">
      <el-icon v-else><Box/></el-icon>
      <small>{{displayedPartModel(part)?'外观示意':partPhotoUrl(part)?'备件照片':'暂无模型'}}</small>
    </div>
    <div class="sf-info">
      <strong>{{part.materialDesc||'未命名备件'}}</strong>
      <div class="sf-spec">{{[part.spec,part.materialCode].filter(Boolean).join('  ·  ')}}</div>
      <div>当前库存　<b>{{part.totalStock??'—'}}</b> {{part.unit}}</div>
      <div class="sf-address"><el-icon><Location/></el-icon>{{address}}</div>
      <div class="sf-actions">
        <button v-if="fixed&&access('/warehouse-3d')&&shelf" @click="$emit('locate',part)">查看库位 <el-icon><TopRight/></el-icon></button>
        <button v-else @click="$emit('detail',part)">备件详情</button>
        <router-link v-if="access('/movements')&&part.materialCode" :to="{path:'/movements',query:{workshopCode:part.workshopCode,searchKeyword:part.materialCode}}">库存流水</router-link>
      </div>
    </div>
    <div class="sf-map" v-if="fixed&&access('/warehouse-3d')">
      <div class="sf-stage" ref="stage"></div>
      <div v-if="error||!point" class="sf-message">{{error||'正在定位货架…'}}</div>
      <template v-if="point">
        <svg class="sf-lead" aria-hidden="true">
          <path :d="'M'+point.x+' '+point.y+' L'+(tip.x+(tip.x<point.x?24:-24))+' '+tip.y+' H'+tip.x"/>
          <circle :cx="point.x" :cy="point.y" r="5" />
        </svg>
        <button class="sf-code" @click="$emit('locate',part)" :style="{left:tip.x+'px',top:tip.y+'px'}">{{code}}</button>
        <button class="sf-reset" title="复位货架" aria-label="复位货架" @click="scene?.reset()"><el-icon><RefreshLeft/></el-icon></button>
      </template>
    </div>
    <div v-else class="sf-message">{{fixed?'当前账号不可查看三维库位':address}}</div>
    <aside v-if="shelf&&part.workshopCode==='raw_grain'" class="sf-plan">
      <div class="sf-plan-title">全库分布 <span>{{plan.east}}</span></div>
      <svg :viewBox="plan.viewBox" role="img" :aria-label="'货架分布，当前为'+loc.shelf+'号货架'">
        <rect v-for="rack in racks" :key="rack.id" :class="{target:rack.id===shelf.id}" :x="-rack.size.width/2" :y="-rack.size.depth/2" :width="rack.size.width" :height="rack.size.depth" :transform="planTransform(planPosition(rack.position))">
          <title>{{rack.displayName}}</title>
        </rect>
        <path class="sf-door" :transform="planTransform(plan.entrance)" d="M-1.7 -.38H0V-1.12L1.55 0 0 1.12V.38H-1.7Z"><title>入口</title></path>
      </svg>
      <div class="sf-plan-key"><span>➜ 入口</span><b>{{loc.shelf}} 号货架</b></div>
    </aside>
  </div>
</section>
</template>
<script setup>
import {computed,ref,watch,onBeforeUnmount,onActivated,onDeactivated} from 'vue'
import {getUser} from '../auth'
import {canReadFeature,isFeatureEntryVisible} from '../utils/feature-access.mjs'
import {displayedPartModel,partPhotoUrl} from '../utils/bound-part-model.mjs'
import {getWarehouseLayout,getParts} from '../api'
import {collectParts} from '../utils/collect-parts.mjs'
import {textPartLocation,usesTextPartLocation} from '../utils/inventory-presentation.mjs'
import {hasFixedShelfLocation,applyPhysicalShelfLayout,partBelongsToShelf,resolvePartLocation} from '../utils/warehouse-location.mjs'
import {DEFAULT_WAREHOUSE_ROOM,planDepth,planEastLabel,planEntrance,planPosition,planWidth} from '../utils/warehouse-plan.mjs'
import ModelPreview from './ModelPreview.vue'
const props=defineProps({rows:Array,picked:String,keyword:String,total:Number,page:Number,pageSize:Number})
const emit=defineEmits(['locate','detail','pick','page'])
const open=ref(true),active=ref(true)
const index=computed(()=>Math.max(0,props.rows.findIndex(r=>String(r._id)===props.picked)))
const part=computed(()=>props.rows[index.value])
const user=getUser()
const access=path=>canReadFeature(user,path)&&isFeatureEntryVisible(user,path)
const fixed=computed(()=>!usesTextPartLocation(part.value.workshopCode)&&hasFixedShelfLocation(part.value))
const loc=computed(()=>resolvePartLocation(part.value))
const code=computed(()=>loc.value.locationCode||[String(loc.value.shelf).padStart(2,'0'),loc.value.position,loc.value.layer,String(loc.value.location).padStart(2,'0')].join(''))
const address=computed(()=>{
 const p=loc.value
 return fixed.value?p.shelf+' 号货架 · '+(p.position==='2'?'西':'东')+'侧 · '+p.layer+' 层 · '+p.location+' 号位':textPartLocation(part.value)||part.value.locationNote||'未设置固定库位'
})
const stage=ref(),error=ref(''),point=ref(),racks=ref([]),shelf=ref()
const room=ref()
const plan=computed(()=>{
 const config=room.value||DEFAULT_WAREHOUSE_ROOM
 const width=planWidth(config,racks.value,part.value.workshopCode)
 const depth=planDepth(config)
 const viewBox=[-width/2-2.4,-depth/2-2.4,width+4.8,depth+4.8].join(' ')
 return {viewBox,entrance:planEntrance(config,width,depth),east:planEastLabel(config)}
})
function planTransform({x,y,angle}){return `translate(${x},${y}) rotate(${angle})`}
const tip=computed(()=>{const {x,y,w,h}=point.value;return {x:x<w*.5?w-65:65,y:Math.max(33,Math.min(h-36,y-75))}})
const choosing=ref(false)
const number=computed(()=>(props.page-1)*props.pageSize+index.value+1)
function choose(r){choosing.value=false;open.value=true;emit('pick',String(r._id))}
function step(n){
 const next=index.value+n
 if(next<0||next>=props.rows.length)return emit('page',props.page+n,n<0)
 choose(props.rows[next])
}
watch(()=>[props.picked,props.keyword],()=>open.value=true)
let scene,version=0
function release(){version++;scene?.dispose();scene=null;point.value=null;shelf.value=null;error.value=''}
watch([stage,part,active],async([el,row,shown])=>{
 release()
 if(!el||!shown||!row||!fixed.value||!access('/warehouse-3d'))return
 const id=version,current=()=>version===id,workshopCode=row.workshopCode
 try{
  const [layout,items,{mountShelf}]=await Promise.all([getWarehouseLayout({workshopCode}),collectParts(getParts,{workshopCode,shelf:loc.value.shelf,sort:'codeAsc'},current),import('../utils/inventory-rack.mjs')])
  if(!current())return
  room.value=layout.data?.room
  racks.value=(layout.data?.shelves||[]).map(r=>applyPhysicalShelfLayout(r,workshopCode))
  shelf.value=racks.value.find(r=>partBelongsToShelf(row,r.shelfNo))
  if(!shelf.value){error.value='当前布局未配置此货架';return}
  scene=mountShelf(el,shelf.value,row,items.filter(i=>i.workshopCode===workshopCode&&partBelongsToShelf(i,shelf.value.shelfNo)),v=>point.value=v)
 }catch(e){if(current()){error.value='货架预览暂不可用';console.warn(e)}}
},{flush:'post',immediate:true})
onBeforeUnmount(release)
onDeactivated(()=>{active.value=false;release()})
onActivated(()=>active.value=true)
</script>
<style scoped>
.stock-focus{background:#fff;border:1px solid #dce4ec;border-radius:12px;overflow:hidden;color:#182d43;margin:0 0 12px;flex:none}
.stock-focus header,.sf-nav,.stock-focus header strong,.sf-address,.sf-actions,.stock-focus button{display:flex;align-items:center;gap:8px}
.stock-focus header{padding:8px 19px;gap:20px;border-bottom:1px solid #edf0f4;color:#5b6c81;font-size:13px;min-height:41px}
.stock-focus header strong{font-size:15px;color:#1e3346}
.stock-focus header strong i,.sf-address i{color:#bd233c}
.stock-focus button{border:none;background:none;font:inherit;color:inherit;cursor:pointer;padding:4px;justify-content:center}
.stock-focus button:hover,.sf-actions a:hover{color:#be1d37}
.sf-fold{margin-left:auto}
.sf-body{display:flex;align-items:stretch;background:linear-gradient(100deg,#fff,#eef3f8);min-height:230px}
.sf-visual{position:relative;align-self:center;width:21%;height:clamp(190px,15vw,250px);display:grid;place-items:center;grid-template-columns:100%;grid-template-rows:100%;font-size:48px;mix-blend-mode:multiply;color:#8a9fb1}
.sf-visual img{max-width:90%;max-height:90%;object-fit:contain}
.sf-visual small{position:absolute;bottom:3px;left:12px;font-size:11px;color:#627487;pointer-events:none}
.sf-visual :deep(.model-preview){background:transparent;width:100%;transform:scale(.87);transform-origin:50% 40%}
.sf-visual small{background:#ffffffbd;padding:1px 4px;border-radius:3px}
.sf-info{flex:0 0 29%;align-self:center;overflow-wrap:anywhere;padding:18px 0 18px 14px;font-size:14px;line-height:1.6}
.sf-info strong{font-size:clamp(19px,1.6vw,26px);line-height:1.3}
.sf-spec{color:#627288;margin:4px 0 12px}
.sf-info b{font-size:21px}
.sf-address{margin-top:6px;gap:5px}
.sf-actions{margin-top:17px;gap:20px}
.sf-actions button{background:#ba1e38;color:#fff;border-radius:6px;padding:7px 16px}
.sf-actions button:hover{background:#98132c;color:#fff}
.sf-actions a{color:#273f56;text-underline-offset:4px}
.sf-map,.sf-message{position:relative;flex:1;min-width:0}
.sf-stage,.sf-lead{position:absolute;inset:0;width:100%;height:100%;overflow:hidden;cursor:grab}
.sf-lead{pointer-events:none;stroke:#bf1933;stroke-width:2;fill:none}
.sf-lead circle{fill:white;stroke-width:3}
.sf-map .sf-code{position:absolute;background:white;border:1px solid #c5233b;color:#bc1a35;transform:translate(-50%,-50%);font-weight:700;font-size:16px;padding:5px 11px;border-radius:6px;letter-spacing:1px;box-shadow:0 3px 9px #9235361a}
.sf-map .sf-reset{position:absolute;bottom:12px;right:12px;border:1px solid #dbe3eb;background:#fffd;border-radius:5px;padding:6px}
.sf-message{display:grid;place-items:center;height:100%;color:#6a7f94;align-self:center;font-size:14px}
.sf-plan{display:grid;place-items:center;gap:5px;align-self:center;margin:12px 16px 12px 4px;font-size:12px;color:#4d6174}
.sf-plan-title,.sf-plan-key{display:flex;width:100%;justify-content:space-between;align-items:center;white-space:nowrap}
.sf-plan svg{width:112px;height:166px;background:#fff9;border:1px solid #d0dbe5;border-radius:7px;fill:#80a6bf}
.sf-plan .target{stroke:#c52139;fill:#c52139;stroke-width:.32}
.sf-plan .sf-door,.sf-plan-key span{fill:#08765f;color:#08765f}
.sf-plan b{color:#ba1e38}
@media(max-width:1100px){.sf-plan{display:none}.sf-info{flex-basis:33%}.sf-visual{width:19%}}
@media(max-width:830px){.sf-body{flex-wrap:wrap}.sf-map{flex-basis:100%;height:215px}.sf-visual{width:35%;height:145px}.sf-visual :deep(.model-preview){transform:scale(.76)}.sf-visual small{bottom:-6px}.sf-info{flex-basis:65%;padding:12px 5px;font-size:13px}.sf-actions{gap:10px;margin-top:10px}.sf-actions button{padding:6px 10px}.stock-focus header{gap:4px;padding:8px 10px;flex-wrap:wrap}.stock-focus header span:not(.sf-nav){display:none}.sf-spec{margin:4px 0}.sf-address{font-size:12px}}
.sf-nav .sf-choice{padding:3px 10px;background:#f2f6fa;color:#1d506c;border-radius:6px;font-variant-numeric:tabular-nums}
.sf-nav button:disabled,.sf-pages button:disabled{opacity:.35;cursor:default}
:global(.sf-options){max-width:calc(100vw - 24px)}
.sf-list{display:grid;max-height:min(42vh,345px);overflow-y:auto}
.sf-list button,.sf-pages button{display:flex;align-items:center;justify-content:space-between;gap:8px;text-align:left;background:white;border:0;border-bottom:1px solid #e7edf2;cursor:pointer;font:inherit;padding:9px;color:#243745;overflow-wrap:anywhere}
.sf-list button[aria-pressed=true]{background:#fff2f4;color:#ad1734}
.sf-list button:hover{background:#eef4f9}
.sf-list strong{white-space:nowrap}
.sf-list small{display:block;color:#657586;font-size:12px;margin-top:4px}
.sf-pages{display:flex;align-items:center;justify-content:space-between;font-size:13px;padding-top:6px}
.sf-pages button{color:#145985;border:0}
</style>
