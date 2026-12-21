<template>
 <div class="park-assistant" @keydown.esc.stop="collapse">
  <section v-if="turns.length && visible" class="quick-response" aria-label="智能问询结果">
   <header>
    <b><el-icon><MagicStick/></el-icon> 智能问询</b>
    <small v-if="!quota?.unlimited">{{quotaLabel}}</small>
    <button type="button" @click="newConversation();focusInput()">新对话</button>
    <button type="button" @click="collapse" title="收起回答" aria-label="收起回答"><el-icon><ArrowDown/></el-icon></button>
   </header>
   <div class="quick-history" ref="history" role="log" aria-label="问答记录" aria-live="polite">
    <article v-for="turn in turns" :key="turn.id">
     <div class="quick-question">{{turn.displayQuestion}}</div>
     <p v-if="turn.pending" role="status">正在查询…</p>
     <div v-else-if="turn.error" role="alert">
      <p>{{turn.error}}</p>
      <button v-if="turn===lastTurn && turn.retryable" class="quick-option" type="button" :disabled="busy" @click="retry(turn)">重试</button>
     </div>
     <template v-else-if="turn.result">
      <p class="quick-answer">{{turn.result.answer}}</p>
      <InquiryChoices v-if="turn === lastTurn && turn.result.options?.length" :options="turn.result.options" :busy="busy" @choose="applyOption(turn, $event)" />
      <InquirySources v-if="turn.result.references" :result="turn.result" :workshops="workshopNames" :link-for="linkFor" />
      <ul v-else-if="turn.result.items.length">
       <li v-for="(item,i) in turn.result.items.slice(0,turn.shown||4)" :key="item.url||i">
        <div>
         <strong>{{item.title}}</strong>
         <span v-if="item.quantity!=null" class="quick-qty">{{item.quantity}} {{item.unit}}</span>
         <small>{{[item.spec,item.code,workshopNames[item.workshopCode]].filter(Boolean).join(' · ')}}</small>
         <small v-if="item.location && !turn.result.answer.includes(item.location)">{{item.location}}</small>
         <small v-else-if="!item.location && item.excerpt">{{item.excerpt}}</small>
        </div>
        <router-link v-if="linkFor(item)" :to="linkFor(item)">{{linkFor(item).path==='/warehouse-3d'?'查看库位':item.link.path==='/inventory'?'查看备件':'查看资料'}} <el-icon><TopRight/></el-icon></router-link>
       </li>
      </ul>
      <button v-if="!turn.result.references && turn.result.items.length>(turn.shown||4)" class="quick-more" type="button" @click="turn.shown=(turn.shown||4)+10">显示更多（剩余 {{turn.result.items.length-(turn.shown||4)}} 条）</button>
     </template>
    </article>
   </div>
  </section>
  <form class="map-dock" @submit.prevent="send">
   <el-icon><MagicStick/></el-icon>
   <button v-if="turns.length&&!visible" class="quick-reopen" type="button" @click="visible=true;showLatest()">查看回答</button>
   <b v-else>智能问询</b>
   <input v-model="question" ref="composerInput" maxlength="500" :placeholder="placeholder" aria-label="智能问询" autocomplete="off">
   <button v-if="busy" type="button" aria-label="停止等待" title="停止等待" @click="cancelQuestion"><el-icon><VideoPause/></el-icon></button>
   <button v-else type="submit" :disabled="!question.trim()" aria-label="发送问题" title="发送问题"><el-icon><Position/></el-icon></button>
  </form>
 </div>
</template>
<script setup>
import InquirySources from '../components/InquirySources.vue'
import InquiryChoices from '../components/InquiryChoices.vue'
import { useInquiry } from '../utils/use-inquiry.mjs'
import { ref, nextTick } from 'vue'
import { canReadFeature, isFeatureEntryVisible } from '../utils/feature-access.mjs'
const { ask, question, turns, lastTurn, history, composerInput, busy, applyOption, cancelQuestion,
  retry, newConversation, quota, quotaLabel, account, workshopNames, showLatest, placeholder } = useInquiry(true)
const visible = ref(false)
function collapse(){visible.value=false;composerInput.value?.blur()}
function focusInput(){nextTick(()=>composerInput.value?.focus())}
function send(){
 if(!question.value.trim() || busy.value) return
 visible.value=true
 return ask()
}
function linkFor(item){
 const link=item.link
 if(!link||!isFeatureEntryVisible(account,link.path))return
 if(link.path==='/inventory'&&link.query.workshopCode&&link.query.workshopCode!=='qu_making'&&
   /号货架.*层.*货位/.test(item.location||'')&&canReadFeature(account,'/warehouse-3d')&&isFeatureEntryVisible(account,'/warehouse-3d')){
  return {path:'/warehouse-3d',query:{partId:link.query.inventoryId,workshopCode:link.query.workshopCode}}
 }
 return link
}
</script>
<style scoped>
.park-assistant{position:absolute;bottom:4%;left:50%;transform:translateX(-50%);width:min(76%,650px);z-index:5;color:var(--portal-ink)}
.park-assistant .map-dock{position:relative;bottom:auto;left:auto;transform:none;width:100%;box-sizing:border-box}
.park-assistant .map-dock .quick-reopen{background:none;color:var(--teal);width:auto;font:inherit;font-weight:600}
.park-assistant .map-dock button:disabled{cursor:default}
.quick-response{margin-bottom:10px;border-radius:17px;border:1px solid var(--portal-line);background:var(--map-glass);backdrop-filter:blur(18px);box-shadow:0 12px 36px #03132133;overflow:hidden;font-size:14px;line-height:1.65}
.quick-response header,.quick-response b,.quick-response a,.quick-response li{display:flex;align-items:center;gap:8px}
.quick-response header{padding:10px 16px;border-bottom:1px solid var(--portal-line)}
.quick-response header b{color:var(--teal);margin-right:auto}
.quick-response button,.quick-response a{color:var(--teal);padding:4px 6px;font-size:13px;text-decoration:none;white-space:nowrap}
.quick-response :is(button,a):hover{background:var(--teal-bg);border-radius:6px}
.quick-history{overflow:auto;max-height:min(43dvh,420px);overscroll-behavior:contain;scrollbar-width:thin}
.quick-history article{padding:14px 20px;overflow-wrap:anywhere}
.quick-history article+article{border-top:1px solid var(--portal-line)}
.quick-question{background:var(--teal-bg);color:var(--teal);margin-left:auto;padding:6px 12px;border-radius:12px 12px 2px 12px;width:fit-content;max-width:88%}
.quick-history p{margin:12px 0 4px;white-space:pre-wrap;color:inherit;font-size:15px}
.quick-response ul{padding:0;margin:10px 0 0;list-style:none}
.quick-response li{border-top:1px solid var(--portal-line);justify-content:space-between;padding:9px 0}
.quick-response li:last-child{padding-bottom:0}
.quick-response small{display:block;color:var(--portal-muted);font-size:12px}
.quick-qty{color:var(--teal);font-weight:600;margin-left:12px}
.quick-response .quick-option{background:var(--teal-bg);padding:5px 10px;border-radius:7px}
.quick-response .quick-more{margin-top:6px}
@media(max-width:980px){.park-assistant{width:94%;bottom:10px}.quick-history{max-height:min(32dvh,240px)}.quick-history article{padding:10px 12px}.quick-response header{padding:6px 12px}.quick-response header small{max-width:36%;font-size:10px}}
</style>
