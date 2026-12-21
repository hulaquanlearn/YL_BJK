import * as T from 'three'
// Lightweight workshop view: same bay centres, pitch and hand-off face as the detailed line.
export function workshop(){
 const root=new T.Group(),cube=new T.BoxGeometry(),round=new T.CylinderGeometry(.5,.5,1,16)
 const buckets=[[],[]]
 const box=(x,z,y,w,d,h,c,shape=0)=>buckets[shape].push({x,z,y,w,d,h,c})
 const steel=0x879eaa,red=0xcb372a,ink=0x405664,teal=0x008777,silver=0xc9d4dc
 box(0,5.9,-.47,48,62.2,1,steel)

 box(0,-.5,.04,47.95,31,.13,0xd8e3e6)
 for(const x of [-16,0,16]){
  box(x,26,.03,15.35,21.5,.1,0xdfebee)
  for(let j=0;j<4;j++)for(let k=0;k<3;k++){
   const a=x+(j-1.5)*2.88,b=26+(k-1)*5.76
   box(a,b,.23,2.51,2.51,.32,steel)
   box(a,b,.45,2.23,2.23,.18,j===1&&k===2?0x8b4927:silver)
  }
  for(const s of [-1,1]){
   box(x+s*7.17,26,2.43,.34,21.6,.32,ink)
   for(const z of [16,26,36])box(x+s*7.17,z,1.21,.35,.35,2.42,steel)
   box(x,31.76+s*.63,3.44,14.85,.6,1.48,red)
   box(x,31.76+s*1.13,2.71,14.85,.52,.21,steel)
  }
  box(x-1.44,31.76,4.62,1.88,2.4,1.09,0xeb5028)
  box(x-1.44,31.76,2,.9,.9,3,red)
  box(x+6.12,31.76,3.54,1.77,1.88,2.19,red)
  box(x,6.08,1.35,3.3,2.4,2.7,ink)
  box(x,6.08,2.71,3.1,2.2,.22,0xb57d48)
 }
 for(const z of [11.65,9.04]){
  for(const k of [-.68,.68])box(0,z+k,.2,45.5,.16,.26,ink)
  const double=z===9.04
  box(double?10:-11.185,z,.66,double?4.96:2.6,2.03,.66,double?teal:0x31659b)
  for(const x of double?[8.815,11.185]:[-11.185])box(x,z,1.49,1.9,1.8,1.1,silver)
 }
 for(const x of [-17,-6,-13.6,-9.6])box(x,-10,1.75,3,3,3.5,steel)
 for(const [x,z] of [[-17,-10],[-6,-5.95],[-6,-1.45]]){
  const h=x===-17?5.6:10.1
  for(const s of [-1,1])box(x+s*1.04,z,h/2,.3,2.4,h,teal)
  box(x,z,h+.05,2.44,2.44,.38,silver)
 }
 box(-21.55,0,.7,1.85,20,1.2,steel)
 box(-8.65,-11.295,8.54,1.6,19.95,.64,0xde8125)
 box(0,-21.25,3.22,49,6.7,.22,steel)
 box(0,-21.25,4.5,49,1.8,.4,ink)
 for(const x of [-23,-16,-6,4,14,23])box(x,-18.35,4,.26,.28,8,steel)
 box(-8.65,-21.25,6.6,1.42,1.36,3.45,steel)
 box(0,-23.3,7.61,49,2.57,.3,ink)
 box(10,-23.3,8.42,4,1.84,.94,0x356483)
 for(const x of [-19,-6,6,19])box(x,-23.3,3.77,.24,.24,7.54,steel)
 for(const x of [-19.34,-11.185,-8.815,8.815,11.185,19.34]){
  box(x,5.79,.68,1.97,3.94,.42,steel)
  box(x,6.78,1.45,1.85,1.71,.98,silver)
 }
 box(8.55,-5,3.13,26,6,.4,ink)
 for(const z of [-7.26,-4.64]){
  box(8.55,z,8.4,26,.29,.35,steel)
  for(const x of [-4.35,4.27,12.82,21.4])box(x,z,3.7,.32,.32,7.4,ink)
 }
 for(const [x,z] of [[-3.4,-5.95],[15,-5.95]])box(x,z,9.79,1.85,1.6,1.44,teal)
 for(const x of [0,8.55,17.1]){
  for(const j of [-2.1,2.1]){
   box(x+j,-5.78,4.13,2.48,2.48,1.5,silver,1)
   box(x+j,-5.78,4.91,2.1,2.1,.08,ink,1)
  }
  box(x,-5,4.93,1.1,1.1,2.8,0xffffff)
  box(x,-5.95,7.21,1.65,1.8,2.74,steel)
 }
 for(const x of [-4.2,4.2]){
  box(x,4.91,1.01,3.1,5.4,2.02,steel)
  box(x,4.91,2.03,2.85,5.1,.14,0xb57d48)
  box(x,1.5,1.4,2,1.6,2.8,silver)
 }
 for(const [i,items] of buckets.entries()){
  const mesh=new T.InstancedMesh(i?round:cube,new T.MeshStandardMaterial({roughness:.64}),items.length*5)
  for(let l=0;l<5;l++)for(const [j,p] of items.entries()){
   const n=l*items.length+j
   mesh.setMatrixAt(n,new T.Matrix4().makeScale(p.w,p.h,p.d).setPosition(p.x+(l-2)*49,p.y,p.z))
   mesh.setColorAt(n,new T.Color(p.c))
  }
  root.add(mesh)
 }
 return root
}
