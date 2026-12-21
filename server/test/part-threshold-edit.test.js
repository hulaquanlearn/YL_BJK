const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createRequire } = require('node:module');
const test = require('node:test');
const vm = require('node:vm');

const pathname = require.resolve('../src/routes/parts');
const localRequire = createRequire(pathname);
const source = fs.readFileSync(pathname, 'utf8');

function fixture(workshopCode = 'qu_making') {
  const handlers = new Map();
  const router = Object.fromEntries(['get','post','patch','delete','put'].map(method =>
    [method, (route, ...handlersForRoute) => handlers.set(method + ' ' + route, handlersForRoute.at(-1))]));
  router.use = () => {};
  const row = { workshopCode, partId:32, id:20, warehouse:'QA', code:'TEST', name:'合成备件', unit:'个',
    reorderPoint:4, maxStock:10, totalStock:6, price:22, priceIsExplicit:0 };
  const masterPrice=22;
  const otherWorkshop={ price:masterPrice };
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
      if (sql.includes('price_is_explicit=1') && sql.includes('AS price')) {
        return [[{...row,price:row.priceIsExplicit ? row.price : masterPrice}]];
      }
      if (sql.startsWith('SELECT id FROM parts')) return [[]];
      if (sql.includes('FROM warehouses')) return [[{code:'QA',name:'合成货区'}]];
      if (sql.startsWith('UPDATE parts SET')) {
        assert.doesNotMatch(sql,/\bprice\s*=/);
        return [{}];
      }
      if (sql.startsWith('UPDATE inventory SET')) {
        assert.equal(params.at(-1),20);
        if (sql.includes('price_override=?')) {
          assert.match(sql,/price_is_explicit=1/);
          row.priceIsExplicit=1;
          row.price=params.at(-2);
        }
        return [{}];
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
  async function update(role,body){
    let result;
    await handlers.get('patch /parts/:id')({user:{role},params:{id:'20'},body},{json:data=>{result=data;return data;}});
    return result;
  }
  return {row, update, otherWorkshop};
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

test('price input can clear an inherited price or set zero without touching shared stock', async () => {
  const {row,update,otherWorkshop}=fixture('raw_grain');
  const fields={unit:'个',warehouseAreaName:'合成货区',locationType:'free_text'};
  let result=await update('admin',fields);
  assert.equal(result.data.price,22);
  assert.equal(row.priceIsExplicit,0);
  result=await update('admin',{...fields,price:null});
  assert.equal(result.data.price,null);
  assert.equal(row.priceIsExplicit,1);
  assert.equal(otherWorkshop.price,22);
  result=await update('admin',fields);
  assert.equal(result.data.price,null);
  result=await update('admin',{...fields,price:0});
  assert.equal(result.data.price,0);
  assert.equal(result.data.priceIsExplicit,1);
  assert.equal(otherWorkshop.price,22);
});
