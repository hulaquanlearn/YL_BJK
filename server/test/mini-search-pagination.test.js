const test = require('node:test');
const assert = require('node:assert/strict');

function prepareInventoryPage(t) {
  const file = require.resolve('../../miniprogram/pages/index/index.js');
  const previousPage = global.Page;
  const previousWx = global.wx;
  const requests = [];
  let refreshesStopped = 0;
  let definition;

  global.Page = page => { definition = page; };
  global.wx = {
    getStorageSync: key => key.endsWith('token') ? 'synthetic-token' : { role: 'qu_making' },
    request: options => requests.push(options),
    showToast() {},
    stopPullDownRefresh() { refreshesStopped++; }
  };
  t.after(() => {
    if (previousPage === undefined) delete global.Page;
    else global.Page = previousPage;
    if (previousWx === undefined) delete global.wx;
    else global.wx = previousWx;
    delete require.cache[file];
  });
  delete require.cache[file];
  require(file);

  const page = {
    ...definition,
    data: { ...structuredClone(definition.data), pageSize: 1 },
    setData(values, callback) { Object.assign(this.data, values); callback?.(); }
  };

  function nextRequest(keyword, number) {
    const request = requests.shift();
    assert.ok(request, `expected inventory request for ${keyword}, page ${number}`);
    const url = new URL(request.url);
    assert.match(url.pathname, /\/parts$/);
    assert.equal(url.searchParams.get('searchKeyword') || '', keyword);
    assert.equal(url.searchParams.get('page'), String(number));
    return request;
  }

  async function reply(request, part, total = 2) {
    request.success({ statusCode: 200, data: { success: true, data: [part], total } });
    await new Promise(setImmediate);
  }

  return { page, nextRequest, reply, stoppedRefreshes: () => refreshesStopped };
}

test('小程序备件列表触底沿用已提交的关键词，重新查询从第一页开始', async t => {
  const { page, nextRequest, reply } = prepareInventoryPage(t);
  page.onLoad({ keyword: encodeURIComponent(' A ') });
  await reply(nextRequest('A', 1), { _id: 'A1', totalStock: 0 });

  page.syncSearchKeyword({ detail: { value: 'B' } });
  page.onReachBottom();
  await reply(nextRequest('A', 2), { _id: 'A2', totalStock: 1, reorderPoint: 2 });
  assert.deepEqual(page.data.filteredParts.map(part => part._id), ['A1', 'A2']);
  assert.deepEqual(page.data.filteredParts.map(part => part.stockStatus), ['zero', 'low']);
  assert.equal(page.data.hasMoreData, false);

  const query = page.onSearch();
  await reply(nextRequest('B', 1), { _id: 'B1' }, 1);
  await query;
  assert.deepEqual(page.data.filteredParts.map(part => part._id), ['B1']);
  assert.equal(page.data.currentPage, 1);
});

test('旧关键词下一页晚到时不会进入新关键词的结果', async t => {
  const { page, nextRequest, reply } = prepareInventoryPage(t);
  page.onLoad({ keyword: 'A' });
  await reply(nextRequest('A', 1), { _id: 'A1' });
  page.onReachBottom();
  const oldPage = nextRequest('A', 2);

  page.syncSearchKeyword({ detail: { value: ' B ' } });
  const query = page.onSearch({ detail: { value: ' B ' } });
  await reply(nextRequest('B', 1), { _id: 'B1' }, 1);
  await query;
  await reply(oldPage, { _id: 'A2' });
  assert.deepEqual(page.data.filteredParts.map(part => part._id), ['B1']);
  assert.equal(page.data.currentPage, 1);
  assert.equal(page.data.isLoadingMore, false);
});

test('下拉刷新和分页重试不提交草稿，清除后回到无关键词的第一页', async t => {
  const { page, nextRequest, reply, stoppedRefreshes } = prepareInventoryPage(t);
  t.mock.method(console, 'error', () => {});
  page.onLoad({ keyword: 'A' });
  await reply(nextRequest('A', 1), { _id: 'A1' });
  page.syncSearchKeyword({ detail: { value: 'B' } });

  const refresh = page.onPullDownRefresh();
  await reply(nextRequest('A', 1), { _id: 'A1' });
  await refresh;
  assert.equal(stoppedRefreshes(), 1);
  assert.equal(page.data.searchKeyword, 'B');

  page.onReachBottom();
  nextRequest('A', 2).fail({ errMsg: 'request:fail timeout' });
  await new Promise(setImmediate);
  assert.equal(page.data.loadError, true);
  const retry = page.retryParts();
  await reply(nextRequest('A', 2), { _id: 'A2' });
  await retry;
  assert.deepEqual(page.data.filteredParts.map(part => part._id), ['A1', 'A2']);

  const clear = page.clearSearch();
  await reply(nextRequest('', 1), { _id: 'all1' });
  await clear;
  assert.deepEqual(page.data.filteredParts.map(part => part._id), ['all1']);
  assert.equal(page.data.searchKeyword, '');
  assert.equal(page.data.appliedSearchKeyword, '');
});
