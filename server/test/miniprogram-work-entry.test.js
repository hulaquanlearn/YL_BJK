const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');

const root = path.resolve(__dirname, '../../miniprogram');

function read(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), 'utf8');
}

function page(relativePath, { user, api = {}, baseUrl = 'https://czsdsg.cn/api' }) {
  const navigation = [];
  const titles = [];
  const appRequire = createRequire(path.join(root, relativePath));
  const auth = {
    requireLogin: () => Boolean(user),
    getUser: () => user,
    isAdmin: () => user?.role === 'admin',
    isViewer: () => user?.role === 'viewer',
    isRawEmployee: () => user?.role === 'viewer' && user.staffWorkshopCode === 'raw_grain',
    canEditAnyWorkshop: () => user?.role !== 'viewer',
    canReadInventoryOrders: () => user?.role !== 'viewer',
    canSubmitInventory: () => user?.role !== 'viewer'
  };
  let instance;
  vm.runInNewContext(read(relativePath), {
    require: name => {
      if (/services\/auth(?:\.js)?$/.test(name)) return auth;
      if (/services\/api(?:\.js)?$/.test(name)) return api;
      if (/\/config(?:\.js)?$/.test(name)) return { apiBaseUrl: baseUrl };
      return appRequire(name);
    },
    Page: registration => { instance = registration; },
    wx: {
      navigateTo: options => navigation.push(options.url),
      setNavigationBarTitle: options => titles.push(options.title)
    },
    console
  });
  instance.setData = values => Object.assign(instance.data, values);
  return { instance, navigation, titles };
}

test('小程序登录后使用备件首页，各类账号均可进入我的账号', () => {
  const app = JSON.parse(read('app.json'));
  assert.equal(app.pages[0], 'pages/login/login');
  assert.ok(app.pages.includes('pages/home/home'));
  assert.ok(app.pages.includes('pages/account/account'));
  assert.equal(app.pages.some(entry => entry.startsWith('pages/portal/')), false);
  assert.equal(fs.existsSync(path.join(root, 'pages/portal/portal.js')), false);
  assert.equal(fs.existsSync(path.join(root, 'services/work-features.js')), false);

  const roles = [
    { role: 'admin' }, { role: 'raw_grain' }, { role: 'qu_making' }, { role: 'brewing' },
    { role: 'viewer', staffWorkshopCode: 'raw_grain', staffPosition: 'employee' },
    { role: 'viewer', staffWorkshopCode: 'qu_making', staffPosition: 'group_leader' },
    { role: 'viewer' }
  ];
  for (const user of roles) {
    const { instance, navigation } = page('pages/home/home.js', {
      user,
      api: { getDashboard: async () => ({ data: {} }) }
    });
    instance.onShow();
    instance.openAccount();
    assert.deepEqual(navigation, ['/pages/account/account'], user.role);
  }
  assert.match(read('pages/home/home.wxml'), /\bbindtap="openAccount"/);
});

test('内嵌页只允许已登录用户打开固定的 HTTPS 3D 库位网页', () => {
  const user = { role: 'admin' };
  for (const feature of ['attendance', 'https://other.invalid', undefined]) {
    const { instance } = page('pages/webview/webview.js', { user });
    instance.onLoad({ feature });
    assert.equal(instance.data.src, '');
    assert.match(instance.data.error, /无权/);
  }
  const anonymous = page('pages/webview/webview.js', { user: null }).instance;
  anonymous.onLoad({ feature: 'warehouse3d' });
  assert.equal(anonymous.data.src, '');

  const insecure = page('pages/webview/webview.js', { user, baseUrl: 'http://czsdsg.cn/api' }).instance;
  insecure.onLoad({ feature: 'warehouse3d' });
  assert.equal(insecure.data.src, '');
  assert.match(insecure.data.error, /HTTPS/);

  const { instance, titles } = page('pages/webview/webview.js', { user });
  instance.onLoad({ feature: 'warehouse3d', token: 'synthetic-token', url: 'https://other.invalid' });
  assert.equal(instance.data.src, 'https://czsdsg.cn/warehouse-3d?mini=1&workshopCode=raw_grain');
  assert.deepEqual(titles, ['3D 库位']);
});

test('3D 库位首页入口和内嵌网页都遵循账号及车间范围', () => {
  const admin = { role: 'admin' };
  const { instance: home, navigation } = page('pages/home/home.js', { user: admin });
  home.data.workshopCode = 'brewing';
  home.gotoWarehouse3D();
  assert.deepEqual(navigation, ['/pages/webview/webview?feature=warehouse3d&workshopCode=brewing']);
  assert.match(read('pages/home/home.wxml'), /<view[^>]*class="tool-item(?: [^"]*)?"[^>]*bindtap="gotoWarehouse3D"/);

  const { instance: raw } = page('pages/webview/webview.js', {
    user: { role: 'viewer', staffWorkshopCode: 'raw_grain' }
  });
  raw.onLoad({ feature: 'warehouse3d', workshopCode: 'brewing' });
  assert.equal(raw.data.src, 'https://czsdsg.cn/warehouse-3d?mini=1&workshopCode=raw_grain');

  const unassigned = page('pages/webview/webview.js', { user: { role: 'viewer' } }).instance;
  unassigned.onLoad({ feature: 'warehouse3d', workshopCode: 'raw_grain' });
  assert.equal(unassigned.data.src, '');
  assert.match(unassigned.data.error, /分配所属车间/);

  const { instance: brewing } = page('pages/webview/webview.js', { user: admin });
  brewing.onLoad({ feature: 'warehouse3d', workshopCode: 'brewing' });
  assert.equal(brewing.data.src, 'https://czsdsg.cn/warehouse-3d?mini=1&workshopCode=brewing');

  const { instance: qu } = page('pages/webview/webview.js', { user: { role: 'qu_making' } });
  qu.onLoad({ feature: 'warehouse3d', workshopCode: 'qu_making' });
  assert.equal(qu.data.src, '');
  assert.match(qu.data.error, /文字库位/);
  qu.onLoad({ feature: 'warehouse3d', workshopCode: 'raw_grain' });
  assert.equal(qu.data.src, 'https://czsdsg.cn/warehouse-3d?mini=1&workshopCode=raw_grain');
});

test('3D 库位内嵌页区分网络异常和业务域名未放行，并可重试', () => {
  const { instance } = page('pages/webview/webview.js', { user: { role: 'viewer', staffWorkshopCode: 'raw_grain' } });
  instance.onLoad({ feature: 'warehouse3d' });
  instance.onError({ detail: { errMsg: 'net::ERR_CERT_DATE_INVALID', errCode: 123 } });
  assert.equal(instance.data.error, '网页加载失败');
  assert.match(instance.data.errorDetail, /ERR_CERT_DATE_INVALID/);
  assert.match(instance.data.errorDetail, /123/);
  instance.retry();
  assert.equal(instance.data.error, '');
  assert.equal(instance.data.errorDetail, '');
  instance.onError();
  assert.match(instance.data.errorDetail, /未返回具体错误/);
  instance.onError({ detail: { errMsg: 'web-view load failed due to not in domain list' } });
  assert.equal(instance.data.domainBlocked, true);
  assert.equal(instance.data.error, '网页域名尚未放行');
  assert.match(instance.data.errorDetail, /业务域名列表/);
  instance.retry();
  assert.equal(instance.data.domainBlocked, false);
  assert.equal(instance.data.src, 'https://czsdsg.cn/warehouse-3d?mini=1&workshopCode=raw_grain');
});
