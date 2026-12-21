import test from 'node:test'
import assert from 'node:assert/strict'
import { canReadFeature, isFeatureEntryVisible, preferredEngineeringPath, preferredWorkPath, showWorkbenchFeature, staffPositionLabel } from '../src/utils/feature-access.mjs'
import { mobileModules } from '../src/utils/mobile-workspace.mjs'
import { createWritePermissionDirective } from '../src/utils/write-permission.mjs'

test('功能入口与访问权限独立，盘点两个入口共享设置', () => {
  const user = { role:'raw_grain', featureVisibility:{ inventory:'hide', 'inventory-count':'hide', knowledge:'show' }, featurePermissions:{ knowledge:'deny' } }
  for (const path of ['/inventory', '/inventory-count', '/check']) {
    assert.equal(isFeatureEntryVisible(user, path), false)
    assert.equal(canReadFeature(user, path), true)
  }
  const links = mobileModules(user, { fullCatalog:true, nativeAndroid:true }).flatMap(group => group.links)
  assert.equal(links.some(link => ['/inventory', '/inventory-count', '/check'].includes(link.path)), false)
  assert.equal(links.find(link => link.path === '/knowledge')?.disabled, true)
  assert.equal(isFeatureEntryVisible({ ...user, role:'admin' }, '/inventory'), true)
})

test('原粮员工仅显示备件查询和库位，工段长与其他车间班长使用同一岗位标识', () => {
  for (const staffPosition of ['employee','group_leader',null]) {
    const user={role:'viewer',staffWorkshopCode:'raw_grain',staffPosition}
    for (const path of ['/inventory','/warehouse-3d','/portal']) assert.equal(canReadFeature(user,path),true)
    for (const path of ['/raw-duties','/attendance','/work','/check','/knowledge','/robot-program','/statistics','/replenishment','/movements']) assert.equal(canReadFeature(user,path),false,path)
    assert.equal(staffPositionLabel(user),staffPosition==='group_leader'?'线长 / 组长':staffPosition==='employee'?'员工':'人员')
  }
  assert.equal(staffPositionLabel({staffWorkshopCode:'raw_grain',staffPosition:'shift_leader'}),'班长 / 工段长')
  assert.equal(staffPositionLabel({staffWorkshopCode:'qu_making',staffPosition:'shift_leader'}),'班长 / 工段长');assert.equal(staffPositionLabel({staffWorkshopCode:'qu_making',staffPosition:'maintenance'}),'维修人员（车间）');assert.equal(staffPositionLabel({staffWorkshopCode:'qu_making',staffPosition:'manufacturer_maintenance'}),'维修人员（厂家）')
})

test('visible work entrances do not grant unassigned or other-workshop staff data access', () => {
  for (const role of ['admin','raw_grain','qu_making','brewing']) {
    assert.equal(canReadFeature({role}, '/work'), false)
  }
  for (const staffPosition of ['group_leader','shift_leader']) {
    assert.equal(canReadFeature({role:'viewer',staffWorkshopCode:'qu_making',staffPosition}, '/work'), false)
    assert.equal(canReadFeature({role:'viewer',staffWorkshopCode:'raw_grain',staffPosition}, '/work'), false)
  }
  assert.equal(canReadFeature({role:'viewer'}, '/work'), false)
  assert.equal(canReadFeature(null, '/inventory'), false)
  for (const role of ['admin','raw_grain']) assert.equal(canReadFeature({role}, '/raw-duties'), false)
  assert.equal(canReadFeature({role:'viewer',staffWorkshopCode:'raw_grain',staffPosition:'shift_leader'}, '/raw-duties'), false)
  for (const role of ['qu_making','brewing','viewer']) assert.equal(canReadFeature({role}, '/raw-duties'), false)
  assert.equal(canReadFeature({role:'viewer',staffWorkshopCode:'qu_making'}, '/raw-duties'), false)
  assert.equal(preferredWorkPath({role:'raw_grain'}), '/fire-inspection')
  assert.equal(preferredWorkPath({role:'viewer',staffWorkshopCode:'raw_grain'}), '/fire-inspection')
  assert.equal(preferredWorkPath({role:'qu_making'}), '/repair-orders')
  assert.equal(canReadFeature({role:'qu_making'}, '/agv-repairs'), false)
  for(const staffPosition of ['shift_leader'])assert.equal(canReadFeature({role:'viewer',staffWorkshopCode:'raw_grain',staffPosition},'/attendance'),false)
  for(const user of [{role:'viewer',staffWorkshopCode:'raw_grain'},{role:'viewer',staffWorkshopCode:'qu_making',staffPosition:'shift_leader'},{role:'brewing'}])assert.equal(canReadFeature(user,'/attendance'),false)
})

test('制曲开放 3D 库房预览，模型维护和机器人程序仍各自按权限开放', () => {
  for (const qu of [{ role: 'qu_making' }, { role: 'viewer', staffWorkshopCode: 'qu_making' }]) {
    assert.equal(preferredEngineeringPath(qu), '/robot-program')
    assert.equal(canReadFeature(qu, '/warehouse-3d'), true)
    assert.equal(showWorkbenchFeature(qu, '/warehouse-3d'), true)
    assert.equal(showWorkbenchFeature(qu, '/model-library'), false)
    for (const path of ['/inventory', '/knowledge', '/maintenance-records', '/agv-vehicles', '/control-passwords', '/robot-program']) {
      assert.equal(showWorkbenchFeature(qu, path), true, path)
    }
  }
  for (const path of ['/warehouse-3d', '/model-library']) {
    assert.equal(showWorkbenchFeature({ role: 'raw_grain' }, path), true, path)
  }
  assert.equal(canReadFeature({ role: 'viewer' }, '/warehouse-3d'), false)
  assert.equal(preferredEngineeringPath({ role: 'raw_grain' }), '/knowledge')
})

test('an editor cannot trigger another workshop control and updated scopes are enforced', () => {
  const target = new EventTarget(); target.setAttribute = () => {}
  let effects=0, notices=0
  const guard=createWritePermissionDirective(()=>false,()=>notices++)
  guard.mounted(target,{value:false})
  target.addEventListener('click',()=>effects++)
  target.dispatchEvent(new Event('click',{cancelable:true}))
  assert.equal(effects,0); assert.equal(notices,1)
  guard.updated(target,{value:true})
  target.dispatchEvent(new Event('click',{cancelable:true}))
  assert.equal(effects,1)
  guard.updated(target,{value:false})
  const key=new Event('keydown',{cancelable:true}); key.key='Enter'
  target.dispatchEvent(key); assert.equal(key.defaultPrevented,true)
  guard.unmounted(target)
})
