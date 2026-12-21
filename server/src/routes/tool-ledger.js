const express = require('express');
const multer = require('multer');
const Excel = require('exceljs');
const { ApiError, asyncHandler, positiveInt } = require('../utils');
const ledger = require('../tool-ledger');

function createRouter(pool) {
  const router = express.Router();
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: ledger.uploadLimit, files: 1, fields: 2 } }).single('file');
  const send = (res, data) => res.json({ success: true, data });

  router.use((req, res, next) => {
    const canAccess = ['GET', 'HEAD'].includes(req.method) ? ledger.canRead : ledger.canManage;
    if (!canAccess(req.user)) return next(new ApiError(403, '当前账号没有此工具台账权限'));
    next();
  });
  const manager = (req, res, next) => ledger.canManage(req.user)
    ? next() : next(new ApiError(403, '仅系统管理员和原粮车间管理员可维护工具台账'));
  const workbookUpload = (req, res, next) => upload(req, res, error => {
    if (error || !req.file || !/\.xlsx$/i.test(req.file.originalname)) return next(new ApiError(400, '请选择2MB以内的xlsx台账'));
    next();
  });

  router.get('/', asyncHandler(async (req, res) => {
    const canManage = ledger.canManage(req.user);
    const { where, params, scope } = ledger.filter(req.query, canManage);
    const size = positiveInt(req.query.size, 30, 100);
    const requestedPage = positiveInt(req.query.page, 1, 100000);
    const [[count]] = await pool.query(`SELECT COUNT(*) AS total FROM tool_ledger_entries e WHERE ${where}`, params);
    const page = Math.min(requestedPage, Math.max(1, Math.ceil(Number(count.total) / size)));
    const [rows] = await pool.query(`SELECT ${ledger.columns} FROM tool_ledger_entries e
      WHERE ${where} ORDER BY section_name,id LIMIT ? OFFSET ?`, [...params, size, (page - 1) * size]);
    const [locations] = await pool.query(`SELECT DISTINCT section_name AS section, location FROM tool_ledger_entries e
      WHERE ${scope.condition} ORDER BY section_name,location`, scope.params);
    send(res, { rows, total: Number(count.total), page, size, locations, canManage });
  }));

  router.get('/export', manager, asyncHandler(async (req, res) => {
    if (req.query.status === 'recycled') throw new ApiError(400, '请先恢复工具记录再导出');
    const { where, params } = ledger.filter(req.query, true);
    const [rows] = await pool.query(`SELECT ${ledger.columns} FROM tool_ledger_entries e
      WHERE ${where} ORDER BY section_name,id LIMIT 10001`, params);
    if (rows.length > 10000) throw new ApiError(400, '请按工段或放置位置筛选后再导出');
    const workbook = new Excel.Workbook();
    const sheet = workbook.addWorksheet('工具台账', { views: [{ state: 'frozen', ySplit: 1 }] });
    sheet.columns = [
      { header: '工段', key: 'section', width: 16 }, { header: '名称', key: 'name', width: 32 },
      { header: '型号', key: 'model', width: 26 }, { header: '数量', key: 'quantity', width: 12 },
      { header: '放置位置', key: 'location', width: 38 }, { header: '备注', key: 'notes', width: 36 },
      { header: '核对状态', key: 'review', width: 22 }
    ];
    sheet.getRow(1).font = { bold: true };
    sheet.autoFilter = 'A1:G1';
    sheet.addRows(rows.map(row => ({
      ...row,
      review: [row.quantity === null && '数量待核对', row.duplicateCandidate && '疑似重复'].filter(Boolean).join('、')
    })));
    res.attachment('原粮车间工具台账.xlsx');
    res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(Buffer.from(await workbook.xlsx.writeBuffer()));
  }));

  router.get('/selection', manager, asyncHandler(async (req, res) => {
    send(res, await ledger.filteredSelection(pool, req.query));
  }));

  router.post('/import/preview', workbookUpload, asyncHandler(async (req, res) => {
    send(res, await ledger.importPreview(pool, await ledger.parseWorkbook(req.file.buffer)));
  }));
  router.post('/import/commit', workbookUpload, asyncHandler(async (req, res) => {
    const parsed = await ledger.parseWorkbook(req.file.buffer);
    if (parsed.fileHash !== req.body.fileHash) throw new ApiError(409, '文件与导入预览不一致，请重新预览');
    const fileName = Buffer.from(req.file.originalname, 'latin1').toString('utf8').replace(/[\\/]/g, '').slice(0, 220);
    send(res, await ledger.commitImport(pool, parsed, { fileName, actorId: req.user.id, acknowledged: req.body.acknowledged === 'true' }));
  }));

  router.post('/', asyncHandler(async (req, res) => {
    send(res, await ledger.saveEntry(pool, { body: req.body }));
  }));
  router.post('/recycle', asyncHandler(async (req, res) => {
    send(res, await ledger.changeRecycleState(pool, {
      entries: req.body?.entries, snapshot: req.body?.snapshot
    }));
  }));
  router.post('/:id/restore', asyncHandler(async (req, res) => {
    const id = positiveInt(req.params.id, 0, 4294967295);
    send(res, await ledger.changeRecycleState(pool, { entries: [{ id, revision: req.body?.revision }], restore: true }));
  }));
  router.patch('/:id', asyncHandler(async (req, res) => {
    if (!/^[1-9]\d{0,9}$/.test(req.params.id) || Number(req.params.id) > 4294967295) throw new ApiError(400, '工具编号无效');
    send(res, await ledger.saveEntry(pool, { id: Number(req.params.id), body: req.body }));
  }));
  return router;
}

module.exports = { createRouter };
