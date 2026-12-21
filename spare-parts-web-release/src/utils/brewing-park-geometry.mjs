import { parkBuildings, parkCorridors, quParkLinks } from './brewing-park-layout.mjs'
import { mainRoad, nearRoad, insideFiveYard } from './park-roads.mjs'

// Metres are schematic. Coordinates stay in the layout's x/east, y/up, z/south frame.
// Every solid is an axis-aligned, positive-volume cuboid. Touching faces are legal;
// interiors are disjoint, including glazing, columns and corridor junctions.
export const GEOMETRY_EPSILON = 1e-7
export const PARK_GEOMETRY_MATERIALS = Object.freeze({
  band: 0x586374, wall: 0xe6e8e5, panel: 0xadb3b1, roof: 0x9daeb4,
  glass: 0x42616d, steel: 0x697b83, concrete: 0xc5c9c2
})
const E = GEOMETRY_EPSILON
const WORKSHOPS = new Set(['one', 'two', 'three', 'four', 'five', 'six', 'seven'])
const LARGE_FACES = { three: 'south', two: 'south', one: 'south', six: 'north', five: 'north', four: 'north' }
const WALL = .28, FLOOR_TOP = 7.3, ROOF_BOTTOM = 9.825, ROOF_TOP = 10.175
// 2F waste belt and 3F raw-material cars share the original corridor footprint.
const LOWER_SLAB = 3.7, UPPER_SLAB = 6.7
const LEVELS = [{base:4.1, ceiling:UPPER_SLAB}, {base:FLOOR_TOP, ceiling:ROOF_BOTTOM}]
// Floors are aligned with the five facade window bands. These passages are
// independent of the brewing plant's two-level elevated conveyor corridors.
export const quLevels = [.22, 4.1, 7.3, 10.3, 13.3].map((base, index, bases) => ({
  floor: index + 1, base, ceiling: index === bases.length - 1 ? 15.75 : bases[index + 1] - .22,
  corridor: 'qu-passage-' + (index + 1)
}))
const round = n => Math.round(n * 1e8) / 1e8
const valid = b => b.min.every((v, i) => b.max[i] - v > E)
const bounds = (min, max, meta = {}) => ({ ...meta, min: min.map(round), max: max.map(round) })

export function intersectCuboids(a, b) {
  for (let i=0;i<3;i++) if (a.max[i]<=b.min[i] || b.max[i]<=a.min[i]) return null
  const result = bounds(a.min.map((v, i) => Math.max(v, b.min[i])), a.max.map((v, i) => Math.min(v, b.max[i])))
  return valid(result) ? result : null
}

// Six non-overlapping slabs, not a voxel approximation; metadata is preserved.
export function subtractCuboid(source, cutter) {
  const hit = intersectCuboids(source, cutter)
  if (!hit) return [source]
  const result = [], lo = [...source.min], hi = [...source.max]
  for (let axis = 0; axis < 3; axis++) {
    if (hit.min[axis] - lo[axis] > E) {
      const end = [...hi]; end[axis] = hit.min[axis]
      result.push(bounds([...lo], end, source)); lo[axis] = hit.min[axis]
    }
    if (hi[axis] - hit.max[axis] > E) {
      const start = [...lo]; start[axis] = hit.max[axis]
      result.push(bounds(start, [...hi], source)); hi[axis] = hit.max[axis]
    }
  }
  return result
}
function subtractAll(source, cutters) {
  let parts = [source]
  for (const cutter of cutters) {
    if (!intersectCuboids(source, cutter)) continue
    parts = parts.flatMap(part => subtractCuboid(part, cutter))
    if (!parts.length) break
  }
  return parts
}
export function unionCuboids(boxes) {
  const result = []
  for (const box of boxes) result.push(...subtractAll(box, result))
  return result
}
function footprint([x, z, w, d], meta = {}) { return bounds([x, -1, z], [x + w, 40, z + d], meta) }
function slab(fp, bottom, top, meta) { return bounds([fp.min[0], bottom, fp.min[2]], [fp.max[0], top, fp.max[2]], meta) }
function intervalDifference(start, end, cutters) {
  let intervals = [[start, end]]
  for (const [lo, hi] of cutters) intervals = intervals.flatMap(([a, b]) => hi <= a + E || lo >= b - E ? [[a, b]] : [[a, Math.min(b, lo)], [Math.max(a, hi), b]].filter(([x, y]) => y - x > E))
  return intervals
}
// Outward rectangle boundaries of a footprint union (no interior L-shape wall).
function perimeter(footprints) {
  const faces = []
  for (const fp of footprints) for (const [axis, tangent, negative, positive] of [[0, 2, 'west', 'east'], [2, 0, 'north', 'south']]) for (const sign of [-1, 1]) {
    const at = sign < 0 ? fp.min[axis] : fp.max[axis]
    const occluders = footprints.filter(other => other !== fp && (sign < 0 ? Math.abs(other.max[axis] - at) < E : Math.abs(other.min[axis] - at) < E)).map(other => [other.min[tangent], other.max[tangent]])
    for (const [start, end] of intervalDifference(fp.min[tangent], fp.max[tangent], occluders)) faces.push({ axis, tangent, sign, at, start, end, facade: sign < 0 ? negative : positive })
  }
  // Union splitting can leave collinear segments; merge them before laying out windows.
  const result = []
  for (const face of faces.sort((a, b) => a.axis - b.axis || a.sign - b.sign || a.at - b.at || a.start - b.start)) {
    const last = result[result.length - 1]
    if (last && last.axis === face.axis && last.sign === face.sign && Math.abs(last.at - face.at) < E && face.start <= last.end + E) last.end = Math.max(last.end, face.end)
    else result.push({ ...face })
  }
  return result
}
function faceBox(face, start, end, bottom, top, thickness, meta, centered = false) {
  const min = [0, bottom, 0], max = [0, top, 0]
  min[face.tangent] = start; max[face.tangent] = end
  min[face.axis] = centered ? face.at - thickness / 2 : face.at - (face.sign > 0 ? thickness : 0)
  max[face.axis] = min[face.axis] + thickness
  return bounds(min, max, meta)
}
function adjacentIntervals(face, footprints) {
  const intervals = []
  for (const fp of footprints) {
    // A point just outside the face must be inside the other footprint.
    const outside = face.at + face.sign * E * 4
    if (outside < fp.min[face.axis] || outside > fp.max[face.axis]) continue
    const a = Math.max(face.start, fp.min[face.tangent]), b = Math.min(face.end, fp.max[face.tangent])
    if (b - a > E) intervals.push([a, b])
  }
  const merged = []
  for (const [a, b] of intervals.sort((a, b) => a[0] - b[0])) {
    const last = merged[merged.length - 1]
    if (last && a <= last[1] + E) last[1] = Math.max(last[1], b)
    else merged.push([a, b])
  }
  return merged
}
function doorwayCenters(face, corridors) {
  const coordinate = point => point[face.axis === 0 ? 0 : 1]
  const tangent = point => point[face.tangent === 0 ? 0 : 1]
  const candidates = []
  for (const corridor of corridors) {
    const a = coordinate(corridor.from), b = coordinate(corridor.to)
    if (Math.abs(a - b) < E) {
      // A corridor running along a facade connects at its confirmed nodes, not
      // at the arbitrary midpoint of the long building contact interval.
      if (Math.abs(a - face.at) < E) candidates.push(tangent(corridor.from), tangent(corridor.to))
    } else if (face.at >= Math.min(a, b) - E && face.at <= Math.max(a, b) + E) {
      const t = (face.at - a) / (b - a)
      candidates.push(tangent(corridor.from) + t * (tangent(corridor.to) - tangent(corridor.from)))
    }
  }
  return [...new Set(candidates.map(round))].filter(t => t > face.start + .32 && t < face.end - .32)
}
function windowIntervals(start, end, width, spacing, margin = .65) {
  const length = end - start - margin * 2
  if (length < width - E) return []
  const count = Math.max(1, Math.floor((length + spacing) / (width + spacing)))
  const gap = (length - count * width) / (count + 1)
  return Array.from({ length: count }, (_, i) => { const a = start + margin + gap * (i + 1) + width * i; return [a, a + width] })
}

/**
 * Deterministic, Three-free model suitable for tests and JSON/Blender export.
 * solids: {id,kind,building? / corridor?,material,min:[x,y,z],max:[x,y,z]}[]
 * openings: actual through-wall voids (glass occupies only the central 0.04m).
 * corridorFootprints: building-clipped, unioned footprints, y is ignored.
 * facades: exterior boundary intervals of each building.
 * Input objects are never mutated. Building layout coordinates are not repaired here.
 */
function addQuPassages(add, links, buildings) {
  // Build the outside edge of the whole network so intersections remain open.
  const edges = perimeter(links).flatMap(face =>
    intervalDifference(face.start, face.end, adjacentIntervals(face, buildings))
      .map(([start,end]) => ({...face,start,end})))
  for (const {floor,base,ceiling,corridor} of quLevels) {
    const owner = {floor,corridor}
    for (const fp of links) {
      add(slab(fp, base-.22, base, {...owner,kind:'qu-deck',material:'concrete'}))
      if (floor === 5) add(slab(fp,ceiling,16.05,{...owner,kind:'qu-roof',material:'roof'}))
    }
    for (const face of edges) {
      const {start,end} = face
      const wall = (lo,hi,material) => add(faceBox(face,start,end,lo,hi,.12,{...owner,kind:'qu-side',material}))
      wall(base,base+.85,'wall')
      wall(ceiling-.36,ceiling,'wall')
      const count = Math.ceil((end-start)/2.5)
      for(let i=1;i<count;i++){
        const t=start+(end-start)*i/count
        add(faceBox(face,t-.1,t+.1,base+.85,ceiling-.36,.2,{...owner,kind:'qu-frame',material:'wall'}))
      }
    }
  }
}

// Buildings five and six each have one courtyard with four rooms per side.
const singleRing=id=>id==='qu-zone5'||id==='qu-zone6'
// Clear the entire east gallery beside the 117–119 crossing.
const eastMargin=single=>single?3.25:1.25

function addQuWings(add, building, fp) {
  const single=singleRing(building),count=single?4:3
  const span=(fp.max[2]-fp.min[2])/(single?1:2)
  const courts=[]
  for(const wing of single?['整环']:['西','东']){
    const z=fp.min[2]+span*(wing==='西'?1.5:.5)
    const lo=fp.min[0],hi=fp.max[0]
    const frontLo=lo+2.35,frontHi=hi-2.35
    const court=footprint([frontLo+1.85,z-span/2+(single?3.25:1.5),frontHi-frontLo-3.7,span-(single?4.75:3)])
    courts.push(court)
    for(const {base,ceiling,floor} of quLevels){
      const owner={building,wing,floor}
      for(const face of perimeter([court])){
        const {start,end}=face
        const part=(a,b,lo,hi)=>add(faceBox(face,a,b,lo,hi,.16,{...owner,material:'wall',kind:'gallery'}))
        part(start,end,base,base+.78)
        part(start,end,ceiling-.3,ceiling)
        if(face.axis===0)for(let i=0;i<=count;i++){
          const t=start+.08+(end-start-.16)*i/count
          part(t-.08,t+.08,base+.78,ceiling-.3)
        }
      }
      const pitch=(span-eastMargin(single)-1.25)/count
      for(const row of [-1,1]){
        const front=row<0?frontLo:frontHi
        const back=(row<0?lo:hi)-row*WALL
        for(let i=0;i<=count;i++){
          const t=z-span/2+eastMargin(single)+pitch*i
          add(bounds([Math.min(front,back),base,t-.06],[Math.max(front,back),ceiling,t+.06],
            {...owner,kind:'partition',material:'panel'}))
          if(i===count)continue
          const jamb={axis:0,tangent:2,at:front,sign:-row}
          for(const dir of [-1,1]){
            const center=t+pitch/2+dir*(pitch/4+.22)
            add(faceBox(jamb,center-pitch/4+.22,center+pitch/4-.22,base,ceiling,.12,
              {...owner,row,room:i+1,kind:'room-front',material:'panel'}))
          }
        }
      }
    }
  }
  return courts
}

// Only the backs of the rooms are enclosed. Both ends and the spine
// between the two wings are open galleries, interrupted by bridge landings.
function addQuFacade(add,openings,face,passages){
  const {start,end,building,facade}=face
  const bays=[]
  if(face.axis===0){

    const single=singleRing(building),count=single?4:3
    const span=(end-start)/(single?1:2)
    for(const origin of single?[start]:[start,start+span]){
      const pitch=(span-eastMargin(single)-1.25)/count
      for(let i=0;i<count;i++)bays.push([origin+eastMargin(single)+i*pitch,origin+eastMargin(single)+(i+1)*pitch])
    }
  }
  const edges=intervalDifference(start,end,[...bays,...passages])
  for(const {floor,base,ceiling} of quLevels){
    const owner={building,facade,floor}
    for(const [a,b] of bays){
      const center=(a+b)/2,y=[2.5,5.5,8.5,11.5,14.5][floor-1]
      const wall=faceBox(face,a,b,base,ceiling,WALL,{...owner,kind:'building-wall',material:'wall'})
      const hole=faceBox(face,center-.68,center+.68,y-.58,y+.58,WALL,{...owner,kind:'window',face:facade})
      openings.push(hole)
      subtractCuboid(wall,hole).forEach(add)
      const glass=faceBox(face,center-.68,center+.68,y-.58,y+.58,.04,{...owner,kind:'window-glass',material:'glass'})
      add(glass)
    }
    for(const [a,b] of edges){
      const rail=(u,v,lo,hi)=>add(faceBox(face,u,v,lo,hi,.16,{...owner,kind:'gallery-edge',material:'wall'}))
      rail(a,b,base,base+.73)
      rail(a,b,ceiling-.23,ceiling)
      const count=Math.ceil((b-a)/3.25)
      for(let i=0;i<=count;i++){
        const t=a+.08+(b-a-.16)*i/count
        rail(t-.08,t+.08,base+.73,ceiling-.23)
      }
    }
  }
}

export function planParkGeometry({ buildings = parkBuildings, corridors = parkCorridors, quLinks = buildings === parkBuildings ? quParkLinks : [] } = {}) {
  const solids = [], openings = [], facades = []
  const buildingFootprints = buildings.flatMap(b => b.boxes.map(bx => footprint(bx, { building: b.id })))
  const corridorRaw = [], ports = new Map()
  for (const corridor of corridors) {
    const [ax, az] = corridor.from, [bx, bz] = corridor.to
    if (Math.abs(ax - bx) > E && Math.abs(az - bz) > E) throw new Error(`Non-axis-aligned corridor: ${corridor.id}`)
    if (Math.hypot(bx - ax, bz - az) < E) continue
    const alongX = Math.abs(az - bz) < E
    corridorRaw.push(bounds([Math.min(ax, bx) - (alongX ? 0 : 1.5), -1, Math.min(az, bz) - (alongX ? 1.5 : 0)], [Math.max(ax, bx) + (alongX ? 0 : 1.5), 40, Math.max(az, bz) + (alongX ? 1.5 : 0)], { corridor: corridor.id, style: corridor.style, upperOnly: corridor.upperOnly }))
    for (const point of [corridor.from, corridor.to]) {
      const key = point.join(','); const port = ports.get(key) || { point, corridors: [] }; port.corridors.push(corridor); ports.set(key, port)
    }
  }
  // One common node per shared endpoint. It is unioned, not stacked on slabs.
  for (const { point: [x, z], corridors: links } of ports.values()) if (links.length > 1) corridorRaw.push(bounds([x - 1.5, -1, z - 1.5], [x + 1.5, 40, z + 1.5], { corridor: links[0].id, style: links[0].style }))
  const corridorFootprints = unionCuboids(corridorRaw.flatMap(fp => subtractAll(fp, buildingFootprints)))
  const add = box => { if (valid(box)) solids.push(box) }
  const links = unionCuboids(quLinks.map(box => footprint(box)))
  addQuPassages(add, links, buildingFootprints)
  for (const building of buildings) {
    const height = building.height || 10, roofBottom = height - .25
    const fps = unionCuboids(building.boxes.map(bx => footprint(bx)))
    const faces = perimeter(fps).map(face => ({ ...face, building: building.id }))
    facades.push(...faces)
    for (const fp of fps) {
      const courts=building.id.startsWith('qu-zone') ? addQuWings(add,building.id,fp) : []
      const upper=plate=>subtractAll(plate,courts).forEach(add)
      add(slab(fp, 0, .22, { kind: 'building-floor', building: building.id, material: 'concrete' }))
      if (building.floors===5) {
        const interior = courts.length ? fp : footprint([fp.min[0]+WALL,fp.min[2]+WALL,fp.max[0]-fp.min[0]-2*WALL,fp.max[2]-fp.min[2]-2*WALL])
        for(const {base,floor} of quLevels.slice(1))
          upper(slab(interior,base-.22,base,{kind:'building-floor',floor,building:building.id,material:'concrete'}))
      }
      upper(slab(fp, roofBottom, height + .425, { kind: 'building-roof', building: building.id, material: 'roof' }))
    }
    const ownedWalls = []
    for (const face of faces) {
      const connections = adjacentIntervals(face, corridorFootprints)
      const wallBox = faceBox(face, face.start, face.end, .22, roofBottom, WALL, { kind: 'building-wall', building: building.id, facade: face.facade, material: 'wall' })
      const holes = []
      const passages = adjacentIntervals(face,links)
      for(const [a,b] of passages)for(const {base,ceiling,floor} of quLevels){
        const hole=faceBox(face,a+.18,b-.18,base,ceiling,WALL,
          {kind:'door',building:building.id,face:face.facade,facade:face.facade,floor})
        holes.push(hole); openings.push(hole)
      }
      if(building.id.startsWith('qu-zone')){
        addQuFacade(add,openings,face,passages)
        continue
      }
      for (const mid of doorwayCenters(face, corridors)) {
        const interval = connections.find(([a, b]) => mid > a + .32 && mid < b - .32)
        if (!interval) continue
        const [a, b] = interval
        // Keep building corners and corridor sidewalls clear; grazing contact
        // at a building corner does not constitute another doorway.
        const width = Math.min(2.35, (mid - a - .32) * 2, (b - mid - .32) * 2)
        if (width < .6) continue
        for (const {base, ceiling} of LEVELS) {
          if (base < FLOOR_TOP && corridorFootprints.some(fp => fp.upperOnly &&
              (fp.min[face.axis] === face.at || fp.max[face.axis] === face.at) &&
              mid > fp.min[face.tangent] && mid < fp.max[face.tangent])) continue
          const hole = faceBox(face, mid - width / 2, mid + width / 2, base, Math.min(ceiling, roofBottom), WALL + .04, { kind: 'door', building: building.id, face: face.facade, facade: face.facade }, true)
          // Extend in both directions through the whole inward wall thickness.
          hole.min[face.axis] = round(face.at - WALL - .02); hole.max[face.axis] = round(face.at + WALL + .02)
          holes.push(hole); openings.push(hole)
        }
      }
      const workshop = WORKSHOPS.has(building.id), large = LARGE_FACES[building.id] === face.facade
      const steam = building.id === 'steam', breaking = building.id === 'breaking'
      // The short ends face ±Z. Preserve the gallery doors on the -Z end.
      const solidEnd = building.id === 'qu' && face.axis === 2
      const rows = solidEnd ? [] : steam ? [1.55,4.6] : building.floors===5 ? [2.5,5.5,8.5,11.5,14.5] : building.id === 'grain' ? [2.5,5.5,8.5,11.5] : workshop ? (large ? [2.5, 5.5, 8.5] : [8.5]) : [2.5, 5.5, 8.5]
      for (const y of rows.filter(y => y + (large ? 1 : .75) < roofBottom)) {
        // Reserve the complete corridor connection, including roof/slab and jambs.
        const unavailable = breaking && face.facade==='south' && y<3 ? [[(face.start+face.end)/2,face.end]] : steam && y < 2 && face.facade === "east" ? [[face.start+3,face.start+4.5],[face.start+6,face.start+8]] : y + 1 > LOWER_SLAB && y < ROOF_TOP ? connections.map(([a, b]) => [a - .15, b + .15]) : []
        for (const [a,b] of passages) unavailable.push([a-.15,b+.15])
        for (const [a, b] of intervalDifference(face.start, face.end, unavailable)) for (const [lo, hi] of windowIntervals(a, b, steam ? .78 : breaking ? .85 : large ? 3.2 : 1.7, steam ? .56 : breaking ? 2.6 : large ? 1.05 : 1.2, large ? .3 : .65)) {
          const halfHeight = steam ? (y > 2 ? .28 : .53) : large ? 1 : .675
          const hole = faceBox(face, lo, hi, y - halfHeight, y + halfHeight, WALL, { kind: 'window', building: building.id, face: face.facade, facade: face.facade, large })
          holes.push(hole); openings.push(hole)
          const glass = bounds([...hole.min], [...hole.max], { kind: 'window-glass', building: building.id, facade: face.facade, material: 'glass', large })
          const mid = (glass.min[face.axis] + glass.max[face.axis]) / 2
          glass.min[face.axis] = round(mid - .02); glass.max[face.axis] = round(mid + .02)
          add(glass)
        }
      }
      const parts = subtractAll(wallBox, holes)
      if (building.id === 'grain') {
        const bands = rows.map(y => faceBox(face, face.start+.4, face.end-.4, y-.675, y+.675, WALL))
        for (const part of parts) {
          for (const band of bands) {
            const hit = intersectCuboids(part,band)
            if (hit) ownedWalls.push(...subtractAll({...part,...hit,material:'band'},ownedWalls))
          }
          for (const rest of subtractAll(part,bands)) ownedWalls.push(...subtractAll(rest,ownedWalls))
        }
        continue
      }
      // Lower solid panels and structural vertical columns are partitions of the
      // wall volume, not opaque panels pasted in front of hidden windows.
      const panelZones = []
      if (workshop && !large) {
        panelZones.push(faceBox(face, face.start, face.end, .22, 7.3, WALL, { material: 'panel' }))
        for (let t = face.start + .4; t < face.end; t += 5) {
          const column = faceBox(face, Math.max(face.start, t - .23), Math.min(face.end, t + .23), .22, 7.3, WALL, { kind: 'facade-column', building: building.id, facade: face.facade, material: 'wall' })
          for (const part of subtractAll(column, holes)) ownedWalls.push(...subtractAll(part, ownedWalls))
        }
      }
      for (const part of parts) {
        if (panelZones.length) {
          const panel = intersectCuboids(part, panelZones[0])
          if (panel) ownedWalls.push(...subtractAll({ ...part, ...panel, material: 'panel' }, ownedWalls))
          for (const upper of subtractAll(part, panelZones)) ownedWalls.push(...subtractAll(upper, ownedWalls))
        } else ownedWalls.push(...subtractAll(part, ownedWalls))
      }
    }
    solids.push(...ownedWalls)
  }
  for (const fp of corridorFootprints) {
    const owner = { corridor: fp.corridor }
    if (!fp.upperOnly) add(slab(fp, LOWER_SLAB, LEVELS[0].base, { ...owner, kind: 'corridor-floor', material: 'concrete' }))
    add(slab(fp, UPPER_SLAB, FLOOR_TOP, { ...owner, kind: 'corridor-floor', material: 'concrete' }))
    add(slab(fp, ROOF_BOTTOM, ROOF_TOP, { ...owner, kind: 'corridor-roof', material: 'roof' }))
  }
  const corridorFaces = perimeter(corridorFootprints)
  for (const face of corridorFaces) {
    // A union boundary may span several styles/owners. Split on source edges.
    const cuts = [...new Set([face.start, face.end, ...corridorRaw.flatMap(fp => [fp.min[face.tangent], fp.max[face.tangent]]).filter(t => t > face.start + E && t < face.end - E)])].sort((a, b) => a - b)
    for (let i = 0; i < cuts.length - 1; i++) {
      const a = cuts[i], b = cuts[i + 1], mid = (a + b) / 2, inward = face.at - face.sign * .01
      const fp = corridorFootprints.find(fp => inward >= fp.min[face.axis] - E && inward <= fp.max[face.axis] + E && mid >= fp.min[face.tangent] - E && mid <= fp.max[face.tangent] + E)
      if (!fp) continue
      const f = { ...face, start: a, end: b }, owner = { corridor: fp.corridor, facade: face.facade }
      // No corridor closing wall across a building doorway; the building's wall
      // and its real doorway supply the boundary at such contacts.
      const free = intervalDifference(a, b, adjacentIntervals(f, buildingFootprints))
      for (const [edge, hi] of free) {
        for (const {base, ceiling} of LEVELS) {
          if (fp.upperOnly && base < FLOOR_TOP) continue
          const lo = edge
          const wall = faceBox(f, lo, hi, base, ceiling, .18, { ...owner, kind: 'corridor-wall', material: 'wall' })
          if (fp.style === 'steel') {
            add(faceBox(f, lo, hi, base, base + .14, .18, { ...owner, kind: 'corridor-rail', material: 'steel' }))
            add(faceBox(f, lo, hi, ceiling - .14, ceiling, .18, { ...owner, kind: 'corridor-rail', material: 'steel' }))
          } else if (fp.style === 'window') {
            const holes = windowIntervals(lo, hi, Math.min(2, Math.max(.6, hi - lo - .7)), 1, .3).map(([start, end]) => faceBox(f, start, end, base + .7, base + 1.85, .18, { ...owner, face: face.facade, kind: 'window' }))
            openings.push(...holes)
            for (const hole of holes) {
              const glass = bounds([...hole.min], [...hole.max], { ...owner, kind: 'window-glass', material: 'glass' }), center = (hole.min[f.axis] + hole.max[f.axis]) / 2
              glass.min[f.axis] = round(center - .02); glass.max[f.axis] = round(center + .02); add(glass)
            }
            const band = faceBox(f,lo,hi,base+.7,base+1.85,.18)
            for (const part of subtractAll(wall,holes)) {
              const hit = intersectCuboids(part,band)
              if (hit) add({...part,...hit,material:'band'})
              subtractCuboid(part,band).forEach(add)
            }
          } else add(wall)
        }
        const lo = edge
        const count = Math.max(1, Math.ceil((hi - lo) / 8))
        for (let j = 0; j <= count; j++) {
          const t = lo + (hi - lo) * j / count
          // Inward half-columns stay inside footprint and cannot pierce buildings.
          const halfSpan = mainRoad.width / 2 + 1.2
          const crossesRoad = f.tangent === 2 && lo < mainRoad.z - halfSpan && hi > mainRoad.z + halfSpan
          const center = crossesRoad && Math.abs(t - mainRoad.z) < halfSpan
            ? mainRoad.z + Math.sign(t - mainRoad.z) * halfSpan : t
          // Leave the shutter bays and canopy clear at the breaking hall.
          if (fp.corridor === 'breaking-grain' && f.tangent === 2 && j === 0) continue
          const post = faceBox(f, Math.max(lo, center - .2), Math.min(hi, center + .2), 0, fp.upperOnly ? UPPER_SLAB : LOWER_SLAB, .4, { ...owner, kind: 'corridor-column', material: 'concrete' })
          const px=(post.min[0]+post.max[0])/2,pz=(post.min[2]+post.max[2])/2
          if (!nearRoad(px,pz,.6)&&!insideFiveYard(px,pz)) add(post)
          if (fp.style === 'steel') for (const {base, ceiling} of LEVELS) add(faceBox(f, Math.max(lo, t - .07), Math.min(hi, t + .07), base + .14, ceiling - .14, .18, { ...owner, kind: 'corridor-post', material: 'steel' }))
        }
      }
    }
  }
  // Priority subtraction also deduplicates corner posts and wall corners. Clip
  // every corridor solid against all building footprints (including supports).
  const disjoint = []
  for (const solid of solids) {
    const clipped = solid.corridor ? subtractAll(solid, buildingFootprints) : [solid]
    for (const part of clipped) disjoint.push(...subtractAll(part, disjoint))
  }
  const counts = new Map()
  for (const solid of disjoint) {
    const stem = `${solid.building ? `building/${solid.building}` : `corridor/${solid.corridor}`}/${solid.kind}`
    const index = (counts.get(stem) || 0) + 1; counts.set(stem, index); solid.id = `${stem}/${index}`
  }
  return { solids: disjoint, openings, corridorFootprints, facades }
}
export function describeParkGeometry(options) { return planParkGeometry(options).solids }
export function describeParkOpenings(options) { return planParkGeometry(options).openings }

function subtractRectangle(rect, cut) {
  const x0 = Math.max(rect[0], cut[0]), y0 = Math.max(rect[1], cut[1]), x1 = Math.min(rect[2], cut[2]), y1 = Math.min(rect[3], cut[3])
  if (x1 - x0 <= E || y1 - y0 <= E) return [rect]
  return [[rect[0], rect[1], x0, rect[3]], [x1, rect[1], rect[2], rect[3]], [x0, rect[1], x1, y0], [x0, y1, x1, rect[3]]].filter(r => r[2] - r[0] > E && r[3] - r[1] > E)
}
/** Surface-only cuboid union: deletes all shared internal faces, even across
 * material/owner boundaries. Exporting these buffers does not expose the
 * individual subtraction slabs or the internal seam of qu's L-shaped roof. */
export function describeParkSurface(descriptors = describeParkGeometry()) {
  const planes = new Map(), faces = []
  for (const solid of descriptors) for (let axis = 0; axis < 3; axis++) for (const sign of [-1, 1]) {
    const tangents = [0, 1, 2].filter(i => i !== axis), at = sign < 0 ? solid.min[axis] : solid.max[axis]
    const face = { solid, axis, sign, at, tangents, rect: [solid.min[tangents[0]], solid.min[tangents[1]], solid.max[tangents[0]], solid.max[tangents[1]]] }
    const key = `${axis}:${round(at)}:${sign}`; if (!planes.has(key)) planes.set(key, []); planes.get(key).push(face); faces.push(face)
  }
  const surfaces = []
  for (const face of faces) {
    let rectangles = [face.rect]
    for (const other of planes.get(`${face.axis}:${round(face.at)}:${-face.sign}`) || []) {
      const [x,y,u,v]=face.rect, [a,b,c,d]=other.rect
      if (u<=a || v<=b || x>=c || y>=d) continue
      rectangles = rectangles.flatMap(rect => subtractRectangle(rect, other.rect))
      if (!rectangles.length) break
    }
    for (const rect of rectangles) surfaces.push({ ...face, rect })
  }
  return surfaces
}

// Three is injected, keeping the descriptor module importable by plain Node or
// Blender conversion tools without WebGL, DOM or even the Three dependency.
export function buildParkGeometry(THREE, { descriptors = describeParkGeometry(), materials = {} } = {}) {
  const group = new THREE.Group(); group.name = 'brewing-park-geometry'
  const buildingGroups = new Map(), corridorGroups = new Map(), buildingMaterials = [], selectable = [], batches = new Map()
  for (const face of describeParkSurface(descriptors)) {
    const s = face.solid, owner = s.building ? `building/${s.building}` : `corridor/${s.corridor}`, key = `${owner}/${s.material}`
    if (!batches.has(key)) batches.set(key, { owner, solid: s, positions: [], normals: [] })
    const batch = batches.get(key), [u, v] = face.tangents, [a, b, c, d] = face.rect
    const points = [[a, b], [c, b], [c, d], [a, d]].map(([x, y]) => { const p = [0, 0, 0]; p[face.axis] = face.at; p[u] = x; p[v] = y; return p })
    // x cross y = z, x cross z = -y, y cross z = x.
    const naturalSign = face.axis === 1 ? -1 : 1
    const order = naturalSign === face.sign ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]
    for (const index of order) { batch.positions.push(...points[index]); const normal = [0, 0, 0]; normal[face.axis] = face.sign; batch.normals.push(...normal) }
  }
  for (const [key, batch] of batches) {
    const s = batch.solid, map = s.building ? buildingGroups : corridorGroups, id = s.building || s.corridor
    if (!map.has(id)) { const child = new THREE.Group(); child.name = batch.owner; child.userData = s.building ? { building: id } : { corridor: id }; group.add(child); map.set(id, child) }
    const mat = materials[s.material]?.clone() || new THREE.MeshStandardMaterial({ color: PARK_GEOMETRY_MATERIALS[s.material], roughness: .8 })
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(batch.positions, 3)); geometry.setAttribute('normal', new THREE.Float32BufferAttribute(batch.normals, 3)); geometry.computeBoundingSphere()
    const mesh = new THREE.Mesh(geometry, mat); mesh.name = key; mesh.userData = { ...map.get(id).userData, material: s.material }; map.get(id).add(mesh)
    if (s.building) { selectable.push(mesh); buildingMaterials.push({ id, mat }) }
  }
  return { group, buildingGroups, corridorGroups, buildingMaterials, selectable, descriptors }
}
