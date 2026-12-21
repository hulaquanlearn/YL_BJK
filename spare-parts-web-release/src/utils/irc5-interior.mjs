// ABB 3HAC047136-001, figs xx1300000679, 0680, 0808, 0809, 0813.
// Front is +Z. Coordinates in mm are illustrative, not fabrication dimensions.
import * as T from 'three'
export const cabinetParts=[
 ['A41','主驱动单元','下层中央 · 大型机器人驱动总成，功率接口分布在上下两侧。'],
 ['G1','电源模块','左侧下层 · DSQC 661，提供 24 V 系统电源。'],
 ['G2','电源分配板','左侧中层 · DSQC 662，位于系统电源上方。'],
 ['G3','备份电容','主计算机安装板背面 · DSQC 655。选中时暂时隐藏前方计算机和安装板。'],
 ['A31','主计算机','上层安装板 · 运行 RobotWare，左侧为通信接口区。'],
 ['A42','轴计算机板','右侧壁下部 · 处理运动指令，连接驱动系统。'],
 ['A43','接触器板','左侧壁下部 · DSQC 611，位于接触器组下方。'],
 ['E3','冷却风扇','上部风道 · 风扇支架按培训照片示意，具体规格待现场核对。'],
 ['A21','安全面板','右侧壁上部 · DSQC 643，连接操作面板和安全回路。']
]
// Project cached world-space anchors into two rails, keeping neighbouring buttons apart.
export function cabinetLabels(anchors,camera,width,height,selectedId){
 const compact=width<620,margin=8
 const points=[]
 for(const {part,center} of anchors){
  if(selectedId && selectedId!==part[0])continue
  const p=center.clone().project(camera)
  if(Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))>1)continue
  points.push({part,x:(1+p.x)*width/2,y:(1-p.y)*height/2})
 }
 const middle=Math.ceil(points.length/2)
 points.sort((a,b)=>a.x-b.x)
 const labels=[]
 for(const [right,items] of [[false,points.slice(0,middle)],[true,points.slice(middle)]]){
  if(!items.length)continue
  items.sort((a,b)=>a.y-b.y)
  const w=compact?44:146,h=Math.min(compact?27:32,(height-2*margin)/items.length-4)
  const left=right?width-margin-w:margin
  let next=margin
  for(const [i,point] of items.entries()){
   const limit=height-margin-h-(items.length-i-1)*(h+4)
   const top=Math.min(limit,Math.max(next,point.y-h/2))
   const [id,name]=point.part
   const title=id+' '+name+(id==='G3'?'（背面）':'')
   labels.push({...point,id,title,text:compact?id:title,left,top,w,h,endX:right?left:left+w,endY:top+h/2})
   next=top+h+4
  }
 }
 return labels
}
export function createCabinetInterior(){
 const root=new T.Group(),cube=new T.BoxGeometry(),cylinder=new T.CylinderGeometry(1,1,1,24)
 const black=0x192027,graphite=0x394551,metal=0xb5bdc2,edge=0x77848d,white=0xe6e6df,green=0x258354,amber=0xf0b92c,red=0xcf3023,blue=0x2872a3
 const batches=new Map(),transform=new T.Object3D()
 function mount(id,x,y,z,angle=0){
  const group=new T.Group()
  group.name=id;group.position.set(x,y,z);group.rotation.y=angle;root.add(group)
  batches.set(group,new Map())
  return group
 }
 // Batch identical hardware per assembly. Selection and isolation retain the parent ID.
 function shape(p,g,c,x,y,z,w,h,d,rx=0,rz=0){
  const key=g.id+':'+c,batch=batches.get(p)
  if(!batch.has(key))batch.set(key,{g,c,matrices:[]})
  transform.position.set(x,y,z);transform.scale.set(w,h,d)
  transform.rotation.set(rx,0,rz);transform.updateMatrix()
  batch.get(key).matrices.push(transform.matrix.clone())
 }
 const box=(p,...args)=>shape(p,cube,...args)
 const disk=(p,c,x,y,z,r,d)=>shape(p,cylinder,c,x,y,z,r,d,r,Math.PI/2)
 function holes(p,x,y,z,n,m,step=7,r=2){
  for(let i=0;i<n;i++)for(let j=0;j<m;j++)disk(p,black,x+i*step+(j%2)*step*.25,y+j*step,z,r,.65)
 }
 function screw(p,x,y,z){
  disk(p,edge,x,y,z,3.3,2);disk(p,white,x,y,z+1.3,2.4,1)
  box(p,black,x,y,z+2,3,.7,.5,0,.65)
 }
 function casework(p,w,h,d,c=metal){
  box(p,edge,0,0,-d/2-2,w-2,h-2,d)
  box(p,c,0,0,-2,w,h,4)
  for(const s of [-1,1]){
   box(p,metal,s*(w/2-2),0,-d/2,3,h,d)
   for(const t of [-1,1])screw(p,s*(w/2-7),t*(h/2-7),1)
  }
 }
 function terminal(p,x,y,z,n,c=green,step=7){
  box(p,black,x,y,z+3,n*step+4,16,6)
  for(let i=0;i<n;i++){
   const a=x+(i-(n-1)/2)*step
   box(p,c,a,y,z+9,step-.35,13,9)
   disk(p,black,a,y+2,z+14,1.9,1.2)
   box(p,metal,a,y-3,z+14,3,1.5,1)
  }
 }
 function label(p,x,y,z,w=40){
  box(p,white,x,y,z+.6,w,15,1)
  for(let i=0;i<15;i++)box(p,graphite,x-w*.38+i*w*.05,y+2,z+1.3,i%3?.7:1.4,6,.4)
  box(p,edge,x-2,y-4,z+1.3,w*.65,1,.4)
 }
 function port(p,x,y,z){
  box(p,metal,x,y,z+6,17,16,12)
  box(p,black,x,y,z+12,14,12,2)
  for(let i=0;i<6;i++)box(p,amber,x-5+2*i,y-4,z+13.5,.8,3,1)
  box(p,0x8ec65e,x+6,y+6,z+13,2.5,1.8,1)
 }
 function wire(p,c,pts,r=3){
  const path=new T.CatmullRomCurve3(pts.map(a=>new T.Vector3(...a)))
  shape(p,new T.TubeGeometry(path,24,r,7,false),c,0,0,0,1,1,1)
 }
 const frame=mount('frame',0,0,0)
 box(frame,edge,0,0,-338,692,888,18)
 box(frame,0x919da5,40,20,-196,570,756,16)
 for(const s of [-1,1]){
  box(frame,white,342*s,0,0,16,882,682)
  box(frame,white,0,433*s,0,700,18,688)
  box(frame,graphite,270*s,-457,0,58,32,570)
  box(frame,graphite,0,451,276*s,630,17,27)
  box(frame,metal,0,424*s,325,672,13,25)
 }
 box(frame,white,0,-379,328,696,105,23)
 box(frame,black,0,-323,337,677,5,6)
 box(frame,metal,30,125,-9,475,11,370)
 for(const x of [-213,319]){
  box(frame,edge,x,49,19,14,747,557)
  box(frame,metal,x,43,303,19,751,15)
  for(let i=0;i<39;i++)box(frame,graphite,x,-308+i*18,311,7,9,2)
 }
 for(const y of [-287,106,397])box(frame,edge,44,y,-153,552,18,56)
 const consolePanel=mount('operator',-280,44,337)
 casework(consolePanel,115,743,91,graphite)
 box(consolePanel,black,0,304,5,92,84,9)
 disk(consolePanel,edge,0,304,14,32,14)
 box(consolePanel,red,0,304,26,64,17,17,0,.18)
 disk(consolePanel,amber,0,190,7,42,13);disk(consolePanel,red,0,190,26,25,31);disk(consolePanel,red,0,190,45,33,17)
 for(const [y,c] of [[115,white],[48,black]]){
  disk(consolePanel,metal,0,y,6,23,11);disk(consolePanel,c,0,y,16,17,13)
 }
 box(consolePanel,metal,0,48,25,7,31,9,0,.4)
 for(const x of [-27,27])for(const y of [-65,-136]){
  disk(consolePanel,metal,x,y,8,18,15);disk(consolePanel,black,x,y,17,14,8)
  holes(consolePanel,x-6,y-5,22,3,3,5,1.3)
 }
 disk(consolePanel,black,0,-222,7,33,10)
 for(let i=-3;i<=3;i++)box(consolePanel,edge,0,-222+i*7,13,49,2,2)
 box(consolePanel,black,0,-305,7,66,63,12);box(consolePanel,metal,0,-305,20,39,48,17)
 // Main computer on a removable carrier. The energy bank sits behind it.
 const plate=mount('carrier',45,263,-31)
 box(plate,metal,0,0,0,328,240,8)
 for(const s of [-1,1])box(plate,edge,0,s*92,15,298,12,24)
 for(const s of [-1,1])box(plate,edge,s*157,0,-70,12,236,144)
 const bank=mount('G3',48,254,-100)
 casework(bank,232,109,75,black);label(bank,47,22,1,66)
 for(const x of [-82,-53])disk(bank,x===-82?red:graphite,x,-24,6,10,12)
 const pc=mount('A31',45,264,99)
 casework(pc,310,210,124)
 box(pc,metal,49,0,7,204,190,14)
 for(const x of [-42,113])holes(pc,x,-83,14.4,5,24,7,2.35)
 for(const y of [-82,62])holes(pc,-6,y,14.4,16,4,7,2.35)
 for(const y of [24,-17]){
  box(pc,graphite,12,y,19,34,23,10)
  box(pc,metal,12,y,25,26,13,4);holes(pc,4,y-2,27.5,5,2,4,1)
 }
 label(pc,71,23,15,48);box(pc,amber,69,-24,15,22,19,2)
 for(let j=0;j<7;j++)port(pc,-92,73-j*24,1)
 terminal(pc,-127,67,1,4)
 for(let j=0;j<5;j++)disk(pc,j%2?green:amber,-126,29-j*9,2,2.6,3)
 // Folded upper duct and side mounting rails carry the fan and boards.
 box(frame,metal,259,407,25,116,5,218)
 box(frame,edge,259,365,33,106,85,6)
 box(frame,metal,259,306,81,101,4,98)
 for(const z of [138,258]){
  box(frame,metal,311,217,z,19,218,18)
  box(frame,metal,310,-112,z,22,288,18)
 }
 for(const y of [-206,-50,81])box(frame,edge,-145,y,-159,133,12,56)
 const fan=mount('E3',259,361,126)
 casework(fan,93,102,85);disk(fan,black,0,0,3,39,5)
 for(let j=0;j<7;j++){
  const a=j*Math.PI*2/7
  box(fan,graphite,22*Math.cos(a),22*Math.sin(a),7,29,11,3,0,a+.39)
 }
 disk(fan,edge,0,0,9,11,5)
 for(let j=-4;j<=4;j++)for(const s of [0,1])box(fan,metal,s?j*8:0,s?0:j*8,13,s?1.6:77,s?77:1.6,2)
 const drive=mount('A41',93,-87,71)
 casework(drive,355,343,270)
 box(drive,metal,0,-1,41,340,217,82)
 box(drive,0xcad0d1,0,-1,84,327,211,5)
 for(const s of [-1,1]){
  holes(drive,-156,s*92-5,87,44,3,7,1.8)
  holes(drive,-161,136*s-14,1,44,2,7,1.9)
  for(const x of [-119,-38,43,124]){
   terminal(drive,x,144*s,2,7)
   screw(drive,x,73*s,87)
  }
  for(const x of [-104,0,104]){
   box(drive,graphite,x,-177,-52,90,15,112)
   box(drive,metal,x,-202,-54,97,34,109)
   holes(drive,x-35,-207,1,11,2,7,1.8)
  }
 }
 label(drive,-89,1,87,66)
 box(drive,amber,110,11,88,22,20,2)
 box(drive,black,110,13,90,3,9,1);disk(drive,black,110,6,90,1.5,1)
 const supply=mount('G1',-150,-135,52)
 casework(supply,111,239,235)
 holes(supply,-43,-104,1,4,30,7,1.95);holes(supply,24,-104,1,4,30,7,1.95)
 label(supply,0,51,1,33);terminal(supply,0,-70,1,4)
 const split=mount('G2',-150,59,66)
 casework(split,120,102,225)
 box(split,graphite,0,4,6,108,77,12)
 for(const y of [-14,14])terminal(split,0,y,13,12)
 const relay=mount('A43',-161,-235,211,Math.PI/2)
 casework(relay,131,80,41)
 terminal(relay,-32,12,0,5)
 for(const y of [-12,8])box(relay,0xbb4c22,4,y,8,23,15,16)
 port(relay,42,8,2);terminal(relay,40,-22,0,4,black)
 const contactors=mount('contactors',-141,-130,212,Math.PI/2)
 for(let i=-1;i<=1;i++){
  const x=i*46
  box(contactors,white,x,0,-34,44,102,68)
  box(contactors,graphite,x,0,7,40,54,16)
  box(contactors,black,x,0,17,22,22,6)
  for(const y of [-40,40])terminal(contactors,x,y,1,3,edge,10)
 }
 const safety=mount('A21',283,216,203,-Math.PI/2)
 casework(safety,210,183,34)
 for(const x of [-66,8,61])terminal(safety,x,55,0,6)
 for(const y of [-6,-31])box(safety,0xc45028,-21,y,13,39,19,26)
 for(const x of [31,59])port(safety,x,-44,0)
 terminal(safety,-55,-65,1,8,black);label(safety,52,8,0)
 const axis=mount('A42',285,-112,215,-Math.PI/2)
 casework(axis,156,264,45)
 for(let j=0;j<15;j++)for(let i=0;i<6;i++)box(axis,graphite,-62+i*10,-99+j*14,1,7,9,2)
 for(let j=0;j<3;j++){
  box(axis,black,39,85-j*80,5,34,20,9)
  box(axis,metal,39,85-j*80,11,28,12,4)
  holes(axis,29,83-j*80,13.5,6,2,4,1)
 }
 // Door-mounted I/O is an option in the training photo, not the safety or axis boards.
 const door=mount('door',346,46,340,-.86)
 box(door,white,273,0,0,544,759,17)
 box(door,metal,273,0,10,502,711,6)
 for(const x of [21,524]){
  box(door,edge,x,0,28,16,700,34)
  for(let i=0;i<36;i++)box(door,black,x,-333+i*19,46,8,10,2)
 }
 for(const y of [-321,0,310])box(door,edge,271,y,35,512,19,42)
 for(const y of [-119,135]){
  box(door,edge,272,y,28,459,192,20)
  for(let j=0;j<5;j++)for(let i=0;i<11;i++)box(door,graphite,72+i*40,y-74+j*37,39,18,6,2)
 }
 for(let i=0;i<8;i++){
  const x=91+i*52
  box(door,graphite,x,147,81,50,147,85)
  box(door,0x587585,x,163,125,48,104,5)
  box(door,amber,x,158,129,17,44,3)
  box(door,white,x,206,129,32,6,3)
  terminal(door,x,87,124,6,black)
  for(let j=0;j<3;j++)wire(door,j===1?graphite:black,[[x-14+j*7,85,137],[x-16+j*6,31,119],[x-18,-3,83],[x-31,-13,72]],2.4)
 }
 box(door,metal,273,-27,90,475,55,63)
 for(let j=0;j<10;j++)wire(door,j%3?graphite:black,[[54,-25,77],[51,-93,98],[51+j*4,-221,123],[7,-291+j*3,42]],4)
 for(const y of [-212,253])shape(door,cylinder,edge,0,y,3,11,71,11)
 const loom=mount('loom',0,0,0)
 for(let i=0;i<8;i++){
  const x=-26+81*(i%4),s=i<4?1:-1
  wire(loom,black,[[x,-87+s*144,86],[x,-87+s*144,129],[x-22,-87+s*122,190],[-85-i*5,-94+s*119,193],[-103-i*6,-295,163],[-80+i*27,-315,97]],3.4)
 }
 for(let i=0;i<5;i++){
  wire(loom,[green,blue,black,green,graphite][i],[[-47,337-i*24,115],[-85-i*7,329-i*21,170],[-114-i*6,387,147],[151,396-i*6,140],[222+i*6,309,178],[260,280-i*8,180]],3)
  wire(loom,i===2?green:edge,[[320,-235+i*6,378],[257,-270,332-i*8],[181,-292+i*6,239],[167,-300,22]],7)
 }
 for(let j=0;j<4;j++){
  wire(loom,j%2?blue:green,[[271,-27-j*15,234],[219,-8-j*14,216],[205,87-j*4,149],[171,81-j*4,108]],2.8)
 }
 for(const [group,batch] of batches){
  const id=cabinetParts.some(([key])=>key===group.name)?group.name:''
  for(const {g,c,matrices} of batch.values()){
   const material=new T.MeshStandardMaterial({color:c,roughness:.57,metalness:(c===metal||c===edge) ? .32 : .07})
   const mesh=new T.InstancedMesh(g,material,matrices.length)
   matrices.forEach((matrix,index)=>mesh.setMatrixAt(index,matrix))
   mesh.userData.part=id
   group.add(mesh)
  }
 }
 return root
}
