const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { createRouter } = require('../src/routes/feature-permissions');
const { effectiveRules, effectiveVisibility, enforceFeaturePermissions } = require('../src/feature-permissions');

test('account rules override a role default and the API enforces effective read and write access', () => {
  const account = {
    role: 'raw_grain',
    role_feature_rules: JSON.stringify({ inventory: 'deny', 'tool-ledger': 'read', knowledge: 'deny' }),
    account_feature_rules: { inventory: 'read' },
    role_entry_visibility: { inventory: 'hide', 'tool-ledger': 'hide' },
    account_entry_visibility: '{"inventory":"show"}'
  };
  const user = { role: account.role, featurePermissions: effectiveRules(account) };
  const result = (method, path, body, actor = user) => {
    let status = 0;
    enforceFeaturePermissions({ method, path, body, user: actor }, {}, error => { status = error?.status ?? 200; });
    return status;
  };
  assert.equal(result('GET', '/parts/43'), 200);
  assert.equal(result('PATCH', '/parts/43'), 403);
  assert.equal(result('PATCH', '/PARTS/43/config/', { partial: true, onlyMissingPrice: true }), 403);
  assert.equal(result('GET', '/tool-ledger'), 200);
  assert.equal(result('POST', '/tool-ledger/import/commit'), 403);
  assert.equal(result('GET', '/knowledge/1/download'), 403);
  assert.equal(result('POST', '/ai/chat'), 403);
  assert.equal(result('GET', '/warehouse-layout'), 200);
  assert.equal(result('PATCH', '/parts/43', {}, { ...user, role: 'admin' }), 200);
  assert.deepEqual(effectiveVisibility(account), { inventory: 'show', 'tool-ledger': 'hide' });
  assert.deepEqual(effectiveVisibility({ ...account, role: 'admin' }), {});
});

test('only system administrators can save defaults or overrides, and stale revisions cannot overwrite recent changes', async t => {
  const records = new Map();
  const pool = { getConnection:async()=>pool,beginTransaction(){},commit(){},rollback(){},release(){},async query(sql, params) {
    if (sql.startsWith('SELECT id FROM app_users WHERE enabled')) return [[]];
    if (sql.includes('FROM app_users')) return [[{ id: params[0], role: params[0] === '1' ? 'admin' : 'raw_grain' }]];
    if (sql.startsWith('SELECT subject')) return [[...new Set(params)].map(key => records.get(key)).filter(Boolean)];
    if (sql.startsWith('INSERT')) {
      const [subject, rules, entry_visibility] = params;
      if (records.has(subject)) throw Object.assign(new Error('duplicate'), { code: 'ER_DUP_ENTRY' });
      records.set(subject, { subject, rules, entry_visibility, revision: 1 });
      return [{ affectedRows: 1 }];
    }
    const [rules, visibility, , subject, revision] = params;
    const record = records.get(subject);
    if (record?.revision !== revision) return [{ affectedRows: 0 }];
    records.set(subject, { ...record, rules, entry_visibility: visibility ?? record.entry_visibility, revision: revision + 1 });
    return [{ affectedRows: 1 }];
  } };
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.user = { id: 1, role: req.get('x-test-role') || 'admin' }; next(); });
  app.use(createRouter(pool));
  app.use((error, _req, res, _next) => res.status(error.status || 500).json({ msg: error.message }));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const put = (path, rules, revision, role = 'admin', visibility) => fetch(base + path, {
    method: 'PUT', headers: { 'Content-Type': 'application/json', 'x-test-role': role }, body: JSON.stringify({ rules, visibility, revision })
  });
  assert.equal((await put('/role/raw_grain', { inventory: 'read' }, 0, 'raw_grain')).status, 403);
  assert.equal((await put('/account/1', { inventory: 'deny' }, 0)).status, 403);
  assert.equal((await put('/role/raw_grain', { statistics: 'edit' }, 0)).status, 400);
  assert.equal((await put('/role/raw_grain', {}, 0, 'admin', { inventory: true })).status, 400);
  assert.equal((await put('/role/raw_grain', { inventory: 'read' }, 0, 'admin', { inventory: 'hide' })).status, 200);
  assert.equal((await put('/role/raw_grain', {}, 0)).status, 409);
  assert.equal((await put('/account/2', { inventory: 'edit' }, 0, 'admin', { inventory: 'show' })).status, 200);
  const { data } = await (await fetch(base + '/account/2')).json();
  assert.deepEqual(data.roleRules, { inventory: 'read' });
  assert.deepEqual(data.rules, { inventory: 'edit' });
  assert.deepEqual(data.roleVisibility, { inventory: 'hide' });
  assert.deepEqual(data.visibility, { inventory: 'show' });
  assert.equal((await put('/account/2', {}, data.revision)).status, 200);
  assert.equal((await put('/account/2', { inventory: 'deny' }, data.revision)).status, 409);
  const restored = await (await fetch(base + '/account/2')).json();
  assert.deepEqual(restored.data.rules, {});
  assert.deepEqual(restored.data.visibility, { inventory: 'show' });
  assert.equal((await put('/account/2', {}, restored.data.revision, 'admin', {})).status, 200);
  const reset = await (await fetch(base + '/account/2')).json();
  assert.deepEqual(reset.data.visibility, {});
});
