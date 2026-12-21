import { PHYSICAL_ROOM_HALF_DEPTH, PHYSICAL_ROOM_HALF_WIDTH } from './warehouse-location.mjs'

export const DEFAULT_WAREHOUSE_ROOM = {
  name: '备件库', width: PHYSICAL_ROOM_HALF_WIDTH * 2, depth: PHYSICAL_ROOM_HALF_DEPTH * 2,
  height: 4.2, eastDirection: '+z', entranceWall: 'east', entranceOffset: 11.8, entranceWidth: 2.4
}

export const planDepth = room => Math.max(Number(room.depth) || 34, 8)

// The top camera looks down with +Z up and +X to the left.
export function planPosition({ x, z, rotationY } = {}) {
  return { x: -(Number(x) || 0), y: -(Number(z) || 0), angle: (Number(rotationY) || 0) * 180 / Math.PI }
}

export function planWidth(room, shelves, workshopCode) {
  const width = Math.max(Number(room.width) || 19, 8)
  if (workshopCode !== 'raw_grain') return width
  // Leave clearance for the widened aisle without changing stored dimensions.
  const halfSpan = shelves.reduce((span, shelf) => {
    const angle = Number(shelf.position?.rotationY) || 0
    const halfWidth = (Math.abs(Math.cos(angle)) * Number(shelf.size?.width || 4.9)
      + Math.abs(Math.sin(angle)) * Number(shelf.size?.depth || 0.9)) / 2
    return Math.max(span, Math.abs(Number(shelf.position?.x) || 0) + halfWidth)
  }, 0)
  return Math.max(width, Math.ceil((halfSpan + 0.5) * 20) / 10)
}

export function planEntrance(room, width, depth) {
  const wall = room.entranceWall || 'west'
  const offset = Number(room.entranceOffset) || 0
  if (wall === 'east') return { x: -width / 2, y: -offset, angle: 0 }
  if (wall === 'west') return { x: width / 2, y: -offset, angle: 180 }
  if (wall === 'north') return { x: -offset, y: -depth / 2, angle: 90 }
  return { x: -offset, y: depth / 2, angle: -90 }
}

export function planEastLabel(room) {
  return { '+z': '东 ↑', '-z': '东 ↓', '+x': '东 →', '-x': '东 ←' }[room.eastDirection] || '东 ↑'
}
