import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { PerspectiveCamera, Vector3 } from 'three'
import { canReadFeature } from '../src/utils/feature-access.mjs'
import { mobileModules, isMobileNavigationAllowed } from '../src/utils/mobile-workspace.mjs'
import { controlComputers, controlDesks, controlRoomLayout, createControlRoom, layoutControlLabels, controlRoomGeometryPoints, centerDesktopControlRoom } from '../src/utils/control-room.mjs'
test('nine photo numbers occupy four distinct rows, with 123 and 4 separated',()=>{
  assert.deepEqual(controlComputers.map(row=>row.id),[1,2,3,4,5,6,7,8,9])
  const rows=Map.groupBy(controlComputers,row=>row.z)
  assert.deepEqual([...rows.values()].map(group=>group.map(row=>row.id)),[[1,2,3],[4],[5],[6,7,8,9]])
  for(let i=1;i<controlComputers.length;i++)assert.ok(controlComputers[i-1].z>=controlComputers[i].z)
  assert.ok(controlDesks.slice(0,3).every(desk=>desk.x===controlDesks[0].x&&desk.width===controlDesks[0].width&&desk.depth===controlDesks[0].depth))
  const gap=(front,rear)=>front.z-front.depth/2-(rear.z+rear.depth/2)
  assert.ok(gap(controlDesks[2],controlDesks[3])>gap(controlDesks[1],controlDesks[2]))
  assert.ok(gap(controlDesks[0],controlDesks[1])>.05&&gap(controlDesks[0],controlDesks[1])<.2,'first two desks retain a narrow seam')
  assert.equal(controlDesks[3].z,controlRoomLayout.airConditioners[1])
  assert.ok(controlDesks[2].z>controlRoomLayout.airConditioners[0]&&controlDesks[2].z-controlRoomLayout.airConditioners[0]<1)
  assert.ok(controlDesks[3].z-controlRoomLayout.screenZ>5)
  const room=createControlRoom();assert.equal(room.computers.size,9)
  for(const id of [1,2,3,4,5,6,7,8,9])assert.ok(room.targets.some(mesh=>mesh.userData.computerId===id))
  assert.ok(room.targets.every(mesh=>room.computers.has(mesh.userData.computerId)))
  room.root.traverse(mesh=>{if(mesh.geometry){assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));mesh.geometry.dispose()}mesh.material?.dispose()})
})
test('everyone sees the module but only system and qu-making users may navigate',()=>{
  const accounts=[{role:'admin'},{role:'qu_making'},{role:'viewer',staffWorkshopCode:'qu_making'},{role:'raw_grain'},{role:'brewing'},{role:'viewer'},{role:'viewer',staffWorkshopCode:'raw_grain'}]
  for(const user of accounts)for(const options of [{},{nativeAndroid:true}]){
    const allowed=['admin','qu_making'].includes(user.role)||user.staffWorkshopCode==='qu_making'
    const link=mobileModules(user,options).flatMap(group=>group.links).find(link=>link.path==='/control-passwords')
    assert.ok(link);assert.equal(link.disabled,!allowed)
    assert.equal(canReadFeature(user,'/control-passwords'),allowed)
    assert.equal(isMobileNavigationAllowed(user,'/control-passwords',options),allowed)
  }
  assert.equal(canReadFeature(null,'/control-passwords'),false)
})
test('phone labels remain separate while retaining their actual computer anchors',()=>{
  const input=Object.fromEntries(Array.from({length:9},(_,index)=>[index+1,{x:120+index%4*15,y:190+Math.floor(index/4)*18,visible:true}]))
  const labels=layoutControlLabels(input,{width:335,height:440,size:32,gap:4})
  for(const [id,label]of Object.entries(labels)){
    assert.equal(label.anchorX,input[id].x);assert.equal(label.anchorY,input[id].y)
    assert.ok(label.x>=19&&label.x<=316&&label.y>=19&&label.y<=421)
    for(const [otherId,other]of Object.entries(labels))if(id!==otherId)assert.ok(Math.abs(label.x-other.x)>=36||Math.abs(label.y-other.y)>=36)
  }
})

test('both layouts can select a computer and the model preserves selection without WebGL', () => {
  const page = readFileSync(new URL('../src/views/ControlPasswords.vue', import.meta.url), 'utf8')
  const model = readFileSync(new URL('../src/components/ControlRoomModel.vue', import.meta.url), 'utf8')
  assert.match(page, /<section class="control-picker-panel"/)
  assert.match(page, /<el-select[^>]*aria-label="选择电脑"[^>]*@change="select"/)
  assert.doesNotMatch(page, /aria-label="刷新电脑资料"/)
  assert.match(page, /<ControlRoomModel :selected="selected" @select="select"/)
  assert.match(model, /<button v-for="computer in controlComputers" v-show="unavailable \|\| positions\[computer\.id\]\?\.visible"[^>]*type="button"/)
  assert.match(model, /:aria-label="`选择\$\{computer\.id\}号电脑，\$\{computer\.row\}`"[^>]*@click\.stop="\$emit\('select', computer\.id\)"/)
})

test('desktop 3D and top views center the model while all nine markers fit inside the canvas', () => {
  const room = createControlRoom()
  const markerPoints = [...room.computers.values()].map(computer => computer.label)
  const points = [...controlRoomGeometryPoints(room.root), ...markerPoints]
  const views = [{ position: [8, 8.5, 13], target: [-.25, .6, -2] }, { position: [0, 19, 1.8], target: [0, 0, -2] }]
  for (const [width, height] of [[946, 376], [1172, 520], [570, 325]]) for (const { position, target } of views) {
    const camera = new PerspectiveCamera(43, width / height, .1, 100)
    camera.position.set(...position)
    camera.lookAt(new Vector3(...target))
    centerDesktopControlRoom(camera, points, width, height)
    const projected = points.map(point => point.clone().project(camera))
    for (const [axis, extent] of [['x', width], ['y', height]]) {
      const coordinates = projected.map(point => point[axis] * extent / 2)
      const minimum = Math.min(...coordinates), maximum = Math.max(...coordinates)
      assert.ok(Math.abs(minimum + maximum) < .01, `expected centered ${axis} axis at ${width}×${height}`)
      assert.ok(maximum <= extent / 2 - 23.99)
    }
    assert.equal(markerPoints.filter(point => {
      const marker = point.clone().project(camera)
      return Math.abs(marker.x) < .96 && Math.abs(marker.y) < .92 && marker.z < 1
    }).length, 9)
  }
  room.root.traverse(mesh => { mesh.geometry?.dispose(); mesh.material?.dispose() })
})

test('a revision conflict keeps the draft until the user confirms reading the latest data', async () => {
  const page = readFileSync(new URL('../src/views/ControlPasswords.vue', import.meta.url), 'utf8')
  const script = page.match(/<script setup>([\s\S]*?)<\/script>/)[1].replace(/^import .*$/gm, '')
  let listCount = 0
  let confirmDiscard = false
  const attempts = []
  const service = {
    async list() {
      listCount++
      return { data: { revision: `revision-${listCount}`, canManage: true, rows: [{ id: 1, name: '1号电脑', username: 'operator', note: `第 ${listCount} 版` }] } }
    },
    async update(id, value) {
      attempts.push({ id, revision: value.revision })
      if (attempts.length === 1) throw { response: { status: 409 } }
      return { data: { revision: 'revision-3', row: { id, name: value.name, username: value.username, note: value.note } } }
    }
  }
  const state = runInNewContext(`${script}\n;({ load, openEditor, save, loadLatest, current, draft, editing, revisionConflict })`, {
    defineProps: () => ({ service }), defineExpose() {},
    ref: value => ({ value }), reactive: value => value, computed: get => ({ get value() { return get() } }),
    getToken: () => 'synthetic-session', isAppSurface: () => false,
    onMounted() {}, onBeforeUnmount() {}, onBeforeRouteLeave() {}, useAppPullRefresh() {}, clearTimeout,
    ElMessage: { success() {} }, ElMessageBox: { async confirm() { if (!confirmDiscard) throw new Error('Canceled') } }
  })
  await state.load()
  state.openEditor()
  state.draft.note = '未保存的说明'
  await state.save()
  assert.equal(state.revisionConflict.value, true)
  assert.equal(state.draft.note, '未保存的说明')
  await state.save()
  await state.loadLatest()
  assert.equal(state.editing.value, true)
  assert.equal(listCount, 1)
  assert.equal(attempts.length, 1)
  confirmDiscard = true
  await state.loadLatest()
  assert.equal(state.editing.value, false)
  assert.equal(state.current.value.note, '第 2 版')
  state.openEditor()
  assert.equal(state.revisionConflict.value, false)
  assert.equal(state.draft.note, '第 2 版')
  state.draft.note = '核对后的说明'
  await state.save()
  assert.deepEqual(attempts, [{ id: 1, revision: 'revision-1' }, { id: 1, revision: 'revision-2' }])
  assert.equal(state.current.value.note, '核对后的说明')
})
