import * as T from 'three'
import {buildCraneModel,applyCranePose} from '../../../spare-parts-web-release/src/utils/crane-model.mjs'
import {createWorkshopState} from '../../../spare-parts-web-release/src/utils/crane-workshop.mjs'
import {buildWorkshopModel,applyWorkshopVisual} from '../../../spare-parts-web-release/src/utils/crane-workshop-model.mjs'

export function bridge(){
 const root=new T.Group(),crane=buildCraneModel(),state=createWorkshopState()
 root.name='BridgeCell'
 root.scale.setScalar(.72)
 root.rotation.y=Math.PI/2
 root.position.set(0,.12,26)
 const cell=buildWorkshopModel(Object.values(state.pools),state.config)
 root.add(cell.root,crane.root)
 state.pools['c1-r1'].coverOpen=false
 state.pools['c2-r3'].coverOpen=true
 state.pools['c2-r1'].coverOpen=true
 crane.rig.grab.add(cell.grabGrain)
 crane.rig.hopper.add(cell.hopperGrain)
 function move(i,t){
   const exiting=i===0, entering=i===17
   const s=entering?1-t:exiting?t:0
   const a=T.MathUtils.smoothstep(s,.5,.82)
   const down=Math.sin(Math.PI*Math.min(1,s/.48))**2
   const trolley=.5+(-2+10.5*a)/17
   const unload=T.MathUtils.smoothstep(s,.84,.98)
   const travel=.1+.9*T.MathUtils.smoothstep(s,.6,.99)
   const pose={travel,trolley,transfer:1,hoist:.64*down,
    transferHoist:1,grip:Math.sin(Math.PI*Math.min(1,s/.37))**2+unload}
   applyCranePose(crane,pose,{workshop:true})
   state.grab.load=s>.33?1:0
   applyWorkshopVisual(cell,state,{pose,unloadProgress:unload})
 }
 move(0,0)
 return {root,move}
}
