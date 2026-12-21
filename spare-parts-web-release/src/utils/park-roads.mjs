import {parkBuildings,parkRiverPoints} from './brewing-park-layout.mjs'
// Shared ground plan for the texture, planting, lamps and bridge supports.
export const mainRoad = { z: 54, width: 8 }
const { z, width } = mainRoad
// Continue on the axes of the two gaps between shops 3/2 and 2/1.
const westAxis=57.5,eastAxis=87.5
// Centre the arch over the same river polyline used by the ground texture.
const bridgeX=eastAxis
const bank=parkRiverPoints.findIndex(([x])=>x>bridgeX)
const [ax,az]=parkRiverPoints[bank-1],[bx,bz]=parkRiverPoints[bank]
const riverZ=az+(bz-az)*(bridgeX-ax)/(bx-ax)
export const archBridge={x:bridgeX,z:riverZ,start:riverZ-12,end:riverZ+12,width:2.5,rise:2.15}
export function bridgeHeight(z){
  const t=(z-archBridge.z)/12
  return Math.abs(t)>=1?0:archBridge.rise*(1-t*t)**2
}
const [fiveX,fiveZ,,fiveDepth]=parkBuildings.find(b=>b.id==='five').boxes[0]
export const fiveYard={left:westAxis+1.95,right:fiveX,top:fiveZ,bottom:fiveZ+fiveDepth}
export function insideFiveYard(x,z){
  return x>=fiveYard.left&&x<fiveYard.right&&z>=fiveYard.top&&z<=fiveYard.bottom
}
export const roads = [
  { points: [[-96,-60],[-35,-60],[-35,-24],[24,-24],[24,1],[121,1],[121,129],[eastAxis,129]], width: 4.4 },
  { points: [[-96,-60],[-96,50],[-23,50],[-23,104],[24,104]], width: 4.4 },
  { points: [[eastAxis,108],[24,108],[24,1]], width: 4.4 },
  { points: [[westAxis,1],[westAxis,108]], width: 2.5 },
  { points: [[bridgeX,1],[bridgeX,212]], width: archBridge.width },
  { points: [[33,171],[63,171]], width: 4.4 },
  { points: [[bridgeX,212],[63,212],[63,171],[bridgeX,171]], width: 4.4 },
  { points: [[-23,z],[121,z]], width }
]

const segments = roads.flatMap(({ points, width }) => points.slice(1).map(([x,z], i) => {
  const [a,b] = points[i], dx = x-a, dz = z-b
  return { a, b, dx, dz, length: Math.hypot(dx,dz), radius: width/2 }
}))

export function nearRoad(x, z, clearance = 0) {
  return segments.some(({ a, b, dx, dz, length, radius }) => {
    const t = Math.max(0, Math.min(1, ((x-a)*dx + (z-b)*dz)/(length*length)))
    return Math.hypot(x-a-t*dx, z-b-t*dz) <= radius + clearance
  })
}

export function roadsideLamps() {
  const lamps = []
  for (const { a, b, dx, dz, length, radius } of segments) {
    for (let d = 2; d < length; d += 10) {
      const x = a + (d*dx + (radius+.4)*dz)/length
      const z = b + (d*dz - (radius+.4)*dx)/length
      if(Math.abs(x-bridgeX)<3&&z>=archBridge.start-2&&z<=archBridge.end+2)continue
      if (!nearRoad(x,z,.25)&&!insideFiveYard(x,z)) lamps.push([x,z])
    }
  }
  return lamps
}
