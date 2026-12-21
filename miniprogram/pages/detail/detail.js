const api = require('../../services/api.js');
const auth = require('../../services/auth.js');
const { usesTextPartLocation, textPartLocation } = require('../../services/inventory-display.js');

function locationDisplay(part) {
  if (usesTextPartLocation(part.workshopCode)) return textPartLocation(part);
  if (part.locationType === 'free_text') return [part.warehouseAreaName, part.locationNote].filter(Boolean).join(' · ');
  const shelf = [part.shelf && part.shelf + '号架', part.layer && part.layer + '层'].filter(Boolean).join(' · ');
  return [part.warehouseAreaName, part.locationCode || shelf].filter(Boolean).join(' · ');
}

function stockText(value, unit) {
  return value == null || value === '' ? '' : value + ' ' + unit;
}

Page({
  data: { part: null },

  onLoad(options) {
    if (!auth.requireLogin()) return;
    if (options.id) {
      this.fetchPartByID(options.id);
      return;
    }
    wx.showToast({ title: '未获取到备件ID', icon: 'none' });
    setTimeout(() => wx.navigateBack(), 1500);
  },

  fetchPartByID(id) {
    return api.getPart(id).then(({ data }) => {
      if (!data) {
        wx.showToast({ title: '未找到该备件', icon: 'none' });
        wx.navigateBack();
        return;
      }
      const unit = data.unit || '个';
      this.setData({
        part: {
          ...data,
          unit,
          usesTextLocation: usesTextPartLocation(data.workshopCode),
          locationDisplay: locationDisplay(data),
          remark: String(data.remark || '').trim(),
          priceText: data.price != null && (Number(data.priceIsExplicit) === 1 || !usesTextPartLocation(data.workshopCode) || Number(data.price) > 0) ? data.price + ' 元' : '',
          maxStockText: stockText(data.maxStock, unit),
          reorderPointText: stockText(data.reorderPoint, unit)
        }
      });
    }).catch(error => {
      if (error?.staleSession) return;
      console.error('获取详情失败', error);
      wx.showToast({ title: '加载失败', icon: 'none' });
      wx.navigateBack();
    });
  }
});
