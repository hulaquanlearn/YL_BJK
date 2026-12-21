import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3, Raycaster, Vector3} from 'three'
import {buildVehicleModel} from '../src/utils/agv-model-catalog.mjs'

const bounds=mesh=>new Box3().setFromObject(mesh,true)
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} differs from ${b}`)
function inspect(spec,check){
  const {root}=buildVehicleModel(spec)
  root.updateMatrixWorld(true)
  const all=root.children.flatMap(part=>part.children)
  const named=name=>all.filter(m=>m.name===name)
  const one=name=>{
    const mesh=root.getObjectByName(name)
    assert.ok(mesh,name)
    return mesh
  }
  try{check({one,named,root})}finally{
    const resources=new Set()
    root.traverse(m=>{if(m.isMesh){resources.add(m.geometry);resources.add(m.material)}})
    resources.forEach(r=>r.dispose())
  }
}

test('old cover-off view places the two fuse rows, relays and open card carriers in photo order',()=>inspect({variant:'old'},({one,named})=>{
  const wheel=bounds(one('drive-tyre')),panel=bounds(one('fuse-mounting-panel'))
  assert.ok(panel.min.x>wheel.max.x&&panel.max.z<0)
  assert.ok(panel.getSize(new Vector3()).y>10*panel.getSize(new Vector3()).z)
  assert.ok(bounds(one('fuse-upper-tray')).min.y>bounds(one('fuse-lower-tray')).max.y)
  assert.equal(named('io-pcb').length,2)
  for(const pcb of named('io-pcb'))assert.ok(bounds(pcb).max.x<wheel.min.x&&pcb.position.z<0)
  for(const sign of [-1,1]){
    const relays=named('relay-housing').filter(m=>m.position.z*sign>0)
    assert.ok(relays.length>5&&relays.every(m=>bounds(m).min.y>wheel.max.y))
    assert.ok(relays.some(m=>Math.abs(m.position.x)<.04))
  }
  assert.ok(bounds(one('front-electrical-guard')).min.z>bounds(one('ekk-housing')).max.z)
}))

test('old rear power tray stands over the scanner, with outward fins and a neighbouring socket box',()=>inspect({variant:'old'},({one,named})=>{
  const scan=bounds(one('navigation-scan-head')),tray=bounds(one('tpm-tray')),body=bounds(one('tpm-housing'))
  assert.ok(tray.min.y>scan.max.y&&body.max.x<0&&body.min.z<0&&body.max.z>0)
  near(body.min.y,tray.max.y)
  for(const fin of named('tpm-cooling-fin')){
    near(bounds(fin).max.x,body.min.x)
    assert.ok(bounds(fin).getSize(new Vector3()).y>.06)
  }
  const box=bounds(one('wireless-junction-box')),blue=bounds(one('auxiliary-finned-housing'))
  assert.ok(box.min.z>body.max.z&&blue.max.y<tray.min.y&&blue.min.z>0)
  near(box.min.y,tray.max.y)
  assert.ok(bounds(one('navigation-base')).max.y<scan.min.y)
}))

for(const family of ['counterweight','flipping']){
  test(family+' open rear view groups the pump and tank beside the steering drive, behind the battery',()=>inspect({family},({one})=>{
    const battery=bounds(one('onboard-lithium-battery-case'))
    const pump=bounds(one('lift-pump-motor')),tank=bounds(one('hydraulic-oil-reservoir'))
    assert.ok(pump.max.x<battery.min.x&&tank.max.x<battery.min.x)
    assert.ok(pump.min.z>bounds(one('steering-motor')).max.z)
    near(tank.min.y,bounds(one('rear-pump-tray')).max.y)
    near(tank.max.y,bounds(one('hydraulic-pump-head')).min.y)
    near(pump.min.y,bounds(one('hydraulic-pump-head')).max.y)
  }))
}

for(const variant of ['old','new']){
  test(variant+' lift drive and travel switches are at opposite ends of the scissor linkage',()=>inspect({variant},({one,named})=>{
    const gearbox=bounds(one('lift-gearbox')),motor=bounds(one('lift-servo'))
    assert.ok(gearbox.max.x<0&&motor.max.x<0)
    near(motor.max.x,gearbox.min.x)
    near(gearbox.max.x,bounds(one('lift-screw')).min.x)
    for(const sensor of named('lift-limit-switch'))assert.ok(Math.abs(sensor.position.x-one('lift-slider').position.x)<.08)
  }))
  test(`${variant} latent deck and wheel arch follow the shared assembly and photo`,()=>inspect({variant},({one,named})=>{
    const size=bounds(one('platform-deck')).getSize(new Vector3())
    near(size.x,1.31);near(size.z,.70)
    assert.equal(named('deck-fastener-head').length,13)
    assert.equal(named('deck-corner-fastener').length,4)
    for(const pad of named('deck-rail-pad')){
      near(bounds(pad).min.y,bounds(one('lift-upper-rail')).max.y)
      near(bounds(pad).max.y,bounds(one('deck-frame-tie')).min.y)
    }
    for(const sign of [-1,1]){
      const skin=one(sign>0?'left-cover':'right-cover').getObjectByName('wheel-arch-skin')
      const hits=(x,y)=>new Raycaster(new Vector3(x,y,sign),new Vector3(0,0,-sign)).intersectObject(skin).length
      assert.equal(hits(.01,.135),0)
      assert.ok(hits(.188,.083)>0&&hits(-.176,.083)>0)
    }
    for(const wheel of named('drive-caster'))near(bounds(wheel).min.y,0)
    for(const swivel of named('caster-swivel'))near(bounds(swivel).max.y,bounds(one('floor-end')).min.y)
    assert.ok(bounds(one('drive-wheel-rim')).max.z>bounds(one('drive-wheel-face')).max.z+.009)
  }))
  test(`${variant} lift pins pass through actual bores and the drive clears the storage units`,()=>inspect({variant},({one,named})=>{
    const sleeves=named('scissor-bushing')
    assert.equal(sleeves.length,12)
    for(const arm of [...named('scissor-arm-a'),...named('scissor-arm-b')]){
      const aligned=sleeves.filter(s=>Math.abs(s.position.z-arm.position.z)<1e-6)
      assert.equal(aligned.length,3)
      for(const sleeve of aligned){
        const ray=new Raycaster(sleeve.position.clone().add(new Vector3(0,0,.02)),new Vector3(0,0,-1),0,.04)
        assert.equal(ray.intersectObjects([arm,sleeve]).length,0)
        ray.ray.origin.y+=.012
        assert.ok(ray.intersectObject(sleeve).length>0)
      }
    }
    assert.deepEqual(named('lift-limit-switch').map(s=>s.userData.limit).sort(),['lower','upper'])
    assert.equal(one('load-proximity-body').parent.name,'platform')
    for(const spring of named('drive-spring')){
      for(const end of named('ekk-red-end-cover'))assert.ok(!bounds(spring).intersectsBox(bounds(end)))
    }
  }))
}

for(const family of ['counterweight','flipping']){
  test(`${family} steering assembly has a separate sprung caster and a connected console`,()=>inspect({family},({one,named})=>{
    const spring=bounds(one('caster-damping-spring'))
    assert.ok(spring.min.y>=bounds(one('caster-spring-seat')).max.y-1e-6)
    assert.ok(spring.max.y<=bounds(one('caster-top-plate')).min.y+1e-6)
    const wheel=bounds(one('rear-sprung-caster-tread'))
    for(const fork of named('caster-fork'))assert.ok(!wheel.intersectsBox(bounds(fork)))
    near(bounds(one('steering-encoder')).min.y,bounds(one('steering-encoder-coupling')).max.y)
    near(bounds(one('console-base')).min.y,bounds(one('console-plinth')).max.y)
    for(const key of named('operator-keypad-key'))assert.ok(bounds(key).max.y<bounds(one('operator-lcd')).min.y)
    assert.equal(named('console-light-tail').length,2)
    assert.equal(named('onboard-charge-contact').length,2)
  }))
}

test('flipping attachment has an open loading side and a supported roller on each leg',()=>inspect({family:'flipping'},({one,named})=>{
  const wall=one('side-plates')
  const ray=new Raycaster(new Vector3(1,1,1),new Vector3(0,0,-1))
  const hits=ray.intersectObject(wall,true)
  assert.ok(hits.length&&hits.every(hit=>hit.point.z<-.6))
  for(const side of [-1,1]){
    const fork=bounds(one('tapered-lower-fork-'+side)),clamp=bounds(one('upper-clamping-fork-'+side))
    near(fork.max.x,clamp.max.x);near(fork.min.z,clamp.min.z)
    assert.ok(fork.max.y<clamp.min.y)
    const roller=one('outrigger-load-roller-'+side+'-tread')
    const supports=named('load-roller-clevis').filter(m=>Math.sign(m.position.z)===side)
    assert.equal(supports.length,2)
    for(const support of supports){
      const box=bounds(support)
      assert.ok(!box.intersectsBox(bounds(roller)))
      assert.ok(box.min.y<roller.position.y&&box.max.y>roller.position.y)
    }
  }
}))
