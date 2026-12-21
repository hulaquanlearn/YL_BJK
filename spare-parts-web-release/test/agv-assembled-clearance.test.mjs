import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3, Vector3} from 'three'
import {buildVehicleModel} from '../src/utils/agv-model-catalog.mjs'

function checkModel(spec, check) {
  const {root} = buildVehicleModel(spec)
  root.updateMatrixWorld(true)
  const meshes = (part, name) => root.getObjectByName(part).children.filter(mesh => mesh.isMesh && mesh.name === name)
  try {
    check(meshes)
  } finally {
    const resources = new Set()
    root.traverse(mesh => {
      if (mesh.isMesh) {
        resources.add(mesh.geometry)
        for (const material of [mesh.material].flat()) resources.add(material)
      }
    })
    resources.forEach(resource => resource.dispose())
  }
}

// A separating plane on either side of a thin panel proves the actual meshes
// clear the panel. The world AABBs of both inclined panels can overlap safely.
function clearsPanel(panel, item) {
  const axis = panel.geometry.parameters.depth < panel.geometry.parameters.width ? 'z' : 'x'
  const span = axis === 'z' ? panel.geometry.parameters.depth : panel.geometry.parameters.width
  const positions = item.geometry.attributes.position
  const vertex = new Vector3()
  const inverse = panel.matrixWorld.clone().invert()
  let min = Infinity
  let max = -Infinity
  for (let index = 0; index < positions.count; index++) {
    const coordinate = vertex.fromBufferAttribute(positions, index).applyMatrix4(item.matrixWorld).applyMatrix4(inverse)[axis]
    min = Math.min(min, coordinate)
    max = Math.max(max, coordinate)
  }
  assert.ok(min > span / 2 || max < -span / 2, `${item.name} intersects ${panel.name}`)
}

test('old latent AGV rear equipment and mounts clear both recess returns', () => checkModel({variant: 'old'}, meshes => {
  const walls = meshes('rear-cover', 'rear-groove-sloped-wall')
  const shelves = meshes('control', 'rear-equipment-shelf')
  const [smps] = meshes('aux-power', 'smps-housing')
  const [auxiliary] = meshes('auxiliary-unit', 'auxiliary-finned-housing')
  assert.equal(walls.length, 2)
  assert.equal(shelves.length, 2)
  for (const item of [...shelves, smps, auxiliary]) {
    const wall = walls.find(wall => Math.sign(wall.position.z) === Math.sign(item.position.z))
    clearsPanel(wall, item)
  }
}))

test('new-car drive boxes clear the shared rear cover recess', () => checkModel({variant: 'new'}, meshes => {
  const walls = meshes('rear-cover', 'rear-groove-sloped-wall')
  for (const part of ['kinco-left', 'kinco-right']) {
    const [housing] = meshes(part, 'kinco-drive-housing')
    clearsPanel(walls.find(wall => Math.sign(wall.position.z) === Math.sign(housing.position.z)), housing)
  }
  for (const shelf of meshes('control', 'rear-equipment-shelf')) {
    clearsPanel(walls.find(wall => Math.sign(wall.position.z) === Math.sign(shelf.position.z)), shelf)
  }
}))

for (const variant of ['old', 'new']) test(`${variant} TIM mounts stay inside the end covers and contact the floor`, () => checkModel({variant}, meshes => {
  const bounds = item => new Box3().setFromObject(item, true)
  const floors = meshes('chassis', 'floor-end').map(bounds)
  const mounts = meshes('sensors', 'tim-fixed-bracket')
  const feet = meshes('sensors', 'tim-fixed-foot')
  const arms = meshes('sensors', 'tim-fixed-arm')
  const [rearReturn] = meshes('rear-cover', 'rear-lower-return').map(bounds)
  assert.equal(mounts.length, 2)
  const contact = (a, b) => Math.abs(a - b) < 1e-6
  for (const [index, mount] of mounts.entries()) {
    const [shaft, foot, arm] = [mount, feet[index], arms[index]].map(bounds)
    const id = mount.position.x < 0 ? 'tim-rear' : 'tim-front'
    const body = bounds(meshes(id, id + '-housing')[0])
    assert.ok(shaft.min.x > -.6 && shaft.max.x < .6, 'the mount stays behind the end plate')
    assert.ok(contact(arm.min.y, foot.max.y)&&contact(shaft.min.y, arm.max.y))
    assert.ok(arm.min.y>rearReturn.max.y&&shaft.min.y>rearReturn.max.y)
    if(id==='tim-rear') assert.ok(foot.min.x>rearReturn.max.x)
    assert.ok(floors.some(floor => contact(foot.min.y, floor.max.y) && foot.intersectsBox(floor.clone().expandByScalar(1e-6))))
    assert.ok(contact(id === 'tim-rear' ? shaft.max.z : shaft.min.z, id === 'tim-rear' ? body.min.z : body.max.z))
  }
  for (const id of ['drive-left', 'drive-right']) assert.ok(bounds(meshes(id, 'drive-rocker')[0]).min.x >= -.445)
}))

for (const family of ['counterweight', 'flipping']) test(`${family} rear optical head and mount clear the service panel`, () => checkModel({family}, meshes => {
  const [panel] = meshes('hood', 'inclined-rear-service-panel')
  for (const name of ['low-safety-scanner-optical-head', 'low-safety-scanner-base']) {
    const [rear, front] = meshes('sensors', name)
    assert.ok(rear.position.x < front.position.x)
    clearsPanel(panel, rear)
  }
}))
