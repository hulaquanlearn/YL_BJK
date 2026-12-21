'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { defaultNavigation, validateNavigation, createNavigationStore, MAX_ENTRIES } = require('../src/knowledge-navigation');
const { FAMILIES } = require('../src/knowledge-reference');

const admin = { id: 7, role: 'admin' };
const copy = value => JSON.parse(JSON.stringify(value));
const invalid = callback => assert.throws(callback, error => error.status === 400);

// A transactional pool double: separate connection snapshots, a serialized FOR
// UPDATE lock, and rollback semantics exercise the actual persistence code.
function mockPool() {
  const state = { row: null, history: [], calls: [], commits: 0, rollbacks: 0, releases: 0,
    schemaFailures: 0, updateFailures: 0, historyFailures: 0, casMisses: 0, lock: Promise.resolve() };
  function record(sql, params, connection) {
    state.calls.push({ sql: sql.replace(/\s+/g, ' ').trim(), params: copy(params || []), connection });
    assert.doesNotMatch(sql, /fermentation_knowledge_entries|knowledge_entry_revisions|\bDELETE\b/i,
      'navigation never mutates business rows, files or entry revisions');
  }
  const pool = {
    async query(sql, params = []) {
      record(sql, params, false);
      if (sql.startsWith('CREATE TABLE')) {
        if (state.schemaFailures-- > 0) throw new Error('schema unavailable');
        return [{ affectedRows: 0 }];
      }
      if (sql.startsWith('INSERT INTO knowledge_navigation_config')) {
        if (!state.row) state.row = { revision: 1, configuration: params[0] };
        return [{ affectedRows: 1 }];
      }
      assert.match(sql, /^SELECT revision,configuration FROM knowledge_navigation_config WHERE id=1$/);
      return [[copy(state.row)]];
    },
    async getConnection() {
      let row, history, unlock;
      return {
        async beginTransaction() {},
        async query(sql, params = []) {
          record(sql, params, true);
          if (sql.includes('FOR UPDATE')) {
            const prior = state.lock;
            state.lock = new Promise(resolve => { unlock = resolve; });
            await prior;
            row = copy(state.row);
            history = copy(state.history);
            return [[copy(row)]];
          }
          if (sql.startsWith('INSERT INTO knowledge_navigation_history')) {
            if (state.historyFailures-- > 0) throw new Error('history unavailable');
            assert.ok(!history.some(item => item.revision === params[0]));
            history.push({ revision: params[0], configuration: params[1], changedBy: params[2] });
            return [{ affectedRows: 1 }];
          }
          assert.match(sql, /^UPDATE knowledge_navigation_config/);
          if (state.updateFailures-- > 0) throw new Error('update unavailable');
          if (state.casMisses-- > 0) return [{ affectedRows: 0 }];
          assert.equal(params[2], row.revision);
          row = { revision: params[0], configuration: params[1] };
          return [{ affectedRows: 1 }];
        },
        async commit() { state.row = row; state.history = history; state.commits++; },
        async rollback() { state.rollbacks++; },
        release() { state.releases++; if (unlock) unlock(); }
      };
    }
  };
  return { pool, state };
}

test('defaults have stable two-level IDs, actual category/family filters, and detached copies', () => {
  const data = defaultNavigation();
  assert.deepEqual(validateNavigation(data), data);
  assert.equal(data.revision, 1);
  assert.deepEqual(data.items.map(item => [item.id, item.source, item.label]), [
    ['maintenance', 'maintenance', '维保知识'], ['equipment', 'equipment', '设备资料'], ['parts', 'parts', '备件资料']
  ]);
  assert.deepEqual(data.items[0].children.map(item => item.value), ['AGV', '工作站']);
  assert.deepEqual(data.items[1].children.map(item => item.value), ['设备资料', '工艺资料', 'PLC程序', '机器人程序', '安全规范', '操作规程', '其他']);
  assert.deepEqual(data.items[2].children.map(item => item.value), FAMILIES);
  const ids = data.items.flatMap(item => [item.id, ...item.children.map(child => child.id)]);
  assert.equal(new Set(ids).size, ids.length);
  data.items[0].children[0].label = '改显示名称';
  assert.equal(defaultNavigation().items[0].children[0].label, 'AGV');
});

test('custom entries reuse a source; all default entries and children can be removed except last top entry', () => {
  const data = { revision: 3, items: [{ id: 'custom_repair', label: '自定义维保入口', source: 'maintenance', children: [] }] };
  assert.deepEqual(validateNavigation(data), data);
  invalid(() => validateNavigation({ revision: 1, items: [] }));
  const renamed = defaultNavigation();
  renamed.items[0].label = '维修案例';
  renamed.items[0].children[0].label = '搬运车';
  assert.equal(validateNavigation(renamed).items[0].children[0].value, 'AGV');
});

test('rejects malformed shape, revision, third levels, fields and invalid sources', () => {
  for (const value of [null, [], {}, { revision: '1', items: [] }, { revision: 0, items: [] },
    { revision: 1.5, items: [] }, { revision: Number.MAX_SAFE_INTEGER + 1, items: [] }]) invalid(() => validateNavigation(value));
  const mutations = [
    data => { data.extra = true; },
    data => { data.items = {}; },
    data => { data.items[0] = null; },
    data => { data.items[0].source = 'new_partition'; },
    data => { data.items[0].source = 'equipment'; },
    data => { data.items[0].children = null; },
    data => { data.items[0].children[0].children = []; },
    data => { delete data.items[0].children[0].value; }
  ];
  for (const mutate of mutations) { const data = defaultNavigation(); mutate(data); invalid(() => validateNavigation(data)); }
});

test('validates IDs globally and names per sibling set; limits length and rejects controls', () => {
  for (const id of ['', 'unknown', 'custom_', 'custom_bad id', 'custom_测试', 'custom_' + 'x'.repeat(80), ' maintenance']) {
    const data = defaultNavigation(); data.items[0].id = id; invalid(() => validateNavigation(data));
  }
  for (const label of ['', '   ', 123, 'x'.repeat(81), '坏\n名称', '坏\u0000名称', '坏\u202e名称']) {
    const data = defaultNavigation(); data.items[0].label = label; invalid(() => validateNavigation(data));
    const childData = defaultNavigation(); childData.items[0].children[0].label = label; invalid(() => validateNavigation(childData));
  }
  for (const mutate of [
    data => { data.items[1].id = data.items[0].id; },
    data => { data.items[0].children[1].id = data.items[0].children[0].id; },
    data => { data.items[1].id = data.items[0].children[0].id; },
    data => { data.items[0].children[0].id = 'maintenance'; },
    data => { data.items[1].label = '  ' + data.items[0].label + ' '; },
    data => { data.items[0].children[1].label = data.items[0].children[0].label; }
  ]) { const data = defaultNavigation(); mutate(data); invalid(() => validateNavigation(data)); }
  const data = defaultNavigation();
  data.items[1].children = [{ id: 'custom_equipment_agv', label: 'AGV', value: 'AGV' }];
  assert.equal(validateNavigation(data).items[1].children[0].label, 'AGV', 'same label across distinct parents is valid');
});

test('rejects invalid filter values without rewriting/truncating legitimate category strings', () => {
  for (const value of ['', ' ', null, 1, {}, 'x'.repeat(81), 'AGV\n', ' AGV', '备件资料']) {
    const data = defaultNavigation(); data.items[0].children[0].value = value; invalid(() => validateNavigation(data));
  }
  const parts = defaultNavigation(); parts.items[2].children[0].value = '非有效备件族'; invalid(() => validateNavigation(parts));
  const duplicate = defaultNavigation(); duplicate.items[0].children[1].value = 'AGV'; invalid(() => validateNavigation(duplicate));
  const equipment = defaultNavigation();
  equipment.items[1].children = [{ id: 'custom_equipment_docs', label: '操作资料', value: '设备/操作资料' }];
  assert.equal(validateNavigation(equipment).items[1].children[0].value, '设备/操作资料');
});

test('enforces 120 total entries and 120-per-level bounds', () => {
  const top = index => ({ id: `custom_top_${index}`, label: `入口${index}`, source: 'equipment', children: [] });
  const data = { revision: 1, items: Array.from({ length: MAX_ENTRIES }, (_, i) => top(i)) };
  assert.equal(validateNavigation(data).items.length, 120);
  data.items.push(top(120)); invalid(() => validateNavigation(data));
  const nested = { revision: 1, items: [top(0)] };
  nested.items[0].children = Array.from({ length: 119 }, (_, i) => ({ id: `custom_child_${i}`, label: `子项${i}`, value: `分类${i}` }));
  assert.equal(validateNavigation(nested).items[0].children.length, 119);
  nested.items[0].children.push({ id: 'custom_extra', label: '额外', value: '额外' }); invalid(() => validateNavigation(nested));
  nested.items[0].children = Array.from({ length: 121 }, () => ({})); invalid(() => validateNavigation(nested));
});

test('schema/default initialization is memoized across concurrent GETs and never resets saved config', async () => {
  const { pool, state } = mockPool(), store = createNavigationStore(pool);
  const values = await Promise.all([store.get(), store.get(), store.get()]);
  assert.ok(values.every(value => value.revision === 1));
  assert.equal(state.calls.filter(call => call.sql.startsWith('CREATE TABLE')).length, 2);
  assert.equal(state.calls.filter(call => call.sql.startsWith('INSERT INTO knowledge_navigation_config')).length, 1);
  const updated = await store.put({ revision: 1, items: [values[0].items[2]] }, admin);
  await createNavigationStore(pool).ensureSchema();
  assert.deepEqual(await store.get(), updated);
});

test('failed schema promise resets and retries on next GET or PUT', async () => {
  const { pool, state } = mockPool(), store = createNavigationStore(pool);
  state.schemaFailures = 1;
  await assert.rejects(store.get(), /schema unavailable/);
  const data = await store.get();
  assert.equal(data.revision, 1);
  assert.equal(state.calls.filter(call => call.sql.startsWith('CREATE TABLE')).length, 3);
  const second = mockPool(), putStore = createNavigationStore(second.pool);
  second.state.schemaFailures = 1;
  await assert.rejects(putStore.put(defaultNavigation(), admin), /schema unavailable/);
  assert.equal((await putStore.put(defaultNavigation(), admin)).revision, 2);
});

test('PUT locks, snapshots previous full JSON, increments revision, and can recover deleted navigation', async () => {
  const { pool, state } = mockPool(), store = createNavigationStore(pool), before = await store.get();
  const after = await store.put({ revision: 1, items: [before.items[2]] }, admin);
  assert.deepEqual(after, { revision: 2, items: [before.items[2]] });
  assert.deepEqual(await store.get(), after);
  assert.deepEqual(JSON.parse(state.history[0].configuration), before);
  assert.equal(state.history[0].changedBy, 7);
  assert.equal(state.commits, 1); assert.equal(state.releases, 1);
  const calls = state.calls.filter(call => call.connection);
  assert.match(calls[0].sql, /FOR UPDATE$/);
  assert.match(calls[1].sql, /^INSERT INTO knowledge_navigation_history/);
  assert.match(calls[2].sql, /^UPDATE knowledge_navigation_config/);
  const restore = JSON.parse(state.history[0].configuration); restore.revision = 2;
  const restored = await store.put(restore, admin);
  assert.deepEqual(restored, { revision: 3, items: before.items });
});

test('saved empty children stay empty across GET and repeated process initialization', async () => {
  const { pool } = mockPool(), store = createNavigationStore(pool);
  const before = await store.get();
  before.items.forEach(item => { item.children = []; });
  const saved = await store.put(before, admin);
  assert.ok((await store.get()).items.every(item => item.children.length === 0));
  assert.deepEqual(await createNavigationStore(pool).get(), saved);
});

test('configuration data is parameterized, never interpolated into SQL', async () => {
  const { pool, state } = mockPool(), store = createNavigationStore(pool);
  const data = defaultNavigation(), marker = "custom text '); DROP TABLE sensitive; --";
  data.items[0].label = marker;
  data.items[0].children[0].value = marker;
  const saved = await store.put(data, admin);
  assert.equal(saved.items[0].label, marker);
  assert.equal(saved.items[0].children[0].value, marker);
  for (const call of state.calls) assert.ok(!call.sql.includes(marker));
  assert.ok(state.calls.some(call => JSON.stringify(call.params).includes(marker)));
});

test('stale revision returns 409 without overwriting or adding history', async () => {
  const { pool, state } = mockPool(), store = createNavigationStore(pool);
  const data = await store.put(defaultNavigation(), admin);
  await assert.rejects(store.put(defaultNavigation(), admin), error => error.status === 409);
  assert.deepEqual(await store.get(), data);
  assert.equal(state.history.length, 1); assert.equal(state.rollbacks, 1); assert.equal(state.releases, 2);
});

test('two concurrent writers with the same revision serialize; exactly one wins', async () => {
  const { pool, state } = mockPool(), store = createNavigationStore(pool);
  const results = await Promise.allSettled([store.put(defaultNavigation(), admin), store.put(defaultNavigation(), admin)]);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(results.find(result => result.status === 'rejected').reason.status, 409);
  assert.equal((await store.get()).revision, 2);
  assert.equal(state.history.length, 1); assert.equal(state.commits, 1); assert.equal(state.rollbacks, 1);
});

test('history/update failures and guarded update conflicts roll back and release connection', async () => {
  for (const [field, check] of [['historyFailures', /history unavailable/], ['updateFailures', /update unavailable/], ['casMisses', error => error.status === 409]]) {
    const { pool, state } = mockPool(), store = createNavigationStore(pool), before = await store.get();
    state[field] = 1;
    await assert.rejects(store.put(before, admin), check);
    assert.deepEqual(await store.get(), before);
    assert.equal(state.history.length, 0); assert.equal(state.commits, 0);
    assert.equal(state.rollbacks, 1); assert.equal(state.releases, 1);
  }
});

test('invalid PUT is rejected before schema/connection access; stored corrupt data is not reset', async () => {
  const { pool, state } = mockPool(), store = createNavigationStore(pool);
  await assert.rejects(store.put({ revision: 1, items: [] }, admin), error => error.status === 400);
  assert.equal(state.calls.length, 0);
  await store.get();
  state.row.configuration = '{broken';
  await assert.rejects(store.get());
  assert.equal(state.row.configuration, '{broken');
});

// Exercise the real Express router (including matching order and real
// requireRole middleware), not a copied handler or a source-code assertion.
// No listening test port or production database is needed.
function request(router, method, body, user) {
  return new Promise((resolve, reject) => {
    const req = { method, url: '/knowledge/navigation', originalUrl: '/knowledge/navigation', headers: {}, body, user };
    const res = { statusCode: 200, headers: {},
      set(name, value) { this.headers[name] = value; return this; },
      json(value) { resolve({ status: this.statusCode, headers: this.headers, body: value }); }
    };
    router.handle(req, res, error => {
      if (error) resolve({ status: error.status || 500, error });
      else reject(new Error('navigation request did not match its real route'));
    });
  });
}

test('real GET/PUT routes: login required, all logged-in roles read, only admin writes, invalid bodies and 409 conflicts', async t => {
  const { pool: realPool } = require('../src/db');
  const { pool, state } = mockPool();
  const saved = { query: realPool.query, getConnection: realPool.getConnection };
  realPool.query = pool.query; realPool.getConnection = pool.getConnection;
  const routePath = require.resolve('../src/routes/knowledge');
  const cached = require.cache[routePath]; delete require.cache[routePath];
  t.after(() => {
    realPool.query = saved.query; realPool.getConnection = saved.getConnection;
    delete require.cache[routePath]; if (cached) require.cache[routePath] = cached;
  });
  const router = require('../src/routes/knowledge');
  assert.equal((await request(router, 'GET')).status, 401);
  for (const role of ['viewer', 'raw_grain', 'qu_making', 'brewing', 'admin']) {
    const result = await request(router, 'PUT', defaultNavigation(), { id: 8, role });
    if (role !== 'admin') { assert.equal(result.status, 403); assert.equal(state.calls.length, 0); }
    else { assert.equal(result.status, 200); assert.equal(result.body.data.revision, 2); assert.deepEqual(result.body.data.items, defaultNavigation().items); }
  }
  assert.equal((await request(router, 'PUT', defaultNavigation())).status, 403);
  assert.equal((await request(router, 'PUT', { revision: 2, items: [] }, admin)).status, 400);
  assert.equal((await request(router, 'PUT', defaultNavigation(), admin)).status, 409);
  for (const role of ['viewer', 'raw_grain', 'qu_making', 'brewing', 'admin']) {
    const result = await request(router, 'GET', undefined, { id: 8, role });
    assert.equal(result.status, 200); assert.equal(result.body.success, true);
    assert.equal(result.body.data.revision, 2);
    assert.equal(result.headers['Cache-Control'], 'private, no-store');
  }
  assert.equal(state.commits, 1); assert.equal(state.history.length, 1);
  assert.equal(state.calls.filter(call => call.sql.startsWith('CREATE TABLE')).length, 2);
});
