import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import test from 'node:test'
import {computed,ref} from 'vue'
import {canReadFeature,featurePermissionLevel} from '../src/utils/feature-access.mjs'

const view=fs.readFileSync(new URL('../src/components/MyRepairMail.vue',import.meta.url),'utf8')
test('mail management keeps the section name outside the dialog and groups address with status',()=>{
 const dialog=view.split('<el-dialog')[1].split('</el-dialog>')[0]
 assert.doesNotMatch(dialog,/我的邮箱/)
 assert.match(dialog,/管理邮箱/)
 const row=dialog.split('class="mail-heading">')[1].split('</div>')[0]
 assert.match(row,/state\.masked/)
 assert.match(row,/工单首选.*工单备用.*已验证/)
})
function form(retryAfter=60,build=0){
 const calls=[]
 const context={
  ref,computed,canReadFeature,featurePermissionLevel,
  isAppSurface:()=>Boolean(build),navigator:{userAgent:'DigitalWorkbenchAndroid/1.9.10-android.'+build},
  defineProps:()=>({user:{id:1,role:'admin'}}),watch(){},onBeforeUnmount(){},setInterval(){},clearInterval(){},
  request:async(path,data)=>{calls.push([path,data]);return {retryAfter}}
 }
 const script=view.match(/<script setup>([\s\S]*?)<\/script>/)[1].replace(/^import .*$/gm,'')
 vm.runInNewContext(script+'\nthis.fields={email,code,issue,bind,error,seconds,profileChannels}',context)
 return {...context.fields,calls}
}
test('an expired resend delay leaves the code button ready',async()=>{
 const f=form(0)
 f.email.value='12345678'
 await f.issue()
 assert.equal(f.seconds.value,0)
 await f.issue()
 assert.equal(f.calls.length,2)
})
test('QQ number, alias and pasted full address resolve identically for code and binding',async()=>{
 for(const [input,expected] of [['12345678','12345678@qq.com'],['foo.bar','foo.bar@qq.com'],[' Foo.Bar@QQ.COM ','foo.bar@qq.com']]){
  const f=form()
  f.email.value=input
  await f.issue()
  f.code.value='012345'
  await f.bind()
  assert.deepEqual(f.calls.map(([path,data])=>[path,data.email]),[['/mail/code',expected],['/mail/bind',expected]])
  assert.equal(f.calls[1][1].code,'012345')
 }
})
test('invalid QQ addresses never trigger a code or binding request',async()=>{
 for(const input of ['','@qq.com','name@else.com','a..b','a.','a@qq.com@qq.com','a b','b'.repeat(65)]){
  const f=form()
  f.email.value=input
  f.code.value='123456'
  await f.issue()
  await f.bind()
  assert.ok(f.error.value)
  assert.equal(f.calls.length,0)
 }
})

test('profile offers channel settings only on clients without the native entry',()=>{
 assert.equal(form(60,43).profileChannels,true)
 assert.equal(form(60,44).profileChannels,false)
 assert.equal(form().profileChannels,false)
})
