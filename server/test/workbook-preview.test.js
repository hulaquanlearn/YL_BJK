const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const ExcelJS = require('exceljs');
const { once } = require('node:events');
const { pool } = require('../src/db');

test('real XLSX uploads preview inventory using read-excel-file 9 row API', async () => {
  const savedQuery = pool.query;
  const savedConnection = pool.getConnection;
  pool.query = async sql => {
    if(sql.startsWith('SELECT code FROM parts WHERE workshop_code='))return [[]];
    if (/^SELECT p\.code FROM parts/.test(sql) && sql.includes("i.workshop_code='qu_making'")) return [[]];
    throw new Error('Preview made an unexpected database query');
  };
  pool.getConnection = async () => { throw new Error('Rejected imports must never start a database transaction'); };
  const app = express();
  app.use((req, _res, next) => { req.user = { id: 1, role: req.get('x-test-role') || 'admin' }; next(); });
  app.use(require('../src/routes/parts'));
  app.use((error, _req, res, _next) => res.status(error.status || 500).json({ msg: error.message }));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const send = async (endpoint, rows, role = 'admin', workshopCode = 'qu_making') => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('导入');
    rows.forEach(row => sheet.addRow(row));
    const form = new FormData();
    if (workshopCode) form.append('workshopCode', workshopCode);
    form.append('file', new Blob([await workbook.xlsx.writeBuffer()]), 'ledger.xlsx');
    return fetch(`http://127.0.0.1:${server.address().port}${endpoint}`, {
      method: 'POST', headers: { 'x-test-role': role }, body: form
    });
  };
  try {
    const validRows = [['物料编码', '物料名称', '单位', '库存量'], ['TEST-1', '测试备件', '个', 4]];
    const invalidRows = [['物料编码', '物料名称', '不含税单价', '最高储备'], ['TEST-2', '测试备件', '未知金额', -2]];
    const preview = await send('/parts/import-preview', validRows, 'qu_making', '');
    assert.equal(preview.status, 200);
    const parts = await preview.json();
    assert.equal(parts.success, true);
    assert.equal(parts.data.workshopCode, 'qu_making');
    assert.equal(parts.data.total, 1);
    const invalidPreview = await send('/parts/import-preview', invalidRows);
    assert.equal(invalidPreview.status, 200);
    const invalidNumeric = await invalidPreview.json();
    assert.equal(invalidNumeric.success, false);
    assert.deepEqual(invalidNumeric.data.errors.map(error => error.field).sort(), ['不含税单价','最高储备'].sort());
    const errorReport = await send('/parts/import-error-report', invalidRows, 'qu_making', '');
    assert.equal(errorReport.status, 200);
    assert.match(errorReport.headers.get('content-type'), /spreadsheetml/);
    await errorReport.arrayBuffer();

    for (const endpoint of ['/parts/import-preview', '/parts/import-error-report', '/parts/import']) {
      for (const [role, workshopCode, status] of [
        ['admin', '', 400], ['admin', 'invalid', 400], ['brewing', 'raw_grain', 403], ['viewer', 'qu_making', 403]
      ]) {
        const denied = await send(endpoint, validRows, role, workshopCode);
        assert.equal(denied.status, status);
        await denied.json();
      }
    }
  } finally {
    pool.query = savedQuery;
    pool.getConnection = savedConnection;
    await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
  }
});
