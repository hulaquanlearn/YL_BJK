<template>
 <div class="personal-center">
  <nav v-if="showAppMenu" class="app-account-home" aria-label="我的">
   <router-link v-for="item in appMenu.slice(1)" :key="item.value" :to="{path:'/account',query:{tab:item.value}}"><span>{{ item.label }}</span><el-icon><ArrowRight /></el-icon></router-link>
  </nav>
  <label v-if="!appSurface" class="business-mobile-only mobile-account-switcher">个人中心<select :value="tab" aria-label="选择个人中心内容" @change="requestTab($event)"><option value="profile">个人资料</option><option value="usage">平台用量与模型</option><option value="storage">数据管理</option><option value="users">账号管理</option></select></label>
  <el-tabs v-model="tab" class="personal-tabs" :class="{'personal-tabs-storage':canUseStorage&&tab==='storage'}" @tab-change="changeTab">

   <el-tab-pane label="个人资料" name="profile">
    <section v-if="tab==='profile'" class="profile-card" aria-label="个人资料">
     <header class="profile-head">
      <ProfileAvatar :user="user" editable :compact="appSurface" />
      <div class="profile-heading">
       <h2 v-if="!appSurface">{{user.displayName || user.username}}</h2>
       <span>登录账号&ensp;{{user.username}}</span>
      </div>
     </header>
     <div class="profile-row"><span>姓名</span><strong>{{user.displayName}}</strong><button class="profile-action" type="button" aria-label="修改姓名" @click="editor='name'">修改</button></div>
     <div class="profile-row"><span>身份</span><strong>{{identityLabel}}</strong></div>
     <MyRepairMail :user="user" />
     <div class="profile-row"><span>登录密码</span><strong class="password-mask" aria-label="已设置">••••••••</strong><button class="profile-action" type="button" aria-label="修改密码" @click="editor='password'">修改</button></div>
    </section>
   </el-tab-pane>
   <el-tab-pane label="平台用量与模型" name="usage"><PersonalUsage v-if="showUsage" :app-mode="appSurface" /><p v-else-if="tab==='usage' && !isAdmin" class="muted">仅系统管理员可用。</p></el-tab-pane>
   <el-tab-pane v-if="!appSurface" label="数据管理" name="storage"><WorkStorage v-if="canUseStorage && tab==='storage'" /><p v-else-if="tab==='storage'" class="muted">仅系统管理员可用。</p></el-tab-pane>
   <el-tab-pane label="账号管理" name="users"><AccountUsers v-if="tab==='users' && isAdmin" /><p v-else-if="tab==='users'" class="muted">仅系统管理员可用。</p></el-tab-pane>
  </el-tabs>
  <el-dialog :model-value="!!editor" :title="editor==='name'?'修改姓名':'修改密码'" width="min(430px, 92vw)" append-to-body destroy-on-close align-center :close-on-click-modal="false" :show-close="!saving&&!changingPassword" :close-on-press-escape="!saving&&!changingPassword" @close="closeEdit">
   <el-form v-if="editor==='name'" label-position="top" @submit.prevent="saveProfile">
    <el-form-item label="姓名"><el-input v-model="displayName" maxlength="50" show-word-limit autocomplete="name" aria-label="姓名" :disabled="saving" /></el-form-item>
    <div class="edit-actions"><el-button :disabled="saving" @click="closeEdit">取消</el-button><el-button type="primary" native-type="submit" :loading="saving" :disabled="!displayName.trim()||displayName.trim()===user.displayName">保存</el-button></div>
   </el-form>
   <div v-else-if="editor==='password'">
    <p class="muted">修改后，所有设备都需要重新登录。</p>
      <el-form label-position="top" @submit.prevent="savePassword">
       <el-form-item label="原密码"><el-input v-model="passwords.oldPassword" type="password" show-password autocomplete="current-password" aria-label="原密码" /></el-form-item>
       <el-form-item label="新密码"><el-input v-model="passwords.newPassword" type="password" show-password autocomplete="new-password" aria-label="新密码" /><small class="password-help">须同时包含大写字母、小写字母和数字</small></el-form-item>
       <el-form-item label="确认新密码"><el-input v-model="passwords.confirm" type="password" show-password autocomplete="new-password" aria-label="确认新密码" /></el-form-item>
       <div class="edit-actions"><el-button :disabled="changingPassword" @click="closeEdit">取消</el-button><el-button type="primary" native-type="submit" :loading="changingPassword">确认修改</el-button></div>
      </el-form>
   </div>
  </el-dialog>
 </div>
</template>
<script setup>
import {isAppSurface} from '../app/surface.mjs'
import {useAppPullRefresh} from '../app/pull-refresh.mjs'
import {defineAsyncComponent} from 'vue'
import {ref,computed,onMounted,onBeforeUnmount,watch} from 'vue'
import {useRoute,useRouter} from 'vue-router'
import {ElMessage} from 'element-plus'
import {getMe,updateMyProfile,changePassword} from '../api'
import {getUser,getToken,setSession,clearSession} from '../auth'
import {staffPositionLabel} from '../utils/feature-access.mjs'
import ProfileAvatar from '../components/ProfileAvatar.vue'
import PersonalUsage from '../components/PersonalUsage.vue'
import WorkStorage from './WorkStorage.vue'
import AccountUsers from '../components/AccountUsers.vue'
const MyRepairMail=defineAsyncComponent(()=>import('../components/MyRepairMail.vue'))
const route=useRoute(),router=useRouter(),user=ref(getUser()||{}),displayName=ref(user.value.displayName||''),saving=ref(false),changingPassword=ref(false)
const appSurface=isAppSurface()
const nativeAndroid=/DigitalWorkbenchAndroid\//.test(globalThis.navigator?.userAgent||'')
const isAdmin=computed(()=>user.value.role==='admin')
const canUseStorage=computed(()=>isAdmin.value&&!appSurface)
const appMenu=computed(()=>[{value:'profile',label:'个人资料'},{value:'usage',label:'平台用量'},{value:'users',label:'账号管理'}])
const showAppMenu=computed(()=>appSurface&&!nativeAndroid&&!route.query.tab&&isAdmin.value)
function allowedTab(value){
 if((!appSurface||isAdmin.value)&&['usage','users'].includes(value))return value
 if(!appSurface&&value==='storage')return value
 if(!appSurface&&value==='records')return 'usage'
 return 'profile'
}
const tab=ref(allowedTab(route.query.tab||'profile'))
const showUsage=computed(()=>isAdmin.value&&tab.value==='usage')
let alive=true
const accountIdentity=()=>JSON.stringify([getUser()?.id??getUser()?._id,getUser()?.role,getUser()?.staffWorkshopCode,getUser()?.staffPosition])
const roleName=computed(()=>({admin:'系统管理员',raw_grain:'原粮车间管理员',qu_making:'制曲车间管理员',brewing:'酿酒车间管理员',viewer:'车间人员'})[user.value.role]||'车间人员')
const workshopName=computed(()=>({raw_grain:'原粮车间',qu_making:'制曲车间',brewing:'酿酒车间'})[user.value.workshopCode||user.value.staffWorkshopCode||user.value.role]||'')
const identityLabel=computed(()=>{
 if(user.value.role!=='viewer')return roleName.value
 const position=user.value.staffPosition
 const title=position==='shift_leader'?(user.value.staffWorkshopCode==='raw_grain'?'工段长':'班长'):position?staffPositionLabel(user.value):''
 return [workshopName.value,title].filter(Boolean).join(' · ')||roleName.value
})
const editor=ref('')
function closeEdit(){
 editor.value=''
 displayName.value=user.value.displayName||''
 passwords.value={oldPassword:'',newPassword:'',confirm:''}
}
watch(()=>tab.value,()=>closeEdit())
const passwords=ref({oldPassword:'',newPassword:'',confirm:''})
let profileRequest=0,passwordRequest=0,readRequest=0,knownToken=getToken(),knownIdentity=accountIdentity()
const ownsRequest=(token,owner)=>alive&&token===getToken()&&owner===accountIdentity()
function changeTab(value){router.replace({path:'/account',query:value==='profile'&&!appSurface?{}:{tab:value}})}
function selectTab(value){const next=allowedTab(value);tab.value=next;changeTab(next)}
function requestTab(event){selectTab(event.target.value);event.target.value=tab.value}
function sessionChanged(){const token=getToken(),identity=accountIdentity();if(token!==knownToken||identity!==knownIdentity){profileRequest++;passwordRequest++;readRequest++;saving.value=false;changingPassword.value=false;editor.value='';passwords.value={oldPassword:'',newPassword:'',confirm:''}}knownToken=token;knownIdentity=identity;user.value=getUser()||{};displayName.value=user.value.displayName||'';tab.value=allowedTab(tab.value)}
watch(()=>route.query.tab,value=>{tab.value=allowedTab(value||'profile')})
async function saveProfile(){if(!alive)return;if(knownToken!==getToken()||knownIdentity!==accountIdentity()){sessionChanged();return}if(saving.value)return;const token=getToken(),owner=accountIdentity(),request=++profileRequest;saving.value=true;try{const result=await updateMyProfile({displayName:displayName.value.trim()});if(!ownsRequest(token,owner)||request!==profileRequest)return;user.value=result.data.user;displayName.value=user.value.displayName;setSession(token,user.value);closeEdit();ElMessage.success('姓名已更新')}catch{}finally{if(ownsRequest(token,owner)&&request===profileRequest)saving.value=false}}
async function savePassword(){
 if(!alive)return
 if(knownToken!==getToken()||knownIdentity!==accountIdentity()){sessionChanged();return}
 if(changingPassword.value)return
 if(!passwords.value.oldPassword)return ElMessage.warning('请输入原密码')
 if(!/[A-Z]/.test(passwords.value.newPassword)||!/[a-z]/.test(passwords.value.newPassword)||!/[0-9]/.test(passwords.value.newPassword))return ElMessage.warning('新密码须包含大写字母、小写字母和数字')
 if(passwords.value.newPassword!==passwords.value.confirm)return ElMessage.warning('两次输入的新密码不一致')
 const token=getToken(),owner=accountIdentity(),request=++passwordRequest
 changingPassword.value=true
 try{await changePassword({oldPassword:passwords.value.oldPassword,newPassword:passwords.value.newPassword});if(!ownsRequest(token,owner)||request!==passwordRequest)return;passwords.value={oldPassword:'',newPassword:'',confirm:''};clearSession();ElMessage.success('密码已修改，请重新登录');router.replace('/login')}catch{}finally{if(ownsRequest(token,owner)&&request===passwordRequest)changingPassword.value=false}
}
async function refreshProfile(reportError=false){
 const owner=accountIdentity(),token=getToken(),request=++readRequest,write=profileRequest
 try{
  const result=await getMe()
  if(!ownsRequest(token,owner)||request!==readRequest||write!==profileRequest)return
  const draft=displayName.value,edited=draft!==(user.value.displayName||'')
  user.value=result.data.user
  setSession(token,user.value)
  displayName.value=edited&&owner===accountIdentity()?draft:user.value.displayName||''
  tab.value=allowedTab(tab.value)
  if(tab.value!==route.query.tab&&route.query.tab)changeTab(tab.value)
 }catch(error){if(reportError)throw error}
}
if(appSurface)useAppPullRefresh(()=>refreshProfile(true),{
 enabled:()=>tab.value==='profile',
 blocked:()=>!!editor.value||saving.value||changingPassword.value||displayName.value!==(user.value.displayName||'')||Object.values(passwords.value).some(Boolean)
})
onMounted(()=>{window.addEventListener('auth-changed',sessionChanged);void refreshProfile()})
onBeforeUnmount(()=>{alive=false;profileRequest++;passwordRequest++;readRequest++;window.removeEventListener('auth-changed',sessionChanged)})
</script>
<style scoped>
.personal-center{width:100%;min-width:0;color:#243b50}
.personal-tabs :deep(.el-tabs__item){height:48px;font-size:15px}
.personal-tabs :deep(.el-tabs__content){padding-top:20px;overflow:visible}
.profile-card{max-width:820px;margin:0 auto;background:#fff;border:1px solid #e2e7ee;border-radius:18px;padding:0 34px;box-shadow:0 5px 20px #23354a05}
.profile-head{display:flex;align-items:center;gap:20px;padding:30px 0}
.profile-heading{min-width:0;overflow-wrap:anywhere}
.profile-heading h2{font-size:22px;line-height:1.45;color:#203347;margin:0 0 6px}
.profile-heading span,.profile-row>span{font-size:14px;color:#66778a}
.profile-row{border-top:1px solid #ebeff3;display:flex;align-items:center;gap:14px;min-height:72px;padding:9px 0;box-sizing:border-box}
.profile-row>span{width:112px;flex:none}
.profile-row strong{font-size:15px;font-weight:500;overflow-wrap:anywhere;min-width:0;flex:1}
.profile-action{margin-left:auto;background:none;border:none;font:inherit;font-size:14px;color:var(--brand,#b21c30);cursor:pointer;min-height:44px;padding:0 4px}
.profile-action:hover{text-decoration:underline}
.password-mask{letter-spacing:2px}
.muted,.password-help{color:#67798b;font-size:13px;line-height:1.7}
.muted{margin:0 0 18px}
.password-help{display:block;margin-top:6px}
.edit-actions{display:flex;justify-content:flex-end;margin-top:24px}
@media(max-width:700px){
 .profile-card{padding:0 18px;border-radius:15px}
 .profile-head{gap:12px;padding:22px 0}
 .profile-heading h2{font-size:18px}
 .profile-heading span{font-size:13px}
 .profile-row{min-height:62px;gap:8px}
 .profile-row>span{width:68px}
 .profile-row strong{font-size:14px}
}
.personal-tabs.personal-tabs-storage > :deep(.el-tabs__header){margin-bottom:4px}
.personal-tabs.personal-tabs-storage > :deep(.el-tabs__content){padding-top:4px}

.app-account-home{margin-bottom:12px;background:#fff;border:1px solid #e1e7ef;border-radius:16px;padding:0 14px}
.app-account-home a{display:flex;align-items:center;justify-content:space-between;min-height:52px;color:#243b50;text-decoration:none}
.app-account-home a+a{border-top:1px solid #edf1f5}
.app-account-home .el-icon{color:#758093}
</style>
