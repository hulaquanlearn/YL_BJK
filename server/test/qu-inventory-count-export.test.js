const assert = require('node:assert/strict');
const test = require('node:test');
const ExcelJS = require('exceljs');
const { makeQuInventoryCountWorkbook } = require('../src/qu-inventory-count-export');

async function exportSheet(rows) {
  const buffer = await makeQuInventoryCountWorkbook(rows);
  assert.ok(Buffer.isBuffer(buffer));
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  return workbook.getWorksheet('制曲盘库清单');
}

test('制曲盘库导出沿用源表表头，差异为实盘减账面且保留文本与零值', async () => {
  const sheet = await exportSheet([
    {
      materialCode: '0000123456789012345678',
      materialDesc: '=ABC()',
      bookStock: '2',
      actualStock: 0,
      maxStock: 5,
      reorderPoint: 0,
      differenceReason: '=待人工核对',
      difference: 100
    },
    { materialCode: '505025616', materialDesc: '试验件', bookStock: 0.2, actualStock: 0.3 },
    { materialCode: '128950', materialDesc: '账实一致', bookStock: 0, actualStock: 0 }
  ]);

  assert.deepEqual(sheet.getRow(1).values.slice(1), [
    '序号', '物料编码', '物料描述', '账面数量', '实盘数量', '差异数', '最高储备值', '定购值', '差异原因'
  ]);
  assert.deepEqual(sheet.getRow(2).values.slice(1), [
    1, '0000123456789012345678', '=ABC()', 2, 0, -2, 5, 0, '=待人工核对'
  ]);
  for (const cell of ['B2', 'C2', 'I2']) assert.equal(sheet.getCell(cell).type, ExcelJS.ValueType.String);
  assert.equal(sheet.getCell('F3').value, 0.1);
  assert.equal(sheet.getCell('F4').value, 0);
});

test('制曲盘库导出缺失数量时留空，仍保留另一列实测零值', async () => {
  const sheet = await exportSheet([
    { bookStock: '', actualStock: 0 },
    { bookStock: 0, actualStock: null, maxStock: null, reorderPoint: 0 }
  ]);
  for (const cell of ['D2', 'F2', 'E3', 'F3', 'G3']) assert.equal(sheet.getCell(cell).value, null);
  for (const cell of ['E2', 'D3', 'H3']) assert.equal(sheet.getCell(cell).value, 0);
});
