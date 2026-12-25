<template>
 <template v-if="editable">
  <button class="avatar-button" type="button" aria-label="更换头像" @click="open=true">
   <img v-if="image" :src="prefix+image" alt=""><span v-else>{{initial}}</span>
   <span class="avatar-camera" aria-hidden="true"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 6h4l2-3h4l2 3h4a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="4"/></svg></span>
  </button>
  <button v-if="!compact" class="avatar-change" type="button" @click="open=true">更换头像</button>
  <el-dialog v-model="open" title="更换头像" width="min(400px, 92vw)" align-center append-to-body destroy-on-close :close-on-click-modal="false" :show-close="!busy" :close-on-press-escape="!busy" @close="resetDraft">
   <div class="avatar-edit">
    <img v-if="draft||image" :src="prefix+(draft||image)" alt="头像预览"><span v-else>{{initial}}</span>
    <input ref="file" hidden type="file" accept="image/jpeg,image/png,image/webp" @change="select">
    <el-button :disabled="busy" @click="file.click()">选择图片</el-button>
    <p>支持 JPG、PNG、WebP，最大 10 MB。图片将居中裁剪。</p>
    <p v-if="error" class="avatar-error" role="alert">{{error}}</p>
   </div>
   <template #footer>
    <div class="avatar-actions">
     <el-button v-if="image" text :disabled="busy" @click="remove">恢复默认</el-button>
     <el-button :disabled="busy" @click="open=false">取消</el-button>
     <el-button type="primary" :loading="busy" :disabled="!draft" @click="save('PUT')">保存</el-button>
    </div>
   </template>
  </el-dialog>
 </template>
 <img v-else-if="image" class="account-photo" :src="prefix+image" alt="">
 <template v-else>{{initial}}</template>
</template>
<script setup>
import {computed, ref, watch, onBeforeUnmount} from 'vue'
import {ElMessage, ElMessageBox} from 'element-plus'
import {getToken, getUser} from '../auth'

const props=defineProps({user:Object,editable:Boolean,compact:Boolean})
const prefix='data:image/jpeg;base64,'
const initial=computed(()=>Array.from(props.user?.displayName||props.user?.username||'用')[0])
const owner=computed(()=>String(props.user?.id??props.user?._id??''))
const image=ref(''),draft=ref(''),open=ref(false),error=ref(''),file=ref(),busy=ref(false)
let generation=0, token='', read=0
const current=version=>version===generation && !!token && token===getToken() && owner.value===String(getUser()?.id??getUser()?._id??'')
async function request(method){
 const headers={Authorization:'Bearer '+token}
 if(method==='PUT')headers['Content-Type']='application/json'
 const response=await fetch('/api/auth/avatar',{method,headers,cache:'no-store',body:method==='PUT'?JSON.stringify({image:draft.value}):undefined})
 const data=await response.json().catch(()=>null)
 if(!response.ok||!data?.success||typeof data.image!=='string')throw Error(data?.msg||'头像服务暂不可用，请稍后重试')
 return data.image
}
async function load(){
 const version=generation,requestId=++read
 if(!current(version))return
 try{
  const value=await request('GET')
  if(current(version)&&requestId===read)image.value=value
 }catch{ /* Keep the name initial available when offline. */ }
}
function resetDraft(){draft.value=error.value=''}
function session(){
 if(token===getToken()&&current(generation))return
 generation++;token=getToken();image.value='';open.value=busy.value=false;resetDraft()
 void load()
}
watch(owner,()=>{token='';session()},{immediate:true})
window.addEventListener('auth-changed',session)
window.addEventListener('avatar-changed',load)
onBeforeUnmount(()=>{
 generation++
 window.removeEventListener('auth-changed',session)
 window.removeEventListener('avatar-changed',load)
})
async function select(event){
 const input=event.target,photo=input.files?.[0],version=generation
 input.value=''
 if(!photo||busy.value||!current(version))return
 resetDraft()
 if(!['image/jpeg','image/png','image/webp'].includes(photo.type)||photo.size>10*1024*1024){
  error.value='请选择 10 MB 以内的 JPG、PNG 或 WebP 图片'
  return
 }
 busy.value=true
 const url=URL.createObjectURL(photo)
 try{
  const img=new Image()
  img.src=url
  await img.decode()
  if(!current(version)||!open.value)return
  const canvas=document.createElement('canvas'),side=Math.min(img.naturalWidth,img.naturalHeight)
  canvas.width=canvas.height=320
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#fff'
  ctx.fillRect(0,0,320,320)
  ctx.drawImage(img,(img.naturalWidth-side)/2,(img.naturalHeight-side)/2,side,side,0,0,320,320)
  draft.value=canvas.toDataURL('image/jpeg',0.9).slice(prefix.length)
 }catch{if(current(version))error.value='无法读取这张图片，请重新选择'}
 finally{URL.revokeObjectURL(url);if(current(version))busy.value=false}
}
async function remove(){
 const version=generation
 try{await ElMessageBox.confirm('当前头像将替换为姓名首字。','恢复默认头像',{confirmButtonText:'恢复默认',cancelButtonText:'取消'})}catch{return}
 if(current(version)&&open.value)await save('DELETE')
}
async function save(method){
 const version=generation
 if(!current(version)||busy.value||!open.value)return
 busy.value=true;error.value=''
 try{
  const value=await request(method)
  if(!current(version))return
  read++;image.value=value;open.value=false
  window.dispatchEvent(new Event('avatar-changed'))
  ElMessage.success('头像已更新')
 }catch(e){if(current(version))error.value=e.message}
 finally{if(current(version))busy.value=false}
}
</script>
<style scoped>
.account-photo{display:block;width:100%;height:100%;object-fit:cover;border-radius:inherit}
.avatar-button,.avatar-edit>span,.avatar-edit>img{display:grid;place-items:center;flex:none;width:76px;height:76px;border-radius:50%;background:#fceef0;color:#ab2033;font-size:30px;font-weight:600}
.avatar-button{position:relative;cursor:pointer;padding:0;border:none}
.avatar-button img{display:block;border-radius:50%;width:100%;height:100%}
.avatar-camera{position:absolute;bottom:-1px;right:-2px;display:grid;place-items:center;width:26px;height:26px;color:#fff;background:#ac2034;border:2px solid white;border-radius:50%}
.avatar-change{order:2;flex:none;min-height:44px;margin-left:auto;padding:0 4px;background:none;border:0;cursor:pointer;color:var(--brand,#b21c30);font-size:14px}
.avatar-change:hover{text-decoration:underline}
.avatar-edit{display:flex;flex-direction:column;align-items:center;gap:15px}
.avatar-edit>img,.avatar-edit>span{width:132px;height:132px;font-size:46px}
.avatar-edit p{margin:0;color:#67798b;text-align:center;line-height:1.6;font-size:13px}
.avatar-edit .avatar-error{color:#ac2034}
.avatar-actions{display:flex;justify-content:flex-end}
.avatar-actions .is-text{margin-right:auto;padding:0}
@media(max-width:700px){.avatar-button{width:58px;height:58px;font-size:24px}.avatar-camera{width:22px;height:22px}}
</style>
