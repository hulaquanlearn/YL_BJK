const TOKEN_KEY = 'spare_parts_auth_token';
const USER_KEY = 'spare_parts_auth_user';
const WORKSHOP_ROLES = Object.freeze({ raw_grain: 'raw_grain', qu_making: 'qu_making', brewing: 'brewing' });
let redirecting = false;

function getToken() { return wx.getStorageSync(TOKEN_KEY) || ''; }
function getUser() { return wx.getStorageSync(USER_KEY) || null; }
function setSession(token, user) {
  wx.setStorageSync(TOKEN_KEY, token);
  wx.setStorageSync(USER_KEY, user);
  redirecting = false;
}
function clearSession() {
  wx.removeStorageSync(TOKEN_KEY);
  wx.removeStorageSync(USER_KEY);
}
function isAdmin() { return getUser()?.role === 'admin'; }
function isViewer() { return getUser()?.role === 'viewer'; }
function requireWrite(allowed = canEditWorkshop(userWorkshopCode())) {
  if (allowed) return true;
  wx.showModal({ title:'权限不足', content:'当前账号不能修改备件；盘点请到盘点页。', showCancel:false });
  return false;
}
function userWorkshopCode() {
  const user = getUser();
  return user?.workshopCode || WORKSHOP_ROLES[user?.role] || '';
}
function canEditAnyWorkshop() { return isAdmin() || Boolean(WORKSHOP_ROLES[getUser()?.role]); }
function canEditWorkshop(workshopCode) {
  const user = getUser();
  return isAdmin() || (Boolean(WORKSHOP_ROLES[user?.role]) && WORKSHOP_ROLES[user.role] === String(workshopCode || '')
    && !['read','deny'].includes(user.featurePermissions?.inventory));
}
function isRawEmployee(user = getUser()) { return user?.role === 'viewer' && user.staffWorkshopCode === 'raw_grain' && user.staffPosition !== 'shift_leader'; }
function staffPositionLabel(user) { return ({employee:'员工',maintenance:'维修人员（车间）',manufacturer_maintenance:'维修人员（厂家）',group_leader:'线长 / 组长',shift_leader:'班长 / 工段长'})[user?.staffPosition] || '人员'; }
function canReadInventoryOrders() {
  if (isAdmin()) return true;
  if (isRawEmployee() || getUser()?.featurePermissions?.['inventory-count'] === 'deny') return false;
  return Boolean(userWorkshopCode()) && (isViewer() || Object.hasOwn(WORKSHOP_ROLES, getUser()?.role));
}
function canSubmitInventory() {
  return isAdmin() || (canReadInventoryOrders() && getUser()?.featurePermissions?.['inventory-count'] !== 'read');
}
function requireInventorySubmit() {
  if (canSubmitInventory()) return true;
  wx.showModal({ title:'权限不足', content:canReadInventoryOrders() ? '当前账号只能查看盘点记录，不能提交实盘。' : '请联系管理员核对所属车间及盘点权限。', showCancel:false });
  return false;
}

function goLogin(expectedToken) {
  if (expectedToken !== undefined && expectedToken !== getToken()) return;
  if (redirecting) return;
  redirecting = true;
  clearSession();
  wx.reLaunch({ url: '/pages/login/login', complete: () => { setTimeout(() => { redirecting = false; }, 500); } });
}

function requireLogin(options = {}) {
  if (!getToken() || !getUser()) {
    goLogin();
    return false;
  }
  const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
  const route = pages[pages.length - 1]?.route;
  if (isRawEmployee() && route && !['pages/login/login','pages/home/home','pages/index/index','pages/detail/detail','pages/locationGuide/locationGuide','pages/webview/webview','pages/account/account','pages/messages/messages'].includes(route)) {
    wx.reLaunch({url:'/pages/home/home'});
    return false;
  }
  if (options.admin && !isAdmin()) {
    wx.showModal({
      title: '无权限',
      content: '此功能仅管理员可以使用',
      showCancel: false,
      complete: () => wx.navigateBack({ fail: () => wx.reLaunch({ url: '/pages/home/home' }) })
    });
    return false;
  }
  if (options.editor && !(options.inventory ? canEditWorkshop(userWorkshopCode()) : canEditAnyWorkshop())) {
    wx.showModal({
      title: '无权限',
      content: options.inventory ? '当前账号没有备件修改权限' : '当前账号无权管理账号',
      showCancel: false,
      complete: () => wx.navigateBack({ fail: () => wx.reLaunch({ url: '/pages/home/home' }) })
    });
    return false;
  }
  return true;
}

function canRepair(user=getUser(),write=false) {
  if(user?.role==='admin')return true;
  if (isRawEmployee(user)) return false;
  const rule=user?.featurePermissions?.['repair-orders'];
  const scope=user?.role==='viewer'?user.staffWorkshopCode:user?.role;
  return Object.hasOwn(WORKSHOP_ROLES,scope) && rule!=='deny' && !(write&&rule==='read');
}
module.exports = {
  canRepair,
  isRawEmployee,
  staffPositionLabel,
  getToken,
  getUser,
  setSession,
  clearSession,
  isAdmin,
  isViewer,
  requireWrite,
  userWorkshopCode,
  canEditAnyWorkshop,
  canEditWorkshop,
  canReadInventoryOrders,
  canSubmitInventory,
  requireInventorySubmit,
  goLogin,
  requireLogin
};
