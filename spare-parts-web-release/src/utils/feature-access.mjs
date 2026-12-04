import { canReadFire } from './fire-inspection.mjs'
import { showWarehouseLocation } from './inventory-presentation.mjs'
import { assignedInventoryWorkshop, canReadAllStockWorkshops } from './inventory-scope.mjs'

const stockReadPaths = new Set(['/inventory', '/replenishment', '/movements', '/statistics', '/warehouse-3d', '/data-quality', '/model-library'])

export function isRawEmployee(user) {
  return user?.role === 'viewer' && user.staffWorkshopCode === 'raw_grain' && user.staffPosition !== 'shift_leader'
}
export function staffPositionLabel(user) {
  return ({employee:'员工',maintenance:'维修人员（车间）',manufacturer_maintenance:'维修人员（厂家）',group_leader:'线长 / 组长',shift_leader:'班长 / 工段长'})[user?.staffPosition] || '人员'
}
export function canReadFeature(user, path) {
  if (stockReadPaths.has(path) && !canReadAllStockWorkshops(user) && !assignedInventoryWorkshop(user)) return false
  if(path==='/intelligent-inquiry')return canReadFeature(user,'/inventory')
  if(path==='/professional-inspection')return user?.role==='admin'&&user.username==='admin'||user?.role==='viewer'&&user.staffWorkshopCode==='qu_making'&&['maintenance','manufacturer_maintenance'].includes(user.staffPosition)
  // Entry visible to all signed-in workshops; the page shows denial without fetching records.
  if(path==='/maintenance-records')return Boolean(user)
  if(path==='/control-passwords')return ['admin','qu_making'].includes(user?.role)||(user?.role==='viewer'&&user.staffWorkshopCode==='qu_making')
  if(path==='/account')return Boolean(user)
  if(path==='/fire-inspection')return canReadFire(user)
  if (path === '/robot-program') {
    return user?.role === 'admin' || ['qu_making', 'brewing'].includes(assignedInventoryWorkshop(user))
  }
  if(path==='/agv-repairs')return false // retired
  if (path === '/inventory-count') {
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
export function preferredWorkPath(user) {
  return ['/fire-inspection','/maintenance-records','/professional-inspection','/agv-vehicles'].find(path=>canReadFeature(user,path)) || '/portal'
}

export function showWorkbenchFeature(user, path) {
  if (!canReadFeature(user, path)) return false
  return showWarehouseLocation(user) || !['/warehouse-3d','/model-library'].includes(path)
}

export function preferredEngineeringPath(user) {
  if (showWorkbenchFeature(user, '/robot-program')) return '/robot-program'
  return engineeringHomePath(user)
}

export function engineeringHomePath(user) {
  return canReadFeature(user, '/knowledge') ? '/knowledge' : '/intelligent-inquiry'
}
