export const INVENTORY_SCOPE_KEYS = ['workshopCode', 'warehouseAreaName', 'partType', 'searchKeyword', 'stockStatus', 'lowStock']
const WORKSHOPS = new Set(['raw_grain', 'qu_making', 'brewing'])
export function assignedInventoryWorkshop(user) {
  if (WORKSHOPS.has(user?.role)) return user.role
  if (user?.role === 'viewer') return [user.staffWorkshopCode, user.workshopCode].find(code => WORKSHOPS.has(code)) || ''
  return ''
}
export function canReadAllStockWorkshops(user) {
  return user?.role === 'admin' || WORKSHOPS.has(user?.role)
    || (user?.role === 'viewer' && ['shift_leader', 'group_leader'].includes(user.staffPosition))
}
export function stockReadScope(user, source = {}) {
  if (canReadAllStockWorkshops(user)) return source
  const workshopCode = assignedInventoryWorkshop(user)
  const changedWorkshop = source.workshopCode && source.workshopCode !== workshopCode
  return { ...source, workshopCode, ...(changedWorkshop ? { warehouseAreaName: '', partType: '' } : {}) }
}
export function defaultInventoryWorkshop(user = {}) {
  if (user?.role === 'admin') return 'raw_grain'
  return assignedInventoryWorkshop(user) || (user?.role === 'viewer' && !canReadAllStockWorkshops(user) ? '' : 'raw_grain')
}
export function initialInventoryWorkshop(user, route = {}, saved = {}) {
  if (user?.role === 'viewer' && !canReadAllStockWorkshops(user)) return assignedInventoryWorkshop(user)
  const fallback = defaultInventoryWorkshop(user)
  const explicitRoute = route.scope || Object.prototype.hasOwnProperty.call(route, 'workshopCode')
  const selected = explicitRoute ? route.workshopCode : undefined
  return WORKSHOPS.has(selected) ? selected : fallback
}
export function inventoryScope(source = {}) {
  return Object.fromEntries(INVENTORY_SCOPE_KEYS.map(key => [key, typeof source[key] === 'string' ? source[key] : '']))
}
export function inventoryRouteQuery(source = {}, extra = {}) {
  return { scope: '1', ...Object.fromEntries(Object.entries({ ...inventoryScope(source), ...extra }).filter(([, value]) => value !== '' && value != null)) }
}
