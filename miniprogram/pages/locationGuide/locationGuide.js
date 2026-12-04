const auth = require('../../services/auth.js');
const { inventoryWorkshop } = require('../../services/inventory-display.js');

Page({
  data: {
    allowed: false,
    showPreview: false,
    currentIndex: 0,
    currentTitle: '货架位置图'
  },

  onLoad(options = {}) {
    this.requestedWorkshop = options.workshopCode || 'raw_grain';
  },

  onShow() {
    const allowed = auth.requireLogin() && inventoryWorkshop(auth, this.requestedWorkshop) === 'raw_grain';
    this.setData({ allowed, showPreview: false });
  },

  previewImage(e) {
    if (!this.data.allowed) return;
    const index = e.currentTarget.dataset.index;
    const titles = ['货架位置图', '物料信息说明书'];
    this.setData({
      showPreview: true,
      currentIndex: index,
      currentTitle: titles[index]
    });
  },

  onSwiperChange(e) {
    const index = e.detail.current;
    const titles = ['货架位置图', '物料信息说明书'];
    this.setData({
      currentIndex: index,
      currentTitle: titles[index]
    });
  },

  closePreview() {
    this.setData({
      showPreview: false
    });
  },

  doNothing() {}
});
