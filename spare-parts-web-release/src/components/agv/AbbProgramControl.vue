<template>
 <section class="abb-program-control" ref="panelRoot" aria-label="机器人程序联动">
  <div class="program-config">
   <div class="program-mode-options" role="group" aria-label="程序模式">
    <button v-for="(title,key) in modes" :key="key" type="button" :aria-pressed="mode===key" :disabled="busy || loading || sourceLocked" @click="changeMode(key)">{{title}}</button>
   </div>
   <small v-if="!sourceLocked" class="mode-hint">{{modeTips[mode]}}</small>
   <small v-if="sourceLocked && !busy" class="mode-hint">重新开始后可切换模式或调整参数。</small>
   <label class="program-field"><span>备份</span><select :value="backupId" :title="selectedBackupName" :disabled="busy || loading" @change="changeBackup">
    <option value="">选择备份</option><option v-for="item in library" :key="item.id" :value="item.id">{{item.displayName || item.filename}}</option>
   </select></label>
   <label v-if="routines.length && !sourceLocked" class="program-field"><span>入口</span>
    <select :value="routineId" aria-label="程序入口" :disabled="busy || loading" @change="changeRoutine">
     <option v-if="!routineId" value="">选择运行入口</option>
     <option v-for="entry in routines" :key="entry.id" :value="entry.id">{{entry.id===mainEntry?.id?'主程序 · ':''}}{{entry.name}} · {{entry.file}}</option>
    </select>
   </label>
   <small v-if="entryNotice" class="mode-hint">{{entryNotice}}</small>
  </div>

  <details v-if="!preview && hasAuthorCopy" class="program-source-choice" :open="missingSource">
   <summary>高级设置 · {{authorSource?'已启用历史源码':'仅当前备份'}}</summary>
   <small>当前备份部分例程不可读。可选用历史版本辅助离线排查。</small>
   <label class="program-check">
    <input type="checkbox" v-model="authorSource" :disabled="busy || sourceLocked || !automaticSignals"/>
    补充 2025-09-29 测高及过渡源码
   </label>
   <small v-if="authorSource">历史源码与当前受保护版本未确认一致。测高按 yuanxin.mod 执行，相机反馈为模拟值。配方转换仍为离线模拟。</small>
   <small v-if="authorSource && plan?.routine?.name?.toLowerCase()==='qs'">单独运行 QS 时，左右甑选择作为例程初始输入。</small>
   <small v-if="!authorSource">仅执行当前备份。遇到缺失源码会停在调用行。</small>
   <small v-if="sourceLocked">请先重新开始，再修改来源。{{!automaticSignals?'请在设备模拟中开启自动模拟设备信号。':''}}</small>
  </details>

  <div class="program-now" :class="{'is-running':busy,'is-waiting':waitingForSignal,'is-error':error || stopInfo?.type==='blocked'&&!busy}">
   <strong v-if="processText && !poseInvalid" class="process-title">{{processText}}</strong>
   <div class="program-now-heading" role="status">{{currentStatus}}</div>
   <small v-if="preview && index?.automation" class="program-run-origin">离线预演 · 自动接料和模拟测高</small>
   <small v-else-if="index?.automation" class="program-run-origin">{{authorSource?'含历史源码 · ':''}}{{automaticSignals?'设备反馈为模拟值':'自动设备反馈已关闭'}}</small>
   <code v-if="current?.routine" class="program-current-routine" :title="current.routine">{{current.routine}}</code>
   <div v-if="current?.line" class="program-source-location">{{current.file || current.fileId}} · 第 {{current.line}} 行</div>
   <code v-if="current?.code" class="program-current-line" :title="current.code">{{current.code}}</code>
   <small v-if="!busy && nextStep && !error && !poseInvalid" class="program-run-origin">下一步 · {{nextStep.routine}} 第 {{nextStep.line}} 行 · {{nextStep.code}}</small>
   <button type="button" class="signal-jump" v-if="!preview && signalChoices.length" @click="revealSignals">查看 I/O 监视器</button>
   <small v-if="!busy && blockedHelp" class="program-run-origin">{{blockedHelp}}</small>
  </div>
  <p v-if="parameterError" class="program-error" role="alert">{{parameterError}}</p>
  <p v-if="error" class="program-error" role="alert">{{error}}</p>

  <section v-if="!busy && (ended || blocked || (error && sourceLocked))" class="program-trace" aria-label="运行结果">
   <div class="trace-head"><strong>{{modes[mode]}}结果</strong><span>{{ended?(runMode==='full'?'主程序已结束':'例程已结束'):'程序未完成'}}</span></div>
   <div class="program-progress-meta"><span>运动 {{completedCount}} 段</span><span>运行用时 {{(runMs/1000).toFixed(1)}} 秒</span><span>模拟替代 {{substitutions}} 次</span></div>
   <div v-if="cell" class="program-progress-meta"><span>{{cell.complete?'装填完成':'装填未完成'}} · {{cell.height.toFixed(1)}} / {{cell.targetHeight}} mm</span><span>接料 {{cell.fillCount}} 次</span><span>测高 {{cell.sensors?.height?.count || 0}} 次</span></div>
   <small v-if="!ended && current?.line" class="trace-note">停止位置 · {{current.file || current.fileId}} 第 {{current.line}} 行</small>
   <small>{{usedHistory?'已引用 2025-09-29 历史源码':authorSource?'已启用历史源码':'未记录历史源码调用'}} · 仅离线模拟，未验证现场运行</small>
   <small v-if="!ended">{{stopInfo?.message || error || blockedHelp}}</small>
   <button v-if="current?.line" type="button" @click="revealSource">查看对应源码</button>
  </section>

  <section v-if="!busy && (needs.length || showSignalWait)" class="program-inputs" aria-label="模拟输入">
   <h3>{{showSignalWait?'请补充模拟输入':'模拟输入'}}</h3>
   <small v-if="current?.line">{{current.file}} · 第 {{current.line}} 行</small>
   <div v-if="stopInfo?.kind==='height-key'" class="height-keys">
    <span>程序进入高度差确认。F4 重测后，源码可能再次要求确认。</span>
    <button v-for="key in stopInfo.keys" :key="key" type="button" @click="execute(false,key)">F{{key}} · {{key===4?'重新测量':'继续处理'}}</button>
   </div>
   <label v-for="item in waitRows" :key="item.name" class="program-input-row">
    <span class="program-input-description">
     <strong v-if="item.meaning" class="program-input-name">{{item.meaning}}</strong>
     <code class="program-input-id">{{item.name}}</code>
     <small v-if="item.detail" class="program-input-detail">{{item.detail}}</small>
    </span>
    <select v-if="stopInfo?.kind==='job'" v-model.number="inputs[item.name]" aria-label="作业类别 GI256_271">
     <option :value="undefined">选择作业类别</option>
     <option :value="1">1 · pudi 置 0</option>
     <option :value="2">2 · 中途作业，pudi 置 0</option>
    </select>
    <select v-else-if="item.kind==='signal' && item.type==='DI'" v-model.number="inputs[item.name]" :aria-label="'模拟值 '+item.name">
     <option :value="undefined">选择值</option><option :value="0">{{programSignalValue(item,0,signalProfile)}}</option><option :value="1">{{programSignalValue(item,1,signalProfile)}}</option>
    </select>
    <input v-else-if="canSupply(item)" v-model="inputs[item.name]" :aria-label="'模拟值 '+item.name" :placeholder="item.kind==='signal'?'输入数值':'数值或 JSON'"/>
   </label>
   <small v-if="showSignalWait && stopInfo?.diagnosticPartial">部分条件需查看源码。</small>
   <button v-if="needs.some(canSupply)" :disabled="stopInfo?.kind==='job' && inputs[needs[0].name]===undefined" type="button" class="program-primary" @click="resume">{{needs.some(item=>item.kind==='input'||item.kind==='parameter')?'应用并重新开始':'应用并继续'}}</button>
  </section>

  <div v-if="cell" class="program-progress">
   <div class="program-progress-heading"><span>装填进度 · {{fillPercent.toFixed(1)}}%</span><strong>{{cell.height.toFixed(0)}} / {{cell.targetHeight}} mm</strong></div>
   <progress aria-label="装填进度" :max="100" :value="fillPercent"></progress>
   <div class="program-progress-meta"><span>入甑 {{((cell.depositedVolume || 0)*1000).toFixed(1)}} L</span><span>斗内 {{((cell.bucketVolume || 0)*1000).toFixed(1)}} L</span><span>接料 {{cell.fillCount}} 次</span></div>
   <div v-if="cell.sensors?.height?.count" class="program-progress-meta"><span>模拟测高 {{cell.sensors.height.count}} 次</span><span v-if="Number.isFinite(cell.sensors.height.valueMm)">最近 {{cell.sensors.height.valueMm.toFixed(1)}} mm</span></div>
  </div>

  <section v-if="activeMotion || completedCount || evidence || heightRows.length" class="program-trace" aria-label="程序执行记录">
   <div class="trace-head"><strong>已完成 {{completedCount}} 段</strong><span>{{activeMotion?.instruction || (completed.length ? '上段 · '+completed[0].instruction : '执行记录')}}</span></div>
   <small v-if="activeMotion && !preview">{{activeMotion.tool}} · {{activeMotion.wobj}} · {{activeMotion.speed?.ref}} · {{activeMotion.zone}}</small>
   <div v-if="heightRows.length" class="height-values">
    <span>相机读数 <b>{{heightReading ?? '—'}}</b> mm</span>
    <span>nDisZOffs <b>{{heightOffset ?? '—'}}</b> mm</span>
   </div>
   <small v-if="evidence" class="trace-note">{{evidence}}</small>
   <small v-if="activeMotion?.surfaceFollow" class="trace-note">当前段采用模拟料面补偿</small>
   <details v-if="heightRows.length" class="height-steps">
    <summary>测高执行记录 · 最近 {{heightRows.length}} 步</summary>
    <small>yuanxin.mod · 2025-09-29 · 按执行顺序</small>
    <div v-for="(row,i) in heightRows" :key="i" class="trace-row">
     <small>第 {{row.line}} 行{{row.waiting?' · 等待':row.value!==undefined?' · 写入 '+row.value:''}}</small>
     <code>{{heightLines[row.line-1]?.trim()}}</code>
    </div>
   </details>
   <small v-if="traceUnavailable">当前段缺少有效工具坐标，未绘制轨迹</small>
   <code v-if="latestPoint && !traceUnavailable" class="tcp-coordinates">TCP · 基坐标系 (mm)<br/>X {{latestPoint.x}}　Y {{latestPoint.y}}　Z {{latestPoint.z}}</code>
   <details v-if="latestPoint" @toggle="showPlot=$event.target.open">
    <summary>运动轨迹</summary>
    <div class="trace-controls">
     <label><input type="checkbox" v-model="showPath"/> 三维轨迹</label>
     <select aria-label="轨迹范围" v-model="traceScope"><option value="recent">最近 600 点</option><option value="all">本轮全程（采样）</option></select>
    </div>
    <template v-if="plot">
    <svg viewBox="0 0 240 100" aria-label="已采样的工具中心点轨迹，基坐标系俯视" role="img">
     <path d="M60 0V100M120 0V100M180 0V100M0 25H240M0 50H240M0 75H240" stroke="#dce7ec" fill="none"/>
     <path v-for="segment in plot.segments" :key="segment.id" :d="segment.path" :stroke="segment.color" stroke-width="2" stroke-linejoin="round" fill="none"/>
     <circle :cx="plot.cx" :cy="plot.cy" r="4" fill="#c65c0b" stroke="white" stroke-width="1.5"/>
    </svg>
    <small>工具中心点俯视 · 橙点为最近采样</small>
     <small class="trace-key"><b>转运</b><b>铺料</b><b>接料</b><b>其他</b></small>
    </template>
   </details>
   <details v-if="completed.length">
    <summary>最近完成的指令（{{completed.length}}）</summary>
    <div v-for="row in completed" :key="row.number" class="trace-row">
     <small>#{{row.number}}　{{row.file || row.routine}} · 第 {{row.line}} 行</small>
     <code>{{row.code || row.instruction}}</code>
    </div>
   </details>
  </section>

  <div class="program-details-list">
   <details v-if="index?.automation" class="program-details">
    <summary>装填参数 <span>{{barrel==='right'?'右甑':'左甑'}} · {{targetHeight}} mm · {{capacityLitres}} L</span></summary>
    <div class="program-detail-body program-settings">
     <label class="program-field"><span>目标甑</span><select v-model="barrel" :disabled="busy || sourceLocked"><option value="left">左甑</option><option value="right">右甑</option></select></label>
     <label class="program-field"><span>装填高度</span><input v-model.number="targetHeight" aria-label="预设装填高度" type="number" min="40" max="900" step="10" :disabled="busy || sourceLocked"/><small>mm</small></label>
     <label class="program-field"><span>估算斗容</span><input v-model.number="capacityLitres" aria-label="估算斗容" type="number" min="10" max="250" step="5" :disabled="busy || sourceLocked"/><small>L</small></label>
    </div>
   </details>
   <details v-if="current?.line" :open="!preview" class="program-details program-source-details">
    <summary>程序源码</summary>
    <div class="program-source" tabindex="0" aria-label="当前行附近的源码">
     <div v-for="row in current.excerpt" :key="row.line" class="program-source-row" :class="{current:row.line===current.line}" :aria-current="row.line===current.line?'step':undefined"><span>{{row.line}}</span><code>{{row.text}}</code></div>
    </div>
   </details>
   <details v-if="recentEvents.length" class="program-details">
    <summary>执行日志</summary>
    <div class="program-detail-body program-events">
     <span v-for="(event,i) in recentEvents" :key="i">{{event.type==='operator-key'?'示教器按键 F'+event.value:event.type==='provenance'?event.message:event.type==='substitution'?'模拟替代：'+(event.message||event.routine):event.type==='simulated-input'?'模拟反馈 '+event.signal+' = '+event.value:event.type==='cell'?'工位：'+event.stage:event.type==='io'?event.signal+' = '+event.value:event.type==='call'?'调用 '+event.routine:event.type==='trigger'?'触发 '+event.name:event.instruction+' · 第 '+event.line+' 行'}}</span>
    </div>
   </details>
   <details v-if="!preview && motionRows.length" class="program-details">
    <summary>所选例程静态目标点 <span>{{motionRows.length}}</span></summary>
    <ol class="program-detail-body program-actions">
     <li v-for="{action,point} in motionRows" :key="action.seq" :class="{current:current?.fileId===action.fileId&&current?.line===action.line}">
      <div class="program-action-description">
       <strong>第 {{action.line}} 行 · {{point.name}} <code v-if="point.name!==action.instruction">{{action.instruction}}</code></strong>
       <span v-if="point.coordinates" class="program-action-coordinates">{{point.coordinateFrame ? point.coordinateFrame+' · ' : ''}}{{point.coordinates}}</span>
       <small v-if="point.issue" class="program-action-issue">{{point.issue}}</small>
      </div>
      <button v-if="!point.issue" type="button" :disabled="busy || sourceLocked" :aria-label="'移到第 '+action.line+' 行目标点'" title="移动模型并清除当前程序位置" @click="locatePoint(action)">移到此点</button>
     </li>
    </ol>
   </details>
   <details v-if="signalDiagnosis && signalChanges.length" class="program-details">
    <summary>信号变化 · 最近 {{signalChanges.length}} 项</summary>
    <div class="program-detail-body program-events"><span v-for="(change,i) in signalChanges" :key="i">{{change}}</span></div>
   </details>
   <details v-if="!preview && index?.automation" class="program-details">
    <summary>设备模拟</summary>
    <div class="program-detail-body">
     <label class="program-check"><input v-model="automaticSignals" type="checkbox" :disabled="busy || sourceLocked" @change="authorSource=false"/>自动模拟设备信号</label>
     <template v-if="signalDiagnosis">
      <label class="program-check"><input type="checkbox" v-model="diagnosticFeed" :disabled="busy || sourceLocked"/>空斗自动返回接料</label>
      <small>关闭时按程序接料。开启后，铺料时检测到空斗会调用 GoFeedCnv2。关闭自动设备信号时，请手动设置无料输入 di20。</small>
     </template>
     <small v-if="sourceLocked">点“重新开始”后可更改设备模拟选项。</small>
     <p v-if="cell?.infrared">{{cell.infrared.position===1?'左甑':cell.infrared.position===2?'右甑':'中间退避位'}} · {{cell.infrared.status}} · 区域采集 {{cell.infrared.scanCount}} 次</p>
     <p v-if="cell?.infrared?.scanCount">区域 {{cell.infrared.area}} · {{cell.infrared.startAngle}}° 至 {{cell.infrared.endAngle}}°</p>
     <p v-if="cell?.sensors?.height">模拟测高 {{cell.sensors.height.count}} 次<span v-if="Number.isFinite(cell.sensors.height.valueMm)"> · {{cell.sensors.height.valueMm.toFixed(1)}} mm</span></p>
     <p v-if="cell?.sensors?.temperature">模拟测温握手 {{cell.sensors.temperature.count}} 次</p>
     <dl class="program-device-signals">
      <div v-for="binding in index.automation.bindings" :key="binding.name"><dt>{{binding.label}}</dt><dd><code>{{binding.name}}</code></dd></div>
     </dl>
     <small v-for="text in index.automation.substitutions" :key="text" class="program-device-note">{{text}}</small>
    </div>
   </details>
  </div>

  <Teleport v-if="!preview && signalChoices.length" :to="signalsTarget || 'body'" :disabled="!signalsTarget">
   <details :open="signalDiagnosis" class="abb-program-control program-details program-signals">
    <summary>I/O 监视器 <span>{{signalChoices.length}}</span><span v-if="waitingSignals.size" class="program-io-wait">等待 {{waitingSignals.size}} 项</span></summary>
    <div class="program-detail-body">
     <div v-if="signalDiagnosis" class="signal-override-tools">
      <small>可预设或运行中修改 DI、GI、AI。下一次程序计算时生效，清空可取消指定。输出只读。</small>
      <button type="button" :disabled="!overrideCount || loading" @click="clearOverrides">清除手动输入（{{overrideCount}}）</button>
     </div>
     <RobotDataTable :key="backupId" :rows="signalRows" :signal-profile="signalProfile" signals simulated :diagnosis="signalDiagnosis" @set-value="setDiagnosticSignal">
      <template #actions><button v-if="waitingForSignal && waitRows.some(item=>item.kind==='signal' && canSupply(item))" type="button" @click="resume">应用并继续</button></template>
     </RobotDataTable>
    </div>
   </details>
  </Teleport>
  <Teleport :to="actionsTarget || 'body'" :disabled="!actionsTarget">
   <div class="abb-program-control" :class="{'program-docked-actions':actionsTarget}">
    <div class="program-run-actions">
     <button v-if="busy" type="button" class="program-danger" @click="stop">暂停</button>
     <template v-else>
      <button type="button" :disabled="!plan || loading || !motionAllowed || waitingForSignal || ended || blocked || poseInvalid" @click="step">单步执行</button>
      <button type="button" :disabled="!plan || loading || !motionAllowed" @click="restart">重新开始</button>
      <button type="button" class="program-primary" :disabled="!plan || loading || !motionAllowed || ended || blocked || poseInvalid" @click="waitingForSignal ? requestAttention() : start()">{{actionText}}</button>
     </template>
    </div>
   </div>
  </Teleport>
  <Teleport :to="speedTarget || 'body'" :disabled="!speedTarget">
   <div class="abb-program-control" :class="{'program-docked-speed':speedTarget}">
    <div class="program-speed">
     <label class="program-speed-slider"><span>速度</span><input :value="overridePercent" type="range" min="1" max="100" aria-label="程序运行速度" @input="$emit('update:overridePercent',Number($event.target.value))"/><output>{{overridePercent}}%</output></label>
     <div title="演示倍速" class="program-playback-options" role="group" aria-label="演示倍速"><button v-for="n in [0.5,1,5,10]" :key="n" type="button" :aria-pressed="playbackRate===n" @click="$emit('update:playbackRate',n)">{{n}}×</button></div>
     <small class="effective-rate">实际演示 {{Number((speedPercent/100).toFixed(3))}}×</small>
    </div>
   </div>
  </Teleport>
 </section>
</template>
<script setup>
import {ref,shallowRef,computed,watch,onMounted,onBeforeUnmount,reactive,inject,toRefs} from 'vue'
import {getUser} from '../../auth.js'
import {useRoute} from 'vue-router'
import {listRobotBackups,getRobotBackup,getRobotMotion,simulateRobotProgram} from '../../api'
import programWorkerUrl from 'virtual:abb-program-worker-url'
import {createLocalProgram} from '../../utils/abb-local-program.mjs'
import {describeProgramPoint,prepareProgramMotion} from '../../utils/abb-program-motion.mjs'
import {tracePoint,projectTrace,createTraceHistory} from '../../utils/abb-program-trace.mjs'
import {AbbProgramSession} from '../../utils/abb-program-session.mjs'
import {abbSignalDirection,backupSignals,rapidDeclarations} from '../../utils/abb-program-inspection.mjs'
import {programSignalLabel,programSignalValue} from '../../utils/abb-signal-display.mjs'
import RobotDataTable from '../RobotDataTable.vue'
const props=defineProps({traceEnabled:{type:Boolean,default:true},actionsTarget:{default:null},speedTarget:{default:null},signalsTarget:{default:null},resetPose:{type:Function,default:null},joints:{type:Array,required:true},motionAllowed:{type:Boolean,default:true},interlockReason:{type:String,default:''},speedPercent:{type:Number,default:100},prepareCell:{type:Function,default:null},toolType:{type:String,default:'tool-640'},overridePercent:{type:Number,default:100},playbackRate:{type:Number,default:1}}),emit=defineEmits(['update:traceEnabled','attention','locked','trace','move','stop','status','location','context','cell','reset-pot','tool-signals','running','update:overridePercent','update:playbackRate'])
const route=useRoute(),selection=inject('abb-program-selection',reactive({backupId:String(route.query.backup||''),routineId:String(route.query.routine||'')})),{backupId,routineId}=toRefs(selection),library=ref([]),index=ref(null),plan=ref(null),source=ref(null),loading=ref(false),busy=ref(false),error=ref(''),status=ref('请选择备份'),current=shallowRef(null),stopInfo=ref(null),inputs=ref({}),recentEvents=ref([]),runtimeSignals=shallowRef({})
const runMode=ref('routine'),automaticSignals=ref(true),targetHeight=ref(800),barrel=ref('left'),cell=shallowRef(null),capacityLitres=ref(props.toolType==='tool-700'?100:90)
const parameterError=ref(''),nextStep=shallowRef(null)
const substitutions=ref(0),runMs=ref(0)
let runStart=null
function finishTiming(){
 if(runStart!==null){runMs.value+=Math.max(0,Date.now()-runStart);runStart=null}
}
function checkParameters(){
 if(!index.value?.automation||!automaticSignals.value)return ''
 if(!Number.isFinite(targetHeight.value)||targetHeight.value<40||targetHeight.value>900)return '预设装填高度应为 40–900 mm'
 if(!Number.isFinite(capacityLitres.value)||capacityLitres.value<10||capacityLitres.value>250)return '估算斗容应为 10–250 L'
 return ''
}
watch([targetHeight,capacityLitres,automaticSignals],()=>{if(parameterError.value)parameterError.value=checkParameters()})
const modeTips={preview:'自动模拟设备反馈，观看生产过程',verify:'按当前备份检查程序，缺失源码时停止',diagnose:'查看信号变化，手动设置模拟输入'}
const panelRoot=ref(null),poseInvalid=ref(false),entryNotice=ref(''),usedHistory=ref(false)
function revealSignals(){
 const block=props.signalsTarget?.querySelector('.program-signals')
 if(block){block.open=true;block.scrollIntoView({block:'nearest'})}
}
function revealSource(){
 const block=panelRoot.value?.querySelector('.program-source-details')
 if(block){block.open=true;block.scrollIntoView({block:'nearest'})}
}
function requestAttention(){
 emit('attention')
 if(typeof requestAnimationFrame==='undefined')return
 requestAnimationFrame(()=>{
  const root=panelRoot.value
  const target=root?.querySelector('.program-inputs')||root?.querySelector('.program-error,.program-now.is-error')||root?.querySelector('.program-trace')
  target?.scrollIntoView({block:'nearest'})
 })
}
const diagnosticFeed=ref(false)
const modes={preview:'预演',verify:'程序验证',diagnose:'信号排查'}
const mode=ref('preview'),preview=computed(()=>mode.value==='preview'),ended=ref(false)
const signalDiagnosis=computed(()=>mode.value==='diagnose'),authorSource=ref(false),sourceLocked=ref(false)
function changeMode(key){
 if(busy.value||sourceLocked.value||mode.value===key)return
 parameterError.value='';mode.value=key;diagnosticFeed.value=false;automaticSignals.value=true;authorSource.value=false;inputs.value={}
}
const signalChanges=shallowRef([])
function recordSignals(next){
 if(!signalDiagnosis.value)return
 const previous=runtimeSignals.value,changes=[]
 if(!Object.keys(previous).length)return
 for(const [name,value] of Object.entries(next)){
  if(previous[name]===value)continue
  const signal=signalChoices.value.find(item=>item.name.toLowerCase()===name)
  const label=signal&&programSignalLabel(signal,signalProfile.value)
  changes.push((label?label+' · ':'')+name+'　'+(previous[name]??'未设')+' → '+value)
 }
 if(changes.length)signalChanges.value=[...changes,...signalChanges.value].slice(0,50)
}
const processText=computed(()=>{
 const c=cell.value
 if(!c||error.value||ended.value||stopInfo.value?.type==='blocked')return ''
 const pot=c.barrel==='right'?'右甑':'左甑'
 if(c.complete)return pot+' · 装填完成'
 if(waitingForSignal.value)return stopInfo.value.kind==='job'||stopInfo.value.kind==='height-key'?'':pot+' · 等待设备反馈'
 if(c.signals?.do178_duqu_zaomian_gaodu||current.value?.routine?.toLowerCase()==='duqu_zaomian_gaodu')return pot+' · 测量糟面高度'
 if(c.receiving)return pot+(c.receivePhase==='refill'||!c.hopperVolume&&!c.loaded?' · 等待送料':' · 接料')
 if(/^gofeedcnv2$/i.test(current.value?.routine||''))return pot+' · 返回接料位'
 const label=({转运:'向'+pot+'转运',铺料:'正在铺料',空斗返回:'空斗返回接料',料斗已空:'斗内物料已用完',收尾:'装填收尾'})[c.stage]
 return label?pot+' · '+(busy.value?label:label.replace('正在','')):''
})
const hasAuthorCopy=computed(()=>!!(source.value?.simulationCompatibility?.file&&source.value?.simulationCompatibility?.heightFile&&index.value?.automation))
const dwellSeconds=ref(null)
const encounteredSignals=shallowRef(new Map())
const heightFile=computed(()=>source.value?.simulationCompatibility?.heightFile)
const heightLines=computed(()=>heightFile.value?.text.split(/\r?\n/)||[])
const heightRows=shallowRef([]),heightReading=ref(null),heightOffset=ref(null)
const displayFiles=computed(()=>[...(source.value?.files||[]),source.value?.simulationCompatibility?.file,heightFile.value].filter(Boolean))
const fillPercent=computed(()=>cell.value?Math.min(100,100*(cell.value.depositedVolume||0)/cell.value.targetVolume):0)
watch(()=>props.toolType,type=>{if(!busy.value&&!sourceLocked.value)capacityLitres.value=type==='tool-700'?100:90})
const routines=computed(()=>index.value?.routines?.filter(item=>item.kind==='PROC')||[])
const selectedBackupName=computed(()=>{
 const selected=library.value.find(item=>item.id===backupId.value)
 return selected?.displayName || selected?.filename || ''
})
const mainEntry=computed(()=>{
 const configured=routines.value.find(routine=>routine.id===index.value?.automation?.entry)
 if(configured)return configured
 const mains=routines.value.filter(routine=>/^main$/i.test(routine.name))
 if(mains.length===1)return mains[0]
 const primary=mains.filter(routine=>/^(?:T_ROB1|TASK1)$/i.test(routine.task))
 return primary.length===1?primary[0]:null
})
const signalChoices=computed(()=>{
 const configured=new Map(backupSignals(source.value).map(signal=>[signal.name.toLowerCase(),signal]))
 for(const signal of index.value?.simulationInputs||[])if(signal.kind==='signal'&&!configured.has(signal.name.toLowerCase()))configured.set(signal.name.toLowerCase(),signal)
 for(const [key,signal] of encounteredSignals.value)if(!configured.has(key))configured.set(key,signal)
 return [...configured.values()]
})
const signalProfile=computed(()=>index.value?.automation?.id)
const motionRows=computed(()=>(plan.value?.actions||[]).map(action=>({action,point:describeProgramPoint(action,plan.value.frames)})))
const declarations=computed(()=>rapidDeclarations(displayFiles.value))
const showSignalWait=computed(()=>dwellSeconds.value===null&&stopInfo.value?.type==='wait'&&stopInfo.value.kind!=='time')
const waitingForSignal=computed(()=>!busy.value&&showSignalWait.value)
const blocked=computed(()=>stopInfo.value?.type==='blocked')
const actionText=computed(()=>{
 if(poseInvalid.value)return '需重置'
 if(blocked.value)return missingSource.value?'缺少源码':'已阻塞'
 if(ended.value)return '已结束'
 if(waitingForSignal.value)return '查看输入'
 if(sourceLocked.value)return '继续运行'
 return routineId.value&&routineId.value!==mainEntry.value?.id?'运行例程':'运行主程序'
})
watch([waitingForSignal,blocked,error,parameterError,ended],values=>{if(values.some(Boolean))requestAttention()},{flush:'post'})
watch([sourceLocked,ended],()=>emit('locked',sourceLocked.value&&!ended.value),{flush:'sync'})
const missingSource=computed(()=>blocked.value&&['protected-motion','protected-function','unknown-routine'].includes(stopInfo.value.code))
const blockedHelp=computed(()=>{
 if(!blocked.value)return ''
 if(missingSource.value){
  if(!preview.value&&hasAuthorCopy.value&&!authorSource.value&&stopInfo.value.code!=='unknown-routine')return '请重新开始，在高级设置中选择历史源码或换用可读备份。也可以切回预演。'
  return '请更换含所需可读源码的备份。'
 }
 if(stopInfo.value.needs?.length)return '请补齐下方输入后重新执行。'
 if(stopInfo.value.code?.startsWith('solve'))return '请核对当前行的运动目标和工具坐标，重新开始后再验证。'
 return '请核对当前行及提示，排除原因后重新开始。'
})
const currentStatus=computed(()=>{
 if(poseInvalid.value)return '姿态已改变，请重新开始'
 if(error.value)return '已停止'
 if(parameterError.value)return '请检查装填参数'
 if(loading.value)return '加载程序…'
 if(waitingForSignal.value&&['height-key','job'].includes(stopInfo.value?.kind))return stopInfo.value.message
 if(waitingForSignal.value)return needs.value.some(n=>n.kind!=='signal')?'等待输入参数':'等待模拟信号'
 if(dwellSeconds.value!==null)return (busy.value?'程序等待':'已暂停')+' · 剩余 '+dwellSeconds.value.toFixed(1)+' 秒'
 if(busy.value)return status.value.startsWith('正在')?status.value:'运行中'
 if(!library.value.length)return '暂无备份'
 return status.value
})
const needs=computed(()=>{
 const stop=stopInfo.value
 if(stop?.type==='wait'&&stop.signal&&(!showSignalWait.value||!stop.needs?.length)){
  const configured=signalChoices.value.find(item=>item.name.toLowerCase()===stop.signal.toLowerCase())
  return [{kind:'signal',name:configured?.name||stop.signal,type:configured?.type||'DI',label:configured?.label,current:stop.current,expected:stop.expected,operator:'='}]
 }
 if(stop?.type==='wait'&&!showSignalWait.value)return []
 const requested=stop?.needs||[]
 if(requested.length)return requested.map(item=>{
  const configured=item.kind==='signal'&&signalChoices.value.find(signal=>signal.name.toLowerCase()===item.name.toLowerCase())
  return configured?{...item,name:configured.name,type:configured.type||item.type,label:configured.label||item.label}:item
 })
 return !session.state?(plan.value?.simulationInputs||[]).filter(i=>i.kind==='parameter'):[]
})
const waitRows=computed(()=>needs.value.map(item=>{
 const meaning=item.kind==='signal'?programSignalLabel(item,signalProfile.value):''
 if(!Number.isFinite(item.current))return {...item,meaning,detail:item.reason}
 const current=programSignalValue(item,item.current,signalProfile.value)
 const expected=programSignalValue(item,item.expected,signalProfile.value)
 const condition=item.operator==='='?' · 需要 '+expected:item.operator?' · 需要 '+item.operator+' '+expected:''
 return {...item,meaning,detail:(item.defaulted?'未设，模拟值 ':'当前 ')+current+condition}
}))
const waitingSignals=computed(()=>new Map(waitingForSignal.value?waitRows.value.filter(item=>item.kind==='signal').map(item=>[item.name.toLowerCase(),item]):[]))
const signalRows=computed(()=>signalChoices.value.map(signal=>{
 const key=signal.name.toLowerCase(),waiting=waitingSignals.value.get(key)
 return {...signal,waiting,value:runtimeSignals.value[key]??waiting?.current,override:inputs.value[signal.name]}
}))
function canSupply(item){return item.kind!=='signal'||abbSignalDirection(item.type)==='input'}
let disposed=false,generation=0
function report(text){status.value=text;emit('status',text)}
function annotate(item){
 if(!item)return null
 const stack=session.state?.stack,routines=index.value?.routines||[]
 const routine=routines.find(r=>r.id===item.routineId)
  ||routines.find(r=>r.fileId===item.fileId&&r.name===item.routine)
  ||routines.find(r=>r.id===stack?.at(-1)?.routineId&&(!item.routine||r.name===item.routine))
  ||routines.find(r=>r.task===session.state?.task&&r.name===item.routine)
  ||plan.value?.routine
 const file=displayFiles.value.find(f=>f.id===(item.fileId||routine?.fileId)),line=item.line
 const lines=file?.text?.split(/\r?\n/)||[],start=Math.max(0,(line||1)-4)
 return {...item,routineId:routine?.id||item.routineId,fileId:file?.id||routine?.fileId,file:file?.name||item.file||routine?.file,task:routine?.task,module:routine?.module,code:(line&&lines[line-1]?.trim())||(item.type==='motion'?item.code:'')||item.instruction||'',excerpt:lines.slice(start,start+14).map((text,i)=>({line:start+i+1,text}))}
}
const completedCount=ref(0),completed=shallowRef([]),evidence=ref('')
const activeMotion=shallowRef(null),samples=shallowRef([]),traceUnavailable=ref(false)
const traceScope=ref('recent'),showPath=computed({get:()=>props.traceEnabled!==false,set:value=>emit('update:traceEnabled',value)}),showPlot=ref(false)
const traceHistory=createTraceHistory()
const latestPoint=computed(()=>samples.value.at(-1))
const plot=computed(()=>showPlot.value?projectTrace(samples.value):null)
function refreshTrace(){
 samples.value=traceHistory.points(traceScope.value)
 emit('trace',showPath.value?samples.value:[])
}
watch([traceScope,showPath],refreshTrace)
let lastSample=0,strokeStart=true
function resetTrace(){
 runStart=null;runMs.value=0;substitutions.value=0;nextStep.value=null;parameterError.value=''
 activeMotion.value=null;traceHistory.clear();refreshTrace();showPlot.value=false;signalChanges.value=[];ended.value=false;completed.value=[];completedCount.value=0
 evidence.value='';traceUnavailable.value=false;strokeStart=true
 heightRows.value=[];heightReading.value=null;heightOffset.value=null
}
function samplePose(force=false){
 const event=activeMotion.value
 if(!event||traceUnavailable.value)return
 const now=performance.now()
 if(!force&&now-lastSample<50)return
 lastSample=now
 let p
 try{p=tracePoint(props.joints,event,plan.value?.frames)}catch{p=null}
 if(!p){traceUnavailable.value=true;emit('trace',[]);return}
 const last=samples.value.at(-1)
 if(last&&last.x===p.x&&last.y===p.y&&last.z===p.z){strokeStart=false;return}
 const phase=cell.value?.receiving?'接料':cell.value?.stage
 const color=phase==='铺料'?'#078351':phase==='接料'||phase==='空斗返回'?'#a04ab5':phase==='转运'?'#2169bc':'#008994'
 traceHistory.push({...p,start:strokeStart,color});refreshTrace()
 strokeStart=false
}
watch(()=>props.joints,()=>samplePose(),{flush:'sync'})
async function animate(motion){
 const event=motion.context
 if(event?.type!=='motion')return renderMotion(motion)
 activeMotion.value=event;strokeStart=true;traceUnavailable.value=false
 samplePose(true)
 try{await renderMotion(motion)}
 finally{if(activeMotion.value===event){samplePose(true);activeMotion.value=null}}
}
function renderMotion(motion){return new Promise((resolve,reject)=>{if(!props.motionAllowed||props.speedPercent<=0){reject(Error(props.interlockReason||'运动许可已撤销'));return}emit('move',{...motion,speed:()=>props.speedPercent/100,done:ok=>ok===false?reject(Error('动作已停止，程序位置保留')):resolve()})})}
const localProgram=createLocalProgram({createWorker:()=>new Worker(programWorkerUrl,{type:'module'}),fallback:async(body,options)=>(await simulateRobotProgram(backupId.value,body,options)).data})
const session=new AbbProgramSession({request:(body,options)=>localProgram.request(body,options),getJoints:()=>props.joints,move:animate,stopMotion:()=>emit('stop'),frames:()=>plan.value?.frames||{},speed:()=>props.speedPercent/100,update:patch=>{
 if(disposed)return
 if('dwellSeconds' in patch)dwellSeconds.value=patch.dwellSeconds
 if('toolSignals' in patch){recordSignals(patch.toolSignals||{});runtimeSignals.value=patch.toolSignals||{};emit('tool-signals',patch.toolSignals)}
 if('cell' in patch){cell.value=patch.cell;emit('cell',patch.cell)}
 if('busy' in patch){if(!patch.busy)finishTiming();busy.value=patch.busy;emit('running',patch.busy)}
 if('error' in patch){if(patch.error?.includes('姿态已手动改变'))poseInvalid.value=true;error.value=patch.error;if(patch.error)report('已停止：'+patch.error)}
 if('stop' in patch){
  nextStep.value=patch.stop?.next?annotate(patch.stop.next):null
  ended.value=patch.stop?.type==='end';stopInfo.value=patch.stop
  const signals=patch.stop?.needs?.filter(item=>item.kind==='signal')||[]
  if(signals.length){
   const next=new Map(encounteredSignals.value)
   for(const {name,type} of signals)next.set(name.toLowerCase(),{name,type})
   encounteredSignals.value=next
  }
 }
 if(patch.current?.line){current.value=annotate(patch.current);emit('location',current.value)}
 if(patch.status)report(patch.stop?.type==='end'&&runMode.value==='full'&&cell.value?(cell.value.complete?'装填完成 · '+cell.value.targetHeight+' mm':'主程序已结束，装填未完成'):patch.status)
 if(patch.current?.fileId?.startsWith('legacy:'))usedHistory.value=true
 const steps=patch.events?.filter(e=>e.type==='height-step')||[]
 if(steps.length){
  heightRows.value=[...heightRows.value,...steps].slice(-100)
  for(const step of steps){
   if(step.target==='gaodu1')heightReading.value=step.value
   if(step.target==='ndiszoffs')heightOffset.value=step.value
  }
 }
 for(const event of patch.events||[]){
  if(event.type==='motion'){
   const {file,line,routine,code,instruction}=event
   completed.value=[{number:++completedCount.value,file,line,routine,code,instruction},...completed.value.slice(0,19)]
  }
  if(event.type==='provenance'||event.type==='height-step'||event.legacy||event.fileId?.startsWith('legacy:'))usedHistory.value=true
  if(event.autoFeed||event.type==='substitution')substitutions.value++
  if(event.autoFeed)evidence.value='模拟替代 · 空斗自动返回接料'
  if(event.type==='substitution'||event.type==='provenance')evidence.value=event.message||('模拟替代 · '+event.routine)
 }
 if(patch.events?.length)recentEvents.value=[...recentEvents.value,...patch.events.filter(e=>e.type!=='height-step')].slice(-8)
}})
function stop(){++generation;finishTiming();session.stop();if(!session.state&&!session.pending)sourceLocked.value=false;busy.value=false;emit('running',false);report('已暂停，保留当前程序位置')}
function clear({keepSignals=false}={}){const overrides=inputs.value;session.clear();poseInvalid.value=false;usedHistory.value=false;entryNotice.value='';sourceLocked.value=false;dwellSeconds.value=null;resetTrace();busy.value=false;emit('running',false);stopInfo.value=null;recentEvents.value=[];current.value=null;emit('location',null);inputs.value=keepSignals?overrides:{};runtimeSignals.value={};error.value='';cell.value=null;emit('cell',null);emit('tool-signals',null)}
async function loadBackup(requested=''){
 const id=++generation;clear();authorSource.value=false;diagnosticFeed.value=false;encounteredSignals.value=new Map();plan.value=null;index.value=null;source.value=null;loading.value=true
 try{
  if(!backupId.value){report('请选择备份');return}
  const [motion,backup]=await Promise.all([getRobotMotion(backupId.value),getRobotBackup(backupId.value)])
  if(disposed||id!==generation)return
  localProgram.load(backup.data.report)
  index.value=motion.data;source.value=backup.data.report
  const selected=routines.value.find(r=>r.id===requested)
  routineId.value=selected?.id||mainEntry.value?.id||''
  if(requested&&!selected)entryNotice.value='所选位置不是可运行的过程，请核对运行入口。'
  rememberBackup()
  if(routineId.value)await fetchRoutine(id)
  else report('未找到唯一的主程序')
 }catch(e){if(id===generation)error.value=e.response?.data?.msg||e.message}finally{if(id===generation)loading.value=false}
}
function initialSource(){
 const routine=plan.value?.routine
 if(!routine)return
 const lines=(displayFiles.value.find(file=>file.id===routine.fileId)?.text||'').split(/\r\n|\n|\r/)
 const declared=new Map(declarations.value.filter(entry=>entry.fileId===routine.fileId&&entry.scope===routine.name).map(entry=>[entry.line,entry.endLine]))
 let line=routine.startLine+1
 while(line<routine.endLine){
  if(declared.has(line)){line=declared.get(line)+1;continue}
  if(!/^\s*(?:!|$|[A-Za-z_]\w*\s*:\s*(?:!|$))/.test(lines[line-1]||''))break
  line++
 }
 current.value=annotate({routine:routine.name,routineId:routine.id,fileId:routine.fileId,line:line<=routine.endLine?line:routine.startLine})
 emit('location',current.value)
}
async function fetchRoutine(id){if(!backupId.value||!routineId.value)return;const result=(await getRobotMotion(backupId.value,routineId.value)).data;if(disposed||id!==generation)return;plan.value=result;initialSource();report('待运行')}
async function loadRoutine(){const id=++generation;clear({keepSignals:true});plan.value=null;loading.value=true;try{await fetchRoutine(id)}catch(e){if(id===generation)error.value=e.response?.data?.msg||e.message}finally{if(id===generation)loading.value=false}}
async function locatePoint(action){
 if(!props.motionAllowed){error.value=props.interlockReason||'手动运动未使能';return}
 if(busy.value||loading.value||sourceLocked.value)return
 const id=generation
 try{
  const motion=prepareProgramMotion(action,props.joints,plan.value.frames)
  clear();current.value=annotate(action);busy.value=true
  await animate(motion)
  if(id===generation)report('已移到第 '+action.line+' 行目标点')
 }catch(e){if(id===generation)error.value=e.message}
 finally{if(id===generation)busy.value=false}
}
function values(){const result={};for(const [name,value] of Object.entries(inputs.value)){if(value===undefined||value==='')continue;try{result[name]=typeof value==='string'?JSON.parse(value):value}catch{throw Error(name+' 需要有效数值或 JSON')}}return result}
async function execute(single=false,operatorKey){
 if(!props.motionAllowed){error.value=props.interlockReason||'手动运动未使能';return}
 if(busy.value||loading.value||poseInvalid.value)return
 if(!plan.value){report('请选择可运行的程序入口');return}
 if(session.ended){report('主程序已结束，可重新开始');return}
 if(blocked.value)return
 if(!session.state){
  parameterError.value=checkParameters()
  if(parameterError.value){error.value='';return}
 }
 const executionGeneration=generation;busy.value=true;emit('running',true);
 try{
  const signals={},parameters={},data={}
  for(const [name,value] of Object.entries(values())){
   const signal=signalChoices.value.find(s=>s.name.toLowerCase()===name.toLowerCase())||needs.value.find(s=>s.kind==='signal'&&s.name===name)
   if(signal){if(!validSignalValue(signal.type,value))throw Error(name+' 的模拟值无效');signals[name]=value}
   else if(plan.value.simulationInputs?.some(s=>s.kind==='parameter'&&s.name===name))parameters[name]=value
   else data[name]=value
  }
  const automation=index.value.automation&&automaticSignals.value?{profile:index.value.automation.id,authorSource:hasAuthorCopy.value&&authorSource.value,targetHeight:targetHeight.value,barrel:barrel.value,capacityLitres:capacityLitres.value}:null
  if(automation?.authorSource&&plan.value.routine?.name?.toLowerCase()==='qs'){
   data.bbarrellinuse=barrel.value==='left'
   data.bbarrelrinuse=barrel.value==='right'
  }
  if(!session.state&&index.value.automation) {
   report('正在加载设备…')
   const plant=await props.prepareCell?.({barrel:barrel.value,isCurrent:()=>!disposed&&executionGeneration===generation})
   if(automation&&plant)Object.assign(automation,plant)
  }
  if(disposed||executionGeneration!==generation)return
  report('正在启动程序…')
  sourceLocked.value=true;nextStep.value=null;runStart=Date.now()
  await session.run({single,executionMode:mode.value,diagnosticFeed:signalDiagnosis.value&&diagnosticFeed.value,readSignals:signalDiagnosis.value?readDiagnosticInputs:undefined,operatorKey,routine:routineId.value,signals,inputs:data,parameters,automation,toolType:props.toolType,pauseOnSignalWait:signalDiagnosis.value})
 }catch(e){if(executionGeneration===generation)error.value=e.message}finally{
  if(executionGeneration===generation&&!session.running){
   finishTiming()
   if(!session.state&&!session.pending)sourceLocked.value=false
   busy.value=false;emit('running',false)
  }
 }
}
function start(){runMode.value=routineId.value===mainEntry.value?.id?'full':'routine';return execute(false)}
function step(){runMode.value=routineId.value===mainEntry.value?.id?'full':'routine';return execute(true)}
function resume(){if(session.state&&needs.value.some(item=>item.kind==='input'||item.kind==='parameter')){const supplied=inputs.value;clear();inputs.value=supplied;report('应用缺失输入后，从当前例程开头重新执行')}return execute(false)}
async function restart(){const id=++generation;clear();emit('reset-pot',barrel.value);runMode.value='routine';busy.value=true;emit('running',true);try{await props.resetPose?.({automation:!!index.value?.automation});if(disposed||id!==generation)return;initialSource();report('已回到起始位，程序与装填进度已重置')}catch(e){if(id===generation)error.value=e.message}finally{if(id===generation){busy.value=false;emit('running',false)}}}
async function back(){const n=session.history.length;await session.back();if(session.history.length<n){resetTrace();dwellSeconds.value=null;stopInfo.value=null;current.value=null;emit('location',null)}}
function poseChanged(){session.markManualPoseChange();busy.value=false;poseInvalid.value=!!session.manualPoseChanged;if(session.manualPoseChanged)report('姿态已手动改变，重新开始后再运行程序')}
function canSwitch(){
 return !busy.value&&!loading.value&&(!sourceLocked.value||ended.value||window.confirm('切换将清空本轮程序进度和轨迹，确定切换吗？'))
}
function selectRoutine(id){if(!canSwitch())return;routineId.value=id;return loadRoutine()}
function selectBackup(id){if(!canSwitch())return;backupId.value=id;routineId.value='';return loadBackup()}
function changeBackup({target}){selectBackup(target.value);target.value=backupId.value}
function changeRoutine({target}){selectRoutine(target.value);target.value=routineId.value}
function lastBackupKey(){
 const user=getUser()
 return user?.id!=null?'robot-library-last-'+user.id:''
}
function rememberBackup(){
 try{const key=lastBackupKey();if(key&&backupId.value)localStorage.setItem(key,backupId.value)}catch{}
}
async function refreshNames(){
 try{
  const rows=(await listRobotBackups()).data
  if(!disposed&&rows.some(r=>r.id===backupId.value))library.value=rows
 }catch{/* Keep the loaded program when the library is temporarily unavailable. */}
}
function resetPointer(id){if(busy.value||loading.value)return;if(id&&id!==routineId.value)return selectRoutine(id);clear({keepSignals:true});runMode.value='routine';initialSource();report('程序指针已回到例程开头')}
function validSignalValue(type,value){
 return Number.isFinite(value)&&(!/^(DI|DO)$/i.test(type)||value===0||value===1)&&(!/^(GI|GO)$/i.test(type)||Number.isInteger(value))
}
function setSignal(name,value){if(busy.value||loading.value)return;const signal=signalChoices.value.find(item=>item.name===name);if(!signal)return
 if(value!==undefined&&!validSignalValue(signal.type,value))return
 inputs.value={...inputs.value,[name]:value}
}
const inputSignals=computed(()=>new Map(signalChoices.value.filter(s=>abbSignalDirection(s.type)==='input').map(s=>[s.name,s])))
const overrideCount=computed(()=>Object.keys(readDiagnosticInputs()).length)
function readDiagnosticInputs(){
 const result={}
 for(const [name,value] of Object.entries(inputs.value)){
  const item=inputSignals.value.get(name)||needs.value.find(s=>s.kind==='signal'&&s.name===name&&canSupply(s))
  if(item&&value!==undefined&&value!==''&&validSignalValue(item.type,Number(value)))result[name]=Number(value)
 }
 return result
}
function setDiagnosticSignal(name,value){
 const item=inputSignals.value.get(name)
 if(!signalDiagnosis.value||loading.value||!item)return
 if(value!==undefined&&!validSignalValue(item.type,value))return
 inputs.value={...inputs.value,[name]:value}
}
function clearOverrides(){
 if(!signalDiagnosis.value)return
 inputs.value=Object.fromEntries(Object.entries(inputs.value).filter(([name])=>!inputSignals.value.has(name)))
}
defineExpose({refreshNames,start,step,stop,back,poseChanged,restart,resetPointer,selectRoutine,selectBackup,setSignal})
watch([plan,source,index,recentEvents,signalRows,library,loading,status,runMode],()=>emit('context',{routine:plan.value?.routine,routines:routines.value,library:library.value,backup:library.value.find(b=>b.id===backupId.value),files:displayFiles.value,frames:plan.value?.frames||{},signals:signalRows.value,declarations:declarations.value,events:recentEvents.value,status:status.value,loading:loading.value,controllerMode:runMode.value==='full'?'auto':'manual'}))
watch(error,value=>{if(value)emit('status','已停止：'+value)})
watch(()=>props.motionAllowed,allowed=>{if(!allowed&&session.running){stop();error.value=props.interlockReason||'手动运动许可已撤销'}})
onMounted(async()=>{
 loading.value=true
 try{
  library.value=(await listRobotBackups()).data
  if(disposed)return
  const explicit=backupId.value
  let last=''
  try{const key=lastBackupKey();if(key)last=localStorage.getItem(key)}catch{}
  const rows=library.value
  backupId.value=rows.find(b=>b.id===explicit)?.id||rows.find(b=>b.id===last)?.id||rows[0]?.id||''
  if(explicit&&explicit!==backupId.value){
   backupId.value='';routineId.value='';entryNotice.value='指定的备份不可用，请重新选择。'
  }else if(backupId.value)await loadBackup(routineId.value)
  window.addEventListener('focus',refreshNames)
 }catch(e){if(!disposed)error.value=e.response?.data?.msg||e.message}
 finally{if(!disposed)loading.value=false}
})
onBeforeUnmount(()=>{window.removeEventListener('focus',refreshNames);emit('trace',[]);disposed=true;++generation;session.stop();localProgram.dispose();emit('running',false)})
</script>
<style scoped src="./AbbProgramControl.css"></style>

