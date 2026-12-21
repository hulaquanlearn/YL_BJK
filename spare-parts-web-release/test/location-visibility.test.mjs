import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { stockSurface } from '../src/utils/warehouse-locator.mjs'

import { agvOverview } from '../src/utils/agv-presentation.mjs'

test('edge, centre, bottom and top items resolve to the selected instance surface from screen centre',()=>{
  const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(.3,.3,.3),new THREE.MeshBasicMaterial(),4)
  const coords=[[-3,.25],[0,.25],[0,3],[3,3]]
  mesh.userData.stockPartsByInstance=coords.map((_,i)=>[{_id:i}])
  coords.forEach(([x,y],i)=>mesh.setMatrixAt(i,new THREE.Matrix4().makeTranslation(x,y,0)))
  const camera=new THREE.PerspectiveCamera(50,1,.1,100)
  for(const [i,[x,y]] of coords.entries()){
    camera.position.set(x,y,3)
    camera.updateMatrixWorld()
    const ray=new THREE.Raycaster()
    const point=stockSurface(mesh,{_id:i},camera,ray)
    assert.ok(Math.abs(point.z-.15)<1e-5)
    assert.ok(Math.abs(point.project(camera).x)<1e-6)
    ray.setFromCamera(new THREE.Vector2(),camera)
    assert.equal(ray.intersectObject(mesh)[0].instanceId,i)
  }
  mesh.visible=false
  assert.equal(stockSurface(mesh,{_id:1},camera,new THREE.Raycaster()),undefined)
})
test('overview keeps the unverified component visible when reducing leader lines',()=>{
  const anchors=[{id:'a',text:'已知'},{id:'b',text:'身份待核'},{id:'c',text:'底架'}]
  assert.deepEqual(agvOverview(anchors,[{parts:['a','b']},{parts:[{id:'c'}]}]),anchors.slice(1))
})
