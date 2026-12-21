import * as T from 'three'
import {parkRiverPoints,parkBuildings,parkCorridors} from './brewing-park-layout.mjs'
import {mainRoad, nearRoad, roads, roadsideLamps, fiveYard, insideFiveYard} from './park-roads.mjs'
export function terrain(day){
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=3072
 const c=canvas.getContext('2d')
 c.scale(8,8);c.translate(136,95)
 let rippleSeed=7
 const ripple=()=> (rippleSeed=rippleSeed*16807%2147483647)/2147483647
 let seed=18
 const rand=()=> (seed=seed*16807%2147483647)/2147483647
 const line=(pts,w,color,dash=[])=>{
  c.lineWidth=w;c.strokeStyle=color;c.setLineDash(dash);c.beginPath()
  pts.forEach(([x,z])=>c.lineTo(x,z));c.stroke()
 }
 const glow=(x,z,r,col)=>{
  const g=c.createRadialGradient(x,z,0,x,z,r)
  g.addColorStop(0,col);g.addColorStop(1,'transparent')
  c.fillStyle=g;c.fillRect(x-r,z-r,2*r,2*r)
 }
 c.fillStyle=day?'#91ac9a':'#0f2830';c.fillRect(-140,-100,400,400)
 for(let i=-130;i<285;i+=5){
  line([[i,-100],[i,300]],.1,'#b4ecff26');line([[-140,i],[250,i]],.1,'#b4ecff26')
 }
 const trees=[],lamps=roadsideLamps()
 const bridges=parkCorridors.filter(({from,to})=>from[1]<mainRoad.z&&to[1]>mainRoad.z)
 for(const side of [-1,1]){
  const z=mainRoad.z+side*7.5
  line([[-23,z],[121,z]],5,day?'#78a580':'#103935')
  for(let x=-12;x<118;x+=5){
   if(bridges.some(({from})=>Math.abs(x-from[0])<4))continue
   if(!nearRoad(x,z,3))trees.push([x,z])
  }
 }
 const {left,right,top,bottom}=fiveYard
 c.fillStyle=day?'#c6c9bf':'#31434a'
 c.fillRect(left,top,right-left,bottom-top)
 // Paint kerbs first so intersecting carriageways share an open junction.
 for(const {points,width} of roads)line(points,width+1.4,day?'#c3ccbe':'#2a4551')
 for(const {points,width} of roads){
  line(points,width,day?'#737e83':'#192735')
  line(points,width===mainRoad.width ? .22 : .12,'#f7d98ebf',[1.4,1.6])
 }
 for(const b of parkBuildings)for(const [x,z,w,h] of b.boxes){
  c.shadowBlur=45;c.shadowColor='#000c';c.shadowOffsetX=0;c.shadowOffsetY=0
  c.fillStyle=day?'#d4d6cf':'#344655';c.fillRect(x-.8,z-.8,w+1.6,h+1.6)
  c.shadowBlur=c.shadowOffsetX=c.shadowOffsetY=0
  if(!day)for(let i=2;i<w;i+=4){glow(x+i,z+h,5,'#ffbf6d85');glow(x+i,z,5,'#ffbf6d85')}
 }
 const river=[[-144,106],[-75,111],...parkRiverPoints,[203,174]]
 line(river,19,day?'#5e9065':'#0a1e20')
 line(river,13,day?'#d6d5b3':'#947857')
 line(river,12.5,day?'#498d9e':'#0b4360')
 line(river,11.5,day?'#428da7':'#092a46')
 for(let k=1;k<river.length;k++){
  const [a,b]=river[k-1],[x,z]=river[k]
  for(let j=a;j<x;j+=.025){
   let v=b+(z-b)*(j-a)/(x-a),t=v+rand()*11-5.5
   line([[j,t],[j+rand()*.6,t-.23]],.12,rand()>.88?'#81dfff6d':'#6fb5ff33')
   for(let side of [-1,1])if(rand()<.012 && Math.abs(j-102.5)>2) trees.push([j,v+side*(7.7+rand()*2.3)])
   if(rand()<.003) {
    glow(j,v-5,4,day?'#a7eef280':'#ffd794b0')
    if(!day)for(let a=0;a<46;a++){let p=j+ripple()*2.5-1,q=v-ripple()*5;line([[p,q],[p+.45,q-.15]],.1,'#ffcc8080')}
   }
  }
 }
 for(const [x,z] of lamps)if(!day)glow(x,z,5,'#ffa455ba')
 for(let i=0;i<1300;i++){
  const x=rand()*253-109,z=rand()*302-77
  const outside=z < -64||x < -100||z < -26&&x > -31||z < -3&&x > 28||
   z>54&&x < -27||x>125||z>167&&(x<58||x>95)
  if(outside&&!nearRoad(x,z,2))trees.push([x,z])
 }
 const plantings=trees.filter(([x,z])=>!nearRoad(x,z,1.4)&&!insideFiveYard(x,z))
 plantings.forEach(([x,z])=>{if(Math.hypot(x-14,z-64)<180)glow(x+.5,z+.5,2.8,'#02081099')})
 c.globalCompositeOperation='destination-in'
 const fade=c.createRadialGradient(14,64,155,14,64,207)
 fade.addColorStop(0,'#000');fade.addColorStop(.6,'#000');fade.addColorStop(1,'transparent')
 c.fillStyle=fade;c.fillRect(-140,-100,400,400)
 // Fade out the two nearby texture edges as well as the distant corners.
 for(const [x,z,dx,dz] of [[-136,-95,35,0],[-136,-95,0,25]]){
  const edge=c.createLinearGradient(x,z,x+dx,z+dz)
  edge.addColorStop(0,'transparent');edge.addColorStop(1,'#000')
  c.fillStyle=edge;c.fillRect(-136,-95,384,384)
 }
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 const plane=new T.Mesh(new T.PlaneGeometry(384,384),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}))
 plane.rotation.x=-Math.PI/2;plane.position.set(56,-.05,97);plane.renderOrder=-2
 return {plane,trees:plantings.filter(([x,z])=>Math.hypot(x-14,z-64)<180),lamps,rand}
}
