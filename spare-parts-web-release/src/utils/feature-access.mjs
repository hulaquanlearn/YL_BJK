import { canReadFire } from './fire-inspection.mjs'
import { showWarehouseLocation } from './inventory-presentation.mjs'
import { assignedInventoryWorkshop, canReadAllStockWorkshops } from './inventory-scope.mjs'

const stockReadPaths = new Set(['/inventory', '/replenishment', '/movements', '/statistics', '/warehouse-3d', '/data-quality', '/model-library'])

function featureKey(path) {
  // 盘点记录和实盘录入共用权限，录入还需要写权限。
  return path === '/check' ? 'inventory-count' : path?.slice(1)
}

export function featurePermissionLevel(user, path) {
  if (user?.role === 'admin') return undefined
  return user?.featurePermissions?.[featureKey(path)]
}

export function isFeatureEntryVisible(user, path) {
  return user?.role === 'admin' || user?.featureVisibility?.[featureKey(path)] !== 'hide'
}

export function canReadToolLedger(user) {
  return ['admin', 'raw_grain'].includes(user?.role)
    || user?.role === 'viewer' && user.staffWorkshopCode === 'raw_grain' && user.staffPosition === 'shift_leader'
}

export function isRawEmployee(user) {
  return user?.role === 'viewer' && user.staffWorkshopCode === 'raw_grain' && user.staffPosition !== 'shift_leader'
}
export function staffPositionLabel(user) {
  return ({employee:'员工',maintenance:'维修人员（车间）',manufacturer_maintenance:'维修人员（厂家）',group_leader:'线长 / 组长',shift_leader:'班长 / 工段长'})[user?.staffPosition] || '人员'
}
export function canReadFeature(user, path) {
  if (featurePermissionLevel(user, path) === 'deny') return false
  if (stockReadPaths.has(path) && !canReadAllStockWorkshops(user) && !assignedInventoryWorkshop(user)) return false
  if(path==='/intelligent-inquiry')return canReadFeature(user,'/inventory')
  if(path==='/tool-ledger')return canReadToolLedger(user)
  if(path==='/repair-orders'||path==='/maintenance-records')return user?.role==='admin'||Boolean(assignedInventoryWorkshop(user))
  if(path==='/professional-inspection')return user?.role==='admin'&&user.username==='admin'||user?.role==='viewer'&&user.staffWorkshopCode==='qu_making'&&['maintenance','manufacturer_maintenance'].includes(user.staffPosition)
  if(path==='/control-passwords')return ['admin','qu_making'].includes(user?.role)||(user?.role==='viewer'&&user.staffWorkshopCode==='qu_making')
  if(path==='/messages'||path==='/account'||path==='/app-access')return Boolean(user)
  if(path==='/fire-inspection')return canReadFire(user)
  if (path === '/robot-program') {
    return user?.role === 'admin' || ['qu_making', 'brewing'].includes(assignedInventoryWorkshop(user))
  }
  if(path==='/agv-repairs')return false // retired
  if (path === '/inventory-count' || path === '/check') {
    if (path === '/inventory-count' && featurePermissionLevel(user, path) === 'read') return false
    if (isRawEmployee(user)) return false
    return ['admin', 'raw_grain', 'qu_making', 'brewing'].includes(user?.role)
      || (user?.role === 'viewer' && ['raw_grain', 'qu_making', 'brewing'].includes(user.workshopCode || user.staffWorkshopCode))
  }
  if (isRawEmployee(user)) return ['/portal','/inventory','/warehouse-3d'].includes(path) ||
    path === '/knowledge' && ['maintenance','manufacturer_maintenance'].includes(user.staffPosition)
  if (path === '/raw-duties') return false // retired
  if (path === '/attendance') return false // retired route is never authorized
  if (path === '/work-storage') return user?.role === 'admin'
  if (path === '/work') return false
  return Boolean(user)
}

// Each work function owns its authorization; opening the centre grants no rights.
// The catalogue has one destination, while both underlying permissions remain independent.
export function repairManagementPath(user) {
  const visible = ['/repair-orders','/maintenance-records'].filter(path => isFeatureEntryVisible(user,path))
  return visible.find(path => canReadFeature(user,path)) || visible[0] || ''
}

export function preferredWorkPath(user) {
  return ['/fire-inspection','/repair-orders','/maintenance-records','/professional-inspection','/control-passwords']
    .find(path=>isFeatureEntryVisible(user,path) && canReadFeature(user,path)) || '/portal'
}

export function showWorkbenchFeature(user, path) {
  if (!canReadFeature(user, path)) return false
  return path !== '/model-library' || showWarehouseLocation(user)
}

export function preferredEngineeringPath(user) {
  if (isFeatureEntryVisible(user, '/robot-program') && showWorkbenchFeature(user, '/robot-program')) return '/robot-program'
  return engineeringHomePath(user)
}

export function engineeringHomePath(user) {
  return ['/knowledge','/intelligent-inquiry','/agv-vehicles','/robot-program']
    .find(path=>isFeatureEntryVisible(user,path) && canReadFeature(user,path)) || '/portal'
}
