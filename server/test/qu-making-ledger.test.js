'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');
const { readQuMakingLedger } = require('../src/qu-making-ledger');
const { ensureWorkshopPartsSchema } = require('../src/workshop-parts-schema');
const { planModelLedger } = require('../src/model-ledger-import');

async function workbook(rows) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('库存现有量');
  rows.forEach(row => sheet.addRow(row));
  return Buffer.from(await book.xlsx.writeBuffer());
}
const header = ['物料编码', '物料描述', '仓库编号', '库存总量', '实盘数量', '最高储备值', '订购值', '差异原因'];

test('qu stock uses counted quantity including zero, defaults to 个 and ignores warehouse number', async () => {
  const rows = await readQuMakingLedger(await workbook([header, [502002687, '总线适配器', 4160, 2, 0, 4, 1, '借出2个']]));
  assert.deepEqual(rows, [{ code: '502002687', name: '总线适配器', unit: '个', quantity: 0, maxStock: 4, safetyStock: 1, remark: '借出2个' }]);
});

test('qu stock rejects blank, invalid, negative and duplicate entries before writes', async () => {
  for (const quantity of [null, 'invalid', -1]) await assert.rejects(readQuMakingLedger(await workbook([header, ['A', '轴承', 4160, 2, quantity, 4, 1]])), /非负数字/);
  await assert.rejects(readQuMakingLedger(await workbook([header, ['A', '轴承', 4160, 2, 1, 4, 1], ['A', '轴承2', 4160, 1, 1, 4, 1]])), /重复/);
});

test('workshop migration creates scoped uniqueness before removing global code index and is restart safe', async () => {
  let migrated = false, scoped = false, global = true;
  const calls = [];
  const db = { async query(sql) {
    calls.push(sql);
    if (sql.includes('information_schema.COLUMNS')) return [[{ total: migrated ? 1 : 0 }]];
    if (sql.startsWith('SELECT part_id')) return [[]];
    if (sql.includes('information_schema.STATISTICS')) return [[...(global ? [{ indexName: 'code', columnsList: 'code' }] : []), ...(scoped ? [{ indexName: 'uk_parts_workshop_code', columnsList: 'workshop_code,code' }] : [])]];
    if (sql.includes('ADD COLUMN')) migrated = true;
    if (sql.includes('ADD UNIQUE KEY')) scoped = true;
    if (sql.includes('DROP INDEX')) { assert.equal(scoped, true); global = false; }
    return [{}];
  } };
  await ensureWorkshopPartsSchema(db);
  const writes = calls.filter(sql => /^(ALTER|UPDATE)/.test(sql)).length;
  await ensureWorkshopPartsSchema(db);
  assert.equal(calls.filter(sql => /^(ALTER|UPDATE)/.test(sql)).length, writes);
  assert.ok(calls.every(sql => !/DELETE|SET.*bound_model_id|SET.*quantity/.test(sql)));
});

test('migration stops before altering shared masters that need explicit splitting', async () => {
  const db = { async query(sql) {
    if (sql.includes('information_schema.COLUMNS')) return [[{ total: 0 }]];
    if (sql.startsWith('SELECT part_id')) return [[{ part_id: 1 }]];
    throw new Error('unexpected schema change');
  } };
  await assert.rejects(ensureWorkshopPartsSchema(db), /跨车间共用/);
});

test('model name imports refuse ambiguous cross-workshop codes and select the requested workshop', async () => {
  const calls = [], records = [{ code: 'SAME', modelName: '', sourceRow: 2 }];
  const db = { async query(sql, args) {
    calls.push({ sql, args });
    return [args.length === 1 ? [{ id: 1 }, { id: 2 }] : [{ id: 2, workshopCode: 'qu_making' }]];
  } };
  const ambiguous = await planModelLedger(db, { role: 'admin' }, records);
  assert.equal(ambiguous.errors.length, 1);
  assert.match(ambiguous.errors[0].reason, /多个车间/);
  const scoped = await planModelLedger(db, { role: 'qu_making' }, records);
  assert.equal(scoped.errors.length, 0);
  assert.equal(scoped.items[0].partId, 2);
  assert.deepEqual(calls.at(-1).args, ['SAME', 'qu_making']);
  await assert.rejects(planModelLedger(db, { role: 'raw_grain' }, records, 'qu_making'), error => error.status === 403);
});
