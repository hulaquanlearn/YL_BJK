import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { robotPlantEquipment, stainlessEquipment } from '../../../spare-parts-web-release/src/utils/abb-robot.mjs'
import { brewingWorkcell as cell, placeBrewingPot } from '../../../spare-parts-web-release/src/utils/abb-workcell-layout.mjs'
import { applyRobotJoints } from '../../../spare-parts-web-release/src/utils/abb-kinematics.mjs'

export function feedStation(){
  const feeder=robotPlantEquipment[0],station=feeder.create()
  station.position.fromArray(feeder.position)
  station.rotation.y=feeder.rotationY
  station.name='Feeder'
  // Direct the chain tail towards the overhead intake, keeping the calibrated ABB outlet.
  station.userData.parts.chainDeck.rotation.y=Math.PI
  return station
}

export async function workcell(read){
  const loader=new GLTFLoader()
  const [robot,head,pot]=await Promise.all(['irb6700-150-320','tool-640','gujing-pot'].map(async name=>(await loader.parseAsync(read(name),'')).scene))
  const root=new T.Group()
  root.name='RobotCell'
  root.position.set(0,3.9,-5)
  root.rotation.y=Math.PI/2
  const mount=new T.Group()
  mount.add(stainlessEquipment(head))
  mount.position.set(2.1125,2.26,0)
  mount.rotation.z=-Math.PI/2
  robot.getObjectByName('axis6').add(mount)
  robot.name='IRB6700'
  const station=feedStation()
  const pots=cell.pots.map(p=>stainlessEquipment(placeBrewingPot(pot,p)))
  root.add(robot,station,...pots)
  const move=(i,t,state,second)=>{
    const q=Math.sin(Math.PI*t)**2
    const joints=cell.homeJoints.map((v,j)=>T.MathUtils.lerp(v,cell.receivingJoints[j],state?.ready??0))
    if(i===9)joints[0]+=q*69
    applyRobotJoints(robot,joints)
    if(second)applyRobotJoints(second.getObjectByName('IRB6700'),joints)
    for(const unit of [station,second?.getObjectByName('Feeder')]){
      if(!unit)continue
      unit.userData.setGate(state?.gate??0)
      unit.userData.setChainPhase(state?.chain??0)
    }
    pots[0].userData.lid.set(i===10?1-Math.min(1,t*3):i===11?Math.min(1,t*3):1)
    pots[1].userData.lid.set(1)
  }
  move(0,0)
  return {root,move}
}
