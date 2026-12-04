const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createRequire } = require('node:module');
const test = require('node:test');
const vm = require('node:vm');

const pathname = require.resolve('../src/routes/parts');
const localRequire = createRequire(pathname);
const source = fs.readFileSync(pathname, 'utf8');

function fixture() {
  const handlers = new Map();
  const router = Object.fromEntries(['get','post','patch','delete','put'].map(method =>
    [method, (route, ...handlersForRoute) => handlers.set(method + ' ' + route, handlersForRoute.at(-1))]));
  router.use = () => {};
  const row = { workshopCode:'qu_making', partId:32, reorderPoint:4, maxStock:10, totalStock:6, price:22 };
  let before;
  const connection = {
    async beginTransaction() { before = {...row}; },
    async commit() {},
    async rollback() { Object.assign(row, before); },
    release() {},
    async query(sql, params) {
      if (sql.includes('FOR UPDATE')) return [[row]];
      if (sql.startsWith('UPDATE inventory SET safety_stock_override=?, max_stock_override=?')) {
        [row.reorderPoint,row.maxStock] = params;
        return [{}];
      }
      if (sql.startsWith('SELECT COALESCE(i.safety_stock_override')) {
        return [[{reorderPoint:row.reorderPoint ?? 2, maxStock:row.maxStock ?? 10}]];
      }
      throw new Error('Unexpected SQL ' + sql);
    }
  };
  const mocks = {
    express: {Router: () => router},
    '../db': {pool: {getConnection: async () => connection}},
    '../utils': {...localRequire('../utils'), asyncHandler: handler => handler}
  };
  vm.runInNewContext(source, {require: name => mocks[name] ?? localRequire(name), module:{exports:{}}, console, Buffer, process});
  const update = (role, body) => handlers.get('patch /parts/:id')({user:{role},params:{id:'20'},body},{json:data=>data});
  return {row, update};
}

test('editing Qu reserve values updates the two inventory settings within the workshop scope', async () => {
  const {row,update} = fixture();
  await assert.rejects(update('raw_grain', {maxStock:15,reorderPoint:0}), {status:403});
  await assert.rejects(update('qu_making', {maxStock:1,reorderPoint:null}), {status:400});
  assert.equal(row.reorderPoint,4);
  assert.equal(row.maxStock,10);
  const result = await update('qu_making', {maxStock:15,reorderPoint:0});
  assert.equal(result.success,true);
  assert.equal(result.data.reorderPoint,0);
  assert.equal(result.data.maxStock,15);
  assert.equal(row.totalStock,6);
  assert.equal(row.price,22);
});
