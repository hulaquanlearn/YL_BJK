import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {robotFrames,robotModelUrl} from './abb-robot.mjs'
import {applyRobotJoints,robotCadTransforms,robotReferenceJoints} from './abb-kinematics.mjs'
import mechanism from './abb-kinematics-data.mjs'

const scale=.42,baseY=.247,baseZ=3.16,toolHeight=.095
const flange=robotFrames.find(frame=>frame.id==='flange')
const upright=new T.Quaternion().setFromRotationMatrix(robotCadTransforms(robotReferenceJoints)[6]).invert()
const [,shoulder,arm,forearm]=mechanism.joints.map(row=>row[0])
const length=arm.Length,reach=Math.hypot(forearm.Length,forearm.Offset)
const wristOffset=flange.position[0]-shoulder.Length-forearm.Offset
const bend=Math.atan2(forearm.Length,forearm.Offset)

// Vertical wrist, elbow up. Solve in the radial plane of axis 1, then compensate
// the turn with axis 6 so that both rows of jaws stay parallel to the rack.
export function pressJoints({x,y,z},sign){
 const yaw=Math.atan2(baseZ-z,sign*x)
 const r=Math.hypot(baseZ-z,x)/scale-shoulder.Length
 const h=(y+toolHeight-baseY)/scale+wristOffset-mechanism.base[14]
 const d=Math.hypot(r,h)
 const a=Math.atan2(h,r)+Math.acos(T.MathUtils.clamp((length*length+d*d-reach*reach)/(2*length*d),-1,1))
 const b=Math.atan2(h-length*Math.sin(a),r-length*Math.cos(a))
 const q2=Math.PI/2-a,q3=bend-b-q2
 return [yaw,q2,q3,0,Math.PI/2-q2-q3,yaw].map(T.MathUtils.radToDeg)
}

// The receiving station uses its own tooling. Dimensions are estimated from
// the side and front photos, in the same station units as the belt pairs.
function receivingTool(socket,part,gripSpan){
 const stainless=0xb9c5cf,edge=0xe9edf1,plate=0x303842,blue=0x087cc9
 const round=new T.CylinderGeometry(.5,.5,1,24)
 const hand=part(socket,add=>{
  add(0,.08,0,.116,.03,.116,stainless,round)
  add(0,.054,0,.134,.022,.134,plate,round)
  add(0,.034,0,.159,.018,.159,stainless,round)
  add(0,.008,0,.387,.034,.155,edge)
  for(const s of [-1,1]){
   add(0,0,s*.109,.453,.032,.031,stainless)
   add(0,.02,s*.109,.424,.009,.018,edge)
   add(s*.141,.01,0,.038,.026,.286,stainless)
   add(s*.137,.038,0,.078,.036,.063,plate)
   for(const t of [-1,1]){
    add(s*.158,.055,t*.021,.016,.024,.016,blue,round)
    add(s*.19,.022,t*.11,.012,.015,.012,plate,round)
   }
  }
 })
 hand.name='接曲夹具'
 hand.position.y=-toolHeight
 for(const s of [-1,1]){
  for(const t of [-1,1]){
   const path=new T.CatmullRomCurve3([
    new T.Vector3(s*.158,.064,t*.021),new T.Vector3(s*.138,.089,t*.06),
    new T.Vector3(s*.096,.069,t*.091),new T.Vector3(s*.081,.022,t*.108)
   ])
   hand.add(new T.Mesh(new T.TubeGeometry(path,14,.004,6,false),new T.MeshPhongMaterial({color:t===1?blue:plate})))
  }
 }
 const jaws=[-1,1].map(s=>part(hand,add=>{
  add(0,-.019,0,.027,.022,.303,stainless)
  for(const t of [-1,1]){
   add(0,-.04,t*.079,.019,.036,.14,edge)
   add(0,-.071,t*.079,.022,.058,.141,plate)
   for(let j=-1;j<=1;j++){
    const z=t*.079+j*.045
    add(-s*.005,-.108,z,.012,.058,.033,plate)
    add(s*.012,-.071,z,.005,.009,.009,stainless)
   }
  }
 }))
 return grip=>jaws.forEach((jaw,i)=>jaw.position.x=(i?1:-1)*(gripSpan/2+.011+.022*(1-grip)))
}

export function mountPressRobot(model,cad,part,sign,gripSpan){
 // Cancel the station reflection. Both robots have the original handedness.
 cad.scale.set(sign*scale,scale,scale)
 cad.position.set(0,baseY,baseZ)
 model.add(cad)
 const socket=new T.Group()
 socket.position.fromArray(flange.position)
 socket.quaternion.copy(upright)
 socket.scale.setScalar(1/scale)
 cad.getObjectByName(flange.parent).add(socket)
 const close=receivingTool(socket,part,gripSpan)
 const last=new T.Vector3(Infinity,0,0)
 return ({arm,grip})=>{
  close(grip)
  if(last.equals(arm))return
  last.copy(arm)
  applyRobotJoints(cad,pressJoints(arm,sign))
 }
}

export async function loadPressRobot(signal){
 // The original self-contained GLB is present in both dev and production.
 const res=await fetch(robotModelUrl,{credentials:'same-origin',signal})
 if(!res.ok)throw Error('ABB 模型加载失败（'+res.status+'）')
 const {scene}=await new GLTFLoader().parseAsync(await res.arrayBuffer(),'')
 if(!scene.getObjectByName(flange.parent))throw Error('缺少第六轴')
 // Compensate for the park's warm sunlight on the white enamel only.
 scene.traverse(mesh=>{
  const mat=mesh.material
  if(mat?.color?.r>.6&&mat.color.g>.6&&mat.color.b>.6){
   mat.color.set(0xf5f8fb)
   mat.emissive.set(0x3f4752)
  }
 })
 return scene
}
