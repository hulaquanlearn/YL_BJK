import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Raycaster,Vector3} from 'three'
import {buildVehicleModel} from '../src/utils/agv-model-catalog.mjs'
import {keepAgvCameraOutside} from '../src/utils/agv-workbench.mjs'

const directions=[new Vector3(0,1,0),new Vector3(0,-1,0)]
for(const elevation of [-60,-25,0,25,60]){
  for(let i=0;i<24;i++){
    const az=i*Math.PI/12
    directions.push(new Vector3(Math.cos(az),Math.tan(elevation*Math.PI/180),Math.sin(az)).normalize())
  }
}

for(const [family,variant] of [['latent','old'],['latent','new'],['counterweight','old'],['flipping','old']]){
  const latent=family==='latent',label=latent?variant:family
  test(label+' closed vehicle screens the internal bays from above, below and around the body',()=>{
    const {root}=buildVehicleModel({family,variant})
    root.updateMatrixWorld(true)
    const first=(point,dir)=>{
      const eye=new Vector3(...point).addScaledVector(dir,4)
      return new Raycaster(eye,dir.clone().negate(),0,4).intersectObject(root,true).find(hit=>!hit.object.material.transparent)?.object
    }
    const targets=latent?[[.01,.14,.18],[-.50,.30,0],[.50,.21,0],[-.39,.30,-.235]]:
      [[-.64,.48,0],[-.20,.44,.15],[-1.025,.49,-.14],[-.67,1.30,.22]]
    const shell=latent?['left-cover','right-cover','chassis','platform','operator-panel','rear-cover','navigation','sensors','pickup','tim-front','tim-rear']:
      ['chassis','hood','operator-panel','mast','hydraulic-lift','load-wheels','forks','side-plates','sensors','charging','rotation','clamp','outriggers']
    try{
      for(const point of targets)for(const dir of directions){
        const hit=first(point,dir)
        const where=point+' from '+dir.toArray()
        assert.ok(hit,where)
        const externalWheel=/^(drive-wheel-|drive-tyre|drive-caster|caster-clevis|caster-axle-|rear-drive-wheel-|rear-sprung-caster-|caster-fork|caster-swivel-bridge)/.test(hit.name)
        assert.ok(shell.includes(hit.parent.name)||externalWheel,hit.parent.name+'/'+hit.name+' exposed at '+where)
      }
      if(latent){
        for(const sign of [-1,1]){
          assert.equal(first([0,.115,sign*.184],new Vector3(0,-1,0)).name,'floor-wing')
          assert.equal(first([-.2998,.173,0],new Vector3(0,0,sign)).name,'wheel-arch-skin')
          assert.equal(first([.010,.22,sign*.22],new Vector3(0,0,sign)).parent.name,sign>0?'drive-left':'drive-right')
        }
        assert.equal(first([.49,.14,0],new Vector3(1,0,0)).name,'front-bay-bulkhead')
        assert.equal(first([-.48,.225,.049],new Vector3(-1,0,0)).name,'navigation-mount-back')
        assert.equal(first([-.625,.225,0],new Vector3(-1,0,0)).name,'navigation-scan-head')
      }else{
        assert.equal(first([-.60,.48,.30],new Vector3(0,-1,0)).parent.name,'chassis')
        assert.equal(first([-.20,.42,.20],new Vector3(1,0,0)).parent.name,'hood')
      }
    }finally{
      const resources=new Set()
      root.traverse(m=>{if(m.isMesh){resources.add(m.geometry);resources.add(m.material)}})
      for(const resource of resources)resource.dispose()
    }
  })
}

test('close zoom respects the body, off-centre targets and the raised console without changing viewing direction',()=>{
  const camera=new PerspectiveCamera(42,1.8,.02,40)
  for(const [family,center,extent] of [
    ['latent',[.001,.237,0],[.685,.222,.36]],
    ['flipping',[-.575,.6045,0],[.725,.4795,.521]],
    ['counterweight',[-.74,1.329,0],[.21,.245,.471]]
  ]){
    const c=new Vector3(...center),target=c.clone().add(new Vector3(.04,-.02,.09))
    for(const dir of directions){
      camera.position.copy(target).addScaledVector(dir,.115)
      keepAgvCameraOutside(camera,target,family)
      assert.ok(camera.position.clone().sub(c).toArray().some((v,i)=>Math.abs(v)>extent[i]+camera.near))
      assert.ok(camera.position.clone().sub(target).normalize().dot(dir)>.999999)
      const before=camera.position.clone()
      keepAgvCameraOutside(camera,target,family)
      assert.ok(camera.position.equals(before),'camera must settle in one frame')
    }
  }
})
