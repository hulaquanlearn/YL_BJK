<template>
 <section class="account-users" v-loading="loading">
  <div class="users-toolbar" :class="{'has-filter':keyword||workshopFilter}">
   <el-input v-model="keyword" placeholder="账号或姓名" clearable aria-label="查找账号" />
   <el-select v-model="workshopFilter" class="users-workshop-filter" clearable placeholder="全部车间" aria-label="按车间筛选账号"><el-option v-for="option in workshopOptions" :key="option.value" :label="option.label" :value="option.value" /></el-select>
   <el-button v-if="!appSurface&&(keyword||workshopFilter)" class="users-filter-clear" text :disabled="busy" @click="keyword='';workshopFilter=''">清除筛选</el-button>
   <span v-if="!appSurface" class="users-count">{{filtered.length}}<template v-if="keyword||workshopFilter"> / {{users.length}}</template> 个账号</span>
   <el-button v-if="!appSurface && self.role==='admin'" :disabled="busy" @click="permissionsTarget={scope:'role'}">角色默认权限</el-button>
   <el-button class="users-add" type="primary" :disabled="busy" @click="openEditor()">新增账号</el-button>
  </div>
  <div v-if="error" role="alert" class="users-error">{{error}} <el-button v-if="!appSurface" text :disabled="busy||loading" @click="load">重试</el-button></div>
  <div class="user-list">
   <div v-if="!appSurface&&filtered.length" class="user-column-head" aria-hidden="true">
    <span>账号</span><span>角色 / 车间</span><span>账号状态</span><span>智能问询</span><span>操作</span>
   </div>
   <article v-for="person in filtered" :key="person.id" class="user-row" :class="{'is-self':isSelf(person),'user-row-desktop':!appSurface}" :aria-label="person.displayName+'的账号'">
    <div class="user-identity"><strong>{{person.displayName}}</strong><small>{{person.username}}{{String(person.id)===String(self.id)?' · 本人':''}}</small></div>
    <div class="user-role">{{identity(person)}}</div>
    <span v-if="appSurface" :class="['user-status',person.enabled?'enabled':'']">{{person.enabled?'已启用':'已停用'}}</span>
    <template v-else>
     <div class="user-setting user-setting-status">
      <span class="user-setting-label">账号状态</span>
      <div class="user-setting-value">
       <el-switch v-if="canManageAccount(person)" :model-value="person.enabled" :disabled="busy||loading" :loading="isUpdating(person,'enabled')"
        :aria-label="person.displayName+'的账号启用状态'" @change="changeAccountEnabled(person,$event)" />
       <span :class="['user-status',person.enabled?'enabled':'']">{{person.enabled?'已启用':'已停用'}}</span>
      </div>
     </div>
     <div class="user-setting user-setting-inquiry">
      <span class="user-setting-label">智能问询</span>
      <div class="user-setting-value">
       <el-switch v-if="canChangeInquiry(person)" :model-value="person.inquiryUnlimited===true" :disabled="busy||loading" :loading="isUpdating(person,'inquiryUnlimited')"
        :aria-label="person.displayName+'的智能问询不限次'" @change="changeInquiryQuota(person,$event)" />
       <span class="user-inquiry-quota">{{inquiryQuotaLabel(person)}}</span>
      </div>
     </div>
    </template>
    <div class="user-actions"><el-button text :disabled="busy" @click="openEditor(person)">编辑</el-button><el-button v-if="!appSurface && self.role==='admin' && person.role!=='admin'" text :disabled="busy" :aria-label="person.displayName+'的功能权限'" @click="permissionsTarget={...person, scope:'account'}">权限</el-button><ActionMenu v-if="appSurface" :items="actions(person)" :disabled="busy" :aria-label="person.displayName+'的账号操作'" @select="command($event,person)" /></div>
   </article>
   <el-empty v-if="!filtered.length&&!loading" :description="keyword||workshopFilter?'未找到符合条件的账号':'暂无账号'" :image-size="64" />
  </div>
  <p v-if="appSurface&&!loading&&!error" class="users-count users-count-footer" aria-live="polite">{{filtered.length}}<template v-if="keyword||workshopFilter"> / {{users.length}}</template> 个账号</p>
  <el-dialog v-model="editorOpen" class="user-account-dialog" :title="editing?'编辑账号':'新增账号'" width="min(480px, calc(100vw - 28px))" :close-on-click-modal="false" :show-close="!busy&&!resetOpen" :close-on-press-escape="!busy&&!resetOpen" :before-close="closeEditor" @closed="clearForm">
   <el-form label-position="top" :disabled="busy" @submit.prevent="save">
    <el-form-item label="登录账号"><el-input v-model="form.username" :disabled="!!editing" maxlength="32" autocomplete="off" /></el-form-item>
    <el-form-item label="姓名"><el-input v-model="form.displayName" maxlength="50" /></el-form-item>
    <el-form-item label="角色"><el-select v-model="form.role" :disabled="String(editing?.id)===String(self.id)" @change="normalizePosition"><el-option v-for="(label,key) in roles" :key="key" :label="label" :value="key" /></el-select></el-form-item>
    <div v-if="form.role==='viewer'" class="user-staff-fields">
     <el-form-item label="所属车间"><el-select v-model="form.staffWorkshopCode" @change="normalizePosition"><el-option v-for="(label,key) in workshops" :key="key" :label="label" :value="key" /></el-select></el-form-item>
     <el-form-item label="岗位"><el-select v-model="form.staffPosition"><el-option v-for="p in positions" :key="p.value" :value="p.value" :label="p.label" /></el-select></el-form-item>
    </div>
    <el-form-item v-if="self.role==='admin'&&form.role!=='admin'&&(!editing||appSurface)" label="智能问询不限次数"><el-switch v-model="form.inquiryUnlimited" aria-label="智能问询不限次数" /></el-form-item>
    <el-form-item v-if="!editing" label="初始密码"><el-input v-model="form.password" type="password" show-password autocomplete="new-password" /><small class="user-password-help">须包含大写字母、小写字母和数字</small></el-form-item>
   </el-form>
   <template #footer>
    <div class="user-editor-actions">
     <el-button v-if="!appSurface&&editing&&canManageAccount(editing)" ref="resetAction" class="user-reset-action" text :disabled="busy" @click="openResetPassword(editing)">重置密码</el-button>
     <el-button :disabled="busy" @click="closeEditor()">取消</el-button><el-button type="primary" :loading="busy" @click="save">保存</el-button>
    </div>
   </template>
  </el-dialog>
  <el-dialog v-model="resetOpen" class="user-account-dialog" title="重置密码" width="min(440px, calc(100vw - 28px))" :close-on-click-modal="!busy" :show-close="!busy" :close-on-press-escape="!busy" @closed="closeReset">
   <p>{{resetPerson?.displayName}} · {{resetPerson?.username}}</p><el-input v-model="resetPassword" type="password" show-password autocomplete="new-password" aria-label="重置后的新密码" /><small class="user-password-help">须包含大写字母、小写字母和数字；重置后该账号的登录会话将退出。</small>
   <template #footer><el-button :disabled="busy" @click="resetOpen=false">取消</el-button><el-button type="primary" :loading="busy" @click="saveReset">确认重置</el-button></template>
  </el-dialog>
  <AccountFeaturePermissions v-if="!appSurface && self.role==='admin'" :target="permissionsTarget" :role-labels="roles" @close="permissionsTarget=null" />
 </section>
</template>
<script setup>
import {isAppSurface} from '../app/surface.mjs'
import AccountFeaturePermissions from './AccountFeaturePermissions.vue'
import {useAppPullRefresh} from '../app/pull-refresh.mjs'
import {ref,computed,onBeforeUnmount,onMounted} from 'vue'
import {ElMessage,ElMessageBox} from 'element-plus'
import {getUsers,createUser,updateUser,resetUserPassword} from '../api'
import {getToken,getUser} from '../auth'
import {staffPositionLabel} from '../utils/feature-access.mjs'
import ActionMenu from './ActionMenu.vue'
const self=getUser()||{},users=ref([]),keyword=ref(''),loading=ref(false),busy=ref(false),error=ref(''),editorOpen=ref(false),editing=ref(null),resetOpen=ref(false),resetPerson=ref(null),resetPassword=ref('')
const pendingAccountUpdate=ref(null),resetAction=ref(null)
const sessionToken=getToken()
let viewActive=true
function currentSession(){
 return viewActive&&Boolean(sessionToken)&&getToken()===sessionToken&&String(getUser()?.id)===String(self.id)
}
const appSurface=isAppSurface()
const roles={admin:'系统管理员',raw_grain:'原粮车间管理员',qu_making:'制曲车间管理员',brewing:'酿酒车间管理员',viewer:'车间人员'}
const permissionsTarget=ref(null)
const workshops={raw_grain:'原粮车间',qu_making:'制曲车间',brewing:'酿酒车间'}
const workshopFilter=ref('')
function accountWorkshop(person){if(person.role==='admin')return 'system';if(workshops[person.role])return person.role;const code=person.staffWorkshopCode||person.workshopCode;return workshops[code]?code:'unassigned'}
const workshopOptions=computed(()=>[
 ...Object.entries(workshops).filter(([code])=>self.role==='admin'||self.role===code||users.value.some(person=>accountWorkshop(person)===code)).map(([value,label])=>({value,label})),
 ...(self.role==='admin'||users.value.some(person=>person.role==='admin')?[{value:'system',label:'系统管理员'}]:[]),
 ...(users.value.some(person=>accountWorkshop(person)==='unassigned')?[{value:'unassigned',label:'未分配车间'}]:[])
])
const fresh=()=>({username:'',displayName:'',role:'viewer',staffWorkshopCode:'raw_grain',staffPosition:'employee',password:'',inquiryUnlimited:false})
const form=ref(fresh())
let editorBaseline='',confirmingDiscard=false
const positions=computed(()=>[{value:'employee',label:'员工'},{value:'group_leader',label:'线长 / 组长'},{value:'shift_leader',label:'班长 / 工段长'},{value:'maintenance',label:'维修人员（车间）'},{value:'manufacturer_maintenance',label:'维修人员（厂家）'}])
const filtered=computed(()=>users.value.filter(p=>(!workshopFilter.value||accountWorkshop(p)===workshopFilter.value)&&(p.username+' '+p.displayName).toLowerCase().includes(keyword.value.trim().toLowerCase())))
function identity(p){if(p.role!=='viewer')return roles[p.role]||p.role;return [workshops[p.staffWorkshopCode],p.staffPosition?staffPositionLabel(p):'岗位待分配'].filter(Boolean).join(' · ')}
function isSelf(person){return String(person.id)===String(self.id)}
function canManageAccount(person){
 if(!person||isSelf(person))return false
 return self.role==='admin'||Boolean(workshops[self.role])&&person.role==='viewer'&&person.staffWorkshopCode===self.role
}
function canChangeInquiry(person){return Boolean(person)&&self.role==='admin'&&person.role!=='admin'&&!isSelf(person)}
function inquiryQuotaLabel(person){return person.role==='admin'||person.inquiryUnlimited===true?'不限次':'每日 3 次'}
function isUpdating(person,field){return pendingAccountUpdate.value?.id===person.id&&pendingAccountUpdate.value.field===field}
function normalizePosition(){if(!positions.value.some(p=>p.value===form.value.staffPosition))form.value.staffPosition=positions.value[0].value}
async function load(){if(loading.value)return;loading.value=true;error.value='';try{users.value=(await getUsers()).data}catch{error.value=appSurface?'账号读取失败，请下拉重试':'账号读取失败，请重试'}finally{loading.value=false}}
function clearForm(){form.value=fresh();editing.value=null;editorBaseline=''}
function openEditor(person){if(busy.value)return;editing.value=person||null;form.value=person?{...fresh(),...person,password:'',staffWorkshopCode:person.staffWorkshopCode||'raw_grain',staffPosition:person.staffPosition||'employee',inquiryUnlimited:person.role!=='admin'&&person.inquiryUnlimited===true}:fresh();normalizePosition();editorBaseline=JSON.stringify(form.value);editorOpen.value=true}
async function closeEditor(done=()=>{editorOpen.value=false}){
 if(busy.value||resetOpen.value||confirmingDiscard)return
 if(JSON.stringify(form.value)===editorBaseline){done();return}
 confirmingDiscard=true
 try{
  await ElMessageBox.confirm('放弃修改？','账号管理',{confirmButtonText:'放弃',cancelButtonText:'继续编辑'})
  if(currentSession())done()
 }catch{}finally{confirmingDiscard=false}
}
const validPassword=value=>/[A-Z]/.test(value)&&/[a-z]/.test(value)&&/\d/.test(value)
async function save(){
 if(busy.value||resetOpen.value||!currentSession())return
 const f=form.value
 if(!f.displayName.trim())return ElMessage.warning('请输入姓名')
 if(!editing.value&&!/^[A-Za-z0-9_]{3,32}$/.test(f.username.trim()))return ElMessage.warning('账号须为3至32位字母、数字或下划线')
 if(!editing.value&&!validPassword(f.password))return ElMessage.warning('密码须包含大写字母、小写字母和数字')
 busy.value=true
 try{
  const data={displayName:f.displayName.trim(),role:f.role,...(f.role==='viewer'?{staffWorkshopCode:f.staffWorkshopCode,staffPosition:f.staffPosition}:{})}
  const target=editing.value
  const unlimited=f.inquiryUnlimited===true
  if(self.role==='admin'&&f.role!=='admin'&&(!target||target.role==='admin'||appSurface&&unlimited!==(target.inquiryUnlimited===true)))data.inquiryUnlimited=unlimited
  if(target)await updateUser(target.id,data)
  else await createUser({...data,username:f.username.trim(),password:f.password})
  editorOpen.value=false;f.password='';ElMessage.success('账号已保存');await load()
 }catch{}finally{busy.value=false}
}
function actions(person){return [{key:'reset',label:'重置密码',disabled:!canManageAccount(person)},{key:'toggle',label:person.enabled?'停用账号':'启用账号',disabled:!canManageAccount(person)}]}
function command(action,person){
 if(action==='reset')return openResetPassword(person)
 if(action==='toggle')return changeAccountEnabled(person)
}
function openResetPassword(person){
 if(busy.value||loading.value||resetOpen.value||!canManageAccount(person))return
 resetPerson.value=person
 resetPassword.value=''
 resetOpen.value=true
}
function closeReset(){
 resetPassword.value=''
 resetPerson.value=null
 if(editorOpen.value&&!appSurface)resetAction.value?.$el?.focus()
}
async function changeAccountEnabled(person,enabled=!person?.enabled){
 if(busy.value||loading.value||!canManageAccount(person)||typeof enabled!=='boolean'||enabled===person.enabled)return
 const confirm=appSurface||!enabled ? ()=>ElMessageBox.confirm(
  `${enabled?'启用':'停用'}“${person.displayName}”（${person.username}）？${enabled?'':'停用后将退出该账号的登录会话。'}`,
  '账号状态',{type:'warning',confirmButtonText:'确认',cancelButtonText:'取消'}) : undefined
 return updateAccountSetting(person,'enabled',enabled,'账号状态已更新',confirm)
}
async function changeInquiryQuota(person,unlimited){
 if(busy.value||loading.value||!canChangeInquiry(person)||typeof unlimited!=='boolean'||unlimited===(person.inquiryUnlimited===true))return
 return updateAccountSetting(person,'inquiryUnlimited',unlimited,'智能问询限额已更新')
}
async function updateAccountSetting(person,field,value,message,confirm){
 if(!currentSession())return
 busy.value=true
 pendingAccountUpdate.value={id:person.id,field}
 try{
  if(confirm)await confirm()
  if(!currentSession())return
  await updateUser(person.id,{[field]:value})
  if(!currentSession())return
  users.value=users.value.map(row=>row.id===person.id?{...row,[field]:value}:row)
  await load()
  ElMessage.success(message)
 }catch{}finally{pendingAccountUpdate.value=null;busy.value=false}
}
async function saveReset(){if(busy.value||!currentSession()||!canManageAccount(resetPerson.value))return;if(!validPassword(resetPassword.value))return ElMessage.warning('密码须包含大写字母、小写字母和数字');busy.value=true;try{await resetUserPassword(resetPerson.value.id,resetPassword.value);if(!currentSession())return;resetPassword.value='';resetOpen.value=false;ElMessage.success('密码已重置')}catch{}finally{busy.value=false}}
if(appSurface)useAppPullRefresh(load,{blocked:()=>loading.value||busy.value||editorOpen.value||resetOpen.value})
onMounted(load)
onBeforeUnmount(()=>{viewActive=false})
</script>
<style scoped>
:is(.user-column-head,.user-row.user-row-desktop) {
 display:grid;
 grid-template-columns:minmax(138px,1.15fr) minmax(138px,1.15fr) minmax(118px,.85fr) minmax(124px,.85fr) 60px;
 align-items:center;
 gap:clamp(10px,1vw,18px);
 padding-inline:12px 6px;
}
.user-column-head {
 padding-block:7px;
 border-bottom:1px solid var(--line,#e3e8ec);
 border-radius:6px 6px 0 0;
 background:var(--canvas,#f5f6f7);
 color:var(--muted,#607487);
 font-size:12px;
 font-weight:650;
}
.user-column-head>span:is(:nth-child(3),:nth-child(4)) {text-align:center}
.user-column-head>span:last-child {text-align:end;padding-inline-end:10px}
.user-row.user-row-desktop {padding-block:9px}
.user-row-desktop .user-actions {justify-content:flex-end}
.user-setting {min-width:0}
.user-setting-label {display:none;color:var(--muted,#607487);font-size:12px;line-height:18px;text-align:center}
.user-setting-value {display:grid;justify-items:center;align-content:center;gap:2px;min-height:48px;text-align:center}
.user-setting-value :is(.user-status,.user-inquiry-quota) {font-size:12px;line-height:18px}
.user-setting-value .user-status:not(.enabled),.user-inquiry-quota {color:var(--muted,#607487)}
.user-editor-actions {display:flex;align-items:center;justify-content:flex-end;gap:8px}
.user-editor-actions>.el-button {margin:0}
.user-editor-actions>.user-reset-action {margin-inline-end:auto}
@media(max-width:860px){
 .user-column-head {display:none}
 .user-row.user-row-desktop {grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto;gap:6px 12px}
 .user-row-desktop .user-identity {grid-column:1;grid-row:1}
 .user-row-desktop .user-role {grid-column:2;grid-row:1}
 .user-row-desktop .user-actions {grid-column:3;grid-row:1}
 .user-setting-status {grid-column:1;grid-row:2}
 .user-setting-inquiry {grid-column:2;grid-row:2}
 .user-setting-label {display:block}
}
@media(max-width:560px){
 .user-row-desktop .user-identity,.user-row-desktop .user-role {grid-column:1/3}
 .user-row-desktop .user-role {grid-row:2}
 .user-setting {grid-row:3}
}
.users-toolbar>.users-workshop-filter{width:170px;flex:0 0 170px}
@media(max-width:650px){.users-toolbar>.users-workshop-filter{width:100%;flex:1 1 150px}}
.account-users{padding:20px;background:white;border:1px solid #dfe6ed;border-radius:12px;color:#243b50}.users-toolbar{display:flex;align-items:center;gap:12px;margin-bottom:12px}.users-toolbar .el-input{max-width:250px}.users-count{flex:1;font-size:13px;color:#8290a0}.users-toolbar .el-button+.el-button{margin-left:0}.user-row{display:grid;grid-template-columns:minmax(140px,1fr) minmax(140px,1.3fr) 70px 140px;align-items:center;gap:18px;padding:20px 4px;border-bottom:1px solid #edf1f5}.user-row:last-child{border:0}.user-identity strong,.user-identity small{display:block;overflow-wrap:anywhere}.user-identity strong{font-size:14px}.user-identity small{margin-top:5px;font-size:12px;color:#8492a1}.user-role{font-size:13px;color:#607487}.user-status{font-size:12px;color:#97a0ad}.user-status.enabled{color:#278361}.user-actions{display:flex;justify-content:flex-end;align-items:center;gap:8px}.user-password-help{display:block;font-size:12px;color:#8492a1;line-height:1.7;margin-top:6px}.user-staff-fields{display:grid;grid-template-columns:1fr 1fr;gap:16px}.account-users :deep(.el-select){width:100%}.users-error{color:#bd2438;font-size:13px}
@media(max-width:650px){.account-users{padding:16px}.users-toolbar{flex-wrap:wrap}.users-toolbar .el-input{width:100%;max-width:none}.user-row{grid-template-columns:1fr auto;gap:12px}.user-identity{grid-column:1}.user-role{grid-column:1;grid-row:2}.user-status{grid-column:2;grid-row:1;text-align:right}.user-actions{grid-column:2;grid-row:2}.user-staff-fields{grid-template-columns:1fr}.user-actions :deep(.el-button){min-height:40px}}
</style>
