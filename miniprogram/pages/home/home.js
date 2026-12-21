const api = require('../../services/api.js');
const auth = require('../../services/auth.js');
const { usesTextPartLocation, textPartLocation, inventoryWorkshops, inventoryWorkshop, inventoryWorkshopName, inventoryOperationWorkshop, canBrowseWorkshops } = require('../../services/inventory-display.js');
const emptyDashboard = { partTypes: 0, inventoryRecords: 0, totalStock: 0, lowStock: 0 };

function homeAccess() {
  const user = auth.getUser();
  const rules = user?.role === 'admin' ? {} : user?.featurePermissions || {};
  const inventory = rules.inventory !== 'deny';
  const raw = auth.isRawEmployee();
  return {
    canViewStock: inventory,
    canViewStats: !raw && rules.statistics !== 'deny',
    canInquire: !raw && inventory && rules['intelligent-inquiry'] !== 'deny',
    canViewWarehouse: rules['warehouse-3d'] !== 'deny'
  };
}

Page({
  data: {
    dashboardLoading: true,
    dashboardError: false,
    lastUpdated: '',
    dashboard: emptyDashboard,
    workshopCode: '',
    workshopName: '',
    workshopIndex: 0,
    workshopNames: inventoryWorkshops.map(item => item.name),
    lowStockParts: [],
    canBrowseWorkshops: false,
    canEditParts: false,
    canReadInventoryOrders: false,
    canSubmitInventory: false
  },

  onLoad() {
    if (!auth.requireLogin()) return;
  },

  openMessages() { wx.navigateTo({url:'/pages/messages/messages'}); },
  onShow() {
    if (!auth.requireLogin()) return;
    this.setData({unread:0});
    api.messageSummary?.().then(({data})=>this.setData({unread:data.unread})).catch(()=>{});
    this.showWorkshop(inventoryWorkshop(auth, this.data.workshopCode));
    this.setData({
      ...homeAccess(),
      canBrowseWorkshops: canBrowseWorkshops(auth),
      canReadInventoryOrders: auth.canReadInventoryOrders(),
      canSubmitInventory: auth.canSubmitInventory()
    });
    this.loadDashboard();
  },

  showWorkshop(workshopCode) {
    const changed = workshopCode !== this.data.workshopCode;
    this.setData({
      workshopCode,
      workshopName: inventoryWorkshopName(workshopCode),
      workshopIndex: Math.max(0, inventoryWorkshops.findIndex(item => item.code === workshopCode)),
      usesArea: Boolean(workshopCode) && !usesTextPartLocation(workshopCode),
      canEditParts: Boolean(workshopCode) && (auth.canEditWorkshop?.(workshopCode) ?? auth.canEditAnyWorkshop()),
      ...(changed ? { dashboard: emptyDashboard, lowStockParts: [], lastUpdated: '' } : {})
    });
  },

  changeWorkshop(e) {
    if (!canBrowseWorkshops(auth)) return;
    const workshop = inventoryWorkshops[Number(e.detail.value)];
    if (!workshop || workshop.code === this.data.workshopCode) return;
    this.showWorkshop(workshop.code);
    this.loadDashboard();
  },

  onPullDownRefresh() {
    this.loadDashboard().finally(() => wx.stopPullDownRefresh());
  },

  onUnload() { this.dashboardRequest = (this.dashboardRequest || 0) + 1; },

  async loadDashboard() {
    const request = this.dashboardRequest = (this.dashboardRequest || 0) + 1;
    const workshopCode = inventoryWorkshop(auth, this.data.workshopCode);
    if (!workshopCode || !homeAccess().canViewStock) {
      this.setData({ dashboardLoading: false, dashboardError: false, dashboard: emptyDashboard, lowStockParts: [], lastUpdated: '' });
      return;
    }
    this.setData({ dashboardLoading: true, dashboardError: false });
    try {
      const res = await api.getDashboard({ workshopCode });
      if (request !== this.dashboardRequest) return;
      const now = new Date();
      this.setData({
        dashboardLoading: false,
        dashboardError: false,
        lastUpdated: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
        dashboard: res.data?.dashboard || this.data.dashboard,
        lowStockParts: (res.data?.lowStockParts || []).slice(0,3).map(part => ({ ...part, textLocation: textPartLocation(part) }))
      });
    } catch (err) {
      if (err?.staleSession || request !== this.dashboardRequest) return;
      console.error('首页数据加载失败：', err);
      this.setData({ dashboardLoading: false, dashboardError: true });
    }
  },

  retryDashboard() { this.loadDashboard(); },
  openAccount() { if (auth.requireLogin()) wx.navigateTo({ url: '/pages/account/account' }); },
  workshopQuery() { return 'workshopCode=' + inventoryWorkshop(auth, this.data.workshopCode); },
  gotoPartList() {
    if (!homeAccess().canViewStock) return this.showAccessHint('当前账号无权查看备件。');
    if (!inventoryWorkshop(auth, this.data.workshopCode)) return this.showAccessHint('请联系管理员分配所属车间。');
    wx.navigateTo({ url: '/pages/index/index?' + this.workshopQuery() }); },
  gotoLowStock() {
    if (!homeAccess().canViewStock) return this.showAccessHint('当前账号无权查看备件。');
    wx.navigateTo({ url: '/pages/index/index?' + this.workshopQuery() + '&lowStock=1' }); },
  gotoPartStats() {
    if (!homeAccess().canViewStats) return this.showAccessHint('当前账号无权查看库存统计。');
    wx.navigateTo({ url: '/pages/stats/stats?' + this.workshopQuery() }); },
  gotoAddPart() { if (!auth.requireWrite(this.data.canEditParts)) return; wx.navigateTo({ url: '/pages/addPart/addPart?' + this.workshopQuery() }); },
  gotoFilter() {
    if (auth.requireInventorySubmit()) wx.navigateTo({ url: '/pages/filter/filter' });
  },
  gotoCountRecords() {
    const code = inventoryOperationWorkshop(auth, this.data.workshopCode, 'raw_grain');
    if (!auth.canReadInventoryOrders()) return this.showAccessHint('当前账号无权查看盘点记录。');
    if (code) wx.navigateTo({ url: '/pages/records/records?workshopCode=' + code });
  },
  gotoaiAgent() {
    if (!homeAccess().canInquire) return this.showAccessHint('当前账号无权使用智能查询。');
    wx.navigateTo({ url: '/pages/aiAgent/aiAgent' });
  },
  showAccessHint(content) { wx.showModal({ title: '权限不足', content, showCancel: false }); },
  gotoLocationGuide() {
    if (inventoryWorkshop(auth, this.data.workshopCode) !== 'raw_grain') return this.showAccessHint('库位说明仅在原粮车间使用。');
    wx.navigateTo({ url: '/pages/locationGuide/locationGuide?workshopCode=raw_grain' });
  },
  gotoWarehouse3D() {
    if (!homeAccess().canViewWarehouse) return this.showAccessHint('当前账号无权查看 3D 库位。');
    const workshop = inventoryWorkshop(auth, this.data.workshopCode);
    if (!workshop || usesTextPartLocation(workshop)) return this.showAccessHint('当前车间未开放小程序的 3D 库位。');
    wx.navigateTo({ url: '/pages/webview/webview?feature=warehouse3d&' + this.workshopQuery() });
  },

  gotoPartDetail(e) {
    if (!homeAccess().canViewStock) return this.showAccessHint('当前账号无权查看备件。');
    const id = e.currentTarget.dataset.id;
    if (id) wx.navigateTo({ url: `/pages/detail/detail?id=${id}` });
  }
});
