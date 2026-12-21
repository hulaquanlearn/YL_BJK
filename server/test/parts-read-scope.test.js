const test = require('node:test');
const assert = require('node:assert/strict');
const { pool } = require('../src/db');
const { partsReadScope, canWriteWorkshop } = require('../src/workshop-scope');
const { partAssetReadScope } = require('../src/part-asset-permissions');

const employee = { role: 'viewer', staffWorkshopCode: 'qu_making', staffPosition: 'employee' };

function request(router, url, user) {
  const query = Object.fromEntries(new URL(url, 'http://fixture').searchParams);
  return new Promise((resolve, reject) => router.handle(
    { method: 'GET', url, query, user, headers: {} },
    { json: resolve },
    error => reject(error || new Error('No route for ' + url))
  ));
}

test('parts read permissions honor assigned identity and do not grant cross-workshop writes', () => {
  assert.equal(partsReadScope(employee), 'qu_making');
  assert.equal(partsReadScope(employee, 'brewing'), 'qu_making');
  assert.equal(partsReadScope({ ...employee, staffPosition: 'maintenance' }, 'brewing'), 'qu_making');
  for (const staffPosition of ['group_leader', 'shift_leader']) {
    const leader = { ...employee, staffPosition };
    assert.equal(partsReadScope(leader), '');
    assert.equal(partsReadScope(leader, 'brewing'), 'brewing');
    assert.equal(canWriteWorkshop(leader, 'brewing'), false);
  }
  assert.equal(partsReadScope({ role: 'raw_grain' }, 'brewing'), 'brewing');
  assert.equal(canWriteWorkshop({ role: 'raw_grain' }, 'brewing'), false);
  assert.throws(() => partsReadScope({ role: 'viewer' }, 'raw_grain'), { status: 403 });
});

test('list, filter, direct reads and warehouse reads apply the account before querying', async t => {
  const calls = [];
  const original = pool.query;
  t.after(() => { pool.query = original; });
  pool.query = async (sql, params) => {
    calls.push({ sql, params });
    if (sql.startsWith('SELECT COUNT(*)')) return [[{ total: 0 }]];
    return [[]];
  };
  const parts = require('../src/routes/parts');
  const warehouses = require('../src/routes/warehouse-layout');
  await request(parts, '/parts?workshopCode=brewing', employee);
  assert.equal(calls.length, 2);
  assert.ok(calls.every(call => call.params[0] === 'qu_making' && call.sql.includes("'raw_grain') = ?")));

  calls.length = 0;
  const filters = await request(parts, '/filters', employee);
  assert.deepEqual(filters.data.workshops.map(item => item.code), ['qu_making']);
  assert.ok(calls.every(call => call.params[0] === 'qu_making'));

  calls.length = 0;
  await assert.rejects(request(parts, '/parts/42?workshopCode=brewing', employee), { status: 404 });
  await request(parts, '/parts/42/movements?workshopCode=brewing', employee);
  assert.deepEqual(calls.map(call => call.params[1]), ['qu_making', 'qu_making']);

  calls.length = 0;
  const layout = await request(warehouses, '/warehouse-layout?workshopCode=brewing', employee);
  assert.equal(layout.data.workshop.code, 'qu_making');
  assert.deepEqual(layout.data.workshops.map(item => item.code), ['qu_making']);
  await request(warehouses, '/staging-points?workshopCode=brewing', employee);
  assert.ok(calls.every(call => call.params[0] === 'qu_making'));

  calls.length = 0;
  await request(parts, '/parts?workshopCode=brewing', { ...employee, staffPosition: 'group_leader' });
  assert.ok(calls.every(call => call.params[0] === 'brewing'));
  calls.length = 0;
  await assert.rejects(request(parts, '/parts?workshopCode=brewing', { role: 'viewer' }), { status: 403 });
  assert.equal(calls.length, 0);
});

test('a direct part asset URL cannot bypass workshop visibility', async () => {
  const calls = [];
  const db = { query: async (_sql, params) => { calls.push(params);
    return [[{ referencesFound: params[1].includes('generic') ? 0 : 1, visible: params[1].includes('own') ? 1 : 0 }]];
  } };
  const check = partAssetReadScope(db, { bundled: true });
  const visit = (path, user = employee) => new Promise((resolve, reject) => {
    check({ path, baseUrl: '/models', user }, {}, error => error ? reject(error) : resolve());
  });
  await visit('/own.png');
  assert.equal(calls[0][0], 'qu_making');
  assert.equal(calls[0][1], '/models/own.png');
  await visit('/generic.glb');
  await assert.rejects(visit('/another-workshop.png'), { status: 404 });
  await visit('/another-workshop.png', { ...employee, staffPosition: 'shift_leader' });
  assert.equal(calls.length, 3);
});

test('制曲库房模型遵循现有车间查看范围', async () => {
  const router = partAssetReadScope({ query: async () => [[{ referencesFound: 0 }]] }, { bundled: true });
  const visit = user => new Promise((resolve, reject) => {
    router({ path: '/warehouse-layouts/qu-making-room-v1.glb', baseUrl: '/models', user }, {},
      error => error ? reject(error) : resolve());
  });
  await visit(employee);
  await visit({ role: 'admin' });
  await assert.rejects(visit({ ...employee, staffWorkshopCode: 'raw_grain' }), { status: 404 });
  await assert.rejects(visit({ ...employee, staffWorkshopCode: 'raw_grain', staffPosition: 'group_leader' }), { status: 404 });
});
