import test from 'node:test'
import assert from 'node:assert/strict'
import { applyPhysicalShelfLayout, partBelongsToShelf } from '../src/utils/warehouse-location.mjs'
import { DEFAULT_WAREHOUSE_ROOM as room, planDepth, planEastLabel, planEntrance, planPosition, planWidth } from '../src/utils/warehouse-plan.mjs'

test('021206 highlights rack 2 at bottom right on the raw grain plan', () => {
  const shelves = Array.from({ length: 20 }, (_, i) => applyPhysicalShelfLayout({ shelfNo: i + 1 }))
  const target = shelves.find(s => partBelongsToShelf({ locationCode: '021206' }, s.shelfNo))
  assert.equal(target.shelfNo, 2)
  assert.deepEqual(planPosition(target.position), { x: 6.75, y: 12.9, angle: 0 })
  const points = shelves.map(s => planPosition(s.position))
  assert.ok(points.slice(0, 14).every(p => p.x > 0))
  assert.ok(points.slice(14).every(p => p.x < 0))
  for (const layoutKey of ['unnamed-01', 'unnamed-02', 'unnamed-03']) {
    const { y } = planPosition(applyPhysicalShelfLayout({ layoutKey }).position)
    assert.ok(points.every(p => y < p.y))
  }
  const width = planWidth(room, shelves, 'raw_grain')
  assert.equal(width, 19.4)
  assert.equal(planEastLabel(room), '东 ↑')
  assert.deepEqual(planEntrance(room, width, planDepth(room)), { x: -9.7, y: -11.8, angle: 0 })
})

test('uses overridden shelf position, rotation and room orientation', () => {
  const shelf = applyPhysicalShelfLayout({ shelfNo: 2, positionOverridden: true,
    position: { x: 3, z: 4, rotationY: Math.PI / 2 } })
  assert.deepEqual(planPosition(shelf.position), { x: -3, y: -4, angle: 90 })
  assert.equal(planEastLabel({ eastDirection: '-x' }), '东 ←')
  for (const [wall, x, y, angle] of [['west', 10, -2, 180], ['north', -2, -16, 90], ['south', -2, 16, -90]]) {
    assert.deepEqual(planEntrance({ entranceWall: wall, entranceOffset: 2 }, 20, 32), { x, y, angle })
  }
})
