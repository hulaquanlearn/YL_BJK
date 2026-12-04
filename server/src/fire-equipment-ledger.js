const Excel = require('exceljs');
const F = require('./fire-inspection');
const S = require('./fire-store');
const { parseJson } = require('./utils');

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const CATEGORIES = { extinguisher: '灭火器', hydrant: '消防栓' };
const STATES = { active: '在用', repair: '维修中', unconfigured: '未配置', retired: '退役' };
const COLUMNS = [
  ['器材编号', 15], ['类别', 11], ['器材名称', 17], ['规格', 16], ['工段', 15], ['所属区域', 19],
  ['具体位置', 32], ['数量', 9], ['状态', 12], ['生产厂家', 16], ['出厂日期', 15], ['备注', 26]
];
const HEADER_ROW = 4;
const fill = argb => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
const CENTERED = { horizontal: 'center', vertical: 'middle', wrapText: true };

async function exportEquipmentLedger(db, access, { areaId, sectionName, type, q } = {}) {
  if (areaId) F.assertArea(access, F.id(areaId));
  if (type && !Object.hasOwn(CATEGORIES, type)) F.fail(400, '器材类型筛选无效');
  const { items } = await S.points(db, access, { areaId, sectionName, type, q });
  const rows = items.flatMap(point => {
    const matched = new Set(point.matchedAssetIds);
    const location = [point.building, point.floor, point.room, point.location].filter(Boolean).join(' · ') || point.name;
    return point.assets.filter(asset => matched.has(asset.id)).map(asset => [
      String(asset.code ?? ''), CATEGORIES[asset.type] || asset.type, asset.name, asset.spec,
      point.sectionName || '未分工段', point.areaName, location, asset.quantity,
      asset.quantity == null ? '数量待核' : STATES[asset.status] || asset.status,
      asset.manufacturer, asset.manufacturedDate, asset.notes
    ]);
  });
  const workbook = new Excel.Workbook();
  const sheet = workbook.addWorksheet('消防器材台账', {
    views: [{ state: 'frozen', xSplit: 1, ySplit: HEADER_ROW, showGridLines: false }],
    pageSetup: {
      orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0,
      horizontalCentered: true, printTitlesRow: '4:4'
    }
  });
  sheet.columns = COLUMNS.map(([, width]) => ({ width }));
  const lastColumn = sheet.getColumn(COLUMNS.length).letter;
  sheet.mergeCells(`A1:${lastColumn}1`);
  sheet.mergeCells(`A2:${lastColumn}2`);
  sheet.getCell('A1').value = '消防器材台账';
  sheet.getCell('A1').font = { name: '微软雅黑', size: 16, bold: true, color: { argb: 'FF182D45' } };
  sheet.getCell('A2').value = `器材 ${rows.length} 项`;
  sheet.getCell('A2').font = { name: '微软雅黑', size: 10, color: { argb: 'FF51647A' } };
  sheet.getCell('A1').alignment = CENTERED;
  sheet.getCell('A2').alignment = CENTERED;
  sheet.getRow(1).height = 31;
  sheet.getRow(2).height = 21;
  sheet.getRow(3).height = 5;

  const header = sheet.getRow(HEADER_ROW);
  header.values = COLUMNS.map(([name]) => name);
  header.height = 25;
  header.eachCell(cell => {
    cell.font = { name: '微软雅黑', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = fill('FF273E58');
    cell.alignment = CENTERED;
  });
  for (const [index, values] of rows.entries()) {
    const row = sheet.addRow(values);
    row.eachCell({ includeEmpty: true }, cell => {
      cell.alignment = CENTERED;
      cell.font = { name: '微软雅黑', size: 10, color: { argb: 'FF20354A' } };
      if (index % 2) cell.fill = fill('FFF2F6FA');
    });
    const status = row.getCell(9);
    const current = values[8] === '在用';
    status.font = { ...status.font, bold: true, color: { argb: current ? 'FF21644B' : 'FF824A2F' } };
    status.fill = fill(current ? 'FFE8F4EE' : 'FFFAF0E5');
    const wrapped = values.map((value, index) => String(value ?? '').split('\n').reduce((lines, segment) => {
      const width = Array.from(segment).reduce((sum, char) => sum + (char.codePointAt(0) > 255 ? 2 : 1), 0);
      return lines + Math.max(1, Math.ceil(width / (COLUMNS[index][1] - 1)));
    }, 0));
    row.height = Math.min(408, Math.max(22, 13 * Math.max(...wrapped) + 8));
  }
  sheet.autoFilter = `A${HEADER_ROW}:${lastColumn}${sheet.rowCount}`;
  sheet.pageSetup.printArea = `A1:${lastColumn}${sheet.rowCount}`;
  const bytes = await workbook.xlsx.writeBuffer();
  return Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
}

async function retireLedgerAssets(pool, user, requestedIds, now = new Date()) {
  if (user?.role !== 'admin') F.fail(403, '仅系统管理员可以批量删除消防器材');
  if (!Array.isArray(requestedIds) || requestedIds.some(id => typeof id !== 'number' && (typeof id !== 'string' || !/^\d+$/.test(id)))) {
    F.fail(400, '请选择有效的消防器材');
  }
  const ids = F.ids(requestedIds).sort((a, b) => a - b);
  if (!ids.length) F.fail(400, '请先勾选要删除的消防器材');
  const assetMarkers = ids.map(() => '?').join(',');
  const stale = () => F.fail(409, '所选器材已变更，请刷新台账后重新勾选');
  return F.transaction(pool, async db => {
    const [[account]] = await db.query('SELECT role,enabled FROM app_users WHERE id=? FOR SHARE', [user.id]);
    if (!Number(account?.enabled) || account.role !== 'admin') F.fail(403, '仅系统管理员可以批量删除消防器材');

    const [locations] = await db.query(`SELECT id,point_id FROM fire_assets WHERE id IN (${assetMarkers})`, ids);
    if (locations.length !== ids.length) stale();
    const pointIds = [...new Set(locations.map(asset => Number(asset.point_id)))].sort((a, b) => a - b);
    const pointMarkers = pointIds.map(() => '?').join(',');
    const month = F.beijingMonth(now);
    const [cycles] = await db.query("SELECT id FROM fire_cycles WHERE name=? AND inspection_month=? AND status='open' ORDER BY id FOR UPDATE",
      [`@monthly:${month}`, month]);
    if (cycles.length > 1) F.fail(409, '本月点检范围重复，请先核对台账');
    const cycleId = cycles[0]?.id;
    // Photo confirmation locks the monthly snapshot before the asset. Use the same order.
    const [snapshots] = cycleId ? await db.query(
      `SELECT point_id,snapshot_json FROM fire_cycle_points WHERE cycle_id=? AND point_id IN (${pointMarkers}) ORDER BY point_id FOR UPDATE`,
      [cycleId, ...pointIds]
    ) : [[]];
    const [points] = await db.query(`SELECT id,active FROM fire_points WHERE id IN (${pointMarkers}) ORDER BY id FOR UPDATE`, pointIds);
    if (points.length !== pointIds.length || points.some(point => Number(point.active) !== 1)) stale();
    const [assets] = await db.query(
      `SELECT id,point_id,code,active,retired_at FROM fire_assets WHERE id IN (${assetMarkers}) ORDER BY id FOR UPDATE`, ids
    );
    const pointSet = new Set(pointIds);
    if (assets.length !== ids.length || assets.some(asset => Number(asset.active) !== 1 || !pointSet.has(Number(asset.point_id)))) stale();

    const [result] = await db.query(
      `UPDATE fire_assets SET active=0,retired_at=UTC_TIMESTAMP() WHERE active=1 AND id IN (${assetMarkers})`, ids
    );
    if (Number(result.affectedRows) !== ids.length) stale();
    await db.query(`UPDATE fire_points SET revision=revision+1 WHERE id IN (${pointMarkers})`, pointIds);
    const selected = new Set(ids);
    for (const row of snapshots) {
      const snapshot = parseJson(row.snapshot_json, null);
      if (!Array.isArray(snapshot?.assets)) F.fail(409, '本月点检范围无法读取，请先核对台账');
      const remaining = snapshot.assets.filter(asset => !selected.has(Number(asset.id)));
      if (remaining.length === snapshot.assets.length) continue;
      await db.query('UPDATE fire_cycle_points SET snapshot_json=? WHERE cycle_id=? AND point_id=?',
        [JSON.stringify({ ...snapshot, assets: remaining }), cycleId, row.point_id]);
    }
    const audit = { assetIds: ids, assets: assets.map(asset => ({
      id: Number(asset.id), pointId: Number(asset.point_id), code: asset.code, retiredAt: F.isoTime(asset.retired_at)
    })) };
    await db.query('INSERT INTO fire_admin_events(actor_id,action,detail_json) VALUES(?,?,?)',
      [user.id, 'equipment_batch_deleted', JSON.stringify(audit)]);
    return { deleted: ids.length, assetIds: ids };
  }, { serializeImport: true });
}

module.exports = { XLSX, exportEquipmentLedger, retireLedgerAssets };
