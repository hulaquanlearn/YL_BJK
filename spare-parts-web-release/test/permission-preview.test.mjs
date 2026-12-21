import test from 'node:test'
import assert from 'node:assert/strict'
import { webAccessPreview } from '../src/utils/permission-preview.mjs'

const account = {
  enabled: true, role: 'viewer', staffWorkshopCode: 'qu_making', staffPosition: 'maintenance',
  featurePermissions: {}, featureVisibility: { inventory: 'hide' }
}

test('隐藏入口不阻止访问，禁止备件总览也会影响智能问询', () => {
  assert.equal(webAccessPreview(account, 'inventory'), '可进入')
  const denied = { ...account, featurePermissions: { inventory: 'deny' } }
  assert.equal(webAccessPreview(denied, 'inventory'), '禁止访问')
  assert.equal(webAccessPreview(denied, 'intelligent-inquiry'), '需先开放备件总览')
})

test('预览保留岗位、车间、账号状态和消防专项授权限制', () => {
  const override = { ...account, featurePermissions: { 'tool-ledger': 'edit' } }
  assert.equal(webAccessPreview(override, 'tool-ledger'), '岗位或车间受限')
  assert.equal(webAccessPreview(override, 'professional-inspection'), '可进入')
  assert.equal(webAccessPreview({ ...account, enabled: false }, 'inventory'), '账号已停用')
  assert.equal(webAccessPreview(account, 'fire-inspection'), '取决于消防授权')
  assert.equal(webAccessPreview({ ...account, featurePermissions: { 'fire-inspection': 'deny' } }, 'fire-inspection'), '禁止访问')
})
