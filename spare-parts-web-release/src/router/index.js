import { createRouter, createWebHistory } from 'vue-router'
import { getToken, getUser, setSession } from '../auth'
import { getMe } from '../api'
import { canReadFeature } from '../utils/feature-access.mjs'
import {canOpenAppFeature,isMobileNavigationAllowed} from '../utils/mobile-workspace.mjs'
import {isAppSurface,appPathAllowed} from '../app/surface.mjs'

const routes = [
  {path:'/messages',name:'Messages',component:()=>import('../views/Messages.vue'),meta:{module:'account',title:'消息中心'}},
  {path:'/repair-orders',name:'RepairOrders',component:()=>import('../views/RepairOrders.vue'),meta:{module:'work',title:'维修管理'}},
  {path:'/professional-inspection',name:'ProfessionalInspection',component:()=>import('../views/ProfessionalInspection.vue'),meta:{module:'work',title:'专业点检',description:'AGV与电气专业点检问题统计与台账'}}, 
  {path:'/maintenance-records',name:'MaintenanceRecords',component:()=>import('../views/MaintenanceRecords.vue'),meta:{module:'work',title:'维修管理',description:'按车间查询和导出维修记录'}},
  { path:'/control-passwords',name:'ControlPasswords',component:()=>import('../views/ControlPasswords.vue'),meta:{module:'work',title:'中控密码管理',description:'按中控室电脑编号查看登录资料'} },
  {path:'/app-download',name:'AppDownload',component:()=>import('../views/AppDownload.vue'),meta:{public:true,title:'下载App'}},
  { path:'/agv-vehicles',name:'AgvVehicles',component:()=>import('../views/AgvVehicles.vue'),meta:{module:'knowledge',title:'设备模型展示',description:'查看AGV车辆与ABB机器人的三维结构'} },
  { path: '/ai-call-logs', redirect: '/account?tab=usage' },
  { path: '/robot-program', name: 'RobotProgram', component: () => import('../views/RobotProgram.vue'), meta: { module:'knowledge', title:'ABB机器人程序智能分析', description:'ABB备份分析、中文注释与修改审阅' } },
  { path: '/fire-inspection', name: 'FireInspection', component: () => import('../views/FireInspection.vue'), meta: { module: 'work', title: '消防点检', description: '按周期检查消防点位，查看点检照片与异常记录' } },
  { path: '/work-storage', redirect: '/account?tab=storage' },
  { path: '/login', name: 'Login', component: () => import('../views/Login.vue'), meta: { public: true, title: '账号登录' } },
  { path: '/', redirect: '/portal' },
  { path: '/portal', name: 'Portal', component: () => import('../views/Portal.vue'), meta: { portal: true, title: '业务板块' } },
  { path: '/app-access', name: 'AppAccess', component: () => import('../app/AppAccess.vue'), meta: { title: '功能受限' } },
  { path: '/knowledge', name: 'Knowledge', component: () => import('../views/Knowledge.vue'), meta: { module: 'knowledge', title: '知识库', description: '设备资料、备件资料和维保知识' } },
  { path: '/intelligent-inquiry', name: 'IntelligentInquiry', component: () => import('../views/IntelligentInquiry.vue'), meta: { module: 'knowledge', title: '智能问询' } },
  { path: '/inventory', name: 'Inventory', component: () => import('../views/Inventory.vue'), meta: { module: 'spare', title: '备件总览', description: '查询备件库存、库位和预警状态' } },
  { path: '/tool-ledger', name: 'ToolLedger', component: () => import('../views/ToolLedger.vue'), meta: { module: 'spare', title: '工具台账' } },
  { path: '/replenishment', name: 'Replenishment', component: () => import('../views/Replenishment.vue'), meta: { title: '补货清单', description: '按最高储备生成低库存备件补货建议' } },
  { path: '/movements', name: 'Movements', component: () => import('../views/Movements.vue'), meta: { title: '库存流水', description: '追溯每一次出库、入库和盘点调整' } },
  { path: '/warehouse-3d', name: 'Warehouse3D', component: () => import('../views/Warehouse3D.vue'), meta: { title: '3D 库位', description: '在房间模型中定位货架、层数和货位' } },
  { path: '/model-library', name: 'ModelLibrary', component: () => import('../views/ModelLibrary.vue'), meta: { title: '备件模型库', description: '管理备件图片与模型，支持批量关联' } },
  { path: '/data-quality', name: 'DataQuality', component: () => import('../views/DataQuality.vue'), meta: { title: '数据质量', description: '发现并修复补货、统计和定位所依赖的数据问题' } },
  { path: '/check', name: 'Check', component: () => import('../views/Check.vue'), meta: { title: '盘点管理', description: '查询盘点记录并核对账实差异' } },
  { path: '/inventory-count', name: 'InventoryCount', component: () => import('../views/InventoryCount.vue'), meta: { title: '备件盘点', fieldOnly: true } },
  { path: '/statistics', name: 'Statistics', component: () => import('../views/Statistics.vue'), meta: { title: '备件统计', description: '实时掌握库存结构、风险和流动趋势' } },
  { path: '/account', name:'Account', component:()=>import('../views/Account.vue'), meta:{module:'account',title:'个人中心',description:'管理个人资料与账号安全'} },
  { path: '/users', redirect: '/account?tab=users' },
  { path: '/:pathMatch(.*)*', redirect: '/portal' }
]

const router = createRouter({ history: createWebHistory(), routes, scrollBehavior: () => ({ top: 0 }) })

let verifiedToken = ''
router.beforeEach(async (to, from) => {
  if (to.name === 'AppDownload') return true
  const token = getToken()
  const current = getUser()
  const needsVerification = token !== verifiedToken
  if (token && (needsVerification || current?.role !== 'admin' && to.path !== from.path)) {
    try {
      const response = await getMe()
      if(getToken()!==token)return false
      const account = response.data.user || response.data
      if (needsVerification || JSON.stringify(account) !== JSON.stringify(current)) setSession(token, account)
      verifiedToken = token
    } catch { if(getToken()!==token)return false;if(needsVerification)return to.path === '/login' ? true : '/login' }
  }
  if (to.meta.public) return getToken() && getUser() ? '/portal' : true
  if (!getToken() || !getUser()) return { path: '/login', query: { redirect: to.fullPath } }
  const user = getUser(), appSurface = isAppSurface()
  if(to.path==='/repair-orders'&&to.query.messages==='1')return {path:'/messages',replace:true}
  if (to.name === 'AppAccess') return true
  const denied = () => {
    const tab = to.path === '/account' && typeof to.query.tab === 'string' ? to.query.tab : ''
    const feature = to.path + (tab ? '?tab=' + encodeURIComponent(tab) : '')
    return { name: 'AppAccess', query: { feature }, replace: true }
  }
  if (to.meta.admin && user.role !== 'admin') return denied()
  if (!canReadFeature(user, to.path)) return denied()
  if (to.meta.fieldOnly && !isAppSurface() && !(to.query.workshopCode === 'qu_making' &&
    (['admin', 'qu_making'].includes(getUser()?.role) || getUser()?.role === 'viewer' && (getUser()?.workshopCode || getUser()?.staffWorkshopCode) === 'qu_making'))) return '/check'
  if (to.path === '/warehouse-3d' && to.query.workshopCode === 'qu_making' && (to.query.partId || to.query.mini === '1')) {
    const inventoryId = typeof to.query.partId === 'string' && /^[1-9]\d*$/.test(to.query.partId) ? to.query.partId : undefined
    return { path: '/inventory', query: { scope: '1', workshopCode: 'qu_making', inventoryId } }
  }
  if(appSurface&&(!appPathAllowed(to.fullPath,user)||!canOpenAppFeature(user,to.path)))return denied()
  if(/DigitalWorkbenchAndroid\//.test(navigator.userAgent)&&!isMobileNavigationAllowed(user,to.fullPath,{nativeAndroid:true}))return denied()
  return true
})

export default router
