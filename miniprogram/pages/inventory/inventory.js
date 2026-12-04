const api = require('../../services/api.js');
const auth = require('../../services/auth.js');
const { inventoryWorkshopName, inventoryOperationWorkshop, textPartLocation, usesTextPartLocation } = require('../../services/inventory-display.js');
const { decodeQueryValue, isEmptyValue } = require('../../services/utils.js');

const INITIAL_LIST_SIZE = 40;
const MAX_BATCH_SIZE = 2000;

function dateToYMD(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return [date.getFullYear(), month, day].join('-');
}

function countQuantity(value, whole) {
  const text = String(value ?? '').trim();
  const pattern = whole ? /^\d+$/ : /^(?:\d+(?:\.\d*)?|\.\d+)$/;
  if (!pattern.test(text)) return null;
  const quantity = Number(text);
  return Number.isFinite(quantity) && (!whole || quantity <= 2147483647) ? quantity : null;
}

function displayLocation(item) {
  if (usesTextPartLocation(item.workshopCode)) return textPartLocation(item);
  if (item.locationType === 'free_text') return [item.warehouseAreaName, item.locationNote].filter(Boolean).join(' · ');
  const shelf = isEmptyValue(item.shelf) ? '' : item.shelf + '号架';
  const layer = isEmptyValue(item.layer) ? '' : item.layer + '层';
  return [item.warehouseAreaName, shelf, layer].filter(Boolean).join(' · ');
}

function ledgerDifference(row, quLedger) {
  const actual = countQuantity(row.actualStock, quLedger);
  const book = quLedger ? countQuantity(row.bookStock, true) : row.snapshotStock;
  if (actual === null || book === null) return null;
  return Number((actual - book).toFixed(9));
}

Page({
  data: {
    isLoading: true,
    isSubmitting: false,
    isReadOnly: false,
    canSubmitInventory: false,
    loadError: '',
    filterParams: {},
    workshopName: '',
    quLedger: false,
    searchKeyword: '',
    rows: [],
    hasMore: false,
    pendingCount: 0,
    inventoryRemark: '',
    showRemark: false,
    inventoryUser: ''
  },

  onLoad(options = {}) {
    if (!auth.requireLogin()) return;
    const workshopCode = inventoryOperationWorkshop(auth, decodeQueryValue(options.workshopCode));
    const workshopName = inventoryWorkshopName(workshopCode);
    if (!workshopName) {
      this.setData({ isLoading: false, isReadOnly: true });
      wx.showToast({ title: '请先选择所属车间再盘点', icon: 'none' });
      wx.navigateBack({ fail: () => wx.redirectTo({ url: '/pages/filter/filter' }) });
      return;
    }
    const user = auth.getUser();
    const filterParams = {
      workshopCode,
      workshop: decodeQueryValue(options.workshop || '全部'),
      shelf: decodeQueryValue(options.shelf || '全部'),
      layer: decodeQueryValue(options.layer || '全部'),
      status: decodeQueryValue(options.status || '未盘点')
    };
    const canSubmitInventory = auth.canSubmitInventory();
    this.setData({
      filterParams,
      workshopName,
      quLedger: usesTextPartLocation(workshopCode),
      canSubmitInventory,
      isReadOnly: filterParams.status === '已盘点' || !canSubmitInventory,
      inventoryUser: user?.displayName || user?.username || ''
    });
    return this.loadInventoryData();
  },

  onUnload() {
    this.disposed = true;
  },

  async todayCompletedIds() {
    const date = dateToYMD(new Date());
    const { workshopCode } = this.data.filterParams;
    try {
      const res = await api.getInventoryOrders({ date, limit: 200, workshopCode });
      const ids = new Set();
      for (const order of res.data || []) {
        if (!['已完成', '已通过'].includes(order.approveStatus)) continue;
        const rows = order.inventoryAllList?.length ? order.inventoryAllList : order.abnormalList || [];
        for (const row of rows) {
          if (row.partId != null) ids.add(String(row.partId));
        }
      }
      return ids;
    } catch (error) {
      if (error.staleSession) throw error;
      console.warn('当日盘点单读取失败', error);
      return new Set();
    }
  },

  buildQueryParams(page) {
    const { workshopCode, workshop = '全部', shelf = '全部', layer = '全部', status } = this.data.filterParams;
    const params = { workshopCode, page, pageSize: 200, sort: 'codeAsc' };
    if (!usesTextPartLocation(workshopCode)) {
      if (workshop !== '全部') params.warehouseAreaName = workshop;
      if (shelf !== '全部') params.shelf = shelf === '未指定' ? '__EMPTY__' : shelf.replace('号', '');
      if (layer !== '全部') params.layer = layer === '未指定' ? '__EMPTY__' : layer.replace('层', '');
    }
    if (status === '已盘点') params.inventoryStatus = 'completed';
    if (status === '未盘点') params.inventoryStatus = 'uncompleted';
    return params;
  },

  async loadInventoryData() {
    const { workshopCode } = this.data.filterParams;
    if (!workshopCode) return;
    this.setData({ isLoading: true, loadError: '' });
    try {
      const completedIds = await this.todayCompletedIds();
      if (this.disposed) return;
      const entries = new Map();
      let loaded = 0;
      for (let page = 1; page <= 100; page++) {
        const res = await api.getParts(this.buildQueryParams(page));
        if (this.disposed) return;
        const rows = res.data || [];
        for (const item of rows) {
          const id = String(item._id);
          if (entries.has(id)) continue;
          const snapshotStock = Number(item.totalStock) || 0;
          const completed = ['已完成', '已盘点'].includes(item.inventoryStatus) || completedIds.has(id);
          entries.set(id, {
            _id: id,
            workshopCode: item.workshopCode || workshopCode,
            materialCode: item.materialCode,
            materialDesc: item.materialDesc,
            spec: item.spec,
            locationDisplay: displayLocation({ ...item, workshopCode: item.workshopCode || workshopCode }),
            shelf: item.shelf,
            layer: item.layer,
            unit: item.unit || '个',
            snapshotStock,
            completed,
            bookStock: String(snapshotStock),
            actualStock: '',
            differenceReason: '',
            difference: null
          });
        }
        loaded += rows.length;
        if (!rows.length || loaded >= Number(res.total || 0)) break;
      }
      this.entries = entries;
      this.visibleLimit = INITIAL_LIST_SIZE;
      this.renderRows();
    } catch (error) {
      if (!error.staleSession && !this.disposed) {
        this.setData({ loadError: error.message || '盘点列表读取失败' });
      }
    } finally {
      if (!this.disposed) this.setData({ isLoading: false });
    }
  },

  retryLoad() {
    if (!this.data.isLoading) return this.loadInventoryData();
  },

  onSearch(e) {
    this.visibleLimit = INITIAL_LIST_SIZE;
    this.renderRows(e.detail.value || '');
  },

  onReachBottom() {
    if (!this.data.hasMore) return;
    this.visibleLimit += INITIAL_LIST_SIZE;
    this.renderRows();
  },

  renderRows(searchKeyword = this.data.searchKeyword) {
    const query = searchKeyword.trim().toLowerCase();
    const rows = [...(this.entries?.values() || [])].filter(row => {
      if (this.data.filterParams.status === '未盘点' && row.completed) return false;
      return [row.materialCode, row.materialDesc, row.spec, row.locationDisplay]
        .some(value => String(value ?? '').toLowerCase().includes(query));
    });
    this.setData({
      searchKeyword,
      rows: rows.slice(0, this.visibleLimit || INITIAL_LIST_SIZE),
      hasMore: rows.length > this.visibleLimit,
      pendingCount: this.pendingRows().length
    });
  },

  pendingRows() {
    return [...(this.entries?.values() || [])].filter(row => !row.completed && !isEmptyValue(row.actualStock));
  },

  onCountInput(e) {
    this.updateRow(e.currentTarget.dataset.id, 'actualStock', e.detail.value);
  },

  onLedgerField(e) {
    const { id, field } = e.currentTarget.dataset;
    if (this.data.quLedger && ['bookStock', 'differenceReason'].includes(field)) {
      this.updateRow(id, field, e.detail.value);
    }
  },

  updateRow(id, field, value) {
    if (!auth.requireInventorySubmit() || this.data.isReadOnly || this.data.isSubmitting) return;
    const row = this.entries?.get(String(id));
    if (!row || row.completed) return;
    row[field] = String(value ?? '');
    row.difference = ledgerDifference(row, this.data.quLedger);
    const index = this.data.rows.findIndex(item => item._id === row._id);
    const update = { pendingCount: this.pendingRows().length };
    if (index !== -1) {
      update['rows[' + index + '].' + field] = row[field];
      update['rows[' + index + '].difference'] = row.difference;
    }
    this.setData(update);
  },

  toggleRemark() {
    if (!this.data.isReadOnly && !this.data.isSubmitting) this.setData({ showRemark: !this.data.showRemark });
  },

  onRemarkInput(e) {
    this.setData({ inventoryRemark: e.detail.value || '' });
  },

  async saveInventory() {
    if (!auth.requireInventorySubmit() || this.data.isReadOnly || this.data.isSubmitting || this.data.isLoading) return;
    const pending = this.pendingRows();
    if (!pending.length) return;
    const { inventoryUser, quLedger, filterParams } = this.data;
    if (pending.length > MAX_BATCH_SIZE) {
      wx.showToast({ title: '单次盘点最多保存 2000 项', icon: 'none' });
      return;
    }
    if (pending.some(row => row.workshopCode !== filterParams.workshopCode)) {
      wx.showToast({ title: '盘点范围包含其他车间，请重新筛选', icon: 'none' });
      return;
    }
    const inventoryAllList = [];
    for (const row of pending) {
      const label = row.materialCode || row.materialDesc || '备件';
      const actualStock = countQuantity(row.actualStock, quLedger);
      const bookStock = quLedger ? countQuantity(row.bookStock, true) : row.snapshotStock;
      const differenceReason = row.differenceReason.trim();
      if (actualStock === null || bookStock === null) {
        wx.showToast({ title: label + (quLedger ? '请填写有效的非负整数' : '请填写有效的实盘数量'), icon: 'none' });
        return;
      }
      if (quLedger && actualStock !== bookStock && !differenceReason) {
        wx.showToast({ title: '请填写' + label + '的差异原因', icon: 'none' });
        return;
      }
      inventoryAllList.push({
        partId: row._id,
        partName: row.materialDesc,
        materialCode: row.materialCode,
        sysStock: String(row.snapshotStock) + row.unit,
        sysStockNum: row.snapshotStock,
        snapshotStock: row.snapshotStock,
        sysStockUnit: row.unit,
        shelf: row.shelf,
        layer: row.layer,
        checkStatus: actualStock === bookStock ? '正常' : '异常',
        actualStock,
        ...(quLedger ? { bookStock, differenceReason: actualStock === bookStock ? '' : differenceReason } : {})
      });
    }
    const abnormalList = quLedger ? [] : inventoryAllList
      .filter(item => Math.abs(item.actualStock - item.snapshotStock) > 1e-9)
      .map(item => ({ ...item, actualStockWithUnit: String(item.actualStock) + item.sysStockUnit }));
    this.setData({ isSubmitting: true });
    try {
      await api.createInventoryOrder({
        inventoryNo: 'INV-' + Date.now(),
        inventoryDate: dateToYMD(new Date()),
        workshopCode: filterParams.workshopCode,
        filterParams: quLedger ? { ...filterParams, quLedger: true } : filterParams,
        inventoryAllList,
        abnormalList,
        inventoryUser,
        inventoryRemark: this.data.inventoryRemark.trim()
      });
      if (this.disposed) return;
      for (const row of pending) row.completed = true;
      this.setData({ showRemark: false, inventoryRemark: '' });
      this.renderRows();
      wx.showToast({ title: '已保存 ' + pending.length + ' 项', icon: 'success' });
    } catch (error) {
      if (!error.staleSession && !this.disposed) {
        wx.showToast({ title: error.message || '保存失败，请重试', icon: 'none' });
      }
    } finally {
      if (!this.disposed) this.setData({ isSubmitting: false });
    }
  }
});
