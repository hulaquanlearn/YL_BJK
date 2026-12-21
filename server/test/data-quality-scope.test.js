const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const utils = require('../src/utils');

function loadRoute(rows = [], connection = null) {
  const handlers = new Map();
  const queries = [];
  const router = Object.fromEntries(['get', 'post', 'patch', 'delete'].map(method => [method, (url, ...chain) => handlers.set(`${method} ${url}`, chain.at(-1))]));
  router.use = () => {};
  const multer = () => ({ single: () => () => {} });
  multer.memoryStorage = () => ({});
  const mocks = {
    '../business-order': require('../src/business-order'),
    express: { Router: () => router }, crypto: require('node:crypto'), path, multer,
    'read-excel-file/node': () => {},
    '../db': { pool: { query: async (sql, params) => { queries.push({ sql, params }); return [rows]; }, getConnection:async()=>connection } },
    '../utils': { ...utils, asyncHandler: fn => fn },
    '../workshop-scope': require('../src/workshop-scope'),
    '../inventory-price': require('../src/inventory-price'),
    '../inventory-guards': require('../src/inventory-guards'), '../warehouse-join': { warehouseJoin: () => '' },
    '../data-quality': require('../src/data-quality'), '../movement-metadata': {}, '../import-workbook': {}
  };
  const module = { exports: {} };
  const source = fs.readFileSync(path.join(__dirname, '../src/routes/operations.js'), 'utf8');
  vm.runInNewContext(`${source}\nmodule.exports={buildQualityScope};`, { require: name => mocks[name], module, console, Buffer });
  return { handlers, queries, ...module.exports };
}

test('data quality uses all six parameterized inventory filters before summary and issue selection', async () => {
  const row = { id: 1, partId: 10, materialCode: 'A1', materialDesc: '轴承', workshopCode: 'raw_grain', unit: null, totalStock: 0, reorderPoint: null, maxStock: 10, price: 0, locationType: 'free_text', locationNote: '待检区', lastInventoryDate: '2026-09-05' };
  const app = loadRoute([row]);
  const query = { workshopCode: 'raw_grain', warehouseAreaName: '五粮货区', partType: '易损件', searchKeyword: ' 轴承 ', stockStatus: 'zero', lowStock: '1', issueType: 'missing_unit', page: '1', pageSize: '20' };
  let response;
  await app.handlers.get('get /data-quality')({ query, user: { role: 'admin' } }, { json: result => { response = result; } });
  const { sql, params } = app.queries[0];
  assert.match(sql, /w\.name = \? OR i\.warehouse = \?/);
  assert.match(sql, /TRIM\(p\.part_type\)/);
  assert.match(sql, /p\.brand LIKE \?/);
  assert.match(sql, /i\.quantity <= 0/);
  assert.match(sql, /WHEN i\.price_is_explicit=1 THEN i\.price_override/);
  assert.match(sql, /IS NOT NULL AND i\.quantity <= COALESCE/);
  assert.doesNotMatch(sql, /五粮货区|易损件|轴承/);
  assert.deepEqual(Array.from(params).slice(0, 4), ['raw_grain', '五粮货区', '五粮货区', '易损件']);
  assert.equal(params.filter(value => value === '%轴承%').length, 14);
  assert.equal(response.summary.total, 1);
  assert.equal(response.summary.issueGroups.find(item => item.key === 'missing_unit').count, 1);
  assert.equal(response.total, 1);
  assert.ok(response.data[0].issueDetails.some(item => item.key === 'missing_unit'));
  // Missing units must reach profiling as NULL rather than the display label.
  assert.doesNotMatch(sql, /'未标单位'\) AS unit/);
});

test('quality corrections leave an omitted price alone and save explicit blank or zero locally', async () => {
  const writes=[];
  const connection={
    async beginTransaction(){}, async commit(){}, async rollback(){}, release(){},
    async query(sql,params){
      if(sql.startsWith('SELECT')) return [[{workshopCode:'raw_grain'}]];
      writes.push({sql,params});
      return [{}];
    }
  };
  const app=loadRoute([],connection);
  const patch=app.handlers.get('patch /parts/:id/config');
  const request=body=>patch({params:{id:'20'},user:{role:'admin'},body},{json:value=>value});
  await request({unit:'个'});
  assert.doesNotMatch(writes[0].sql,/price_override|price_is_explicit/);
  for(const price of [null,0]){
    await request({unit:'个',price});
    assert.match(writes.at(-1).sql,/price_override=\?,price_is_explicit=1/);
    assert.equal(writes.at(-1).params.at(-2),price);
    assert.equal(writes.at(-1).params.at(-1),20);
  }
});

test('quality health predicates distinguish zero, low, normal and positive unconfigured stock', () => {
  const { buildQualityScope } = loadRoute();
  assert.match(buildQualityScope({ stockStatus: 'zero' }).sql, /i\.quantity <= 0/);
  assert.match(buildQualityScope({ stockStatus: 'low' }).sql, /i\.quantity > 0 AND .*IS NOT NULL AND i\.quantity <=/);
  assert.match(buildQualityScope({ stockStatus: 'normal' }).sql, /i\.quantity > 0 AND .*IS NOT NULL AND i\.quantity >/);
  assert.match(buildQualityScope({ stockStatus: 'unconfigured' }).sql, /i\.quantity > 0 AND .*IS NULL/);
  assert.equal(buildQualityScope({}).sql, '');
});

test('a targeted missing price repair updates only price and refuses concurrent changes', async () => {
  const row = { workshopCode: 'brewing', price: null, reorderPoint: 5, maxStock: 10 };
  const writes = [];
  const connection = {
    async beginTransaction() {}, async commit() {}, async rollback() {}, release() {},
    async query(sql, params) {
      if (sql.startsWith('SELECT')) return [[row]];
      writes.push({ sql, params: [...params] });
      return [{}];
    }
  };
  const patch = loadRoute([], connection).handlers.get('patch /parts/:id/config');
  const request = (role, body) => patch({ params: { id: '20' }, user: { role }, body }, { json: value => value });
  await request('brewing', { partial: true, price: 0, onlyMissingPrice: true });
  assert.deepEqual(writes, [{ sql: 'UPDATE inventory SET price_override = ?, price_is_explicit = 1 WHERE id = ?', params: [0, 20] }]);
  row.price = 0;
  await assert.rejects(request('brewing', { partial: true, price: 8, onlyMissingPrice: true }), /单价已由其他人维护/);
  await assert.rejects(request('raw_grain', { partial: true, price: 8 }), /当前账号只能修改所属车间/);
  await assert.rejects(request('brewing', { partial: true, reorderPoint: 12 }), /最高储备不能低于订购点/);
  assert.equal(writes.length, 1);
});
