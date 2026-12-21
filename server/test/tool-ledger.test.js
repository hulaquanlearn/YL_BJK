const test = require('node:test');
const assert = require('node:assert/strict');
const Excel = require('exceljs');
const ledger = require('../src/tool-ledger');

const roles = [
  [{ role: 'admin' }, true, true],
  [{ role: 'raw_grain' }, true, true],
  [{ role: 'viewer', staffWorkshopCode: 'raw_grain', staffPosition: 'shift_leader' }, true, false],
  [{ role: 'viewer', staffWorkshopCode: 'raw_grain', staffPosition: 'employee' }, false, false],
  [{ role: 'viewer', staffWorkshopCode: 'qu_making', staffPosition: 'shift_leader' }, false, false],
  [{ role: 'qu_making' }, false, false], [undefined, false, false]
];

test('工具台账只向指定角色开放', () => {
  for (const [user, read, manage] of roles) {
    assert.equal(Boolean(ledger.canRead(user)), read);
    assert.equal(ledger.canManage(user), manage);
  }
});

test('导入保留原行、数量零和原始文本，疑似重复只标记', async () => {
  const book = new Excel.Workbook();
  const sheet = book.addWorksheet('原表');
  book.addWorksheet('空表');
  sheet.addRow(['原粮车间工具台账']);
  sheet.addRow(['序号', '工段', '名称', '型号', '数量', '放置位置', '备注']);
  sheet.addRow([{ formula: 'ROW()-2' }, '破曲工段', '电动\n扳手', 'Ａ', 0, '二楼', '原注']);
  sheet.addRow([2, '破曲工段', '电动扳手', 'A', '1（8 10）', '二楼', '']);
  sheet.addRow([3, '输送工段', '电动扳手', 10, null, '二楼', '']);
  sheet.addRow([4, '破曲工段', '电动扳手', 'A', '２', '三楼', '']);
  sheet.addRow([5, '破曲工段', null, '', 1, '三楼', '']);
  const parsed = await ledger.parseWorkbook(Buffer.from(await book.xlsx.writeBuffer()));
  assert.equal(parsed.rows.length, 4);
  assert.deepEqual(parsed.errors, [{ sheet: '原表', row: 7, message: '请填写名称' }]);
  assert.equal(parsed.rows[0].name, '电动 扳手');
  assert.equal(parsed.rows[2].model, '10');
  const preview = await ledger.importPreview({ query: async () => [[]] }, parsed);
  assert.deepEqual(preview.rows.map(row => [row.row, row.quantity, row.duplicateCandidate]),
    [[3, 0, true], [4, null, true], [5, null, false], [6, 2, false]]);
  assert.equal(preview.rows[1].rawQuantity, '1（8 10）');
  await assert.rejects(ledger.commitImport(null, parsed, {}), { status: 400 });
  await assert.rejects(ledger.parseWorkbook(Buffer.from('invalid')), { status: 400 });
});

test('工段位置精确筛选，搜索通配符按字符查询，工段长不能查看停用记录', () => {
  const filters = { q: '10%_!', section: '输送工段', location: '二楼', status: 'inactive' };
  assert.deepEqual(ledger.filter(filters, false).params, [1, '输送工段', '二楼', '%10!%!_!!%', '%10!%!_!!%']);
  assert.equal(ledger.filter(filters, true).params[0], 0);
  assert.match(ledger.filter({ status: 'review' }, false).where, /quantity IS NULL OR e\.duplicate_candidate=1/);
  assert.match(ledger.filter({ status: 'recycled' }, true).where, /e\.deleted_at IS NOT NULL/);
  assert.match(ledger.filter({ status: 'recycled' }, false).where, /e\.deleted_at IS NULL/);
  assert.match(ledger.filter({ status: 'inactive' }, true).where, /e\.deleted_at IS NULL/);
});

test('批量删除核对全部版本，恢复保留原停用状态', async () => {
  const rows = new Map([
    [1, { id: 1, revision: 1, active: 1, deletedAt: null }],
    [2, { id: 2, revision: 2, active: 0, deletedAt: null }]
  ]);
  let pendingRows;
  const lockOrder = [];
  const db = {
    async beginTransaction() {
      pendingRows = structuredClone(rows);
    },
    async query(sql, [arg]) {
      if (sql.startsWith('SELECT')) {
        const table = pendingRows || rows;
        if (sql.includes('ORDER BY e.id')) return [[...table.values()].filter(row => row.active === arg && !row.deletedAt)];
        const ids = Array.isArray(arg) ? arg : [arg];
        if (sql.includes('FOR UPDATE')) lockOrder.push(...ids);
        return [ids.map(id => table.get(id)).filter(Boolean)];
      }
      assert.match(sql, /^UPDATE tool_ledger_entries SET deleted_at=.*\n\s*revision=revision\+1/);
      for (const id of arg) {
        const row = pendingRows.get(id);
        pendingRows.set(id, { ...row, revision: row.revision + 1, deletedAt: sql.includes('CURRENT_TIMESTAMP') ? '2026-12-08' : null });
      }
      return [];
    },
    async commit() {
      pendingRows.forEach((row, id) => rows.set(id, row));
      pendingRows = null;
    },
    async rollback() { pendingRows = null; },
    release() {}
  };
  const pool = { getConnection: async () => db };
  const change = (entries, restore = false) => ledger.changeRecycleState(pool, { entries, restore });
  await assert.rejects(change([{ id: 2, revision: 1 }, { id: 1, revision: 1 }]), { status: 409 });
  assert.deepEqual(lockOrder, [1, 2]);
  assert.equal(rows.get(1).deletedAt, null);
  assert.deepEqual(await change([{ id: 2, revision: 2 }, { id: 1, revision: 1 }]), { count: 2 });
  assert.equal(rows.get(1).deletedAt, '2026-12-08');
  await assert.rejects(change([{ id: 2, revision: 3 }]), { status: 409 });
  await assert.rejects(change([{ id: 2, revision: 3 }, { id: 2, revision: 3 }]), { status: 400 });
  await assert.rejects(ledger.saveEntry(pool, {
    id: 2, body: { section: '蒸糠', name: '工具', location: '工具箱', active: true, revision: 3 }
  }), { status: 409 });
  await change([{ id: 2, revision: 3 }], true);
  assert.deepEqual(rows.get(2), { id: 2, revision: 4, active: 0, deletedAt: null });

  const activeFilters = { status: 'active' };
  for (let id = 3; id < 130; id++) rows.set(id, { id, revision: 1, active: 1, deletedAt: null });
  const selected = await ledger.filteredSelection(db, activeFilters);
  const snapshot = { filters: activeFilters, fingerprint: selected.fingerprint };
  assert.equal(selected.rows.length, 127);
  rows.set(130, { id: 130, revision: 1, active: 1, deletedAt: null });
  await assert.rejects(ledger.changeRecycleState(pool, { entries: selected.rows, snapshot }), { status: 409 });
  assert.equal(rows.get(3).deletedAt, null);
  rows.delete(130);
  const subset = selected.rows.slice(1);
  assert.deepEqual(await ledger.changeRecycleState(pool, { entries: subset, snapshot }), { count: 126 });
  assert.equal(rows.get(3).deletedAt, null);
  assert.equal(rows.get(4).deletedAt, '2026-12-08');
  assert.equal(rows.get(129).deletedAt, '2026-12-08');
});
