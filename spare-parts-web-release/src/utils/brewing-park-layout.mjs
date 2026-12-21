// Relative schematic coordinates, not measured dimensions or fire equipment positions.
const fiveStoreys={height:16,floors:5}
// Local AGV drawing: right = east, down = south.
// Room order on the first-floor management screen, read from left to right.
export const roomOrder=[
 [[1,4,5,8,9,12],[2,3,6,7,10,11]],
 [[1,4,5,8],[2,3,6,7]],
 [[7,6,3,2],[8,5,4,1]]
]
export const quPlan = [
  {...fiveStoreys,id:'qu',name:'制曲车间',boxes:[[17.5,.5,6.5,4]],stations:['S02','S01']},
  {...fiveStoreys,id:'qu-store1',name:'曲库1',boxes:[[13,17,12,7]],stations:['S03','S04']},
  {...fiveStoreys,id:'qu-store2',name:'曲库2',boxes:[[6.75,8.25,4.75,8.5]],stations:['S05','S06']},
  // The first four buildings extend beyond both ends of the press hall.
  ...[
    [13,11,12,4],[13,5.75,12,4],[13,-4.75,12,4],[13,-10,12,4],
    [27,-7.5,8,4],[27,-2.5,8,4]
  ].map((box,i)=>({...fiveStoreys,id:'qu-zone'+(i+1),name:'一二三四五六'[i]+'区',boxes:[box]})),
  {...fiveStoreys,id:'breaking',name:'原粮破曲',boxes:[[6.75,17,4.75,6]]},
]
// In the user's site plan, screen right is -Z and down is +X. The original
// grain/brewing coordinates stay fixed, including the two breaking corridors.
const rawX=1, rawEast=rawX+11, eastBridge=rawEast-2, westBridge=rawX+2.5
// The north and south rows face each other across a 22-unit gap.
const north=7,south=65
const shiftNorth=([x,z,w,d])=>[x,z+north,w,d]
// Use one plan for the AGV floors and campus. Keep the stores anchored to
// breaking and one, with only the two exits from building one to storage.
const siteBox=([x,z,w,d])=>[(z-11)*2.75-17,19.5-(x+w-13)*3.25,d*2.75,w*3.25]
const quExterior={
 breaking:[rawX,17,11,19],
 'qu-store2':[-22,24,21,12],
 'qu-store1':[rawX,-26.5,11,39]
}
// One continuous axis through the east/west split and the west end of the press hall.
const spine=['qu-zone4','qu-zone3','qu','qu-zone2','qu-zone1','qu-store1']
const spineWidth=.76
const through=spine.map(id=>quPlan.find(b=>b.id===id).boxes[0])
const spineX=through[0][0]+through[0][2]/2
const spineLinks=through.slice(1).map(([,z],i)=>{
 const [,start,,depth]=through[i]
 return [spineX-spineWidth/2,start+depth,spineWidth,z-start-depth]
})
export const floorLinks=[
 ...spineLinks,
 // Direct east-end crossing between the 117 and 119 circuits.
 [34.05,-3.5,.9,1],
 [11.5,11.72,1.5,1],[11.5,13.28,1.5,1],
 // Store 1 approaches breaking from the right, store 2 from above.
 [11.5,19.5,1.5,1],[8.625,16.75,1,.25],
 // Eastern spine links building four, both galleries of three and the press hall.
 [25.5,-7.72,1,9.47],
 [25,-7.72,.5,1],[25,-4.03,.5,1],[25,-2.47,.5,1],[24,.75,1.5,1],
 ...[-6.28,-4.72,-1.28,.28].map(z=>[26.5,z-.5,.5,1])
]
const [storeStart,storeAxis,,storeWidth]=siteBox(spineLinks.at(-1))
export const quParkLinks=[
 ...floorLinks.filter(([,z])=>z<11).map(siteBox),
 // The two storage buildings have independent exterior proportions.
 [rawX+4,19.5,3,4.5],[-1,35.5,2,3],
 [storeStart,storeAxis,rawX-storeStart,storeWidth],[-15,19.5,2.75,11.5],[-10.75,19.5,2.75,11.5]
].map(box=>box.map(n=>+n.toFixed(5)))
export const parkBuildings = [
  {id:'three',name:'三车间',facade:'upper-windows-long-sides',boxes:[[30,north,25,36]]},
  {id:'two',name:'二车间',facade:'upper-windows-long-sides',boxes:[[60,north,25,36]]},
  {id:'one',name:'一车间',facade:'upper-windows-long-sides',boxes:[[90,north,25,36]]},
  {id:'six',name:'六车间',facade:'upper-windows-long-sides',boxes:[[30,south,25,36]]},
  {id:'five',name:'五车间',facade:'upper-windows-long-sides',boxes:[[66.5,south,18.5,38]]},
  {id:'four',name:'四车间',facade:'upper-windows-long-sides',boxes:[[97,south,11,60]]},
  ...quPlan.map(b=>({...b,boxes:[quExterior[b.id]?shiftNorth(quExterior[b.id]):siteBox(b.boxes[0])]})),
  {id:'grain',height:13,name:'原粮五粮',boxes:[[rawX,66,11,13]]},
  {id:'steam',height:6,name:'原粮蒸糠',boxes:[[rawX,87,11,13]]},
  {id:'seven',name:'七车间',facade:'upper-windows-long-sides',boxes:[[70,178,12,28]]}
]
export const parkCorridors = [
  {id:'breaking-three',from:[rawEast,34],to:[30,34],style:'steel',name:'破曲—三车间'},
  {id:'three-two',from:[55,34],to:[60,34],style:'window',name:'三—二车间'},
  {id:'two-one',from:[85,34],to:[90,34],style:'window',name:'二—一车间'},
  {id:'three-six',from:[42.5,43],to:[42.5,65],style:'window',name:'三—六车间'},
  {id:'breaking-grain',from:[eastBridge,43],to:[eastBridge,66],style:'window',name:'破曲—五粮东廊（二、三楼）'},
  {id:'breaking-grain-west',upperOnly:true,from:[westBridge,43],to:[westBridge,66],style:'window',name:'破曲—五粮西廊（三楼）'},
  {id:'grain-six',from:[rawEast,73.5],to:[30,73.5],style:'window',name:'五粮—六车间'},
  {id:'six-five',from:[55,73.5],to:[66.5,73.5],style:'solid',name:'六—五车间'},
  {id:'five-four',from:[85,73.5],to:[102.5,73.5],style:'window',name:'五—四车间'},
  {id:'one-four',from:[102.5,43],to:[102.5,73.5],style:'window',name:'一—四车间'},
  {id:'hexi-long',from:[102.5,125],to:[102.5,160],style:'panel',name:'河西连廊'},
  {id:'hexi-cross',from:[102.5,160],to:[76,160],style:'steel',name:'七车间外横向连廊'},
  {id:'hexi-seven',from:[76,160],to:[76,178],style:'steel',name:'河西连廊接七车间'}
]
export const parkLayoutNote='相对位置参考园区图和制曲中控图；楼间距、外观和层高为示意。消防器材尚未标定坐标。'
// User confirmed a winding river behind five/six continuing beneath the long Hexi corridor.
export const parkRiverPoints=[[-10,116],[20,125],[50,132],[78,140],[102.5,146],[126,154],[152,159]]
export const parkRooms=[{id:'spare-room',name:'备件库',building:'grain',floor:1,box:[rawEast-4.5,75,4.5,4]}]
