const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

test('mini staff may submit a workshop count while part edits remain blocked', async () => {
  const calls = [];
  const modals = [];
  global.wx = {
    getStorageSync: key => key.endsWith('token') ? 'synthetic-token'
      : { role: 'viewer', workshopCode: 'raw_grain', staffPosition: 'group_leader' },
    showModal: options => modals.push(options),
    request: options => { calls.push(options); options.success({ statusCode: 201, data: { success: true } }); }
  };
  const root = path.resolve(__dirname, '../../miniprogram/services');
  const auth = require(path.join(root, 'auth.js'));
  const api = require(path.join(root, 'api.js'));
  function page(name) {
    let definition;
    global.Page = value => { definition = value; };
    const file = path.resolve(root, `../pages/${name}/${name}.js`);
    delete require.cache[require.resolve(file)];
    require(file);
    return { ...definition, data: structuredClone(definition.data),
      setData(values, callback) { Object.assign(this.data, values); callback?.(); } };
  }
  try {
    assert.equal(auth.canSubmitInventory(), true);
    const home = page('home');
    home.onShow();
    assert.equal(home.data.canSubmitInventory, true);
    const inventory = page('inventory');
    inventory.onLoad({ status: '未盘点' });
    assert.equal(inventory.data.isReadOnly, false);
    await api.getParts({ page: 1 });
    assert.ok(calls.some(call => /\/parts\?page=1$/.test(call.url)));
    assert.ok(calls.filter(call => /\/parts\?page=1$/.test(call.url)).every(call => !call.url.includes('workshopCode=')));
    await api.createInventoryOrder({ inventoryAllList: [] });
    assert.ok(calls.some(call => /\/inventory-orders$/.test(call.url) && call.method === 'POST'));
    await assert.rejects(api.addPart({}), { statusCode: 403 });
    assert.equal(calls.filter(call => call.method === 'POST').length, 1);
    assert.equal(modals.length, 0);
    const account = {role:'qu_making', featurePermissions:{'inventory-count':'read'}};
    wx.getStorageSync = key => key.endsWith('token') ? 'synthetic-token' : account;
    const pages = [];
    wx.navigateTo = ({url}) => pages.push(url);
    home.onShow();
    assert.equal(home.data.canSubmitInventory,false);
    assert.equal(home.data.canReadInventoryOrders,true);
    home.gotoCountRecords();
    assert.deepEqual(pages,['/pages/records/records?workshopCode=qu_making']);
    await api.getInventoryOrders({});
    await assert.rejects(api.createInventoryOrder({}), {statusCode:403});
    account.featurePermissions['inventory-count']='deny';
    assert.equal(auth.canReadInventoryOrders(),false);
    await assert.rejects(api.getInventoryOrders({}), {statusCode:403});
    account.featurePermissions={inventory:'read',statistics:'deny','intelligent-inquiry':'deny','warehouse-3d':'deny'};
    home.onShow();
    assert.equal(home.data.canEditParts,false);
    assert.equal(auth.canEditAnyWorkshop(),true);
    assert.equal(auth.canSubmitInventory(),true);
    assert.equal(home.data.canViewStats,false);
    assert.equal(home.data.canInquire,false);
    assert.equal(home.data.canViewWarehouse,false);
    home.gotoPartStats();home.gotoaiAgent();home.gotoWarehouse3D();
    assert.equal(pages.length,1);
    account.featurePermissions.inventory='deny';
    home.onShow();
    assert.equal(home.data.canViewStock,false);
    assert.equal(home.data.dashboardLoading,false);
    home.gotoPartList();home.gotoLowStock();
    assert.equal(pages.length,1);
    account.role='admin';
    account.featurePermissions['inventory-count']='deny';
    assert.equal(auth.canSubmitInventory(),true);
  } finally {
    delete global.wx;
    delete global.Page;
  }
});
