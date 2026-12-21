import * as T from 'three'

// Static layers from the local MES. The pair order in the park follows the
// AGV plan. S05 and S06 use the same handedness in the second warehouse.
const art={
 S01:'press01-a3db8cc1',S02:'press02-5c4813ee',
 S03:'stack-e6a15cbf',S04:'stack-mirror-434d9878',
 S05:'stack-e6a15cbf',S06:'stack-e6a15cbf',
 arm:'press-arm-51d8b3d6',stackArm:'stack-arm-d2d92cdd',
 transfer1:'transfer01-199cf37c',transfer2:'transfer02-efa97ca1',lift:'lift-456b66b1'
}
export const stationArt=Object.fromEntries(Object.entries(art).map(([key,file])=>
 [key,'/assets/qu-mes-'+file+'.png']))

export const stationPlans={
 S02:[20.4,2.466,2.058,1.76], S01:[22.5,2.466,2.058,1.76],
 S03:[16,18.7,5.1,2.58], S04:[22,18.7,5.1,2.58],
 S05:[9.3,11.55,2.58,1.3], S06:[9.3,14.4,2.58,1.3]
}

// Keep the 3D equipment until every layer is ready. No access to MES
// controls, device status or network services is required to view a station.
export function stationDrawings(root,equipment,redraw){
 const drawings=new T.Group(),loader=new T.TextureLoader(),cache=new Map()
 let top=false,ready=false,disposed=false
 drawings.visible=false
 root.add(drawings)
 function show(){
  drawings.visible=top&&ready
  equipment.visible=!drawings.visible
 }
 function load(){
  function image(key){
   const url=stationArt[key]
   if(!cache.has(url))cache.set(url,loader.loadAsync(url).then(map=>{
    map.colorSpace=T.SRGBColorSpace
    if(disposed)map.dispose()
    return map
   }))
   return cache.get(url)
  }
  const jobs=[]
  for(const [id,[x,z,w,d]] of Object.entries(stationPlans)){
   function layer(key,u,v,a,b,index){
    jobs.push((key?image(key):Promise.resolve(null)).then(map=>{
     if(disposed)return
     const material=new T.MeshBasicMaterial({map,color:map?0xffffff:0x183641,transparent:!!map,depthWrite:!map})
     const mesh=new T.Mesh(new T.PlaneGeometry(w*a,d*b),material)
     mesh.position.set(x+w*(u-.5),.25+.004*index,z+d*(v-.5))
     mesh.rotation.x=-Math.PI/2
     mesh.renderOrder=index
     drawings.add(mesh)
    }))
   }
   layer(null,.5,.5,1.01,1.01,0)
   layer(id,.5,.5,1,1,1)
   if(id==='S01'||id==='S02'){
    const right=id==='S01'
    for(const u of right?[.29,.89]:[.11,.71]){
     layer('lift',u,.26,.054,.106,2)
     layer(right?'transfer1':'transfer2',u,.19,.19,.125,3)
    }
    layer('arm',right?.52:.48,.54,.18,.28,3)
   }else{
    const mirrored=id==='S04'
    layer('stackArm',mirrored?.45:.55,.48,.24,.41,2)
    layer('transfer1',mirrored?.26:.74,.22,.18,.18,2)
    layer('transfer1',mirrored?.26:.74,.76,.18,.18,2)
   }
  }
  Promise.all(jobs).then(()=>{
   if(disposed)return
   ready=true
   show()
   redraw()
  }).catch(()=>{ready=false;show()})
 }
 return {
  setTop(value){top=value;if(top&&!cache.size)load();show()},
  dispose(){disposed=true}
 }
}

// Match the stacker's transverse and longitudinal conveyors in the MES plan.
export function drawStacker(add,id){
 const [x,z,w,d]=stationPlans[id],sign=id==='S04'?-1:1
 const piece=(u,v,y,a,b,h,color)=>add(x+sign*(u-.5)*w,y,z+(v-.5)*d,a*w,h,b*d,color)
 const belt=(u,v,a,b)=>{
  const long=a>b
  piece(u,v,.42,a,b,.26,0x485867)
  for(let i=0;i<12;i++){
   const p=(i-5.5)/12
   piece(u+(long?a*p:0),v+(long?0:b*p),.58,long?a/16:a,long?b:b/16,.065,0xc3cacc)
  }
 }
 belt(.73,.46,.08,.86)
 belt(.39,.19,.59,.13)
 belt(.35,.58,.075,.55)
 belt(.23,.72,.075,.29)
 for(const v of [.16,.74]){
  for(const dir of [-1,1])piece(.73+dir*.066,v,.81,.014,.13,1.27,0x9caaaf)
  piece(.73,v,1.46,.158,.14,.1,0xd1d8d7)
  piece(.73,v,1.2,.076,.1,.43,0x819199)
 }
 piece(.55,.65,.57,.115,.22,.74,0x52636b)
 piece(.55,.59,1.1,.088,.2,.56,0xc7d1d1)
 piece(.55,.45,1.37,.067,.39,.15,0xe1e1db)
 piece(.55,.29,1.13,.15,.095,.4,0x667985)
}
