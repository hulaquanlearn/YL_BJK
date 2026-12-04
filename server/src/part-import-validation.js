'use strict';

function text(value) {
  return String(value ?? '').trim();
}

function duplicateLocationErrors(records, existingOccupants = []) {
  const errors = [];
  const fileLocations = new Map();
  const textLocations = new Map();

  for (const record of records) {
    const locationCode = text(record.locationCode);
    if (!locationCode) {
      const key = JSON.stringify([text(record.materialCode),text(record.warehouseAreaName),text(record.locationNote)]);
      const rows = textLocations.get(key) || [];
      rows.push(record); textLocations.set(key, rows);
      continue;
    }
    const rows = fileLocations.get(locationCode) || [];
    rows.push(record);
    fileLocations.set(locationCode, rows);
  }

  for (const rows of textLocations.values()) {
    if (rows.length < 2) continue;
    const rowNumbers = rows.map(item => item.sourceRow).join('、');
    for (const record of rows) errors.push({ row: record.sourceRow, field: '存放位置',
      reason: `同物料、同货区和同文字位置在第${rowNumbers}行重复`,
      suggestion: '同一位置只保留一行；若为不同存放点，请填写不同的位置说明' });
  }

  for (const [locationCode, rows] of fileLocations) {
    if (rows.length < 2) continue;
    const rowNumbers = rows.map(item => item.sourceRow).join('、');
    for (const record of rows) {
      errors.push({
        row: record.sourceRow,
        field: '六位库位码',
        reason: `货位${locationCode}在本次台账第${rowNumbers}行重复`,
        suggestion: '一个物理货位只保留一个备件；请修改重复行的六位库位码或清空库位后重新导入'
      });
    }
  }

  const occupantsByLocation = new Map();
  for (const occupant of existingOccupants) {
    const locationCode = text(occupant.locationCode);
    if (!locationCode) continue;
    const codes = occupantsByLocation.get(locationCode) || new Set();
    codes.add(text(occupant.materialCode));
    occupantsByLocation.set(locationCode, codes);
  }

  for (const record of records) {
    const locationCode = text(record.locationCode);
    const occupants = occupantsByLocation.get(locationCode);
    if (!locationCode || !occupants?.size) continue;
    const conflictingCodes = [...occupants].filter(code => code && code !== text(record.materialCode));
    if (!conflictingCodes.length) continue;
    errors.push({
      row: record.sourceRow,
      field: '六位库位码',
      reason: `货位${locationCode}已被物料${conflictingCodes.join('、')}占用`,
      suggestion: '为当前备件填写未被占用的六位库位码；如需调整原备件，请先在台账中修改原备件库位'
    });
  }

  return errors;
}

function duplicateMaterialCodeErrors(records) {
  const errors = [];
  const codes = new Map();
  for (const row of records) {
    const key = text(row.materialCode).toLowerCase();
    if (!codes.has(key)) codes.set(key, []);
    codes.get(key).push(row);
  }
  for (const duplicates of codes.values()) {
    if (duplicates.length < 2) continue;
    for (const row of duplicates) errors.push({ row: row.sourceRow, field: '物料编码', reason: '同一车间物料编码在清单中出现多次',
      suggestion: '请核对明细，每个编码在同一份台账中只填写一次' });
  }
  return errors;
}

function quLedgerErrors(records, ambiguousCodes = new Set()) {
  const errors = duplicateMaterialCodeErrors(records);
  for (const row of records) {
    const key = text(row.materialCode).toLowerCase();
    if (row.warehouseAreaName || row.locationCode || [row.shelf, row.position, row.layer, row.location].some(value => value != null)) {
      errors.push({ row: row.sourceRow, field: '存放位置', reason: '制曲使用文字存放位置', suggestion: '将位置说明填写到“存放位置”，货区和货架字段留空' });
    }
    if (row.unit !== '个') errors.push({ row: row.sourceRow, field: '单位', reason: '制曲备件统一以个为单位', suggestion: '填写“个”或留空' });
    if (!Number.isInteger(row.totalStock) || row.totalStock < 0 || row.totalStock > 2147483647) {
      errors.push({ row: row.sourceRow, field: '库存量', reason: '制曲库存量须为有效非负整数', suggestion: '填写 0 到 2147483647 的整数' });
    }
    if (row.maxStock != null && row.reorderPoint != null && row.maxStock < row.reorderPoint) {
      errors.push({ row: row.sourceRow, field: '订购点', reason: '订购点不能高于最高储备', suggestion: '请核对两个阈值' });
    }
    if (ambiguousCodes.has(key)) {
      errors.push({ row: row.sourceRow, field: '物料编码', reason: '线上同编码有多条有效库存', suggestion: '请先核对该编码的现有库存，分别编辑对应的记录' });
    }
  }
  return errors;
}

module.exports = { duplicateLocationErrors, duplicateMaterialCodeErrors, quLedgerErrors };
