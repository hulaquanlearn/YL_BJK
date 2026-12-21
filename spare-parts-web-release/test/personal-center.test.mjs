import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import {defineAsyncComponent} from 'vue'
import {canReadFeature} from '../src/utils/feature-access.mjs'
import {isBusinessWrite} from '../src/utils/write-permission.mjs'
function account(role='viewer',tab='usage',appSurface=false){
 const calls=[],watchers=[],guards=[],updates=[],route={query:{tab}},source=fs.readFileSync(new URL('../src/views/Account.vue',import.meta.url),'utf8').match(/<script setup>([\s\S]*?)<\/script>/)[1].replace(/^import .+$/gm,'')
 const ctx=vm.createContext({defineAsyncComponent,isAppSurface:()=>appSurface,useAppPullRefresh(){},navigator:{userAgent:'Mozilla/5.0 Windows'},ref:value=>({value}),computed:fn=>({get value(){return fn()}}),onMounted(){},onBeforeUnmount(){},onBeforeRouteLeave:fn=>guards.push(fn),onBeforeRouteUpdate:fn=>updates.push(fn),watch:(get,callback)=>watchers.push({get,callback}),useRoute:()=>route,useRouter:()=>({replace:value=>calls.push(['navigate',value])}),getUser:()=>({id:'2',username:'worker',role,displayName:'原姓名'}),getToken:()=> 'token',setSession:(token,user)=>calls.push(['session',token,user]),clearSession:()=>calls.push(['clear']),ElMessage:{success:text=>calls.push(['success',text]),warning:text=>calls.push(['warning',text])},updateMyProfile:async body=>{calls.push(['profile',body]);return {data:{user:{id:'2',role,displayName:body.displayName}}}},changePassword:async body=>{calls.push(['password',body]);return {success:true}},staffPositionLabel:()=> '员工'})
 vm.runInContext(source+'\nthis.subject={tab,displayName,user,editor,identityLabel,closeEdit,saveProfile,passwords,savePassword,requestTab,selectTab,appMenu,showAppMenu,showUsage,canUseStorage,isAdmin};',ctx);return {state:ctx.subject,calls,guards,updates,navigateTab(value){route.query.tab=value;for(const w of watchers)w.callback(w.get())}}
}
test('every authenticated role can maintain its own profile; usage query parameters do not grant access',()=>{
 for(const role of ['admin','raw_grain','qu_making','brewing','viewer']){assert.equal(canReadFeature({role,staffWorkshopCode:'raw_grain',staffPosition:'employee'},'/account'),true);assert.equal(account(role).state.tab.value,'usage');assert.equal(account(role).state.showUsage.value,role==='admin')}
 assert.equal(isBusinessWrite('PATCH','/auth/profile'),false);assert.equal(isBusinessWrite('PATCH','/users/1'),true)
})
test('App admins can switch between usage, user management and profile; office storage is web-only',()=>{
 const admin=account('admin','usage',true)
 assert.equal(admin.state.tab.value,'usage')
 assert.equal(admin.state.showAppMenu.value,false)
 admin.navigateTab(undefined)
 assert.equal(admin.state.showAppMenu.value,true)
 assert.deepEqual(Array.from(admin.state.appMenu.value,item=>item.value),['profile','usage','users'])
 admin.navigateTab('usage')
 admin.state.selectTab('users')
 assert.equal(admin.state.tab.value,'users')
 assert.equal(admin.calls.at(-1)[1].query.tab,'users')
 admin.navigateTab('storage')
 assert.equal(admin.state.tab.value,'profile')
 for(const role of ['viewer','qu_making','raw_grain','brewing']){
  const user=account(role,'users',true)
  assert.equal(user.state.tab.value,'profile')
  user.navigateTab('usage')
  assert.equal(user.state.tab.value,'profile')
 }
})

test('web account tabs are visible while their content remains administrator-only',()=>{
 for(const role of ['admin','raw_grain','qu_making','brewing','viewer']){
  const p=account(role,'storage');assert.equal(p.state.tab.value,'storage')
  p.navigateTab('profile');assert.equal(p.state.tab.value,'profile')
  p.navigateTab('storage');assert.equal(p.state.tab.value,'storage')
  p.navigateTab('users');assert.equal(p.state.tab.value,'users')
  assert.equal(p.state.canUseStorage.value,role==='admin');assert.equal(p.state.isAdmin.value,role==='admin')
  p.navigateTab('unknown');assert.equal(p.state.tab.value,'profile')
 }
})
test('profile save sends only own display name and updates local session identity',async()=>{
 const {state:s,calls}=account();s.displayName.value=' 新姓名 ';await s.saveProfile();const body=calls.find(c=>c[0]==='profile')[1];assert.deepEqual(Object.keys(body),['displayName']);assert.equal(body.displayName,'新姓名');assert.equal(calls.find(c=>c[0]==='session')[2].displayName,'新姓名')
})
test('password mismatch makes no API call; success clears secrets and session before returning to login',async()=>{
 const {state:s,calls}=account();s.passwords.value={oldPassword:'old',newPassword:'New123',confirm:'different'};await s.savePassword();assert.equal(calls.filter(c=>c[0]==='password').length,0);s.passwords.value.confirm='New123';await s.savePassword();assert.equal(calls.filter(c=>c[0]==='password').length,1);assert.ok(calls.find(c=>c[0]==='clear'));assert.equal(calls.find(c=>c[0]==='navigate')[1],'/login');assert.equal(s.passwords.value.newPassword,'');assert.equal(s.passwords.value.oldPassword,'')
})

test('usage tab switches normally after the editable connection settings are removed',async()=>{const app=account('admin'),s=app.state;const event={target:{value:'profile'}};await s.requestTab(event);assert.equal(s.tab.value,'profile');assert.equal(event.target.value,'profile');assert.equal(app.calls.find(c=>c[0]==='navigate')[1].path,'/account')})

const usersComponent = fs.readFileSync(new URL('../src/components/AccountUsers.vue', import.meta.url), 'utf8');
function userEditor(role, { appSurface = false, confirm = async () => {} } = {}) {
  const script = usersComponent.match(/<script setup>([\s\S]*?)<\/script>/)[1].replace(/^import .+$/gm, '');
  const writes = [];
  const resets = [];
  const context = vm.createContext({
    isAppSurface: () => appSurface, onMounted() {}, onBeforeUnmount() {}, useAppPullRefresh() {},
    ref: value => ({ value }), computed: fn => ({ get value() { return fn(); } }),
    getToken: () => 'fixture-account-session', getUser: () => ({ id: '1', role }), getUsers: async () => ({ data: [] }), ElMessage: { success() {} },
    ElMessageBox: { confirm },
    createUser: async data => writes.push(data), updateUser: async (_id, data) => writes.push(data),
    resetUserPassword: async (...args) => resets.push(args)
  });
  vm.runInContext(script + '\nthis.editor = { openEditor, editorOpen, form, save, changeAccountEnabled, changeInquiryQuota, inquiryQuotaLabel, openResetPassword, closeReset, resetOpen, resetAction, resetPassword, saveReset };', context);
  return { ...context.editor, writes, resets };
}

test('create and App editor retain the admin quota override while desktop edits only submit account details', async () => {
  assert.match(usersComponent, /v-if="self.role==='admin'&&form.role!=='admin'&&\(!editing\|\|appSurface\)" label="智能问询不限次数"/);
  const system = userEditor('admin');
  system.openEditor();
  Object.assign(system.form.value, { username: 'tester', password: 'New123', displayName: '测试', inquiryUnlimited: true });
  await system.save();
  assert.equal(system.writes[0].inquiryUnlimited, true);
  const viewer = { id: '2', role: 'viewer', displayName: '测试', inquiryUnlimited: true };
  system.openEditor(viewer);
  assert.equal(system.form.value.inquiryUnlimited, true);
  system.form.value.inquiryUnlimited = false;
  await system.save();
  assert.equal(Object.hasOwn(system.writes[1], 'inquiryUnlimited'), false);
  system.openEditor(viewer);
  system.form.value.displayName = '其他姓名';
  await system.save();
  assert.equal(Object.hasOwn(system.writes[2], 'inquiryUnlimited'), false);
  system.openEditor({ ...viewer, role: 'admin' });
  assert.equal(system.form.value.inquiryUnlimited, false);
  await system.save();
  assert.equal(Object.hasOwn(system.writes[3], 'inquiryUnlimited'), false);
  system.openEditor({ ...viewer, role: 'admin' });
  system.form.value.role = 'viewer';
  await system.save();
  assert.equal(system.writes[4].inquiryUnlimited, false);
  const workshop = userEditor('raw_grain');
  workshop.openEditor(viewer);
  await workshop.save();
  assert.equal(Object.hasOwn(workshop.writes[0], 'inquiryUnlimited'), false);

  const app = userEditor('admin', { appSurface: true });
  app.openEditor(viewer);
  app.form.value.inquiryUnlimited = false;
  await app.save();
  assert.equal(app.writes[0].inquiryUnlimited, false);
});

test('desktop status confirmation and inquiry quotas make partial requests with the existing account restrictions', async () => {
  assert.match(usersComponent, /<el-switch v-if="canManageAccount\(person\)" :model-value="person.enabled"[\s\S]*?@change="changeAccountEnabled\(person,\$event\)"/);
  let confirm;
  const actor = userEditor('admin', { confirm: () => new Promise(resolve => { confirm = resolve; }) });
  const viewer = { id: '2', role: 'viewer', displayName: '测试', username: 'person', enabled: true, staffWorkshopCode: 'raw_grain' };
  const pending = actor.changeAccountEnabled(viewer, false);
  await actor.changeAccountEnabled(viewer, false);
  await actor.changeInquiryQuota(viewer, true);
  assert.equal(actor.writes.length, 0);
  confirm();
  await pending;
  await actor.changeInquiryQuota(viewer, true);
  await actor.changeInquiryQuota({ ...viewer, id: '3', role: 'admin' }, false);
  await actor.changeAccountEnabled({ ...viewer, id: '1' });
  assert.deepEqual(actor.writes.map(write => ({ ...write })), [{ enabled: false }, { inquiryUnlimited: true }]);
  assert.equal(actor.inquiryQuotaLabel(viewer), '每日 3 次');
  assert.equal(actor.inquiryQuotaLabel({ role: 'admin' }), '不限次');

  const cancelled = userEditor('admin', { confirm: async () => { throw Error('cancelled'); } });
  await cancelled.changeAccountEnabled(viewer, false);
  assert.equal(cancelled.writes.length, 0);
  await cancelled.changeAccountEnabled({ ...viewer, enabled: false }, true);
  assert.deepEqual(cancelled.writes.map(write => ({ ...write })), [{ enabled: true }]);
  const app = userEditor('admin', { appSurface: true, confirm: async () => { throw Error('cancelled'); } });
  await app.changeAccountEnabled({ ...viewer, enabled: false });
  assert.equal(app.writes.length, 0);
  const workshop = userEditor('raw_grain');
  await workshop.changeAccountEnabled({ ...viewer, staffWorkshopCode: 'brewing' });
  await workshop.changeInquiryQuota(viewer, true);
  await workshop.changeAccountEnabled({ ...viewer, enabled: false });
  assert.deepEqual(workshop.writes.map(write => ({ ...write })), [{ enabled: true }]);
});

test('desktop password reset from edit leaves its draft intact and restores focus', async () => {
  assert.match(usersComponent, /<ActionMenu v-if="appSurface"/);
  assert.match(usersComponent, /@click="openResetPassword\(editing\)">重置密码/);
  const actor = userEditor('admin');
  const viewer = { id: '2', role: 'viewer', displayName: '编辑前', username: 'person' };
  actor.openEditor(viewer);
  actor.form.value.displayName = '未保存的姓名';
  actor.openResetPassword(viewer);
  assert.equal(actor.editorOpen.value, true);
  assert.equal(actor.resetOpen.value, true);
  await actor.save();
  actor.resetPassword.value = 'Change123';
  await actor.saveReset();
  assert.deepEqual(actor.resets, [['2', 'Change123']]);
  assert.equal(actor.resetOpen.value, false);
  assert.equal(actor.editorOpen.value, true);
  assert.equal(actor.form.value.displayName, '未保存的姓名');
  assert.equal(actor.writes.length, 0);
  let focused = false;
  actor.resetAction.value = { $el: { focus() { focused = true; } } };
  actor.closeReset();
  assert.equal(focused, true);
  actor.openResetPassword({ ...viewer, id: '1' });
  assert.equal(actor.resetOpen.value, false);
});

test('desktop account settings use a single aligned header and keep their small-screen labels', () => {
  assert.match(usersComponent, /<div v-if="!appSurface&&filtered.length" class="user-column-head"[^>]*>\s*<span>账号<\/span><span>角色 \/ 车间<\/span><span>账号状态<\/span><span>智能问询<\/span><span>操作<\/span>/);
  assert.match(usersComponent, /\.user-setting-label \{display:none/);
  assert.match(usersComponent, /@media\(max-width:860px\)\{\s*\.user-column-head \{display:none\}[\s\S]*?\.user-setting-label \{display:block\}/);
  assert.match(usersComponent, /@change="changeAccountEnabled\(person,\$event\)" \/>\s*<span :class="\['user-status'/);
  assert.match(usersComponent, /@change="changeInquiryQuota\(person,\$event\)" \/>\s*<span class="user-inquiry-quota"/);
});
test('personal profile opens first and only shows a single read-only identity',()=>{
 const view=fs.readFileSync(new URL('../src/views/Account.vue',import.meta.url),'utf8')
 assert.match(view,/<el-tab-pane label="个人资料" name="profile">/)
 assert.ok(view.indexOf('name="profile"')<view.indexOf('name="usage"'))
 assert.doesNotMatch(view,/identity-grid|保存资料|未分配/)
 const {state}=account('admin','')
 assert.equal(state.tab.value,'profile')
 assert.equal(state.identityLabel.value,'系统管理员')
 state.user.value={role:'qu_making'}
 assert.equal(state.identityLabel.value,'制曲车间管理员')
 state.user.value={role:'viewer',staffWorkshopCode:'raw_grain',staffPosition:'shift_leader'}
 assert.equal(state.identityLabel.value,'原粮车间 · 工段长')
 state.user.value.staffWorkshopCode='qu_making'
 assert.equal(state.identityLabel.value,'制曲车间 · 班长')
})
test('cancelling a profile edit discards drafts without submitting anything',()=>{
 const {state,calls}=account('viewer','profile')
 state.editor.value='password'
 state.passwords.value={oldPassword:'A1a',newPassword:'B2b',confirm:'B2b'}
 state.displayName.value='草稿'
 state.closeEdit()
 assert.equal(state.editor.value,'')
 assert.equal(state.displayName.value,'原姓名')
 assert.equal(Object.values(state.passwords.value).join(''),'')
 assert.equal(calls.length,0)
})
test('late avatar responses never display another account’s image', async()=>{
 const source=fs.readFileSync(new URL('../src/components/ProfileAvatar.vue',import.meta.url),'utf8').match(/<script setup>([\s\S]*?)<\/script>/)[1].replace(/^import .+$/gm,'')
 const pending=[],props={user:{id:1}},listeners={}
 let token='one'
 const context={ref:value=>({value}),computed:fn=>({get value(){return fn()}}),defineProps:()=>props,
  watch:(_,fn)=>fn(),getUser:()=>props.user,getToken:()=>token,onBeforeUnmount(){},
  window:{addEventListener:(event,fn)=>{listeners[event]=fn}},
  fetch:()=>new Promise(resolve=>pending.push(image=>resolve({ok:true,json:async()=>({success:true,image})})))}
 vm.runInNewContext(source+'\nthis.ui={image,open,draft}',context)
 context.ui.open.value=true
 context.ui.draft.value='draft'
 token='two'
 props.user={id:2}
 listeners['auth-changed']()
 assert.equal(context.ui.open.value,false)
 assert.equal(context.ui.draft.value,'')
 pending[1]('current')
 await new Promise(resolve=>setImmediate(resolve))
 pending[0]('old')
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(context.ui.image.value,'current')
})
