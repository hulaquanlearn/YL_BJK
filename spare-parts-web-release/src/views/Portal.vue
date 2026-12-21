<template>
  <main class="workbench tech-workbench" :class="{'park-home': immersive,'sunlight':day,'full-map':expanded}">
    <header class="portal-header">
      <div class="portal-brand"><span aria-hidden="true"><el-icon><Grid /></el-icon></span><h1>数字工作台</h1></div>
      <div class="portal-account-actions"><ServiceStatus :status="health" /><MessageBell /><el-dropdown trigger="click" @command="handleAccountCommand">
        <button class="portal-account" type="button" aria-label="账号菜单"><span class="portal-account-avatar" aria-hidden="true"><ProfileAvatar :user="user" /></span><span class="portal-account-name"><strong>{{ user?.displayName }}</strong><small>{{ roleLabel }}</small></span><el-icon aria-hidden="true"><ArrowDown /></el-icon></button>
        <template #dropdown><el-dropdown-menu><el-dropdown-item command="profile"><el-icon><User /></el-icon>个人中心</el-dropdown-item><el-dropdown-item command="logout" divided><el-icon><SwitchButton /></el-icon>退出登录</el-dropdown-item></el-dropdown-menu></template>
      </el-dropdown></div>
    </header>

    <nav v-if="immersive&&!expanded" class="park-jump" aria-label="工作中心快捷导航">
      <button v-if="hasEntries(sparePaths)" @click="jumpTo(spareCard)">备件管理</button>
      <button v-if="hasEntries(engineeringPaths)" @click="jumpTo(engineeringCard)">智能工作</button>
      <button v-if="hasEntries(workPaths)" @click="jumpTo(workCard)">工作管理</button>
    </nav>
    <div class="portal-content"><section class="park-stage" :style="{'--horizon': light.horizon}" v-if="immersive" aria-label="园区总览">
  <div ref="surface" class="map-surface"></div>
  <div class="map-heading">
    <h2>{{focusedTitle || '古井贡酒酿造智能园总览'}}</h2>
    <div class="map-seg">
      <button :aria-pressed="!flat&&!robotView" @click="robotView=false;flat=false;draw()"><el-icon><Box/></el-icon>立体</button>
      <button :aria-pressed="flat" @click="robotView=false;flat=true;draw()"><el-icon><Grid/></el-icon>俯视</button>
      <button v-if="focus==='qu'&&area==='press'&&!following" :aria-pressed="robotView" @click="flat=false;robotView=true;draw()">机器人近景</button>
    </div>
  </div>
  <div class="map-switch">
    <button :title="focus?'返回总览':'复位'" :aria-label="focus?'返回总览':'复位'" @click="resetMap"><el-icon><RefreshLeft/></el-icon></button>
    <button :title="expanded?'显示工作中心':'隐藏工作中心'" :aria-label="expanded?'显示工作中心':'隐藏工作中心'" :aria-expanded="!expanded" aria-controls="work-centers" @click="expanded=!expanded">
      <el-icon><Hide v-if="expanded"/><View v-else/></el-icon>
    </button>
  </div>
  <svg class="pin-lines" aria-hidden="true"><g v-for="p in pins" :key="p.id" :class="{grain:canDrill(p.id)}"><line :x1="p.x" :y1="p.y-17" :x2="p.ax" :y2="p.ay"/><circle :cx="p.ax" :cy="p.ay" r="2.3"/></g></svg>
  <button v-for="p in pins" :data-building="p.id" :key="p.id" class="park-pin" :class="{'park-store':canDrill(p.id)}" :style="{left:p.x+'px',top:p.y+'px'}" @click="pick(p.id)">
    <el-icon v-if="canDrill(p.id)"><Location/></el-icon>{{p.id==='grain'?(focus?'备件库 · 一楼':'原粮五粮 · 备件库'):pinName(p.id)}}<el-icon v-if="canDrill(p.id)"><ArrowRight/></el-icon>
  </button>

  <div v-if="failed" class="no-graphics">当前浏览器无法加载三维园区，仍可直接使用各工作中心。</div>
  <div class="map-dock" v-if="focus==='grain'">
    <div><b>备件库</b>　原粮五粮 · 一楼</div>
    <router-link v-if="stockAccess" :to="warehouseRoute">进入备件库 <el-icon><Right/></el-icon></router-link>
  </div>
  <div v-if="focus==='qu'" class="map-dock" style="justify-content:center;gap:5px">
    <template v-if="exterior">
      <button v-for="(name,n) in floorNames" :key="n" :aria-pressed="level===n" :style="[quButton,level===n?{}:{color:'var(--portal-ink)',background:'transparent'}]" @click="selectLevel(n)">{{name}}</button>
      <button :style="quButton" @click="toggleBuildings">运曲</button>
    </template>
    <template v-else>
      <div v-if="demoStations" class="map-seg" aria-label="工作站模拟演示" style="position:absolute;bottom:calc(100% + 8px);display:flex;flex-wrap:wrap;justify-content:center;align-items:center;width:max-content;max-width:94vw;gap:2px;white-space:nowrap;font-size:12px">
        <b style="padding:0 4px;color:var(--teal)">模拟演示</b>
        <button v-for="(station,i) in demoStations" :key="station" :aria-pressed="demo.station===i" :style="demoStyle(demo.station===i)" @click="scene?.seekDemo(i*stationTime(area))">{{station}}</button>
        <strong v-if="demo.detail" style="padding:0 6px">{{demo.detail}}</strong>
        <span v-if="demo.detail" style="flex-basis:100%"></span>
        <button v-for="(step,i) in demo.names" :key="step" :aria-pressed="demo.step===i" :style="demoStyle(demo.step===i)" @click="scene?.seekDemo(demo.station*stationTime(area)+demo.times[i])">{{step}}</button>
      </div>
      <button :style="quButton" @click="toggleBuildings">楼栋</button>
      <select aria-label="运曲楼层" :value="level" :style="quSelect" @change="selectLevel(Number($event.target.value))">
        <option v-for="n in 5" :key="n" :value="n">{{floorNames[n]}}</option>
      </select>
      <select aria-label="查看区域" :value="area" :style="quSelect" @change="selectArea($event.target.value)">
        <option value="">全景</option>
        <option value="press">压曲 · 接曲</option>
        <option value="qu-store1">曲库1 · 码垛</option>
        <option value="qu-store2">曲库2 · 码垛</option>
        <option v-for="name in buildingViews" :key="name" :value="name">{{name}} · 整层</option>
        <option v-for="name in roomViews" :key="name" :value="name">{{name}}</option>
      </select>
      <button :style="quButton" @click="following=!following;draw(true)">{{following?'退出':'跟车'}}</button>
      <button :style="quButton" @click="toggleTransport">{{paused?'继续':'暂停'}}</button>
    </template>
  </div>
  <ParkInquiry v-if="isFeatureEntryVisible(user,'/intelligent-inquiry')&&canReadFeature(user,'/intelligent-inquiry')" v-show="focus!=='grain'&&focus!=='qu'"/>
</section>

      <section id="work-centers" class="module-grid" aria-label="业务中心">
        <article v-if="hasEntries(sparePaths)" ref="spareCard" class="module-card spare-card">
          <h2 id="portal-spare-title"><router-link class="center-home" v-if="centerPaths.spare" :to="centerPaths.spare"><span class="module-icon" aria-hidden="true"><el-icon><Box /></el-icon></span>备件管理中心<el-icon class="center-arrow" aria-hidden="true"><ArrowRight/></el-icon></router-link><template v-else><span class="module-icon" aria-hidden="true"><el-icon><Box /></el-icon></span>备件管理中心</template></h2>
          <p v-if="stock.low"><router-link class="portal-low" :to="stock.lowRoute">{{ stock.workshop }}车间 · 低库存 {{ stock.counts.value.low }} 条 →</router-link></p>
          <p v-else>{{ showWarehouseLocation(user) ? '查库存、找备件，掌握现场库位与补货需求。' : '查询库存、存放位置和补货需求。' }}</p>
          <nav class="workspace-links" aria-labelledby="portal-spare-title">
            <router-link v-if="isFeatureEntryVisible(user,'/inventory')" :class="{ 'feature-locked': !canReadFeature(user,'/inventory') }" :title="!canReadFeature(user,'/inventory') ? '权限受限' : undefined" to="/inventory"><el-icon class="workspace-icon" aria-hidden="true"><Goods /></el-icon><span>备件总览</span><el-icon aria-hidden="true"><ArrowRight /></el-icon></router-link>
            <router-link v-if="isFeatureEntryVisible(user,'/tool-ledger')" :class="{ 'feature-locked': !canReadFeature(user,'/tool-ledger') }" :title="!canReadFeature(user,'/tool-ledger') ? '权限受限' : undefined" to="/tool-ledger"><el-icon class="workspace-icon" aria-hidden="true"><Tools /></el-icon><span>工具台账</span><el-icon aria-hidden="true"><ArrowRight /></el-icon></router-link>
            <router-link v-if="isFeatureEntryVisible(user,'/replenishment')" :class="{ 'feature-locked': !canReadFeature(user,'/replenishment') }" :title="!canReadFeature(user,'/replenishment') ? '权限受限' : undefined" :to="stock.refillRoute"><el-icon class="workspace-icon" aria-hidden="true"><ShoppingCart /></el-icon><span>补货清单<small v-if="stock.refill" class="portal-amount">{{ stock.workshop }} {{ stock.counts.value.refill }} 条</small></span><el-icon aria-hidden="true"><ArrowRight /></el-icon></router-link>
            <router-link v-if="isFeatureEntryVisible(user,'/movements')" :class="{ 'feature-locked': !canReadFeature(user,'/movements') }" :title="!canReadFeature(user,'/movements') ? '权限受限' : undefined" to="/movements"><el-icon class="workspace-icon" aria-hidden="true"><Sort /></el-icon><span>库存流水</span><el-icon aria-hidden="true"><ArrowRight /></el-icon></router-link>
            <router-link v-if="isFeatureEntryVisible(user,'/warehouse-3d')" :class="{ 'feature-locked': !showWorkbenchFeature(user,'/warehouse-3d') }" :title="!showWorkbenchFeature(user,'/warehouse-3d') ? '权限受限' : undefined" to="/warehouse-3d"><el-icon class="workspace-icon" aria-hidden="true"><MapLocation /></el-icon><span>3D 库位</span><el-icon aria-hidden="true"><ArrowRight /></el-icon></router-link>
            <router-link v-if="isFeatureEntryVisible(user,'/check')" :class="{ 'feature-locked': !canReadFeature(user,'/check') }" :title="!canReadFeature(user,'/check') ? '权限受限' : undefined" to="/check"><el-icon class="workspace-icon" aria-hidden="true"><List /></el-icon><span>盘点管理</span><el-icon aria-hidden="true"><ArrowRight /></el-icon></router-link>
            <router-link v-if="isFeatureEntryVisible(user,'/statistics')" :class="{ 'feature-locked': !canReadFeature(user,'/statistics') }" :title="!canReadFeature(user,'/statistics') ? '权限受限' : undefined" to="/statistics"><el-icon class="workspace-icon" aria-hidden="true"><TrendCharts /></el-icon><span>备件统计</span><el-icon aria-hidden="true"><ArrowRight /></el-icon></router-link>
            <router-link v-if="isFeatureEntryVisible(user,'/model-library')" :class="{ 'feature-locked': !canReadFeature(user,'/model-library') }" :title="!canReadFeature(user,'/model-library') ? '权限受限' : undefined" to="/model-library"><el-icon class="workspace-icon" aria-hidden="true"><TakeawayBox /></el-icon><span>备件模型</span><el-icon aria-hidden="true"><ArrowRight /></el-icon></router-link>
            <router-link v-if="isFeatureEntryVisible(user,'/data-quality')" :class="{ 'feature-locked': !canReadFeature(user,'/data-quality') }" :title="!canReadFeature(user,'/data-quality') ? '权限受限' : undefined" to="/data-quality"><el-icon class="workspace-icon" aria-hidden="true"><Search /></el-icon><span>数据检查</span><el-icon aria-hidden="true"><ArrowRight /></el-icon></router-link>
          </nav>
        </article>

        <article v-if="hasEntries(engineeringPaths)" ref="engineeringCard" class="module-card knowledge-card">
          <h2 id="portal-engineering-title"><router-link class="center-home" v-if="centerPaths.engineering" :to="centerPaths.engineering"><span class="module-icon" aria-hidden="true"><el-icon><Reading /></el-icon></span>智能工作中心<el-icon class="center-arrow" aria-hidden="true"><ArrowRight/></el-icon></router-link><template v-else><span class="module-icon" aria-hidden="true"><el-icon><Reading /></el-icon></span>智能工作中心</template></h2>
          <p>查询库存，查阅工程资料与故障经验。</p>
          <nav class="workspace-links" aria-labelledby="portal-engineering-title">
            <router-link v-if="isFeatureEntryVisible(user,'/robot-program')" :class="{ 'feature-locked': !showWorkbenchFeature(user,'/robot-program') }" :title="!showWorkbenchFeature(user,'/robot-program') ? '权限受限' : undefined" to="/robot-program"><el-icon class="workspace-icon" aria-hidden="true"><Cpu /></el-icon><span>ABB机器人程序智能分析</span><el-icon aria-hidden="true"><ArrowRight /></el-icon></router-link>
            <router-link v-if="isFeatureEntryVisible(user,'/agv-vehicles')" :class="{ 'feature-locked': !canReadFeature(user,'/agv-vehicles') }" :title="!canReadFeature(user,'/agv-vehicles') ? '权限受限' : undefined" to="/agv-vehicles"><el-icon class="workspace-icon" aria-hidden="true"><Monitor /></el-icon><span>设备模型展示</span><el-icon aria-hidden="true"><ArrowRight /></el-icon></router-link>
            <router-link v-if="isFeatureEntryVisible(user,'/knowledge')" :class="{ 'feature-locked': !canReadFeature(user,'/knowledge') }" :title="!canReadFeature(user,'/knowledge') ? '权限受限' : undefined" to="/knowledge"><el-icon class="workspace-icon" aria-hidden="true"><Notebook /></el-icon><span>知识库</span><el-icon aria-hidden="true"><ArrowRight /></el-icon></router-link>
            <router-link v-if="isFeatureEntryVisible(user,'/intelligent-inquiry')" :class="{ 'feature-locked': !canReadFeature(user,'/intelligent-inquiry') }" :title="!canReadFeature(user,'/intelligent-inquiry') ? '权限受限' : undefined" to="/intelligent-inquiry"><el-icon class="workspace-icon" aria-hidden="true"><ChatLineRound /></el-icon><span>智能问询</span><el-icon aria-hidden="true"><ArrowRight /></el-icon></router-link>
          </nav>
        </article>

        <article v-if="hasEntries(workPaths)" ref="workCard" class="module-card work-card">
          <h2 id="portal-work-title"><router-link class="center-home" v-if="centerPaths.work" :to="centerPaths.work"><span class="module-icon" aria-hidden="true"><el-icon><DocumentChecked /></el-icon></span>工作管理中心<el-icon class="center-arrow" aria-hidden="true"><ArrowRight/></el-icon></router-link><template v-else><span class="module-icon" aria-hidden="true"><el-icon><DocumentChecked /></el-icon></span>工作管理中心</template></h2>
          <p>消防点检、专业点检、维修管理与中控密码。</p>
          <nav class="workspace-links" aria-labelledby="portal-work-title">
            <router-link v-if="isFeatureEntryVisible(user,'/fire-inspection')" :class="{ 'feature-locked': !canReadFeature(user,'/fire-inspection') }" :title="!canReadFeature(user,'/fire-inspection') ? '权限受限' : undefined" to="/fire-inspection"><el-icon class="workspace-icon" aria-hidden="true"><Bell /></el-icon><span>消防点检</span><el-icon aria-hidden="true"><ArrowRight /></el-icon></router-link>
            <router-link v-if="repairPath" :class="{ 'feature-locked': !canReadFeature(user,repairPath) }" :title="!canReadFeature(user,repairPath)?'权限受限':undefined" :to="repairPath"><el-icon class="workspace-icon" aria-hidden="true"><Tools /></el-icon><span>维修管理</span><el-icon aria-hidden="true"><ArrowRight /></el-icon></router-link>
            <router-link v-if="isFeatureEntryVisible(user,'/professional-inspection')" :class="{ 'feature-locked': !canReadFeature(user,'/professional-inspection') }" :title="!canReadFeature(user,'/professional-inspection') ? '权限受限' : undefined" to="/professional-inspection"><el-icon class="workspace-icon" aria-hidden="true"><DocumentChecked /></el-icon><span>专业点检</span><el-icon aria-hidden="true"><ArrowRight /></el-icon></router-link>
            
            <router-link v-if="isFeatureEntryVisible(user,'/control-passwords')" :class="{ 'feature-locked': !canReadFeature(user,'/control-passwords') }" :title="!canReadFeature(user,'/control-passwords') ? '权限受限' : undefined" to="/control-passwords"><el-icon class="workspace-icon" aria-hidden="true"><Key /></el-icon><span>中控密码管理</span><el-icon aria-hidden="true"><ArrowRight /></el-icon></router-link>
          </nav>
        </article>
      </section>
    </div>
    <dialog ref="workshopDialog" class="workshop-dialog" aria-label="酿造车间内部布局" @close="inside='';workshopNote=''">
      <button type="button" class="workshop-back" @click="workshopDialog.close()">← 返回园区</button>
      <p v-if="workshopNote" role="status" class="workshop-note">{{ workshopNote }}</p>
      <iframe v-if="inside" ref="workshopFrame" @load="checkWorkshop" :title="buildingName(inside)+'内部布局'" :src="'/models/brewing-line/line.html#'+inside"></iframe>
    </dialog>
  </main>
</template>

<script setup>
import ProfileAvatar from '../components/ProfileAvatar.vue'
import MessageBell from '../components/MessageBell.vue'
import {ref,watch,onBeforeUnmount,onMounted} from 'vue'
import {playback,stationTime} from '../utils/qu-playback.mjs'
import {parkBuildings} from '../utils/brewing-park-layout.mjs'
import ParkInquiry from '../components/ParkInquiry.vue'
import {parkLight} from '../utils/park-solar.mjs'
const expanded=ref(false),surface=ref(),flat=ref(false),robotView=ref(false)
const light=ref(parkLight()),day=computed(()=>light.value.day)
let clockTimer
function refreshLight(){
 if(document.hidden||!immersive.value)return
 light.value=parkLight()
 draw()
}
const focus=ref(''),pins=ref([]),failed=ref(false)
const immersive=computed(()=>isFeatureEntryVisible(user,'/fire-inspection')&&canReadFeature(user,'/fire-inspection'))
import {engineeringHomePath,preferredWorkPath} from '../utils/feature-access.mjs'
const centerPaths=computed(()=>{
 const path=p=>p==='/portal'?null:p
 return {
  spare:sparePaths.find(p=>isFeatureEntryVisible(user,p)&&canReadFeature(user,p)),
  engineering:path(engineeringHomePath(user)),work:path(preferredWorkPath(user))
 }
})
const stockAccess=computed(()=>showWorkbenchFeature(user,'/warehouse-3d')&&canReadFeature(user,'/warehouse-3d')&&(user.role==='admin'||(user.workshopCode||user.staffWorkshopCode||user.role)==='raw_grain'))
const warehouseRoute={path:'/warehouse-3d',query:{workshopCode:'raw_grain'}}
const buildingName=id=>parkBuildings.find(b=>b.id===id)?.name
const focusedTitle=computed(()=>{
 if(focus.value!=='qu')return buildingName(focus.value)
 if(exterior.value)return level.value?'制曲 · '+floorNames[level.value]+'通道':'制曲车间'
 const name=area.value
 const title=following.value?'AGV 跟车':name==='press'?'制曲楼 · 接曲工作站':name.startsWith('qu-store')?buildingName(name)+' · 码垛工作站':!name?'AGV 运曲':/^[五六]栋$/.test(name)?name+' · 单环 · 两排各 4 间':name.endsWith('栋')?name+' · 东西各 6 间':name+' · 两排各 3 间'
 return floorNames[level.value]+' · '+title
})
let scene,epoch=0
const spareCard=ref(null),engineeringCard=ref(null),workCard=ref(null)
function jumpTo(card){card?.scrollIntoView({block:'start'})}
const workshopDialog=ref(null),workshopFrame=ref(null),inside=ref(''),workshopNote=ref('')
function checkWorkshop(){
 if(!inside.value)return
 const doc=workshopFrame.value?.contentDocument
 workshopNote.value=doc?.querySelector('#stage')?'':'车间模型未能加载，请重新登录后再试。'
}
function leaveWorkshop(e){
 if(e.origin===location.origin&&e.source===workshopFrame.value?.contentWindow&&e.data==='close-brewing-line')workshopDialog.value.close()
}
const paused=ref(false),following=ref(false),area=ref(''),level=ref(0)
const demo=ref(playback("",0))
const demoStations=computed(()=>following.value?null:({press:['S02','S01'],'qu-store1':['S03','S04'],'qu-store2':['S05','S06']})[area.value])
const demoStyle=active=>({width:'auto',height:'28px',padding:'0 clamp(3px,1vw,9px)',fontSize:'12px',...(active?{color:'var(--portal-paper)',background:'var(--teal)'}:{color:'var(--portal-ink)',background:'transparent'})})
function onDemo(seconds,status){
 const next=playback(area.value,seconds)
 if(status)next.detail=status
 if(next.station!==demo.value.station||next.step!==demo.value.step||next.detail!==demo.value.detail)demo.value=next
}
const isStation=name=>name==='press'||name.startsWith('qu-store')
function selectArea(name){
 area.value=name
 following.value=false
 if(isStation(name))flat.value=false
 draw(true)
}
const floorNames=['全部','1楼','2楼','3楼','4楼','5楼']
const buildingViews=Array.from('一二三四五六',n=>n+'栋')
const roomViews=buildingViews.slice(0,4).flatMap(name=>[name[0]+'区西',name[0]+'区东'])
const quButton={width:'auto',padding:'0 clamp(6px,1.6vw,14px)',fontSize:'14px'}
const quSelect={height:'34px',border:'1px solid var(--portal-line)',color:'var(--portal-ink)',background:'var(--portal-surface)',borderRadius:'8px',fontSize:'14px'}
function selectLevel(n){
 level.value=n
 draw(true)
}
const exterior=ref(false)
function toggleBuildings(){
 exterior.value=!exterior.value
 if(!exterior.value&&!level.value)level.value=1
 following.value=false;area.value=''
 flat.value=true
 draw(true)
}
function toggleTransport(){
 paused.value=!paused.value
 scene?.pauseTransport(paused.value)
}
const workshops=['one','two','three','four','five','six']
const workshopAccess=computed(()=>isFeatureEntryVisible(user,'/agv-vehicles')&&canReadFeature(user,'/agv-vehicles'))
const canDrill=id=>id==='grain'?(focus.value!=='grain'||stockAccess.value):id==='qu'||id.startsWith('qu-')||(workshops.includes(id)&&workshopAccess.value)
const pinName=id=>focus.value==='qu'&&exterior.value?(id==='qu'?'制曲楼':buildingName(id).replace('区','栋')):buildingName(id)
function pick(id){
 if(id==='qu'||id.startsWith('qu-')){
   exterior.value=focus.value!=='qu'
   following.value=false
   area.value=exterior.value?'':id.startsWith('qu-zone')?buildingViews[Number(id.slice(-1))-1]:id==='qu'?'press':id
   level.value=exterior.value?0:level.value||1
   paused.value=matchMedia('(prefers-reduced-motion: reduce)').matches
   flat.value=!isStation(area.value)
   id='qu'
 }
 if(workshops.includes(id)){
   const allowed=workshopAccess.value
   inside.value=allowed?id:''
   workshopNote.value=allowed?'正在加载'+buildingName(id)+'内部布局…':'当前账号没有设备模型查看权限。'
   workshopDialog.value.showModal()
   return
 }
 if(id==='grain'&&focus.value===id&&stockAccess.value)return router.push(warehouseRoute)
 focus.value=id;draw()
}
function resetMap(){focus.value='';flat.value=false;draw(true)}
function draw(reset=false){
 if(focus.value!=='qu'||area.value!=='press'||following.value)robotView.value=false
 scene?.update({reset,onDemo,light:light.value,view:robotView.value?'robot':flat.value?'top':'iso',focus:focus.value==='qu'&&exterior.value?'qu-campus':focus.value,paused:paused.value,following:following.value,level:level.value,press:area.value==='press',store:area.value.startsWith('qu-store')?area.value:'',zoneIndex:buildingViews.indexOf(area.value),roomIndex:roomViews.indexOf(area.value)})
}
function placePins(list){
 const host=surface.value?.parentElement
 if(!host)return
 const shown=[],width=host.clientWidth,height=host.clientHeight,small=width<560
 const line=small?29:35
 for(const p of list){
  if(p.x<0||p.x>width||p.y<0||p.y>height)continue
  const half=(p.id==='grain'?(focus.value?66:81):pinName(p.id).length*6.5+(canDrill(p.id)?29:12))*(small?.88:1)
  const left=Math.max(half+5,Math.min(width-half-5,p.x))
  let best
  for(const dx of [0,-line,line,-2*line,2*line,-3*line,3*line]){
   for(const dy of [0,-line,line,-2*line,2*line,-3*line,3*line]){
    const x=left+dx,y=p.y+dy
    if(x<half||x>width-half||y<48||y>height-4)continue
    if(x-half<(small?213:Math.max(290,width*.32))&&y<(small?84:121))continue
    if(x+half>width-(small?89:122)&&y<98)continue
    if(y>height-(small?57:92)&&Math.abs(x-width/2)<Math.min(width*.44,330)+half)continue
    if(shown.some(q=>Math.abs(q.x-x)<q.half+half+5&&Math.abs(q.y-y)<line-2))continue
    const throughLabel=shown.some(q=>Math.abs(q.x-(x+p.x)/2)<q.half+3&&Math.abs(q.y-line*.75-(y+p.y)/2)<line*.55)
    const shift=p.id==='qu'&&!focus.value&&!small?-3*line:p.id==='breaking'&&!small?-2*line:0
    const rise=p.id==='qu'&&!focus.value&&!small?line:0
    const cost=(x-p.x-shift)**2+(dy+rise)**2+(dy>0?12000:0)+(throughLabel?9000:0)
    if(!best||cost<best.cost)best={...p,x,y,half,cost,ax:p.x,ay:p.y}
   }
  }
  if(best)shown.push(best)
 }
 pins.value=shown
}
function exitMap(){if(expanded.value)expanded.value=false;else if(focus.value)resetMap()}
function hotkey(e){if(!inside.value&&e.key==='Escape')exitMap()}
function release(){clearInterval(clockTimer);epoch++;scene?.dispose();scene=null;pins.value=[]}
watch(surface,async el=>{
 release();if(!el)return
 const token=epoch
 try{
  const {setup}=await import('../utils/park-scene.mjs')
  if(token!==epoch)return
  scene=setup(el,pick,placePins)
  light.value=parkLight();failed.value=false;resetMap()
  clockTimer=setInterval(refreshLight,60000)
 }catch(error){if(token===epoch){failed.value=true;console.error(error)}}
},{flush:'post'})
onMounted(()=>{
 window.addEventListener('message',leaveWorkshop)
 window.addEventListener('keydown',hotkey)
 document.addEventListener('visibilitychange',refreshLight)
 window.addEventListener('pageshow',refreshLight)
})
onBeforeUnmount(()=>{release();window.removeEventListener('message',leaveWorkshop);window.removeEventListener('keydown',hotkey);document.removeEventListener('visibilitychange',refreshLight);window.removeEventListener('pageshow',refreshLight)})

import { computed, inject } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessageBox } from 'element-plus'
import { logout } from '../api'
import { clearSession, getUser } from '../auth'
import { repairManagementPath, canReadFeature, isFeatureEntryVisible, showWorkbenchFeature, staffPositionLabel } from '../utils/feature-access.mjs'
import { showWarehouseLocation } from '../utils/inventory-presentation.mjs'
import { portalStock } from '../utils/portal-stock.mjs'
import ServiceStatus from '../components/ServiceStatus.vue'

const router = useRouter()
const user = getUser()
const repairPath = computed(()=>repairManagementPath(user))
const stock = portalStock(user)
const sparePaths = ['/inventory', '/tool-ledger', '/replenishment', '/movements', '/warehouse-3d', '/check', '/statistics', '/model-library', '/data-quality']
const engineeringPaths = ['/robot-program', '/agv-vehicles', '/knowledge', '/intelligent-inquiry']
const workPaths = ['/fire-inspection', '/repair-orders', '/professional-inspection', '/maintenance-records', '/control-passwords']
const hasEntries = paths => paths.some(path => isFeatureEntryVisible(user, path))
const health = inject('workbench-service-health', 'checking')
const roleLabel = computed(() => ({
  admin: '总管理员',
  raw_grain: '原粮车间管理员',
  qu_making: '制曲车间管理员',
  brewing: '酿酒车间管理员',
  viewer: user?.staffWorkshopCode && user?.staffPosition
    ? `${({raw_grain:'原粮车间',qu_making:'制曲车间',brewing:'酿酒车间'})[user.staffWorkshopCode]||'车间'}${staffPositionLabel(user)}`
    : '车间人员（岗位待分配）'
}[user?.role] || '只读用户'))

async function handleAccountCommand(command) {
  if (command === 'profile') { router.push('/account'); return }
  if (command !== 'logout') return
  try {
    await ElMessageBox.confirm('确定退出当前账号吗？', '退出登录', { confirmButtonText: '退出', cancelButtonText: '取消', type: 'warning' })
  } catch {
    return
  }
  try { await logout() } catch {}
  clearSession()
  router.replace('/login')
}
</script>
<style>
#app .tech-workbench .portal-low{display:inline-flex;align-items:center;gap:6px;padding:3px 9px;border-radius:5px;background:#fff1da;color:#784207;font-weight:600;text-decoration:none}
#app .tech-workbench .portal-low:hover{text-decoration:underline}
#app .tech-workbench .portal-amount{display:inline-block;font-size:12px;line-height:20px;margin-left:7px;padding:0 7px;border-radius:5px;background:#e9f4f1;color:#145749;font-weight:600}
.workshop-dialog{margin:0;padding:0;width:100vw;max-width:none;height:100dvh;max-height:none;border:0;overflow:hidden;background:#edf3f5}
.workshop-dialog iframe{display:block;width:100%;height:100%;border:none}
.workshop-note{position:absolute;inset:0;display:grid;place-items:center;margin:0;padding:20px;background:#edf3f5;color:#234;pointer-events:none}
.workshop-back{position:absolute;z-index:2;top:12px;left:16px;border:1px solid #c9dcdf;border-radius:8px;background:white;color:#006d65;padding:9px 12px;font-size:14px;cursor:pointer}
@media(max-width:740px){.workshop-back{top:8px;left:7px;font-size:12px;padding:6px}}
</style>

<style src="../portal-tech.css"></style>

<style>
#app .tech-workbench .demo-mode{color:var(--portal-muted);font-size:12px}
#app .tech-workbench.park-home{--portal-paper:#080f19;--portal-ink:#f2f7fc;--portal-surface:#0e1925;--portal-line:#253544;--portal-muted:#a7b6c8;--teal:#64f0dd;--teal-bg:#143438;--map-glass:#0b1621ec;--menu-hover:#1b2a3a}
#app .tech-workbench.park-home.sunlight{--portal-paper:#edf3f6;--portal-ink:#142733;--portal-surface:#fff;--portal-line:#dde6eb;--portal-muted:#536675;--teal:#017368;--teal-bg:#d3eee8;--map-glass:#fffffff0;--menu-hover:#eff5f9}
#app .park-home .portal-header{background:var(--portal-surface);height:64px;padding:8px 2.2vw}
#app .park-home .portal-brand h1{color:var(--portal-ink);font-size:22px}
#app .park-home .portal-account-avatar{background:var(--teal-bg);color:var(--teal)}
#app .park-home .portal-content{display:grid;grid-template-columns:minmax(0,1fr) clamp(410px,34vw,580px);padding:0;min-height:0}
#app .park-home .module-grid{display:flex;flex-direction:column;background:var(--portal-surface);border-left:1px solid var(--portal-line);gap:0;padding:0 clamp(15px,1.6vw,30px) 10px;justify-content:space-evenly;align-items:stretch}
#app .park-home .module-card{width:100%;position:relative;border:0;border-radius:0;box-shadow:none;padding:clamp(10px,1.9vh,24px) 0;display:block}
#app .park-home .module-grid .module-card{border-top:1px solid transparent;transition:border-top-color .15s}
#app .park-home .module-card+.module-card{border-top-color:var(--portal-line)}
@media (hover:hover){
 #app .park-home .module-grid .module-card:hover{border-top-color:var(--c)}
}
#app .park-home .module-card h2{font-size:clamp(16px,1.2vw,20px);padding-left:0;line-height:24px;margin:0 0 10px}
#app .park-home .module-icon{float:left;margin:1px 0 0;background:none;width:22px;height:22px;color:var(--c)}
#app .park-home .spare-card{--c:var(--teal)}#app .park-home .knowledge-card{--c:#77baff}#app .park-home .work-card{--c:#b3a3ff}
#app .park-home.sunlight .knowledge-card{--c:#2269ae}#app .park-home.sunlight .work-card{--c:#6954ad}
#app .park-home .module-card p{display:none}
#app .park-home .module-card p:has(.portal-low){display:block;position:absolute;right:0;top:clamp(10px,1.9vh,24px);margin:0}
#app .park-home .portal-low,#app .park-home .portal-amount{background:#e89a2721;color:#ffc571;font-size:12px;padding:2px 6px}
#app .park-home.sunlight :is(.portal-low,.portal-amount){color:#8b4a00}
#app .park-home .portal-amount{margin-left:5px;font-size:11px;line-height:16px}
#app .park-home .workspace-links{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px 9px}
#app .park-home .workspace-links>a{display:flex;gap:9px;padding:0 9px;justify-content:flex-start;align-items:center;min-width:0;min-height:clamp(37px,5.05vh,54px);font-size:clamp(14px,1vw,17px);font-weight:400;text-decoration:none;border-radius:7px;color:var(--portal-ink);border:0;box-shadow:none;background:color-mix(in srgb,var(--menu-hover) 47%,var(--portal-surface));transition:background-color .15s}
#app .park-home .workspace-links>a:is(:hover,:focus-visible){background:var(--menu-hover);color:var(--portal-ink)}
#app .park-home .workspace-links>a:focus-visible{outline:2px solid var(--c);outline-offset:-2px}
#app .park-home .workspace-links>a:not(:focus-visible){outline:none}
#app .park-home .workspace-links .workspace-icon{color:var(--c);font-size:17px;background:none}
#app .park-home .workspace-links>a>.el-icon:last-child{font-size:11px;opacity:.62;margin-left:auto;color:var(--portal-muted)}
#app .park-home .workspace-links>a:is([href^="/robot-program"],[href^="/agv-vehicles"]){grid-column:1/-1}
#app .park-home .workspace-links>a[href^="/replenishment"]{grid-column:1/-1}
#app .park-home .workspace-links>a[href^="/warehouse-3d"]{background:var(--teal-bg)}
#app .park-home.full-map .module-grid{display:none}
#app .park-home.full-map .portal-content{grid-template-columns:1fr}
.park-stage{position:sticky;top:0;overflow:hidden;isolation:isolate;align-self:start;height:calc(100dvh - 64px);min-height:520px;color:var(--portal-ink)}
.park-stage,.sunlight .park-stage{background:radial-gradient(ellipse at 60% 38%,var(--horizon),transparent 82%),var(--portal-paper)}
.map-surface,.park-stage:after{position:absolute;inset:0}
.map-surface canvas{display:block;cursor:grab}.map-surface canvas:active{cursor:grabbing}
.park-stage:after{content:'';pointer-events:none;background:linear-gradient(0deg,var(--portal-paper),transparent 15%),radial-gradient(ellipse at 0 0,var(--portal-paper),transparent 34%);z-index:1}
.park-stage button,.map-dock a{display:inline-flex;align-items:center;justify-content:center;gap:6px;font:inherit;font-size:14px;color:inherit;cursor:pointer;background:none;border:none;padding:0;white-space:nowrap}
.map-heading,.map-tools,.map-switch,.map-dock,.park-pin,.no-graphics{position:absolute;z-index:2}
.map-heading{left:3.6%;top:4%;pointer-events:none}.map-heading>*:is(button,div){pointer-events:auto}
#app .park-home .map-heading h2{font-size:clamp(17px,1.72vw,32px);white-space:nowrap;margin:3px 0 13px;color:inherit;line-height:1.35}
.map-seg,.map-switch,.map-tools{display:flex;width:max-content;gap:4px;padding:4px;background:var(--map-glass);border:1px solid var(--portal-line);border-radius:10px}
.map-seg button{padding:5px 12px;border-radius:7px;font-size:13px}

.map-seg [aria-pressed=true],.map-switch button:hover,.map-tools button:hover{background:var(--teal-bg);color:var(--teal)}
.map-switch{right:3%;top:4%}.map-switch [aria-expanded=true]{color:var(--teal)}
.map-tools{right:3%;bottom:15%;flex-direction:column}
.map-tools button,.map-switch button{width:32px;height:32px;border-radius:6px;font-size:18px}
.park-stage .park-pin{transform:translate(-50%,-100%) translateY(-12px);background:#07121ee8;color:#fff;border:1px solid #b2c8de60;box-shadow:0 3px 12px #0004;padding:4px 9px;font-size:13px;gap:4px;border-radius:6px}
.pin-lines{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2;fill:white;stroke:white;stroke-width:1px;filter:drop-shadow(0 1px 2px #11263288)}
.pin-lines .grain{fill:#73ffef;stroke:#73ffef}
.park-stage .park-pin:hover,.park-stage .park-store{color:#72ffea;background:#073331f5;border-color:#6fffee;box-shadow:0 0 16px #36fbea44}
.park-store:before{box-shadow:0 0 0 5px #50fddd40,0 0 18px 5px #42ffc4}
.map-dock{bottom:4%;width:min(76%,650px);left:50%;transform:translateX(-50%);border-radius:40px;display:flex;align-items:center;gap:12px;background:var(--map-glass);padding:9px 11px 9px 22px;border:1px solid #5eb5b3;box-shadow:0 6px 34px #0002,0 0 22px #48c5ab12}
.map-dock b,.map-dock>.el-icon{white-space:nowrap;color:var(--teal)}
.map-dock input{border:none;background:none;min-width:0;flex:1;font:inherit;font-size:14px;color:inherit;outline:none;border-left:1px solid var(--portal-line);padding-left:14px}
.map-dock input::placeholder{color:var(--portal-muted)}
.map-dock:focus-within{border-color:var(--teal)}
.map-dock button,.map-dock a{height:36px;width:36px;border-radius:30px;background:var(--teal);color:var(--portal-paper);font-size:17px}
.map-dock a{margin-left:auto;width:auto;padding:0 14px;font-size:14px;text-decoration:none}
.no-graphics{inset:45% 15% auto;text-align:center}
@media(min-width:981px) and (max-height:820px){
 #app .park-home .module-card{padding:10px 0}
 #app .park-home .workspace-links>a{min-height:clamp(32px,4.9vh,40px)}
 #app .park-home .workspace-links{row-gap:4px}
 #app .park-home .module-card p:has(.portal-low){top:10px}
}
@media(max-width:980px){
 #app .park-home .portal-content{display:flex;flex-direction:column}
 .park-stage{width:100%;position:relative;min-height:400px;height:57dvh}
 .full-map .park-stage{height:calc(100dvh - 64px)}
 #app .park-home .module-grid{border:none;padding:0 16px}
 #app .park-home .module-card{padding:14px 0}
 #app .park-home .portal-header{gap:8px}
 #app .tech-workbench .demo-mode{display:none}
 .map-heading{top:12px}
 .map-switch{top:12px}.map-switch button,.map-tools button{width:26px;height:26px}
 .map-dock{width:94%;padding:6px 7px 6px 12px;gap:6px;bottom:10px;font-size:13px}
 .map-dock input{font-size:13px;padding-left:8px}
 .park-stage .park-pin{font-size:11px;padding:3px 5px}
}
@media(max-width:600px){
 #app .park-home .portal-brand h1{font-size:17px}
 .map-surface{inset:41px 0 27px}
 .map-heading .map-seg button{padding:3px 6px;font-size:12px}
 .map-dock a{font-size:12px;padding:0 9px}
 #app .park-home .workspace-links>a{padding:0 7px;gap:7px;font-size:14px;min-height:42px}
}
#app .park-home .portal-brand>span{color:white}
#app .portal-page-shell:has(.park-home:not(.sunlight)) .site-footer{background:#0e1925;color:#adbbcb;border-color:#253544}
#app .portal-page-shell:has(.park-home:not(.sunlight)) .site-footer a{color:#adbbcb}
.park-jump{display:none}
@media(max-width:980px){.park-jump{display:flex;position:sticky;top:0;z-index:6;background:var(--portal-surface);border-bottom:1px solid var(--portal-line);padding:8px 12px}.park-jump button{flex:1;font:inherit;font-size:14px;background:none;border:none;color:var(--portal-ink);padding:3px 0;cursor:pointer}.park-jump button+button{border-left:1px solid var(--portal-line)}.park-jump button:hover{color:var(--teal)}.park-home .module-card{scroll-margin-top:48px}}
.map-tools button:has(span){width:auto;padding:0 9px;font-size:13px}
#app .tech-workbench .center-home{display:inline-flex;gap:9px;align-items:center;text-decoration:none;color:inherit;vertical-align:top;border-radius:4px}
#app .tech-workbench .center-home .module-icon{margin:0;float:none}
#app .tech-workbench .center-arrow{opacity:0;transform:translateX(-5px);transition:transform .14s,opacity .14s;font-size:14px}
#app .tech-workbench .center-home:is(:hover,:focus-visible){color:var(--c,var(--portal-center))}
#app .tech-workbench .center-home:is(:hover,:focus-visible) .center-arrow{opacity:1;transform:none}
@media(max-width:520px){#app .park-home .center-arrow{display:none}}


</style>
