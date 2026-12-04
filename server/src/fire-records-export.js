const Excel = require('exceljs');
const sharp = require('sharp');
const { dbTime, fail, isoTime } = require('./fire-inspection');

const RESULT = { normal: '正常', abnormal: '异常', missing: '缺失' };
const TYPE = { extinguisher: '灭火器', hydrant: '消火栓' };
const MAX_CELL_LENGTH = 32767;
const MAX_EMBEDDED_PHOTO_BYTES = 64 * 1024 * 1024;
const CACHE_TTL_MS = 15 * 60 * 1000;
const CACHE_MAX_BYTES = 64 * 1024 * 1024;
const CACHE_MAX_ENTRIES = 4;
const HEADER_ROW = 2;
const PHOTO_COLUMN = 8;
const RECORD_COLUMN = 9;
const TRACE_PHOTOS_COLUMN = 20;
const TRACE_EXTRA_COLUMN = 22;
const EMU_PER_PIXEL = 9525;
const PHOTO_CELL_WIDTH = 245;
const FONT_NAME = 'Microsoft YaHei';
const INK = 'FF25364B';
const NAVY = 'FF344963';
const WHITE = 'FFFFFFFF';
const BAND = 'FFF3F6FA';
const GREEN = 'FF1C5B41';
const GREEN_LIGHT = 'FFE8F4ED';
const RED = 'FF862535';
const RED_LIGHT = 'FFF9E9EC';
const COLUMNS = [
  ['点检结果', 12], ['点检时间', 22], ['器材编号', 16], ['点检位置', 25],
  ['区域／工段', 18], ['点检人', 13], ['异常与现场说明', 32],
  ['现场照片', 35], ['记录编号', 13],
  ['周期', 18], ['点位编号', 16], ['点位名称', 24], ['原位置', 35],
  ['区域', 18], ['工段', 18], ['提交时间（北京时间）', 26], ['补录原因', 28],
  ['点检说明（原文）', 35], ['器材点检明细', 55], ['照片信息', 55], ['照片数', 10]
];
const ISSUE_COLUMNS = [
  ['整改状态', 12], ['发现时间', 22], ['器材编号', 16], ['区域／工段', 20], ['点检位置', 25], ['点检人', 13],
  ['异常情况', 34], ['整改与复核', 40], ['点检照片', 35], ['整改照片', 35], ['点检周期', 16], ['异常编号', 12]
];
const ISSUE_STATUS = { open: '待整改', resolved: '待复核', closed: '已关闭' };
const ISSUE_ACTION = { resolve: '登记整改', close: '复核关闭', reopen: '重新打开' };
const fill = argb => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
const bodyFont = { name: FONT_NAME, size: 11, color: { argb: INK } };
const centered = { vertical: 'middle', horizontal: 'center', wrapText: true };
const bandFill = fill(BAND);
const statusStyle = {
  normal: { fill: fill(GREEN_LIGHT), font: { ...bodyFont, bold: true, color: { argb: GREEN } } },
  abnormal: { fill: fill(RED_LIGHT), font: { ...bodyFont, bold: true, color: { argb: RED } } }
};

function createWorkbookCache() {
  const entries = new Map();
  let bytes = 0;

  function drop(key) {
    const entry = entries.get(key);
    if (!entry) return;
    clearTimeout(entry.timer);
    bytes -= entry.buffer.length;
    entries.delete(key);
  }

  return {
    get(key) {
      const entry = entries.get(key);
      if (!entry) return;
      if (entry.expiresAt <= Date.now()) {
        drop(key);
        return;
      }
      entries.delete(key);
      entries.set(key, entry);
      return entry.buffer;
    },
    set(key, buffer) {
      if (buffer.length > CACHE_MAX_BYTES) return;
      drop(key);
      while (entries.size >= CACHE_MAX_ENTRIES || bytes + buffer.length > CACHE_MAX_BYTES) {
        drop(entries.keys().next().value);
      }
      const timer = setTimeout(() => drop(key), CACHE_TTL_MS).unref();
      entries.set(key, { buffer, expiresAt: Date.now() + CACHE_TTL_MS, timer });
      bytes += buffer.length;
    }
  };
}

function beijingTime(time) {
  const utc = Date.parse(time);
  return Number.isFinite(utc) ? dbTime(new Date(utc + 8 * 3600000)) : '';
}

function reportSheet(book, name = '消防点检记录', columns = COLUMNS, visibleColumns = RECORD_COLUMN) {
  const sheet = book.addWorksheet(name, {
    views: [{ state: 'frozen', xSplit: 2, ySplit: HEADER_ROW, showGridLines: false, zoomScale: 90 }],
    pageSetup: {
      paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0,
      printTitlesRow: `1:${HEADER_ROW}`, horizontalCentered: true,
      margins: { left: 0.25, right: 0.25, top: 0.35, bottom: 0.35, header: 0.15, footer: 0.15 }
    }
  });
  sheet.columns = columns.map(([, width], index) => ({
    width, hidden: index >= visibleColumns,
    style: { font: bodyFont, alignment: index < visibleColumns ? centered : { vertical: 'top', wrapText: true } }
  }));
  const header = sheet.getRow(HEADER_ROW);
  header.values = columns.map(([label]) => label);
  header.height = 25;
  header.font = { ...bodyFont, bold: true, color: { argb: WHITE } };
  header.fill = fill(NAVY);
  header.alignment = centered;
  return sheet;
}

function reportHeading(sheet, cycles) {
  const cycle = cycles.size === 1 ? cycles.values().next().value : '';
  const title = !cycle || cycle.length > 24 ? '消防点检记录'
    : cycle.endsWith('消防点检记录') ? cycle
      : cycle.endsWith('消防点检') ? `${cycle}记录` : `${cycle}　消防点检记录`;
  reportTitle(sheet, title, 'I');
}

function reportTitle(sheet, title, lastColumn) {
  sheet.mergeCells(`A1:${lastColumn}1`);
  const titleCell = sheet.getCell('A1');
  titleCell.value = title;
  titleCell.font = { ...bodyFont, bold: true, size: 17 };
  titleCell.alignment = centered;
  sheet.getRow(1).height = 33;
}

function overviewRemark(value) {
  return String(value || '')
    .replace(/^(?:AI识别|拍照点检)\d{4}-\d{2}检查卡各项正常(?:；人工确认：[^\n]*)?$/, '')
    .replace(/^(?:AI识别|拍照点检)\d{4}-\d{2}检查卡异常[：:]\s*/, '')
    .trim();
}

function traceChunks(value, limit = MAX_CELL_LENGTH) {
  const chunks = [];
  while (value.length > limit) {
    const previousLine = value.lastIndexOf('\n', limit);
    const end = previousLine > 0 ? previousLine
      : value.slice(0, limit).replace(/[\uD800-\uDBFF]$/u, '').length;
    chunks.push(value.slice(0, end));
    value = value.slice(end + (previousLine > 0 ? 1 : 0));
  }
  chunks.push(value);
  return chunks;
}

function recordHeight(values) {
  return tableTextHeight(values, COLUMNS, [2, 3, 4, 5, 6], 123);
}

function tableTextHeight(values, columns, wrappedColumns, maxHeight) {
  const lines = Math.max(1, ...wrappedColumns.map(index =>
    String(values[index] || '').split('\n').reduce((total, line) => {
      const textWidth = line.length + (line.match(/[^\x00-\xff]/g) || []).length;
      return total + Math.max(1, Math.ceil(textWidth / (columns[index][1] - 3)));
    }, 0)));
  return Math.min(maxHeight, Math.max(31, 14 * lines + 10));
}

function photoGrid(previews) {
  const columns = previews.length > 6 ? 3 : Math.min(previews.length, 2);
  const rows = Math.ceil(previews.length / columns);
  const gap = 5, tileWidth = columns === 1 ? 160 : Math.floor((218 - (columns - 1) * gap) / columns);
  const tileHeight = Math.min(columns === 1 ? 82 : 74, Math.floor((480 - rows * gap) / rows));
  const gridHeight = rows * tileHeight + (rows - 1) * gap;
  return { columns, rows, gap, tileWidth, tileHeight, gridHeight };
}

function placeRecordPhotos(sheet, row, previews, unavailable, photoColumn = PHOTO_COLUMN) {
  const cell = row.getCell(photoColumn);
  if (previews.length === 0) {
    cell.value = unavailable ? '照片不可读取' : '无现场照片';
    if (unavailable) cell.font = statusStyle.abnormal.font;
    return;
  }
  const { columns, gap, tileWidth, tileHeight, gridHeight } = photoGrid(previews);
  if (unavailable) {
    const note = row.getCell(7);
    note.value = [note.text, `另有 ${unavailable} 张照片不可读取`].filter(Boolean).join('\n');
    row.height = recordHeight(row.values.slice(1));
  }
  row.height = Math.max(row.height, (gridHeight + 14) * 0.75);
  function anchor(x, y) {
    return {
      nativeCol: photoColumn - 1, nativeColOff: Math.round(x * EMU_PER_PIXEL),
      nativeRow: row.number - 1, nativeRowOff: Math.round(y * EMU_PER_PIXEL)
    };
  }
  for (const [index, {imageId, width, height}] of previews.entries()) {
    const scale = Math.min(tileWidth / width, tileHeight / height, 1);
    const displayWidth = width * scale, displayHeight = height * scale;
    const gridRow = Math.floor(index / columns), gridColumn = index % columns;
    const rowColumns = Math.min(columns, previews.length - gridRow * columns);
    const left = (PHOTO_CELL_WIDTH - rowColumns * tileWidth - (rowColumns - 1) * gap) / 2;
    const x = left + gridColumn * (tileWidth + gap) + (tileWidth - displayWidth) / 2;
    const y = (row.height / 0.75 - gridHeight) / 2 + gridRow * (tileHeight + gap) + (tileHeight - displayHeight) / 2;
    sheet.addImage(imageId, {
      tl: anchor(x, y), br: anchor(x + displayWidth, y + displayHeight), editAs: 'twoCell'
    });
  }
}

async function photoPreview(image) {
  if (!image?.length) return null;
  try {
    return await sharp(image, { limitInputPixels: 30000000 }).rotate()
      .resize({ width: 640, height: 640, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 65 }).toBuffer({ resolveWithObject: true });
  } catch {
    return null;
  }
}

async function recordsWorkbook(records, photos, signal, stats = {}) {
  signal?.throwIfAborted();
  stats.unreadablePhotos = 0;
  const book = new Excel.Workbook();
  const sheet = reportSheet(book);
  const rowsById = new Map();
  const cycles = new Set();

  for (const record of records) {
    const point = record.pointSnapshot;
    const checkedAt = beijingTime(record.actualCheckedAt);
    const codes = new Set(), notes = new Set(), assetDetails = [];
    const recordNote = overviewRemark(record.remark);
    if (recordNote) notes.add(recordNote);
    for (const item of record.items) {
      const asset = item.assetSnapshot || point.assets?.find(asset => Number(asset.id) === Number(item.assetId)) || {};
      const code = String(asset.code || '');
      const result = RESULT[item.result] || item.result;
      if (code) codes.add(code);
      const itemNote = overviewRemark(item.remark);
      if (item.result !== 'normal' && !notes.has(itemNote)) {
        notes.add([record.items.length > 1 ? code : '', itemNote || result].filter(Boolean).join(' '));
      }
      assetDetails.push([
        code && `器材编号 ${code}`, item.assetId && `内部编号 ${item.assetId}`,
        TYPE[asset.type] || asset.type, asset.name, asset.spec,
        result && `结果 ${result}`, item.remark && `说明 ${item.remark}`
      ].filter(Boolean).join('　'));
    }
    const assetCodes = [...codes];
    const codeList = assetCodes.length > 4 ? `${assetCodes.slice(0, 4).join('、')} 等 ${assetCodes.length} 件` : assetCodes.join('、');
    const note = [...notes].filter(Boolean).join('\n');
    const shortNote = note.length > 180 ? `${note.slice(0, 177).replace(/[\uD800-\uDBFF]$/u, '')}…` : note;
    const areaSection = [...new Set([point.areaName, point.sectionName].filter(Boolean))].join(' / ');
    const [assetTrace, ...continuations] = traceChunks(assetDetails.join('\n'));
    const values = [
      RESULT[record.result] || '', checkedAt ? new Date(checkedAt.replace(' ', 'T') + 'Z') : null,
      codeList, point.location || point.name || '', areaSection, record.actorName, shortNote || null,
      null, record.id, record.cycleName, point.code, point.name, point.location, point.areaName,
      point.sectionName, beijingTime(record.submittedAt), record.backfillReason, record.remark, assetTrace,
      '', record.photoCount, ...continuations
    ];
    for (let offset = 0; offset < continuations.length; offset++) {
      const column = TRACE_EXTRA_COLUMN + offset;
      const heading = sheet.getRow(HEADER_ROW).getCell(column);
      if (heading.value) continue;
      sheet.getColumn(column).hidden = true;
      sheet.getColumn(column).width = 55;
      heading.value = `器材点检明细（续 ${offset + 2}）`;
      heading.font = sheet.getRow(HEADER_ROW).font;
      heading.fill = sheet.getRow(HEADER_ROW).fill;
    }
    const row = sheet.addRow(values);
    row.height = recordHeight(values);
    if ((row.number - HEADER_ROW) % 2 === 0) row.fill = bandFill;
    row.getCell(2).numFmt = 'yyyy-mm-dd hh:mm:ss';
    const status = statusStyle[record.result];
    if (status) {
      row.getCell(1).fill = status.fill;
      row.getCell(1).font = status.font;
    }
    if (record.cycleName) cycles.add(record.cycleName);
    rowsById.set(record.id, { row, record, previews: [], photoDetails: [] });
  }

  let photoBytes = 0;
  for await (const photo of photos) {
    const output = rowsById.get(Number(photo.record_id));
    const { record, previews, photoDetails } = output;
    const item = photo.asset_id == null ? null : record.items.find(item => Number(item.assetId) === Number(photo.asset_id));
    const assetCode = item?.assetSnapshot?.code;
    const preview = await photoPreview(photo.image);
    signal?.throwIfAborted();
    photoDetails.push([
      photo.id && `照片编号 ${photo.id}`, photo.filename, assetCode && `器材编号 ${assetCode}`,
      photo.asset_id == null ? '点位照片' : `器材内部编号 ${photo.asset_id}`,
      RESULT[item?.result || record.result], beijingTime(isoTime(photo.created_at)),
      preview ? '' : '照片不可读取'
    ].filter(Boolean).join('　'));
    if (!preview) continue;
    photoBytes += preview.data.length;
    if (photoBytes > MAX_EMBEDDED_PHOTO_BYTES) fail(400, '导出照片数据量过大，请缩小日期、工段或区域后重试');
    const imageId = book.addImage({ buffer: preview.data, extension: 'jpeg' });
    previews.push({ imageId, width: preview.info.width, height: preview.info.height });
  }
  for (const {row, record, previews, photoDetails} of rowsById.values()) {
    row.getCell(TRACE_PHOTOS_COLUMN).value = photoDetails.join('\n');
    const missing = Math.max(Number(record.photoCount) || 0, photoDetails.length) - previews.length;
    stats.unreadablePhotos += missing;
    placeRecordPhotos(sheet, row, previews, missing);
  }
  reportHeading(sheet, cycles);
  sheet.autoFilter = { from: `A${HEADER_ROW}`, to: { row: sheet.rowCount, column: sheet.columnCount } };
  sheet.pageSetup.printArea = `A1:I${sheet.rowCount}`;
  signal?.throwIfAborted();
  const buffer = await book.xlsx.writeBuffer();
  return Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
}

async function issuesWorkbook(issues, photos, signal, stats = {}) {
  signal?.throwIfAborted();
  const name = '消防异常整改记录', book = new Excel.Workbook();
  const sheet = reportSheet(book, name, ISSUE_COLUMNS, ISSUE_COLUMNS.length);
  const evidence = new Map(issues.map(issue => [issue.id, { inspection: [], rectification: [], missing: { inspection: 0, rectification: 0 } }]));
  stats.unreadablePhotos = 0;
  let photoBytes = 0;
  for await (const photo of photos) {
    const issue = evidence.get(Number(photo.export_issue_id));
    const preview = await photoPreview(photo.image);
    signal?.throwIfAborted();
    if (!preview) {
      issue.missing[photo.stage]++;
      stats.unreadablePhotos++;
      continue;
    }
    photoBytes += preview.data.length;
    if (photoBytes > MAX_EMBEDDED_PHOTO_BYTES) fail(400, '导出照片数据量过大，请缩小工段、区域或整改状态范围后重试');
    issue[photo.stage].push({ imageId: book.addImage({ buffer: preview.data, extension: 'jpeg' }),
      width: preview.info.width, height: preview.info.height });
  }

  const photosPerRow = 18;
  for (const [index, issue] of issues.entries()) {
    const point = issue.point, proof = evidence.get(issue.id), description = new Set(), codes = new Set();
    const issueNote = overviewRemark(issue.remark);
    if (issueNote) description.add(issueNote);
    for (const item of issue.items) {
      const code = item.assetSnapshot?.code || item.assetSnapshot?.name;
      if (code) codes.add(code);
      const note = overviewRemark(item.remark);
      if (note && description.has(note)) continue;
      description.add([issue.items.length > 1 ? code : '', note || RESULT[item.result]].filter(Boolean).join(' '));
    }
    const actions = issue.events.filter(event => !['opened', 'created', 'open'].includes(event.action)).map(event =>
      [ISSUE_ACTION[event.action] || event.action, beijingTime(event.createdAt), event.actorName, event.remark].filter(Boolean).join(' · '));
    if (proof.inspection.length && proof.missing.inspection) description.add(`另有 ${proof.missing.inspection} 张点检照片不可读取`);
    if (proof.rectification.length && proof.missing.rectification) actions.push(`另有 ${proof.missing.rectification} 张整改照片不可读取`);
    const notes = traceChunks([...description].filter(Boolean).join('\n'), 320);
    const treatments = traceChunks(actions.join('\n'), 360);
    const codeLines = traceChunks([...codes].join('、') || point.code || '', 200);
    const rowCount = Math.max(notes.length, treatments.length, codeLines.length, Math.ceil(proof.inspection.length / photosPerRow), Math.ceil(proof.rectification.length / photosPerRow));
    const checkedAt = beijingTime(issue.createdAt || issue.actualCheckedAt);
    for (let part = 0; part < rowCount; part++) {
      const pictures = [proof.inspection, proof.rectification].map(group => group.slice(part * photosPerRow, (part + 1) * photosPerRow));
      const values = [ISSUE_STATUS[issue.status] || issue.status, checkedAt ? new Date(checkedAt.replace(' ', 'T') + 'Z') : null,
        codeLines[part] || null, [...new Set([point.areaName, point.sectionName].filter(Boolean))].join(' / '), point.location || point.name,
        issue.actorName, notes[part] || null, treatments[part] || null, null, null, issue.cycleName, issue.id];
      const row = sheet.addRow(values);
      row.height = Math.max(tableTextHeight(values, ISSUE_COLUMNS, [2, 3, 4, 5, 6, 7], 380),
        ...pictures.map(group => group.length ? (photoGrid(group).gridHeight + 14) * 0.75 : 0));
      if (index % 2 === 1) row.fill = bandFill;
      row.getCell(2).numFmt = 'yyyy-mm-dd hh:mm:ss';
      const status = issue.status === 'closed' ? statusStyle.normal : issue.status === 'open' ? statusStyle.abnormal
        : { fill: fill('FFFFF2DF'), font: { ...bodyFont, bold: true, color: { argb: 'FF865713' } } };
      row.getCell(1).fill = status.fill;
      row.getCell(1).font = status.font;
      pictures.forEach((group, offset) => {
        const stage = offset ? 'rectification' : 'inspection';
        if (group.length || !part) placeRecordPhotos(sheet, row, group, group.length ? 0 : proof.missing[stage], 9 + offset);
      });
    }
  }
  reportTitle(sheet, name, 'L');
  sheet.autoFilter = { from: `A${HEADER_ROW}`, to: { row: sheet.rowCount, column: ISSUE_COLUMNS.length } };
  sheet.pageSetup.printArea = `A1:L${sheet.rowCount}`;
  signal?.throwIfAborted();
  const buffer = await book.xlsx.writeBuffer();
  return Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
}

module.exports = { recordsWorkbook, issuesWorkbook, createWorkbookCache };
