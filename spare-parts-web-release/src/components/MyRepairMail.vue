<template>
 <section v-if="allowed" id="repair-mail" class="my-mail" aria-label="我的邮箱">
  <div class="mail-summary">
   <span>我的邮箱</span>
   <strong>{{state?(state.bound?state.masked:'未绑定'):(error?'读取失败':'读取中…')}}</strong>
   <button v-if="state" class="mail-open" type="button" @click="showMail">{{state.bound?'管理':state.enabled?'绑定':'查看'}}</button>
   <button v-else-if="error" class="mail-open" type="button" @click="load">重试</button>
  </div>
  <div v-if="profileChannels" class="mail-summary">
   <span>工单通知</span>
   <strong>通知渠道</strong>
   <router-link class="mail-open" to="/repair-orders?settings=1" aria-label="设置工单通知渠道">设置</router-link>
  </div>
  <el-dialog v-model="visible" :title="state?.bound?'管理邮箱':'绑定邮箱'" append-to-body destroy-on-close align-center width="min(440px, 92vw)" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="cancel">
  <div class="my-mail">
  <div v-if="state?.bound" class="mail-heading">
   <strong class="mail-address">{{state.masked}}</strong>
   <span>{{state.primary?'工单首选':state.backup?'工单备用':'已验证'}}</span>
  </div>
  <p v-if="state&&!state.enabled">发件服务暂不可用，请联系管理员。</p>
  <p v-else-if="state&&!state.bound">绑定 QQ 邮箱，接收维修工单提醒。</p>
  <p v-else-if="state&&!state.primary&&!state.backup">{{channelHint}}</p>
  <p v-else-if="!state&&!error">正在读取绑定状态…</p>
  <div v-if="state&&!editing&&!confirming" class="mail-actions">
   <button v-if="state.enabled" type="button" :disabled="busy" @click="begin">{{state.bound?'更换邮箱':'绑定邮箱'}}</button>
   <button v-if="state.bound&&state.enabled" type="button" :disabled="busy" @click="testMail">测试邮件</button>
   <button v-if="state.bound" class="mail-link" type="button" :disabled="busy" @click="confirming=true;error=notice=''">解绑</button>
  </div>
  <form v-if="editing" @submit.prevent="bind">
   <label for="qq-mail-account">QQ 邮箱</label>
   <div class="mail-account">
    <input id="qq-mail-account" v-model.trim="email" type="text" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" maxlength="71" placeholder="输入 QQ 号或邮箱名" :disabled="busy" @input="code='';notice=error=''">
    <span v-if="!email.includes('@')">@qq.com</span>
   </div>
   <label for="qq-mail-code">邮箱验证码</label>
   <div class="mail-code">
    <input id="qq-mail-code" v-model.trim="code" aria-label="邮箱验证码" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="6 位验证码" :disabled="busy">
    <button type="button" :disabled="busy||seconds>0" @click="issue">{{seconds?seconds+' 秒后重发':'获取验证码'}}</button>
   </div>
   <label v-if="!state.hasPrimary" class="mail-choice"><input type="checkbox" v-model="makePrimary" :disabled="busy">设为维修工单首选通知</label>
   <p v-else-if="!state.primary">绑定后保留现有的首选通知渠道。</p>
   <div class="mail-actions">
    <button class="mail-primary" type="submit" :disabled="busy||!/^\d{6}$/.test(code)">{{state.bound?'确认换绑':'确认绑定'}}</button>
    <button class="mail-link" type="button" :disabled="busy" @click="state.bound?cancel():visible=false">取消</button>
   </div>
  </form>
  <template v-if="confirming">
   <p>解除绑定后，该邮箱将不再接收新的工单邮件。{{state.primary?'如有备用渠道，将改为首选。':''}}</p>
   <div class="mail-actions"><button type="button" :disabled="busy" @click="remove">确认解绑</button><button type="button" :disabled="busy" @click="cancel">取消</button></div>
  </template>
  <p v-if="error" class="mail-error" role="alert">{{error}}</p>

  <p v-if="notice" class="mail-ok" role="status">{{notice}}</p>
  </div>
  </el-dialog>
 </section>
</template>
<script setup>
import {computed,ref,watch,onBeforeUnmount} from 'vue'
import {isAppSurface} from '../app/surface.mjs'
import {request} from '../api-repair-orders'
import {canReadFeature,featurePermissionLevel} from '../utils/feature-access.mjs'
const props=defineProps({user:{type:Object,required:true}})
const app=isAppSurface()
const profileChannels=app&&!(Number(navigator.userAgent.match(/DigitalWorkbenchAndroid\/[^\s]*android\.(\d+)/)?.[1])>=44)
const channelHint=!app?'可在维修工单的「通知设置」中选择 QQ 邮箱。':profileChannels?'可在个人资料的「工单通知」中选择 QQ 邮箱。':'可在「我的 → 工单通知 → 通知渠道」中选择 QQ 邮箱。'
const allowed=computed(()=>{
 const u=props.user
 return canReadFeature(u,'/repair-orders')&&featurePermissionLevel(u,'/repair-orders')!=='read'
})
const state=ref(null),busy=ref(false),editing=ref(false),confirming=ref(false),makePrimary=ref(false)
const email=ref(''),code=ref(''),error=ref(''),notice=ref(''),seconds=ref(0)
const visible=ref(false)
function showMail(){
 visible.value=true
 if(state.value.enabled&&!state.value.bound)begin()
}
let timer,version=0
function cancel(){
 editing.value=confirming.value=false
 email.value=code.value=error.value=notice.value=''
}
function begin(){cancel();editing.value=true;makePrimary.value=!state.value.hasPrimary}
function reset(){
 visible.value=false
 ++version
 clearInterval(timer);seconds.value=0;state.value=null;busy.value=false;cancel()
}
async function act(path,body,success){
 if(busy.value||!allowed.value)return
 busy.value=true;error.value=notice.value=''
 const current=version
 try{
  const data=await request(path,body)
  if(current===version)success(data)
 }catch(e){if(current===version)error.value=e.message||'操作失败，请重试'}
 finally{if(current===version)busy.value=false}
}
function load(){return act('/mail',null,data=>{state.value=data})}
function qqAddress(){
 const value=email.value.trim().toLowerCase()
 const address=value.includes('@')?value:value+'@qq.com'
 if(!/^[a-z0-9][\w.+-]{0,63}@qq\.com$/.test(address)||address.includes('..')||address.includes('.@')){
  error.value=value?'请检查邮箱名，仅支持 @qq.com 邮箱':'请输入 QQ 号或邮箱名'
  return ''
 }
 return address
}
function issue(){
 const address=qqAddress()
 if(!address||seconds.value>0)return
 return act('/mail/code',{email:address},data=>{
  notice.value='验证码已发送，5 分钟内有效。未收到请检查垃圾箱。'
  code.value=''
  clearInterval(timer)
  seconds.value=Math.max(0,Math.ceil(Number(data.retryAfter)||0))
  if(seconds.value>0)timer=setInterval(()=>{if(--seconds.value===0)clearInterval(timer)},1000)
 })
}
function bind(){
 const address=qqAddress()
 if(!address||!/^\d{6}$/.test(code.value))return
 return act('/mail/bind',{email:address,code:code.value,makePrimary:makePrimary.value},data=>{
  state.value=data;cancel();notice.value=data.primary?'邮箱已绑定，已启用工单邮件提醒':'邮箱已绑定'
 })
}
function remove(){act('/mail/unbind',{},data=>{state.value=data;cancel();notice.value='邮箱已解绑'})}
function testMail(){act('/test',{channel:'mail'},()=>{notice.value='已安排测试，约 30 秒后发送，请锁屏查看。'})}
watch([allowed,()=>props.user.id],()=>{reset();if(allowed.value)load()},{immediate:true})
onBeforeUnmount(reset)
</script>
<style scoped>
.mail-summary{border-top:1px solid #ebeff3;display:flex;align-items:center;gap:14px;min-height:72px;padding:9px 0;box-sizing:border-box}
.mail-summary>span{width:112px;flex:none;font-size:14px;color:#66778a}
.mail-summary strong{font-size:15px;font-weight:500;overflow-wrap:anywhere;min-width:0;flex:1}
.my-mail .mail-summary .mail-open{background:none;border:none;padding:0 4px;min-height:44px;color:var(--brand,#b21c30)}
.mail-open:hover{text-decoration:underline}
@media(max-width:700px){.mail-summary{min-height:62px;gap:8px}.mail-summary>span{width:68px}.mail-summary strong{font-size:14px}}
.my-mail{min-width:0;scroll-margin:80px;color:#273847;text-align:left}
.mail-heading,.mail-actions,.mail-code,.mail-choice{display:flex;align-items:center;gap:10px}
.mail-heading{justify-content:space-between;flex-wrap:wrap;padding:2px 0 4px}
.mail-heading span{flex:none;font-size:12px;font-weight:600;padding:3px 9px;border-radius:12px;background:#e9f6f1;color:#176650}
.my-mail p{margin:8px 0;font-size:13px;line-height:1.6;color:#5d6b78;overflow-wrap:anywhere}
.my-mail .mail-address{font-size:16px;color:#233c52;font-weight:500;overflow-wrap:anywhere}
.mail-actions{flex-wrap:wrap;margin-top:12px;gap:8px}
.my-mail button{cursor:pointer;font:inherit;font-size:14px;line-height:20px;padding:8px 13px;min-height:38px;color:#922337;background:#fff;border-radius:8px;border:1px solid #d9bec3;white-space:nowrap}
.my-mail button:hover{background:#fff5f6}
.my-mail button.mail-primary{color:white;background:#a61c2b;border-color:#a61c2b}
.my-mail button.mail-link{color:#57636f;border-color:transparent}
.my-mail button:disabled{opacity:.55;cursor:default}
.my-mail label{display:block;margin:14px 0 6px;font-size:14px}
.mail-account,.mail-code input{box-sizing:border-box;min-width:0;height:42px;background:#fff;border:1px solid #cfd6de;border-radius:8px}
.mail-account{display:flex;align-items:center;overflow:hidden}
.mail-account span{display:flex;align-items:center;align-self:stretch;padding:0 12px;font-size:15px;color:#42576c;border-left:1px solid #dfe5ec;background:#f5f7fa}
.my-mail .mail-account input,.my-mail .mail-code input{box-sizing:border-box;flex:1;min-width:0;width:0;padding:0 12px;color:#253744;font-size:16px;outline:none}
#qq-mail-account{border:0;height:100%;background:transparent;outline:none}
.mail-account:focus-within,#qq-mail-code:focus{border-color:#a61c2b;outline:2px solid #a61c2b;outline-offset:-2px}
.my-mail button:focus-visible,.my-mail input[type=checkbox]:focus-visible{outline:2px solid #a61c2b;outline-offset:-2px}
.my-mail label.mail-choice{display:flex;font-size:14px;gap:7px}
.mail-choice input{width:17px;height:17px;margin:0;accent-color:#a61c2b}
.mail-code button{flex-shrink:0;min-height:42px}
.my-mail .mail-ok{color:#14654b}.my-mail .mail-error{color:#ae152a}
</style>
