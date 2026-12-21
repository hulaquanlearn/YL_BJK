import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { describeParkGeometry, describeParkOpenings, describeParkSurface, buildParkGeometry } from '../src/utils/brewing-park-geometry.mjs'
import { parkBuildings } from '../src/utils/brewing-park-layout.mjs'
import { mainRoad, nearRoad, roadsideLamps } from '../src/utils/park-roads.mjs'

const parts=describeParkGeometry()
const overlap=(a,b)=>a.min.every((v,i)=>Math.min(a.max[i],b.max[i])-Math.max(v,b.min[i])>1e-6)
const windows=parts.filter(p=>p.material==='glass'&&p.building)
const ids=['three','two','one','six','five','four','seven']
function onFace(p,b,face){const [x,z,w,d]=b.boxes[0],axis=['north','south'].includes(face)?2:0,plane={north:z,south:z+d,west:x,east:x+w}[face];return Math.abs((p.min[axis]+p.max[axis])/2-plane)<.5}

test('园区所有几何是有限正体积且结果确定',()=>{
 assert.ok(parts.length>100)
 assert.deepEqual(describeParkGeometry(),parts)
 for(const p of parts){assert.ok(p.id);assert.ok(p.kind);assert.ok(p.material);for(let a=0;a<3;a++){assert.ok(Number.isFinite(p.min[a])&&Number.isFinite(p.max[a]));assert.ok(p.max[a]>p.min[a])}}
 assert.equal(new Set(parts.map(p=>p.id)).size,parts.length)
})
test('所有实体无正体积穿插，墙柱窗与连廊可接触但不重叠',()=>{
 const sorted=[...parts].sort((a,b)=>a.min[0]-b.min[0])
 for(let i=0;i<sorted.length;i++)for(let j=i+1;j<sorted.length&&sorted[j].min[0]<sorted[i].max[0]-1e-6;j++)assert.ok(!overlap(sorted[i],sorted[j]),`${sorted[i].id} overlaps ${sorted[j].id}`)
})
test('仅三组六个相对立面有下部大窗，其他面只有上排窗',()=>{
 for(const id of ids){
  const b=parkBuildings.find(b=>b.id===id),facing=['three','two','one'].includes(id)?'south':['six','five','four'].includes(id)?'north':null
  for(const face of ['north','south','west','east']){
   const panes=windows.filter(p=>p.building===id&&onFace(p,b,face))
   assert.ok(panes.length>0,`${id} ${face} must retain windows`)
   if(face===facing){for(const y of [2.5,5.5,8.5])assert.ok(panes.some(p=>p.min[1]<y&&p.max[1]>y),`${id} ${face} missing window row ${y}`)}
   else assert.ok(panes.every(p=>p.min[1]>=7.2-1e-6),`${id} ${face} may only have upper windows`)
  }
 }
})
test('连廊实体不穿过任意厂房内部，四车间的原内部控制点已正确裁切',()=>{
 for(const p of parts.filter(p=>p.corridor))for(const b of parkBuildings)for(const [x,z,w,d] of b.boxes){const interior={min:[x+1e-6,0,z+1e-6],max:[x+w-1e-6,b.height||10,z+d-1e-6]};assert.ok(!overlap(p,interior),`${p.id} enters ${b.id}`)}
 assert.ok(parts.some(p=>p.corridor==='five-four'))
})
test('门洞无遮挡，窗洞内仅有玻璃，原粮五粮接头不再压窗',()=>{
 const openings=describeParkOpenings()
 for(const hole of openings)for(const p of parts.filter(p=>p.material!=='glass'))assert.ok(!overlap(hole,p),`${hole.building} ${hole.kind} blocked by ${p.id}`)
 for(const [building,side,z] of [['grain','north',73.5],['breaking','south',34]]){
  const doors=openings.filter(o=>o.building===building&&o.kind==='door'&&!o.floor)
  assert.equal(doors.length,5)
  for(const [y,top] of [[4.1,6.7],[7.3,9.75]]){
   const layer=doors.filter(o=>o.min[1]===y)
   assert.deepEqual(layer.map(o=>o.face).sort(),y===4.1?['east',side]:['east',side,side])
   assert.ok(layer.every(o=>o.max[1]=== (top===9.75?9.825:top)))
  }
  const center=(face,axis)=>{const d=doors.find(o=>o.face===face);return (d.min[axis]+d.max[axis])/2}
  assert.equal(center('east',2),z)
  for(const y of [4.1,7.3]){
   const xs=doors.filter(o=>o.face===side&&o.min[1]===y).map(o=>(o.min[0]+o.max[0])/2).sort((a,b)=>a-b)
   assert.deepEqual(xs,y===4.1?[10]:[3.5,10])
  }
 }
 const grainEastWindows=openings.filter(o=>o.building==='grain'&&o.kind==='window'&&o.face==='east'&&o.min[1]>7&&o.min[1]<10)
 assert.ok(grainEastWindows.some(o=>o.max[2]<79))
 assert.ok(grainEastWindows.every(o=>o.min[2]>=75.25||o.max[2]<=71.75))
})
test('主路居中贯通，双侧留给绿化，灯杆和连廊支柱避开车道',()=>{
 const columns=parts.filter(p=>p.kind==='corridor-column')
 for(const p of columns)assert.ok(!nearRoad((p.min[0]+p.max[0])/2,(p.min[2]+p.max[2])/2,.3),p.id)
 for(const [x,z] of roadsideLamps())assert.ok(!nearRoad(x,z,.1))
 for(let x=-19;x<=121;x++)assert.ok(nearRoad(x,54))
 for(const x of [37,74,104])for(const z of [42,66])assert.ok(!nearRoad(x,z))
 for(const id of ['three-six','one-four','breaking-grain','breaking-grain-west']){
  const posts=columns.filter(p=>p.corridor===id)
  for(const side of [-1,1])assert.ok(posts.some(p=>Math.abs(p.min[2]-(mainRoad.z+side*mainRoad.width/2))<2))
 }
})
test('共面接触移除内部面，不以重叠屋面掩盖转角',()=>{
 const a={id:'a',min:[0,0,0],max:[1,1,1]},b={id:'b',min:[1,0,0],max:[2,1,1]}
 const faces=describeParkSurface([a,b])
 assert.ok(!faces.some(f=>f.axis===0&&f.at===1))
 assert.equal(faces.length,10)
})
test('Three实际网格使用相同几何并可回收',()=>{
 const result=buildParkGeometry(THREE)
 const root=result?.group||result?.root||result
 assert.ok(root?.isObject3D,'buildParkGeometry must expose its scene root')
 let meshes=0
 root.traverse(o=>{if(o.isMesh){meshes++;assert.ok(o.geometry.attributes.position.count>0);o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])m.dispose()}})
 assert.ok(meshes>0)
})
test('破曲至五粮两座连廊独立跨路，东侧二三层、西侧仅三层',()=>{
 for(const [id,x,levels] of [['breaking-grain',10,[4.1,7.3]],['breaking-grain-west',3.5,[7.3]]]){
   const span=parts.filter(p=>p.corridor===id)
   const floors=span.filter(p=>p.kind==='corridor-floor')
   assert.deepEqual(floors.map(p=>p.max[1]).sort(),levels)
   for(const p of floors)assert.deepEqual([p.min[0],p.max[0],p.min[2],p.max[2]],[x-1.5,x+1.5,43,66])
   if(levels.length===1)assert.ok(!span.some(p=>p.min[1]<6.7&&p.kind!=='corridor-column'))
   else assert.ok(!span.some(p=>p.kind==='corridor-column'&&p.min[2]<44))
 }
 for(const floor of parts.filter(p=>p.kind==='corridor-floor'&&p.max[1]===7.3&&p.corridor!=='breaking-grain-west')){
   assert.ok(parts.some(p=>p.kind==='corridor-floor'&&p.max[1]===4.1&&p.corridor===floor.corridor&&[0,2].every(d=>p.min[d]===floor.min[d]&&p.max[d]===floor.max[d])))
 }
 const doors=describeParkOpenings().filter(o=>o.kind==='door')
 for(const d of doors.filter(o=>o.min[1]===7.3&&!(o.min[0]<3.5&&o.max[0]>3.5&&['breaking','grain'].includes(o.building))))assert.ok(doors.some(o=>o.building===d.building&&o.min[1]===4.1&&[0,2].every(a=>o.min[a]===d.min[a]&&o.max[a]===d.max[a])))
})

test('breaking, qu halls, press and stores share one roof elevation and five levels of glazing',()=>{
 const halls=parkBuildings.filter(b=>b.id==='breaking'||b.id.startsWith('qu'))
 assert.equal(halls.length,10)
 for(const b of halls){
  assert.equal(b.floors,5)
  assert.equal(parts.find(p=>p.building===b.id&&p.kind==='building-roof').max[1],16.425)
  const levels=new Set(windows.filter(p=>p.building===b.id).map(p=>(p.min[1]+p.max[1])/2))
  assert.deepEqual([...levels].sort((a,b)=>a-b),[2.5,5.5,8.5,11.5,14.5])
 }
})

test('制曲楼两端五层无窗，东端保留连廊门洞，两长边保留窗户',()=>{
 const openings=describeParkOpenings().filter(p=>p.building==='qu')
 const glass=windows.filter(p=>p.building==='qu')
 assert.ok(!openings.some(p=>p.face==='south'))
 assert.ok(!openings.some(p=>p.face==='north'&&p.kind==='window'))
 assert.ok(!glass.some(p=>['south','north'].includes(p.facade)))
 const end=parts.filter(p=>p.building==='qu'&&p.facade==='south'&&p.kind==='building-wall')
 for(const y of [2.5,5.5,8.5,11.5,14.5]){
  assert.ok(end.some(p=>p.min[1]<y&&p.max[1]>y))
 }
 for(const face of ['east','west','north']){
  if(face!=='north')assert.ok(glass.some(p=>p.facade===face))
  assert.equal(openings.filter(p=>p.face===face&&p.kind==='door').length,5)
 }
})

test('制曲五层各段楼板贯通，每层分别开门且窗玻璃不封门',async()=>{
 const {quLevels}=await import('../src/utils/brewing-park-geometry.mjs')
 const {quParkLinks}=await import('../src/utils/brewing-park-layout.mjs')
 const doors=describeParkOpenings().filter(p=>p.kind==='door'&&p.floor)
 assert.equal(quLevels.length,5)
 for(const {floor,base,corridor} of quLevels){
  const decks=parts.filter(p=>p.corridor===corridor&&p.kind==='qu-deck')
  assert.equal(decks.length,quParkLinks.length)
  for(const [x,z,w,d] of quParkLinks)assert.ok(decks.some(p=>Math.abs(p.min[0]-x)+Math.abs(p.min[2]-z)+Math.abs(p.max[0]-x-w)+Math.abs(p.max[2]-z-d)<1e-6&&p.max[1]===base))
  const ports=doors.filter(p=>p.floor===floor)
  assert.equal(ports.length,28)
  for(const [store,side,opposite,axis] of [['qu-store1','south','north',2],['qu-store2','east','west',0]]){
   const a=ports.find(p=>p.building===store&&p.face===side)
   const b=ports.find(p=>p.building==='breaking'&&p.face===opposite)
   const cross=2-axis
   assert.ok(a&&b&&a.min[1]===base&&b.min[1]===base)
   assert.equal(a.min[cross],b.min[cross])
   assert.equal(a.max[cross],b.max[cross])
   assert.ok(decks.some(d=>d.min[axis]===a.max[axis]&&d.max[axis]===b.min[axis]&&d.min[cross]<a.min[cross]&&d.max[cross]>a.max[cross]))
  }
  const east=ports.filter(p=>p.building==='qu-zone5'&&p.face==='east'||p.building==='qu-zone6'&&p.face==='west')
  assert.equal(east.length,2)
  assert.deepEqual(east.map(p=>p.min[2]),[east[0].min[2],east[0].min[2]])
  assert.ok(decks.some(p=>p.min[2]<east[0].min[2]&&p.max[2]>east[0].max[2]&&p.min[0]===east[0].max[0]&&p.max[0]===east[1].min[0]))
  for(const b of parkBuildings.filter(b=>b.floors===5)){
   assert.ok(ports.some(p=>p.building===b.id&&p.min[1]===base))
   assert.ok(parts.some(p=>p.building===b.id&&p.kind==='building-floor'&&p.max[1]===base))
  }
  for(const p of ports)assert.ok(!windows.some(w=>overlap(w,p)))
 }
})

test('一至四栋十二间双天井，五六栋八间单天井，五层均贯通',()=>{
 const rooms=new Set()
 for(const b of parkBuildings.filter(b=>b.id.startsWith('qu-zone'))){
  const [x,z,w,d]=b.boxes[0],body=parts.filter(p=>p.building===b.id)
  const single=['qu-zone5','qu-zone6'].includes(b.id)
  for(const wing of single?['整环']:['西','东']){
   const cz=z+d*(single?.5:wing==='西' ? .75 : .25)
   const voidBox={min:[x+w/2-1,.22,cz-2.95],max:[x+w/2+1,17,cz+2.95]}
   assert.ok(body.every(p=>!overlap(p,voidBox)))
   for(let floor=1;floor<=5;floor++){
    const here=body.filter(p=>p.wing===wing&&p.floor===floor)
    assert.ok(here.some(p=>p.kind==='gallery'))
    for(const row of [-1,1])for(const room of single?[1,2,3,4]:[1,2,3]){
     assert.ok(here.some(p=>p.kind==='room-front'&&p.row===row&&p.room===room))
     rooms.add([b.id,floor,wing,row,room].join('/'))
    }
   }
  }
 }
 assert.equal(rooms.size,320)
})

test('六栋曲房两端和东西翼之间五层均为敞廊，窗户只在曲房背面',async()=>{
 const {quLevels}=await import('../src/utils/brewing-park-geometry.mjs')
 for(const b of parkBuildings.filter(b=>b.id.startsWith('qu-zone'))){
  const [,z,,d]=b.boxes[0],single=['qu-zone5','qu-zone6'].includes(b.id)
  for(const {floor} of quLevels){
   const walls=parts.filter(p=>p.building===b.id&&p.floor===floor&&['window-glass','building-wall'].includes(p.kind))
   assert.equal(walls.filter(p=>p.material==='glass').length,single?8:12)
   for(const p of walls){
    assert.ok(['east','west'].includes(p.facade))
    assert.ok(p.min[2]>=z+1.25&&p.max[2]<=z+d-1.25)
    if(!single)assert.ok(p.max[2]<=z+d/2-1.25||p.min[2]>=z+d/2+1.25)
   }
  }
 }
})

test('两条纵路直穿主路，五车间西侧空地不布置道路、路灯和柱子',async()=>{
 const {roads,fiveYard,insideFiveYard}=await import('../src/utils/park-roads.mjs')
 for(const x of [57.5,87.5]){
  assert.ok(roads.some(({points})=>points.length===2&&points[0][0]===x&&points[1][0]===x&&points[0][1]===1&&points[1][1]>=108))
  for(let z=2;z<=108;z++)assert.ok(nearRoad(x,z))
 }
 const [x,z,,d]=parkBuildings.find(b=>b.id==='five').boxes[0]
 assert.deepEqual([fiveYard.right,fiveYard.top,fiveYard.bottom],[x,z,z+d])
 assert.ok(fiveYard.right-fiveYard.left>=7)
 for(let u=fiveYard.left;u<x;u+=.5)for(let v=z;v<=z+d;v++)assert.ok(!nearRoad(u,v))
 for(const [u,v] of roadsideLamps())assert.ok(!insideFiveYard(u,v))
 for(const p of parts.filter(p=>p.kind==='corridor-column'))
  assert.ok(!insideFiveYard((p.min[0]+p.max[0])/2,(p.min[2]+p.max[2])/2))
})

test('小拱桥在纵路同一中心线上，两端齐平，桥下留出河道',async()=>{
 const {roads,archBridge:b,bridgeHeight}=await import('../src/utils/park-roads.mjs')
 assert.ok(roads.some(({points,width})=>width===b.width&&points.length===2&&points[0][0]===b.x&&points[1][0]===b.x&&points[0][1]<b.start&&points[1][1]>b.end))
 assert.equal(bridgeHeight(b.start),0)
 assert.equal(bridgeHeight(b.end),0)
 assert.equal(bridgeHeight(b.z),b.rise)
 for(let i=0;i<=7;i++)assert.ok(bridgeHeight(b.z+i)>.5&&bridgeHeight(b.z+i)===bridgeHeight(b.z-i))
 for(const [x,z] of roadsideLamps())assert.ok(Math.abs(x-b.x)>3||z<b.start||z>b.end)
 for(const p of parts.filter(p=>p.kind==='corridor-column'&&p.min[2]<b.end+10&&p.max[2]>b.start-10))
  assert.ok(p.min[0]>b.x+b.width/2||p.max[0]<b.x-b.width/2)
})
