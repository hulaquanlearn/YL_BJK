const config = require('../config.js');
const auth = require('./auth.js');
const { assignedInventoryWorkshop, canBrowseWorkshops } = require('./inventory-display.js');

function buildQuery(params = {}) {
  const query = Object.keys(params)
    .filter(key => params[key] !== undefined && params[key] !== null && params[key] !== '')
    .map(key => `${encodeURIComponent(key)}=${encodeURIComponent(params[key])}`)
    .join('&');
  return query ? `?${query}` : '';
}

function request(path, options = {}) {
  const method = options.method || 'GET';
  const endpoint = path.split('?')[0];
  if (/^\/inventory-orders(?:\/|$)/.test(endpoint)) {
    const read = ['GET','HEAD'].includes(method.toUpperCase());
    if (!(read ? auth.canReadInventoryOrders() : auth.canSubmitInventory())) {
      return Promise.reject(Object.assign(new Error(read ? '当前账号无权查看盘点记录' : '当前账号无权提交盘点单'), {statusCode:403}));
    }
  }
  const personalMessage = method==='GET'&&['/messages','/messages/events'].includes(endpoint)||method==='POST'&&endpoint==='/messages/read';
  if (!personalMessage && auth.isRawEmployee() && !endpoint.startsWith('/auth/') && endpoint !== '/health'
    && !(['GET','HEAD'].includes(method.toUpperCase()) && /^(?:\/parts(?:\/\d+)?|\/filters|\/dashboard|\/warehouse-areas|\/warehouse-layout|\/staging-points|\/part-models|\/part-model-library)$/.test(endpoint))) {
    return Promise.reject(Object.assign(new Error('当前岗位无权在小程序使用此功能'), {statusCode:403}));
  }
  if (!personalMessage && auth.isViewer() && !['GET','HEAD','OPTIONS'].includes(method.toUpperCase())
    && !(method==='POST' && /^\/repair-orders\/(?:mail\/(?:code|bind|unbind)|mini\/subscribe|[1-9]\d{0,15}\/accept)$/.test(endpoint) && auth.canRepair(undefined,true))
    && !['/auth/login','/auth/logout','/auth/change-password','/auth/profile','/ai/inquiry',
      '/inventory-orders'].includes(endpoint)) {
    const error=new Error('权限不足：车间人员可提交所属车间盘点单，但不能修改备件');
    error.statusCode=403;
    return Promise.reject(error);
  }
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}), 'X-Client-Platform':'miniprogram' };
  const token = auth.getToken();
  const currentSession = () => token === auth.getToken();
  const staleSessionError = () => Object.assign(new Error('请求所属登录会话已结束'), {code:'ERR_CANCELED',staleSession:true});
  if (token) headers.Authorization = `Bearer ${token}`;

  if (!options.public && !token) {
    auth.goLogin();
    return Promise.reject(new Error('请先登录'));
  }

  return new Promise((resolve, reject) => {
    wx.request({
      url: `${config.apiBaseUrl}${path}`,
      method,
      data: options.data,
      header: headers,
      timeout: options.timeout || config.requestTimeout,
      success(res) {
        if (!currentSession()) { reject(staleSessionError()); return; }
        const body = res.data;
        if (!body || typeof body !== 'object' || Array.isArray(body)) {
          reject(new Error('服务器返回格式异常，请稍后重试'));
          return;
        }
        if (res.statusCode >= 200 && res.statusCode < 300 && body.success !== false) {
          resolve(body);
          return;
        }
        const error = new Error(body.msg || `请求失败（${res.statusCode}）`);
        error.statusCode = res.statusCode;
        error.details = body.details;
        if (res.statusCode === 401 && !options.public) auth.goLogin(token);
        reject(error);
      },
      fail(error) {
        if (!currentSession()) { reject(staleSessionError()); return; }
        const message = error?.errMsg?.includes('timeout')
          ? '服务器响应超时'
          : '无法连接备件服务器';
        reject(new Error(message));
      }
    });
  });
}

function readInventory(path, params, fixedWorkshop = false) {
  if (!auth.isAdmin?.() && (fixedWorkshop || (auth.isViewer() && !canBrowseWorkshops(auth)))) {
    const workshopCode = assignedInventoryWorkshop(auth);
    if (!workshopCode) return Promise.reject(Object.assign(new Error('请联系管理员分配所属车间'), { statusCode: 403 }));
    params = { ...params, workshopCode };
  }
  return request(path + buildQuery(params));
}

module.exports = {
  messageSummary: () => request('/messages/events'),
  messages: params => request('/messages'+buildQuery(params)),
  readMessages: data => request('/messages/read',{method:'POST',data}),
  myMail: () => request('/repair-orders/mail'),
  sendMailCode: email => request('/repair-orders/mail/code',{method:'POST',data:{email},timeout:45000}),
  bindMyMail: data => request('/repair-orders/mail/bind',{method:'POST',data}),
  unbindMyMail: () => request('/repair-orders/mail/unbind',{method:'POST',data:{}}),
  repairInbox: (id,page) => request('/repair-orders/'+buildQuery(id?{id}:{filter:'mine',page})),
  repairMini: () => request('/repair-orders/mini'),
  repairSubscribe: data => request('/repair-orders/mini/subscribe',{method:'POST',data}),
  repairAccept: id => request('/repair-orders/'+encodeURIComponent(id)+'/accept',{method:'POST',data:{}}),
  login: data => request('/auth/login', { method: 'POST', data, public: true }),
  getMe: () => request('/auth/me'),
  logout: () => request('/auth/logout', { method: 'POST' }),
  changePassword: data => request('/auth/change-password', { method: 'POST', data }),
  getUsers: () => request('/users'),
  createUser: data => request('/users', { method: 'POST', data }),
  updateUser: (id, data) => request(`/users/${encodeURIComponent(id)}`, { method: 'PATCH', data }),
  resetUserPassword: (id, password) => request(`/users/${encodeURIComponent(id)}/reset-password`, { method: 'POST', data: { password } }),
  getDashboard: params => readInventory('/dashboard', params),
  getStats: params => readInventory('/stats', params),
  getFilters: params => readInventory('/filters', params),
  getParts: params => readInventory('/parts', params),
  getPart: id => readInventory(`/parts/${encodeURIComponent(id)}`),
  addPart: data => request('/parts', { method: 'POST', data }),
  getInventoryOrders: params => readInventory('/inventory-orders', params, true),
  getInventoryOrder: id => readInventory(`/inventory-orders/${encodeURIComponent(id)}`, undefined, true),
  createInventoryOrder: data => request('/inventory-orders', { method: 'POST', data }),
  inquire: data => request('/ai/inquiry', {
    method: 'POST',
    data,
    timeout: config.aiRequestTimeout
  })
};
