const api = require('../../services/api');
const auth = require('../../services/auth');
const { inventoryOperationWorkshop, inventoryWorkshopName } = require('../../services/inventory-display.js');

function countQuantity(value) {
  if (!['number', 'string'].includes(typeof value) || String(value).trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function detailItem(item) {
  const book = countQuantity(item.bookStock === undefined ? item.snapshotStock ?? item.sysStockNum : item.bookStock);
  const actual = countQuantity(item.actualStock);
  const delta = book === null || actual === null ? null : Number((actual - book).toFixed(9));
  return {
    ...item,
    bookDisplay: book ?? '未记录',
    actualDisplay: actual ?? '未记录',
    deltaDisplay: delta === null ? '待核实' : (delta > 0 ? '+' : '') + delta,
    hasDifference: delta !== null && delta !== 0,
    maxDisplay: countQuantity(item.maxStock) ?? '未记录',
    reorderDisplay: countQuantity(item.reorderPoint) ?? '未记录'
  };
}

Page({
  data: { workshopCode: '', workshopName: '', rows: [], loading: false, error: '', page: 1, total: 0, detail: null, detailLoading: false },

  onLoad(options = {}) {
    if (!auth.requireLogin()) return;
    if (!auth.canReadInventoryOrders()) {
      wx.showModal({
        title: '权限不足',
        content: '当前账号无权查看盘点记录',
        showCancel: false,
        complete: () => wx.navigateBack({ fail: () => wx.reLaunch({ url: '/pages/home/home' }) })
      });
      return;
    }
    const workshopCode = inventoryOperationWorkshop(auth, options.workshopCode, 'raw_grain');
    this.setData({ workshopCode, workshopName: inventoryWorkshopName(workshopCode) });
    return this.load(true);
  },

  onPullDownRefresh() { this.load(true).finally(() => wx.stopPullDownRefresh()); },
  onReachBottom() { if (!this.data.loading && this.data.rows.length < this.data.total) this.load(false); },

  async load(reset) {
    if (this.data.loading) return;
    this.setData({ loading: true, error: '' });
    const page = reset ? 1 : this.data.page + 1;
    try {
      const res = await api.getInventoryOrders({ page, pageSize: 30, workshopCode: this.data.workshopCode });
      const rows = res.data || [];
      this.setData({ rows: reset ? rows : [...this.data.rows, ...rows], total: Number(res.total) || 0, page });
    } catch (error) {
      if (!error.staleSession) this.setData({ error: error.message || '盘点记录读取失败' });
    } finally {
      this.setData({ loading: false });
    }
  },

  retry() { return this.load(true); },
  async open(e) {
    if (this.data.detailLoading) return;
    this.setData({ detailLoading: true });
    try {
      const res = await api.getInventoryOrder(e.currentTarget.dataset.id);
      const detail = res.data;
      this.setData({ detail: { ...detail, inventoryAllList: (detail.inventoryAllList || []).map(detailItem) } });
    } catch (error) {
      if (!error.staleSession) wx.showToast({ title: error.message || '详情读取失败', icon: 'none' });
    } finally {
      this.setData({ detailLoading: false });
    }
  },
  close() { this.setData({ detail: null }); }
});
