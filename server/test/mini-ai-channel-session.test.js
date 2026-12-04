const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

test('mini assistant discards stale answers and server context after account switch', async () => {
  let user = { id: 1, role: 'admin', username: 'admin' };
  let token = 'first';
  let page;
  const pending = [];
  const auth = {
    getUser: () => user,
    getToken: () => token,
    isAdmin: () => user?.role === 'admin',
    requireLogin: () => true,
    isRawEmployee: () => user?.role === 'viewer' && user.staffWorkshopCode === 'raw_grain'
  };
  const api = {
    inquire: request => new Promise(resolve => pending.push({ request, resolve }))
  };
  const context = {
    Page: value => { page = value; },
    require: name => name.endsWith('/api.js') ? api
      : name.endsWith('/auth.js') ? auth
      : name.endsWith('/inventory-display.js') ? require('../../miniprogram/services/inventory-display.js') : {},
    wx: { showToast() {} }
  };
  const file = path.join(__dirname, '../../miniprogram/pages/aiAgent/aiAgent.js');
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), context);
  page.data = structuredClone(page.data);
  page.setData = patch => Object.assign(page.data, patch);
  page.onShow();

  page.data.userQuestion = 'AGV怎么排查';
  const first = page.callAi();
  assert.equal(pending[0].request.context, undefined);
  pending[0].resolve({ data: { kind: 'maintenance', answer: 'AGV资料', context: { marker: 'first-answer' },
    ai: { label: 'DeepSeek', model: 'deepseek-flash' } } });
  await first;
  assert.equal(page.data.resultSource, '工程知识库');
  page.data.userQuestion = '有图吗';
  const stale = page.callAi();
  assert.equal(pending[1].request.context.marker, 'first-answer');

  user = { id: 2, role: 'viewer', username: 'viewer', workshopCode: 'qu_making' };
  token = 'second';
  page.onShow();
  assert.equal(page.data.resultText, '');
  assert.equal(page.data.canReadKnowledge, true);
  page.data.userQuestion = '查库存';
  const current = page.callAi();
  assert.equal(pending[2].request.context, undefined);

  pending[1].resolve({ data: { kind: 'maintenance', answer: '旧账号的资料', context: { marker: 'old' } } });
  await stale;
  assert.equal(page.data.resultText, '');
  assert.equal(page.data.isLoading, true);

  pending[2].resolve({ data: { kind: 'inventory', answer: '当前账号的库存', context: { marker: 'current' } } });
  await current;
  assert.equal(page.data.resultText, '当前账号的库存');

  page.clearChatHistory();
  page.data.userQuestion = '查备件';
  const fresh = page.callAi();
  assert.equal(pending[3].request.context, undefined);
  pending[3].resolve({ data: { kind: 'inventory', answer: '新查询' } });
  await fresh;
});
