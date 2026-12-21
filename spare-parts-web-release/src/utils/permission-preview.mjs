import { canReadFeature } from './feature-access.mjs'

// Preview the web route guard only. Individual write operations have their own checks.
export function webAccessPreview(account, key) {
  if (!account.enabled) return '账号已停用'
  if (account.featurePermissions[key] === 'deny') return '禁止访问'
  if (canReadFeature(account, '/' + key)) return '可进入'
  // The account list does not include fire area grants from the login response.
  if (key === 'fire-inspection' && !account.fireAccess) return '取决于消防授权'
  if (key === 'intelligent-inquiry') return '需先开放备件总览'
  return '岗位或车间受限'
}
