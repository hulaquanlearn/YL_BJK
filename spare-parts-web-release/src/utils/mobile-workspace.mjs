import { repairManagementPath, canReadFeature, isFeatureEntryVisible, showWorkbenchFeature, staffPositionLabel } from './feature-access.mjs'
import { appPathAllowed } from '../app/surface.mjs'

// A narrow desktop window is still a website. Phone navigation requires actual
// mobile identity or a coarse primary pointer together with the phone viewport.
export function mobileWorkspaceEnabled({ userAgent = '', narrow = false, coarse = false, embedded = false, standalone = false } = {}) {
  if (embedded) return false
  if (/DigitalWorkbench(?:Android|IOS|Harmony)\//.test(userAgent)) return true
  return (narrow || standalone) && (coarse || /Android|iPhone|iPad|iPod|Mobile|IEMobile|Opera Mini/i.test(userAgent))
}

const groups = [
  { id: 'spare', title: '备件管理', description: '库存、出入库与现场定位', path: '/inventory', enter: '进入备件管理', icon: 'Box', links: [
    ['备件总览', '/inventory', 'Box'], ['工具台账', '/tool-ledger', 'Tools'], ['补货清单', '/replenishment', 'ShoppingCartFull'], ['出入库流水', '/movements', 'Switch'], ['3D 库位', '/warehouse-3d', 'Location'], ['盘点管理', '/check', 'DocumentChecked'], ['备件盘点', '/inventory-count', 'Camera'], ['备件统计', '/statistics', 'DataAnalysis'], ['物料与模型', '/model-library', 'Collection'], ['数据检查', '/data-quality', 'Warning']
  ] },
  { id: 'engineering', title: '智能工作中心', description: '机器人程序、知识库与智能问询', path: '/robot-program', enter: '进入智能工作中心', icon: 'Reading', links: [
    ['ABB机器人程序智能分析', '/robot-program', 'DocumentChecked'], ['设备模型展示', '/agv-vehicles', 'View'], ['知识库', '/knowledge', 'Reading'], ['智能问询', '/intelligent-inquiry', 'ChatDotRound']
  ] },
  { id: 'work', title: '工作管理', description: '消防点检与维修管理', path: '/fire-inspection', enter: '进入工作管理', icon: 'Calendar', links: [
    ['消防点检', '/fire-inspection', 'CircleCheck'], ['维修管理', '/repair-orders', 'Tools'], ['专业点检', '/professional-inspection', 'CircleCheck'], ['中控密码管理', '/control-passwords', 'Lock']
  ] }
]

/** The catalogue describes existing routes; API authorization remains authoritative. */
export const nativeFieldPaths=new Set(['/inventory','/tool-ledger','/movements','/replenishment','/warehouse-3d','/inventory-count','/check','/robot-program','/knowledge','/intelligent-inquiry','/fire-inspection','/maintenance-records','/professional-inspection','/repair-orders','/agv-vehicles','/control-passwords'])
export function androidWorkbenchSupportsLockedLinks(userAgent = '') {
  return Number(userAgent.match(/\bDigitalWorkbenchAndroid\/[^\s]+-android\.(\d+)(?:\s|$)/)?.[1]) >= 31
}

export { showWorkbenchFeature as canOpenAppFeature }

const workshopAccessHints = {
  '/warehouse-3d': '按车间授权。',
  '/tool-ledger': '限系统管理员及原粮管理员、班长 / 工段长。',
  '/knowledge': '原粮限管理员、班长 / 工段长及维修人员。',
  '/fire-inspection': '限原粮车间及获授权账号。',
  '/repair-orders': '请核对所属车间和维修工单权限。',
  '/professional-inspection': '限制曲车间维修人员及总管理员。',
  '/maintenance-records': '请核对所属车间和维修记录权限。',
  '/control-passwords': '限制曲车间及系统管理员。',
  '/agv-vehicles': '原粮限管理员、班长 / 工段长。',
  '/robot-program': '限制曲、酿酒车间及系统管理员。'
}
const stockAccessHint = '按车间和岗位授权。'

export function mobileAccessHint(path, { appSurface = true } = {}) {
  const [pathname,query] = path.split('?')
  if (pathname === '/account') {
    const tab = new URLSearchParams(query).get('tab')
    if (appSurface && (tab === 'storage' || tab === 'records')) return '请在网页端使用。'
    if (['users', 'usage', 'storage', 'records'].includes(tab)) return '仅系统管理员可用。'
  }
  if (appSurface && ['/statistics', '/model-library', '/data-quality'].includes(pathname)) return '请在网页端使用。'
  return workshopAccessHints[pathname] || stockAccessHint
}

export function mobileModules(user, {nativeAndroid=false,fullCatalog=false}={}) {
  if (!user) return []
  const field = ['maintenance','manufacturer_maintenance'].includes(user.staffPosition)
  const repairPath = repairManagementPath(user)
  const priorities = field ? ['/professional-inspection',repairPath,'/fire-inspection']
    : ['/inventory']
  const rank = link => link.disabled ? 100 : priorities.includes(link.path) ? priorities.indexOf(link.path) : 50
  return groups.map(group => ({
    ...group,
    links: group.links
      .map(link => link[1] === '/repair-orders' ? [link[0],repairPath,link[2]] : link)
      .filter(([, path]) => path && isFeatureEntryVisible(user, path)
        && (!nativeAndroid || nativeFieldPaths.has(path)) && (!fullCatalog || appPathAllowed(path, user)))
      .flatMap(([label, path, icon]) => {
        const allowed = showWorkbenchFeature(user, path)
        if (fullCatalog) return [{ label, path, icon, disabled: !allowed,
          accessHint: allowed ? '' : mobileAccessHint(path) + (nativeAndroid ? '请联系管理员。' : '') }]
        if (path === '/control-passwords') return [{ label, path, icon, disabled: !allowed, ...(!allowed ? {accessHint: workshopAccessHints[path]} : {}) }]
        return allowed ? [{ label, path, icon }] : []
      }).sort((a,b)=>group.id === 'spare' ? Number(!!a.disabled)-Number(!!b.disabled) : rank(a)-rank(b))
  }))
    .filter(group => group.links.length)
    .sort((a,b)=>rank(a.links[0])-rank(b.links[0]))
    .map(group => {
      let description = group.description
      if (!fullCatalog && ['work', 'engineering'].includes(group.id)) description = group.links.filter(link => !link.disabled).map(link => link.label).join('、')
      return {
        ...group, description,
        path: group.links.some(link => link.path === group.path && !link.disabled) ? group.path : group.links.find(link => !link.disabled)?.path || '/portal'
      }
    })
}

export function mobileAccountLinks(user) {
  if (!user) return []
  const links = [{ label: '个人资料与账号安全', path: '/account', icon: 'User' }]
  if (user.role === 'admin') links.push(
    { label: '平台用量与模型', path: '/account?tab=usage', icon: 'DataAnalysis' },
    { label: '账号管理', path: '/account?tab=users', icon: 'UserFilled' }
  )
  return links
}

export function mobileRoleLabel(user) {
  if (user?.role === 'viewer' && user.staffWorkshopCode) return `${({ raw_grain: '原粮车间', qu_making: '制曲车间', brewing: '酿酒车间' })[user.staffWorkshopCode] || '车间'}${staffPositionLabel(user)}`
  return ({ admin: '系统管理员', raw_grain: '原粮车间管理员', qu_making: '制曲车间管理员', brewing: '酿酒车间管理员', viewer: '车间人员' })[user?.role] || '未登录'
}

export function mobileSnapshot(user, page, options) {
  const name = user?.displayName || user?.username || '同事'
  return { version: 1, page, accountId: String(user?._id || user?.id || user?.username || ''), name, initial: name.slice(0, 1), role: mobileRoleLabel(user), roleCode: user?.role || '', modules: mobileModules(user,options) }
}

export function isMobileNavigationAllowed(user, path, {nativeAndroid=false,appSurface=nativeAndroid}={}) {
  if (!user || typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//') || /[\\#\s]/.test(path)) return false
  // The native client may retain an inventory scope when returning from 3D.
  const [pathname, query = ''] = path.split('?')
  if (path.split('?').length > 2) return false
  if (pathname === '/messages') return !query
  if (appSurface) {
    if (!appPathAllowed(path, user)) return false
    if (pathname === '/portal') return !query
    if (pathname === '/account') return true
    return (!nativeAndroid || nativeFieldPaths.has(pathname)) && showWorkbenchFeature(user, pathname)
  }
  if (pathname === '/account') {
    const params = new URLSearchParams(query)
    if ([...params.keys()].some(key => key !== 'tab') || params.getAll('tab').length > 1) return false
    const tab = params.get('tab')
    return !tab || tab === 'profile' || user.role === 'admin' && ['users', 'storage', 'records', 'usage'].includes(tab)
  }
  if (pathname === '/portal') return !query
  if(['/maintenance-records','/repair-orders'].includes(pathname))return isFeatureEntryVisible(user,pathname)&&canReadFeature(user,pathname)
  return mobileModules(user,{nativeAndroid}).some(group => group.links.some(link => link.path === pathname && !link.disabled))
}

export function inventoryDetailBack(route, state) {
  return route.path === '/knowledge' && route.query.library === 'parts'
    && typeof state?.inventoryDetailBack === 'string'
    && /^\/inventory(?:[?#]|$)/.test(state.inventoryDetailBack)
    && state.back === state.inventoryDetailBack
}

export function isKnowledgeAssistantPage(route) {
  return route.path === '/knowledge' && route.query?.assistant === '1'
}

export function returnFromKnowledgeAssistant(router) {
  const route = router.currentRoute.value
  if (!isKnowledgeAssistantPage(route)) return false
  const state = router.options.history.state
  if (typeof state?.knowledgeAssistantBack === 'string' && /^\/knowledge(?:[?#]|$)/.test(state.knowledgeAssistantBack) &&
      state.back === state.knowledgeAssistantBack) router.back()
  else {
    const query = { ...route.query }
    delete query.assistant
    void router.replace({ query })
  }
  return true
}

export async function navigateMobile(router, user, path, options) {
  if (!isMobileNavigationAllowed(user, path,options)) return false
  if (router.currentRoute.value.fullPath === path) return true
  try {
    const failure = await router.push(path)
    return !failure && router.currentRoute.value.fullPath === path
  } catch { return false }
}
