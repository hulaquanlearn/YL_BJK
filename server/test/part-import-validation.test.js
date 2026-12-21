'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');
const { duplicateLocationErrors, quLedgerErrors } = require('../src/part-import-validation');
const { makePartsErrorWorkbook } = require('../src/import-workbook');

test('duplicate locations inside one workbook reject every conflicting row', () => {
  const errors = duplicateLocationErrors([
    { sourceRow: 2, materialCode: 'A-001', locationCode: '011401' },
    { sourceRow: 5, materialCode: 'B-002', locationCode: '011401' },
    { sourceRow: 6, materialCode: 'C-003', locationCode: '011402' }
  ]);
  assert.deepEqual(errors.map(item => item.row), [2, 5]);
  assert.ok(errors.every(item => item.reason.includes('011401')));
});

test('an existing location may update the same material but rejects a different material', () => {
  const occupants = [{ locationCode: '011401', materialCode: 'A-001' }];
  assert.equal(duplicateLocationErrors([
    { sourceRow: 2, materialCode: 'A-001', locationCode: '011401' }
  ], occupants).length, 0);

  const errors = duplicateLocationErrors([
    { sourceRow: 3, materialCode: 'B-002', locationCode: '011401' }
  ], occupants);
  assert.equal(errors.length, 1);
  assert.match(errors[0].reason, /A-001/);
});

test('free-text storage without a location code is not treated as a duplicate shelf slot', () => {
  const errors = duplicateLocationErrors([
    { sourceRow: 2, materialCode: 'A-001', locationCode: '' },
    { sourceRow: 3, materialCode: 'B-002', locationCode: null }
  ]);
  assert.equal(errors.length, 0);
});

test('error workbook keeps only rejected rows and the original row number and adds actionable columns', async () => {
  const source = new ExcelJS.Workbook();
  const sheet = source.addWorksheet('原粮车间备件台账');
  sheet.addRow(['物料编码', '物料名称', '六位库位码']);
  sheet.addRow(['A-001', '轴承A', '011401']);
  sheet.addRow(['B-002', '轴承B', '011401']);
  const sourceBuffer = await source.xlsx.writeBuffer();
  const reportBuffer = await makePartsErrorWorkbook(sourceBuffer, [{
    row: 3,
    field: '六位库位码',
    reason: '货位011401重复',
    suggestion: '改为未占用货位'
  }]);
  const report = new ExcelJS.Workbook();
  await report.xlsx.load(reportBuffer);
  const result = report.worksheets[0];
  assert.equal(result.rowCount, 2);
  assert.equal(result.getRow(2).getCell(1).value, 'B-002');
  assert.equal(result.getRow(2).getCell(4).value, 3);
  assert.match(String(result.getRow(2).getCell(5).value), /011401/);
  assert.match(String(result.getRow(2).getCell(6).value), /未占用货位/);
});

test('free-text duplicate material/area/note is rejected but different storage notes remain separate', () => {
  const rows = [
    {sourceRow:2,materialCode:'A',warehouseAreaName:'一区',locationNote:'北墙'},
    {sourceRow:3,materialCode:'A',warehouseAreaName:'一区',locationNote:'南墙'}
  ];
  assert.equal(duplicateLocationErrors(rows).length,0);
  const errors = duplicateLocationErrors([...rows,{...rows[0],sourceRow:4}]);
  assert.deepEqual(errors.map(error=>error.row),[2,4]);
});

test('Qu ledger validates a single whole-unit stock row per material and rejects physical bins', () => {
  const valid = {sourceRow:2,materialCode:'502006618',unit:'个',totalStock:0,maxStock:0,reorderPoint:0,locationNote:'东侧柜'};
  assert.deepEqual(quLedgerErrors([valid]), []);
  const errors = quLedgerErrors([valid,{...valid,sourceRow:3,locationCode:'011101',totalStock:1.5,unit:'套'}]);
  assert.equal(errors.filter(row=>row.field==='物料编码').length,2);
  assert.ok(errors.some(row=>row.field==='存放位置'));
  assert.ok(errors.some(row=>row.field==='库存量'));
  assert.ok(errors.some(row=>row.field==='单位'));
  assert.equal(quLedgerErrors([valid], new Set([valid.materialCode]))[0].row,2);
});
