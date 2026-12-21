const api = require('../../services/api.js');
const auth = require('../../services/auth.js');
const { inventoryWorkshops, inventoryOperationWorkshop } = require('../../services/inventory-display.js');

function initialStockError(value, usesWarehouseArea) {
  const text = String(value ?? '').trim();
  const stock = Number(text);
  if (!usesWarehouseArea && ((text && !/^\d+$/.test(text)) || stock > 2147483647)) {
    return '制曲初始库存须为 0 至 2147483647 的整数';
  }
  return Number.isFinite(stock) && stock >= 0 ? '' : '请输入有效的非负库存量';
}

function locationNumber(value, max, label) {
  const text = String(value ?? '').trim();
  const number = Number(text);
  if (!/^\d+$/.test(text) || number < 1 || number > max) {
    throw new Error(`${label}须为 1 至 ${max} 的整数`);
  }
  return number;
}

Page({
  data: {
    part: {},
    isLoading: false,
    areas: [],
    shelvesByArea: {},
    layersByAreaShelf: {},
    areaOptions: [],
    selectedAreaIndex: 0,
    selectedArea: '',
    shelfOptions: [],
    selectedShelfIndex: 0,
    selectedShelf: '',
    layerOptions: [],
    selectedLayerIndex: 0,
    selectedLayer: '',
    showAddModal: false,
    addType: '',
    addValue: '',
    locationTypeOptions: ['标准货架库位', '自由位置说明'],
    locationTypeIndex: 0,
    partTypeOptions: ['易损件', '质保件'],
    partTypeIndex: 0,
    currentStep: 1,
    existingMaterialHint: '',
    workshops: inventoryWorkshops,
    workshopNames: inventoryWorkshops.map(workshop => workshop.name),
    workshopIndex: 0,
    selectedWorkshopCode: 'raw_grain',
    selectedWorkshopName: '原粮车间',
    isAdmin: false,
    usesWarehouseArea: true
  },

  onLoad(options = {}) {
    if (!auth.requireLogin({ editor: true, inventory: true })) return;
    const user = auth.getUser();
    const initialCode = inventoryOperationWorkshop(auth, options.workshopCode, 'raw_grain');
    const workshopIndex = Math.max(this.data.workshops.findIndex(item => item.code === initialCode), 0);
    const workshop = this.data.workshops[workshopIndex];
    this.setData({
      isAdmin: user?.role === 'admin',
      workshopIndex,
      selectedWorkshopCode: workshop.code,
      selectedWorkshopName: workshop.name,
      usesWarehouseArea: workshop.code !== 'qu_making',
      locationTypeIndex: workshop.code === 'qu_making' ? 1 : 0
    });
    this.loadLocationData();
  },

  onUnload() {
    this.unloaded = true;
    this.locationRequest = (this.locationRequest || 0) + 1;
    clearTimeout(this.successTimer);
  },

  onWorkshopChange(e) {
    if (!this.data.isAdmin) return;
    const workshopIndex = Number(e.detail.value) || 0;
    const workshop = this.data.workshops[workshopIndex];
    if (!workshop || workshop.code === this.data.selectedWorkshopCode) return;
    this.setData({
      workshopIndex,
      selectedWorkshopCode: workshop.code,
      selectedWorkshopName: workshop.name,
      usesWarehouseArea: workshop.code !== 'qu_making',
      locationTypeIndex: workshop.code === 'qu_making' ? 1 : 0,
      areas: [],
      areaOptions: [],
      selectedAreaIndex: 0,
      selectedArea: '',
      shelfOptions: [],
      selectedShelfIndex: 0,
      selectedShelf: '',
      layerOptions: [],
      selectedLayerIndex: 0,
      selectedLayer: '',
      existingMaterialHint: '',
      'part.warehouseArea': '',
      'part.locationNote': '',
      'part.position': '',
      'part.location': ''
    });
    this.loadLocationData();
  },

  async checkMaterialCode() {
    const code = String(this.data.part.materialCode || '').trim();
    if (!code) return;
    const workshopCode = this.data.selectedWorkshopCode;
    const isCurrent = () => !this.unloaded && workshopCode === this.data.selectedWorkshopCode && code === String(this.data.part.materialCode || '').trim();
    try {
      const res = await api.getParts({
        page: 1,
        pageSize: 20,
        searchKeyword: code,
        workshopCode,
        sort: 'codeAsc'
      });
      if (!isCurrent()) return;
      const existing = (res.data || []).find(item => String(item.materialCode || '').trim() === code);
      const nextAction = workshopCode === 'qu_making' ? '请在网页版修改原库存记录。' : '请核对物料和库位后再提交。';
      this.setData({ existingMaterialHint: existing ? `该编码已存在：${existing.materialDesc}。${nextAction}` : '' });
    } catch (_) {if (_?.staleSession || !isCurrent()) return;
      this.setData({ existingMaterialHint: '' });
    }
  },

  nextStep() {
    const { currentStep, part, selectedArea, selectedShelf, selectedLayer, locationTypeIndex, usesWarehouseArea } = this.data;
    if (currentStep === 1 && (!(part.materialCode || '').trim() || !(part.materialDesc || '').trim())) {
      wx.showToast({ title: '请先填写物料编码和描述', icon: 'none' });
      return;
    }
    if (currentStep === 1) {
      const error = initialStockError(part.totalStock, usesWarehouseArea);
      if (error) {
        wx.showToast({ title: error, icon: 'none' });
        return;
      }
    }
    if (currentStep === 2 && usesWarehouseArea) {
      const freeText = locationTypeIndex === 1;
      if (!selectedArea || (!freeText && (!selectedShelf || !selectedLayer)) || (freeText && !(part.locationNote || '').trim())) {
        wx.showToast({ title: '请完善存放位置信息', icon: 'none' });
        return;
      }
    }
    this.setData({ currentStep: Math.min(currentStep + 1, 3) });
    wx.pageScrollTo({ scrollTop: 0, duration: 200 });
  },

  previousStep() {
    this.setData({ currentStep: Math.max(this.data.currentStep - 1, 1) });
    wx.pageScrollTo({ scrollTop: 0, duration: 200 });
  },

  async loadLocationData() {
    const request = this.locationRequest = (this.locationRequest || 0) + 1;
    if (!this.data.usesWarehouseArea) return;
    try {
      const res = await api.getFilters({ workshopCode: this.data.selectedWorkshopCode });
      if (request !== this.locationRequest) return;
      
      if (res.success && res.data) {
        const { areas, shelfMap, layerMap } = res.data;
        
        const shelvesByArea = {};
        const layersByAreaShelf = {};
        
        areas.forEach(area => {
          shelvesByArea[area] = shelfMap[area] || [];
          layersByAreaShelf[area] = {};
          (shelfMap[area] || []).forEach(shelf => {
            layersByAreaShelf[area][shelf] = layerMap[area]?.[shelf] || [];
          });
        });
        
        this.setData({
          areas: areas || [],
          shelvesByArea: shelvesByArea,
          layersByAreaShelf: layersByAreaShelf,
          areaOptions: ['请选择', ...(areas || [])],
          selectedAreaIndex: 0
        });
      }
    } catch (err) {if (err?.staleSession || request !== this.locationRequest) return;
      console.error('加载位置数据失败：', err);
      wx.showToast({ title: '加载位置数据失败', icon: 'none' });
    }
  },

  onAreaChange(e) {
    const index = e.detail.value;
    const area = this.data.areaOptions[index];

    if (area === '请选择') {
      this.setData({
        selectedAreaIndex: index,
        selectedArea: '',
        'part.warehouseArea': '',
        shelfOptions: ['请选择'],
        selectedShelfIndex: 0,
        selectedShelf: '',
        layerOptions: ['请选择'],
        selectedLayerIndex: 0,
        selectedLayer: ''
      });
      return;
    }

    const shelves = this.data.shelvesByArea[area] || [];

    this.setData({
      selectedAreaIndex: index,
      selectedArea: area,
      'part.warehouseArea': '',
      shelfOptions: ['请选择', ...shelves],
      selectedShelfIndex: 0,
      selectedShelf: '',
      layerOptions: ['请选择'],
      selectedLayerIndex: 0,
      selectedLayer: ''
    });
  },

  onShelfChange(e) {
    const index = e.detail.value;
    const shelf = this.data.shelfOptions[index];
    
    if (shelf === '请选择') {
      this.setData({
        selectedShelfIndex: index,
        selectedShelf: '',
        layerOptions: ['请选择'],
        selectedLayerIndex: 0,
        selectedLayer: ''
      });
      return;
    }
    
    const layers = this.data.layersByAreaShelf[this.data.selectedArea]?.[shelf] || [];
    
    this.setData({
      selectedShelfIndex: index,
      selectedShelf: shelf,
      layerOptions: ['请选择', ...layers],
      selectedLayerIndex: 0,
      selectedLayer: ''
    });
  },

  onLayerChange(e) {
    const index = e.detail.value;
    const layer = this.data.layerOptions[index];
    
    this.setData({
      selectedLayerIndex: index,
      selectedLayer: layer === '请选择' ? '' : layer
    });
  },

  onInputChange(e) {
    const { field } = e.currentTarget.dataset;
    this.setData({
      [`part.${field}`]: e.detail.value,
      ...(field === 'materialCode' ? { existingMaterialHint: '' } : {})
    });
  },

  onLocationTypeChange(e) {
    this.setData({ locationTypeIndex: Number(e.detail.value) || 0 });
  },

  onPartTypeChange(e) {
    this.setData({ partTypeIndex: Number(e.detail.value) || 0 });
  },

  showAddModal(e) {
    const type = e.currentTarget.dataset.type;
    
    if (type === 'shelf' && !this.data.selectedArea) {
      wx.showToast({ title: '请先选择货区', icon: 'none' });
      return;
    }
    if (type === 'layer' && !this.data.selectedShelf) {
      wx.showToast({ title: '请先选择货架', icon: 'none' });
      return;
    }
    
    this.setData({
      showAddModal: true,
      addType: type,
      addValue: ''
    });
  },

  closeAddModal() {
    this.setData({
      showAddModal: false,
      addType: '',
      addValue: ''
    });
  },

  onAddInputChange(e) {
    this.setData({
      addValue: e.detail.value
    });
  },

  confirmAdd() {
    const { addType, addValue, selectedArea, selectedShelf } = this.data;
    
    if (!addValue || !addValue.trim()) {
      wx.showToast({ title: '请输入内容', icon: 'none' });
      return;
    }
    
    let value = addValue.trim();
    if (addType === 'shelf' || addType === 'layer') {
      try {
        const shelf = addType === 'shelf';
        value = String(locationNumber(value, shelf ? 99 : 4, shelf ? '货架' : '层数'));
      } catch (error) {
        wx.showToast({ title: error.message, icon: 'none' });
        return;
      }
    }
    
    if (addType === 'area') {
      if (this.data.areas.includes(value)) {
        wx.showToast({ title: '该货区已存在', icon: 'none' });
        return;
      }
      
      const newAreas = [...this.data.areas, value];
      const newShelvesByArea = { ...this.data.shelvesByArea, [value]: [] };
      const newLayersByAreaShelf = { ...this.data.layersByAreaShelf, [value]: {} };
      
      this.setData({
        areas: newAreas,
        areaOptions: ['请选择', ...newAreas],
        shelvesByArea: newShelvesByArea,
        layersByAreaShelf: newLayersByAreaShelf,
        selectedArea: value,
        selectedAreaIndex: newAreas.indexOf(value) + 1,
        'part.warehouseArea': '',
        shelfOptions: ['请选择'],
        selectedShelf: '',
        selectedShelfIndex: 0,
        layerOptions: ['请选择'],
        selectedLayer: '',
        selectedLayerIndex: 0,
        showAddModal: false,
        addValue: ''
      });
      
      wx.showToast({ title: '已加入本次录入', icon: 'success' });
      
    } else if (addType === 'shelf') {
      const displayValue = value + '号';
      if (this.data.shelvesByArea[selectedArea].includes(displayValue)) {
        wx.showToast({ title: '该货架已存在', icon: 'none' });
        return;
      }
      
      const newShelves = [...this.data.shelvesByArea[selectedArea], displayValue].sort((a, b) => {
        return Number(a.replace('号', '')) - Number(b.replace('号', ''));
      });
      
      const newShelvesByArea = {
        ...this.data.shelvesByArea,
        [selectedArea]: newShelves
      };
      
      const newLayersByAreaShelf = {
        ...this.data.layersByAreaShelf,
        [selectedArea]: {
          ...this.data.layersByAreaShelf[selectedArea],
          [displayValue]: []
        }
      };
      
      this.setData({
        shelvesByArea: newShelvesByArea,
        shelfOptions: ['请选择', ...newShelves],
        layersByAreaShelf: newLayersByAreaShelf,
        selectedShelf: displayValue,
        selectedShelfIndex: newShelves.indexOf(displayValue) + 1,
        layerOptions: ['请选择'],
        selectedLayer: '',
        selectedLayerIndex: 0,
        showAddModal: false,
        addValue: ''
      });
      
      wx.showToast({ title: '货架添加成功', icon: 'success' });
      
    } else if (addType === 'layer') {
      const displayValue = value + '层';
      if (this.data.layersByAreaShelf[selectedArea][selectedShelf].includes(displayValue)) {
        wx.showToast({ title: '该层数已存在', icon: 'none' });
        return;
      }
      
      const newLayers = [...this.data.layersByAreaShelf[selectedArea][selectedShelf], displayValue].sort((a, b) => {
        return Number(a.replace('层', '')) - Number(b.replace('层', ''));
      });
      
      const newLayersByAreaShelf = {
        ...this.data.layersByAreaShelf,
        [selectedArea]: {
          ...this.data.layersByAreaShelf[selectedArea],
          [selectedShelf]: newLayers
        }
      };
      
      this.setData({
        layersByAreaShelf: newLayersByAreaShelf,
        layerOptions: ['请选择', ...newLayers],
        selectedLayer: displayValue,
        selectedLayerIndex: newLayers.indexOf(displayValue) + 1,
        showAddModal: false,
        addValue: ''
      });
      
      wx.showToast({ title: '层数添加成功', icon: 'success' });
    }
  },

  async submitAdd() {
    if (this.data.isLoading || !auth.requireWrite()) return;
    const { part, selectedArea, selectedShelf, selectedLayer } = this.data;
    
    if (!part.materialDesc || !part.materialDesc.trim()) {
      wx.showToast({ title: '请输入物料描述', icon: 'none' });
      return;
    }
    
    if (!part.materialCode || !part.materialCode.trim()) {
      wx.showToast({ title: '请输入物料编码', icon: 'none' });
      return;
    }

    const usesWarehouseArea = this.data.usesWarehouseArea;
    const isFreeTextLocation = !usesWarehouseArea || this.data.locationTypeIndex === 1;
    if (usesWarehouseArea && (!selectedArea || (!isFreeTextLocation && (!selectedShelf || !selectedLayer)))) {
      wx.showToast({ title: isFreeTextLocation ? '请选择货区' : '请选择完整的货区、货架和层数', icon: 'none' });
      return;
    }
    if (usesWarehouseArea && isFreeTextLocation && !(part.locationNote || '').trim()) {
      wx.showToast({ title: '请输入具体存放位置', icon: 'none' });
      return;
    }

    const stockError = initialStockError(part.totalStock, usesWarehouseArea);
    if (stockError) {
      wx.showToast({ title: stockError, icon: 'none' });
      return;
    }
    
    this.setData({ isLoading: true });

    let saved = false;
    try {
      const shelf = isFreeTextLocation ? null : locationNumber(selectedShelf.replace(/号$/, ''), 99, '货架');
      const layer = isFreeTextLocation ? null : locationNumber(selectedLayer.replace(/层$/, ''), 4, '层数');
      const position = isFreeTextLocation || !String(part.position ?? '').trim() ? null : locationNumber(part.position, 2, '方位');
      const location = isFreeTextLocation || !String(part.location ?? '').trim() ? null : locationNumber(part.location, 99, '货位');
      const locationCode = position === null || location === null
        ? null : `${String(shelf).padStart(2, '0')}${position}${layer}${String(location).padStart(2, '0')}`;
      
      const newPart = {
        workshopCode: this.data.selectedWorkshopCode,
        materialCode: part.materialCode.trim(),
        materialDesc: part.materialDesc.trim(),
        totalStock: Number(String(part.totalStock ?? '').trim()),
        shelf,
        position,
        layer,
        location,
        locationCode,
        unit: (usesWarehouseArea && part.unit) || '个',
        maxStock: part.maxStock === undefined || part.maxStock === '' ? null : Number(part.maxStock),
        reorderPoint: part.reorderPoint === undefined || part.reorderPoint === '' ? null : Number(part.reorderPoint),
        price: part.price === undefined || part.price === '' ? null : Number(part.price),
        partType: this.data.partTypeOptions[this.data.partTypeIndex],
        usageDescription: (part.usageDescription || '').trim(),
        warehouseArea: usesWarehouseArea ? (String(part.warehouseArea || '').trim() || selectedArea) : '',
        warehouseAreaName: usesWarehouseArea ? (selectedArea || '') : '',
        locationType: isFreeTextLocation ? 'free_text' : 'shelf',
        locationNote: isFreeTextLocation ? String(part.locationNote || '').trim() : '',
        remark: part.remark || ''
      };

      if ([newPart.maxStock, newPart.reorderPoint, newPart.price].some(value => value !== null && (!Number.isFinite(value) || value < 0))) {
        throw new Error('储备、订购点和单价必须是非负数');
      }
      if (newPart.maxStock !== null && newPart.reorderPoint !== null && newPart.reorderPoint > newPart.maxStock) {
        throw new Error('订购点不能高于最高储备');
      }
      
      const res = await api.addPart(newPart);
      if (this.unloaded) return;
      
      if (res.success) {
        saved = true;
        wx.showToast({ title: '添加成功', icon: 'success' });
        this.successTimer = setTimeout(() => {
          wx.navigateBack({ fail: () => wx.reLaunch({ url: '/pages/home/home' }) });
        }, 1500);
      } else {
        wx.showToast({ title: res.msg || '添加失败', icon: 'none' });
      }
    } catch (err) {if (err?.staleSession || this.unloaded) return;
      console.error('添加失败：', err);
      wx.showToast({ title: err.message || '添加失败', icon: 'none' });
    } finally {
      if (!saved && !this.unloaded) this.setData({ isLoading: false });
    }
  }
});
