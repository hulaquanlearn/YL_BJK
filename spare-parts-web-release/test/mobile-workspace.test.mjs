import test from 'node:test'
import assert from 'node:assert/strict'
import { androidWorkbenchSupportsLockedLinks, mobileModules, mobileAccountLinks, mobileSnapshot, isMobileNavigationAllowed, navigateMobile } from '../src/utils/mobile-workspace.mjs'

test('work description follows authorized entries instead of advertising unavailable assessment', () => {
 const employee = {role:'viewer',staffWorkshopCode:'raw_grain',staffPosition:'employee'}
 const work = mobileModules(employee,{nativeAndroid:true}).find(group=>group.id==='work')
 assert.equal(work.description,'消防点检')
 assert.equal(work.path,'/fire-inspection')
 const leaderWork=mobileModules({...employee,staffPosition:'shift_leader'},{nativeAndroid:true}).find(group=>group.id==='work')
 assert.equal(leaderWork.description,'消防点检、设备模型展示')
})

test('mobile catalogue retains all current business domains and excludes retired features',()=>{
  const modules=mobileModules({role:'admin',username:'admin'})
  assert.deepEqual(modules.map(group=>group.id),['spare','engineering','work'])
  assert.deepEqual(modules.flatMap(group=>group.links.map(link=>link.path)),[
    '/inventory','/movements','/replenishment','/warehouse-3d','/inventory-count','/check','/statistics','/model-library','/data-quality','/robot-program','/knowledge','/intelligent-inquiry','/fire-inspection','/professional-inspection','/maintenance-records','/agv-vehicles','/control-passwords'
  ])
  assert.equal(new Set(modules.flatMap(group=>group.links.map(link=>link.path))).size,17)
  assert.equal(mobileModules(null).length,0)
  modules[0].links[0].label='changed'
  assert.equal(mobileModules({role:'admin'})[0].links[0].label,'库存总览')
})

test('raw-grain employee mobile entry points obey existing read restrictions',()=>{
  const employee={role:'viewer',staffWorkshopCode:'raw_grain',staffPosition:'employee'}
  assert.deepEqual(mobileModules(employee).map(group=>group.id),['spare','engineering','work'])
  assert.deepEqual(mobileModules(employee)[0].links.map(link=>link.path),['/inventory','/warehouse-3d'])
  assert.deepEqual(mobileModules(employee)[1].links.map(link=>link.path),['/intelligent-inquiry'])
  assert.equal(mobileAccountLinks(employee).length,1)
  assert.equal(isMobileNavigationAllowed(employee,'/account?tab=storage'),false)
  assert.equal(isMobileNavigationAllowed(employee,'/robot-program'),false)
  const leader={...employee,staffPosition:'shift_leader'}
  assert.equal(isMobileNavigationAllowed(leader,'/raw-duties'),false)
  assert.equal(mobileModules({role:'brewing'}).some(group=>group.links.some(link=>link.path==='/agv-repairs')),false)
})
test('native App offers its field operations and dedicated administrator account tabs',()=>{
 const user={role:'admin'},options={nativeAndroid:true},paths=mobileModules(user,options).flatMap(g=>g.links.map(l=>l.path))
 for(const p of ['/inventory','/warehouse-3d','/check','/robot-program','/knowledge','/intelligent-inquiry','/fire-inspection','/agv-vehicles'])assert.ok(paths.includes(p),p)
 for(const p of ['/statistics','/model-library','/equipment','/data-quality','/account?tab=storage','/account?tab=records','/account?tab='])assert.equal(isMobileNavigationAllowed(user,p,options),false,p)
 for(const p of ['/account?tab=profile','/account?tab=usage','/account?tab=users'])assert.equal(isMobileNavigationAllowed(user,p,options),true,p)
 for(const role of ['viewer','qu_making','raw_grain','brewing'])for(const tab of ['usage','users']){
   assert.equal(isMobileNavigationAllowed({role},`/account?tab=${tab}`,options),false)
   assert.equal(mobileAccountLinks({role}).length,1)
 }
 assert.deepEqual(mobileAccountLinks(user).map(link=>link.path),['/account','/account?tab=usage','/account?tab=users'])
 assert.equal(isMobileNavigationAllowed({role:'viewer',staffWorkshopCode:'raw_grain'},'/agv-repairs',options),false)
 assert.equal(isMobileNavigationAllowed(user,'/model-library'),true,'web administration remains available')
})

test('PWA and compatible Android expose a stable feature catalog with only granted navigation',()=>{
 const admin={role:'admin',username:'admin'}
 const raw={role:'viewer',staffWorkshopCode:'raw_grain',staffPosition:'employee'}
 const qu={role:'viewer',staffWorkshopCode:'qu_making',staffPosition:'maintenance'}
 const roles=[admin,raw,qu,{role:'raw_grain'},{role:'qu_making'},{role:'brewing'}]
 for(const nativeAndroid of [false,true]){
   const options={nativeAndroid,fullCatalog:true,appSurface:true}
   const getLinks=user=>mobileModules(user,options).flatMap(group=>group.links)
   for(const user of roles){
     const links=getLinks(user)
     assert.deepEqual(links.filter(link=>link.path!=='/robot-program').map(link=>link.path),getLinks(admin).filter(link=>link.path!=='/robot-program').map(link=>link.path))
     for(const link of links){
       assert.equal(typeof link.disabled,'boolean')
       assert.equal(Boolean(link.accessHint),link.disabled,link.path)
       assert.equal(isMobileNavigationAllowed(user,link.path,options),!link.disabled,link.path)
     }
     for(const group of mobileModules(user,options))assert.ok(group.path==='/portal'||group.links.some(link=>link.path===group.path&&!link.disabled))
   }
   assert.match(getLinks(raw).find(link=>link.path==='/professional-inspection').accessHint,/制曲车间维修人员.*总管理员/)
   assert.match(getLinks(raw).find(link=>link.path==='/check').accessHint,/班长 \/ 工段长/)
   assert.match(getLinks(qu).find(link=>link.path==='/fire-inspection').accessHint,/原粮车间/)
   assert.match(getLinks(qu).find(link=>link.path==='/warehouse-3d').accessHint,/具体存放位置/)
 }
})

test('App shows robot programs only to system administrators and 制曲/酿酒 accounts',()=>{
 const allowed=[{role:'admin'},{role:'qu_making'},{role:'brewing'},
  {role:'viewer',staffWorkshopCode:'qu_making',staffPosition:'employee'},{role:'viewer',workshopCode:'brewing'}]
 const denied=[null,{role:'viewer'},{role:'raw_grain'},{role:'viewer',staffWorkshopCode:'raw_grain',staffPosition:'shift_leader',workshopCode:'brewing'}]
 for (const nativeAndroid of [false,true]) for (const fullCatalog of [false,true]) {
  const options={nativeAndroid,fullCatalog,appSurface:true}
  const links=user=>mobileModules(user,options).flatMap(group=>group.links)
  for (const user of allowed) {
   assert.ok(links(user).some(link=>link.path==='/robot-program'&&!link.disabled))
   assert.equal(isMobileNavigationAllowed(user,'/robot-program',options),true)
  }
  for (const user of denied) {
   assert.ok(!links(user).some(link=>link.path==='/robot-program'))
   assert.equal(isMobileNavigationAllowed(user,'/robot-program',options),false)
  }
 }
})

test('Android builds before .31 only receive previously supported safe tiles',()=>{
 const user={role:'viewer',staffWorkshopCode:'raw_grain',staffPosition:'employee'}
 for(const [userAgent,eligible] of [
   ['DigitalWorkbenchAndroid/1.9.10-android.30',false],
   ['Mozilla DigitalWorkbenchAndroid/1.9.10-android.31',true],
   ['Mozilla DigitalWorkbenchAndroid/1.9.11-android.32 SomeComment',true],
   ['DigitalWorkbenchAndroid/1.9.10-android.31-preview',false],
   ['Mozilla iPhone DigitalWorkbenchIOS/1.9.10',false]
 ]){
   assert.equal(androidWorkbenchSupportsLockedLinks(userAgent),eligible,userAgent)
   const snapshot=mobileSnapshot(user,'/portal',{nativeAndroid:true,fullCatalog:androidWorkbenchSupportsLockedLinks(userAgent)})
   const links=snapshot.modules.flatMap(group=>group.links)
   assert.equal(links.some(link=>link.path==='/professional-inspection'&&link.disabled),eligible)
   assert.equal(links.some(link=>link.path==='/control-passwords'&&link.disabled),true)
 }
})

test('制曲 App 工作台保留现场功能，常用入口按当前车间目录核验', () => {
  const options = { nativeAndroid: true }
  const user = { role: 'viewer', staffWorkshopCode: 'qu_making', staffPosition: 'maintenance' }
  const groups = mobileModules(user, options)
  const engineering = groups.find(group => group.id === 'engineering')
  assert.equal(engineering.path, '/robot-program')
  assert.equal(engineering.title, '智能工作中心')
  assert.deepEqual(engineering.links.map(link=>link.path), ['/robot-program', '/knowledge', '/intelligent-inquiry'])
  const paths = groups.flatMap(group => group.links.map(link => link.path))
  for (const path of ['/inventory', '/movements', '/replenishment', '/inventory-count', '/check', '/knowledge', '/maintenance-records', '/agv-vehicles', '/control-passwords']) {
    assert.ok(paths.includes(path), path)
  }
  for (const path of ['/warehouse-3d', '/fire-inspection', '/model-library']) {
    assert.equal(isMobileNavigationAllowed(user, path, options), false, path)
  }
  assert.equal(isMobileNavigationAllowed({ role: 'raw_grain' }, '/warehouse-3d', options), true)
  assert.equal(isMobileNavigationAllowed({ role: 'raw_grain' }, '/fire-inspection', options), true)
})

test('native snapshot exposes only display identity and permitted functionality',()=>{
  const snapshot=mobileSnapshot({_id:19,username:'test',displayName:'张工',role:'admin',token:'secret',password:'not-for-native',privateField:'hidden'},'/inventory')
  assert.equal(snapshot.accountId,'19')
  assert.equal(snapshot.name,'张工')
  assert.equal(snapshot.initial,'张')
  assert.equal(snapshot.roleCode,'admin')
  assert.deepEqual(Object.keys(snapshot),['version','page','accountId','name','initial','role','roleCode','modules'])
  assert.doesNotMatch(JSON.stringify(snapshot),/secret|not-for-native|privateField/)
  assert.equal(mobileSnapshot(null,'/login').modules.length,0)
})

test('native navigation rejects outside origins, retired routes, and unauthorized account tabs',()=>{
  const admin={role:'admin'},viewer={role:'viewer'}
  for(const path of ['https://evil.test/inventory','//evil.test/inventory','/\\evil.test','/agv-repairs','/work','/plc','/users','/inventory#hidden','/account?tab=users&tab=profile','/account?redirect=/users','/account?tab=unknown']) {
    assert.equal(isMobileNavigationAllowed(admin,path),false,path)
  }
  assert.equal(isMobileNavigationAllowed(null,'/inventory'),false)
  assert.equal(isMobileNavigationAllowed(admin,'/account?tab=storage'),true)
  assert.equal(isMobileNavigationAllowed(viewer,'/account?tab=storage'),false)
  assert.equal(isMobileNavigationAllowed(viewer,'/account'),true)
  assert.equal(isMobileNavigationAllowed(admin,'/inventory?scope=1&searchKeyword=%E8%BD%B4%E6%89%BF'),true)
})

test('native navigation honors router rejection and unsaved-form cancellation',async()=>{
  let called=0
  const router={currentRoute:{value:{fullPath:'/inventory'}},async push(path){called++;return {type:4}}}
  assert.equal(await navigateMobile(router,{role:'admin'},'/portal'),false)
  assert.equal(router.currentRoute.value.fullPath,'/inventory')
  assert.equal(await navigateMobile(router,{role:'admin'},'/inventory'),true)
  assert.equal(called,1)
  assert.equal(await navigateMobile(router,{role:'viewer',staffWorkshopCode:'raw_grain'},'/check'),false)
  assert.equal(called,1)
  router.push=async path=>{router.currentRoute.value.fullPath=path}
  assert.equal(await navigateMobile(router,{role:'admin'},'/portal'),true)
  router.push=async()=>{throw new Error('network')}
  assert.equal(await navigateMobile(router,{role:'admin'},'/knowledge'),false)
})
