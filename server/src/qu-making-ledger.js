'use strict';
const { readSheet } = require('read-excel-file/node');

async function readQuMakingLedger(buffer) {
  const rows = await readSheet(buffer);
  const headers = (rows[0] || []).map(value => String(value ?? '').trim());
  const required = ['物料编码', '物料描述', '实盘数量', '最高储备值', '订购值'];
  if (required.some(header => !headers.includes(header))) throw new Error('制曲盘库表缺少列：' + required.filter(header => !headers.includes(header)).join('、'));
  const codes = new Set(), records = [];
  const number = (value, row, field) => {
    if (value === '' || value == null || !Number.isFinite(Number(value)) || Number(value) < 0) throw new Error(`第${row}行${field}必须是非负数字`);
    return Number(value);
  };
  for (let index = 1; index < rows.length; index++) {
    if (!rows[index].some(value => value != null && value !== '')) continue;
    const row = Object.fromEntries(headers.map((header, column) => [header, rows[index][column]]));
    const code = String(row['物料编码'] ?? '').trim(), name = String(row['物料描述'] ?? '').trim();
    if (!code || !name || code.length > 60 || name.length > 300 || codes.has(code)) throw new Error(`第${index + 1}行编码/名称无效或物料编码重复`);
    codes.add(code);
    records.push({ code, name, unit: '个', quantity: number(row['实盘数量'], index + 1, '实盘数量'),
      maxStock: number(row['最高储备值'], index + 1, '最高储备值'), safetyStock: number(row['订购值'], index + 1, '订购值'),
      remark: String(row['差异原因'] ?? '').trim() || null });
  }
  if (!records.length) throw new Error('制曲盘库表没有物料');
  return records;
}

module.exports = { readQuMakingLedger };
