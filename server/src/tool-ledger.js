const { createHash } = require('node:crypto');
const { readFile } = require('node:fs/promises');
const { join } = require('node:path');
const Excel = require('exceljs');
const yauzl = require('yauzl');
const { ApiError } = require('./utils');

const uploadLimit = 2 * 1024 * 1024;
const maxRows = 2000;
const maxQuantity = 999999;
const maxSelection = 10000;
const fields = [
  ['section', '工段', 80, true], ['name', '名称', 180, true], ['model', '型号', 180, false],
  ['location', '放置位置', 200, true], ['notes', '备注', 600, false]
];
const columns = 'id, section_name AS section, tool_name AS name, model, quantity, location, notes, active, revision, deleted_at AS deletedAt, duplicate_candidate AS duplicateCandidate';

function canManage(user) {
  return user?.role === 'admin' || user?.role === 'raw_grain' && !['read', 'deny'].includes(user.featurePermissions?.['tool-ledger']);
}

function canRead(user) {
  if (user?.role === 'admin') return true;
  if (user?.featurePermissions?.['tool-ledger'] === 'deny') return false;
  return user?.role === 'raw_grain' || user?.role === 'viewer' && user.staffWorkshopCode === 'raw_grain' && user.staffPosition === 'shift_leader';
}

async function ensureSchema(pool) {
  const sql = await readFile(join(__dirname, '../sql/migration_tool_ledger_20261208.sql'), 'utf8');
  for (const statement of sql.split(';').map(value => value.trim()).filter(Boolean)) {
    await pool.query(statement);
  }
  const [deletionColumn] = await pool.query("SHOW COLUMNS FROM tool_ledger_entries WHERE Field='deleted_at'");
  if (!deletionColumn.length) {
    try {
      await pool.query('ALTER TABLE tool_ledger_entries ADD COLUMN deleted_at DATETIME NULL DEFAULT NULL');
    } catch (error) {
      if (error.code !== 'ER_DUP_FIELDNAME') throw error;
    }
  }
}

function textValue(value) {
  if (value == null) return '';
  if (typeof value === 'object') {
    if ('formula' in value || 'sharedFormula' in value) return textValue(value.result);
    if (Array.isArray(value.richText)) return value.richText.map(part => part.text).join('');
    return value.text || value.error || '';
  }
  return String(value);
}

function normalize(value) {
  return value.normalize('NFKC').toLowerCase().replace(/\s+/gu, '');
}

function matchKey(row) {
  return JSON.stringify([row.section, row.name, row.model, row.location].map(normalize));
}

function validateEntry(value = {}) {
  const entry = {};
  for (const [key, label, limit, required] of fields) {
    const input = value[key] ?? '';
    if (typeof input !== 'string') throw new ApiError(400, `${label}必须是文本`);
    const cleaned = key === 'notes' ? input.trim() : input.replace(/\s+/gu, ' ').trim();
    if (required && !cleaned) throw new ApiError(400, `请填写${label}`);
    if (cleaned.length > limit) throw new ApiError(400, `${label}最多${limit}个字符`);
    entry[key] = cleaned;
  }
  entry.quantity = value.quantity ?? null;
  if (entry.quantity !== null && (!Number.isInteger(entry.quantity) || entry.quantity < 0 || entry.quantity > maxQuantity)) {
    throw new ApiError(400, `数量须为0至${maxQuantity}的整数，待核对可留空`);
  }
  return entry;
}

function checkWorkbookArchive(buffer) {
  return new Promise((resolve, reject) => {
    const invalid = () => new ApiError(400, '无法读取台账，请上传有效的xlsx文件');
    yauzl.fromBuffer(buffer, { lazyEntries: true }, (error, zip) => {
      if (error) return reject(invalid());
      let entries = 0;
      let expandedBytes = 0;
      zip.on('error', () => reject(invalid()));
      zip.on('end', resolve);
      zip.on('entry', entry => {
        entries++;
        expandedBytes += entry.uncompressedSize;
        if (entries > 500 || expandedBytes > 24 * 1024 * 1024) {
          zip.close();
          return reject(new ApiError(400, '台账内容过大，请拆分工作表后上传'));
        }
        zip.readEntry();
      });
      zip.readEntry();
    });
  });
}

async function parseWorkbook(buffer) {
  if (!Buffer.isBuffer(buffer) || !buffer.length || buffer.length > uploadLimit) throw new ApiError(400, '请选择2MB以内的xlsx台账');
  await checkWorkbookArchive(buffer);
  const workbook = new Excel.Workbook();
  try { await workbook.xlsx.load(buffer, { ignoreNodes: ['drawing', 'legacyDrawing', 'extLst'] }); }
  catch { throw new ApiError(400, '无法读取台账，请上传有效的xlsx文件'); }
  const rows = [];
  const errors = [];
  const requiredHeaders = ['工段', '名称', '数量', '放置位置'];
  for (const sheet of workbook.worksheets) {
    let header;
    for (let i = 1; i <= Math.min(15, sheet.rowCount); i++) {
      const cells = new Map();
      sheet.getRow(i).eachCell((cell, index) => cells.set(normalize(textValue(cell.value)), index));
      if (requiredHeaders.every(label => cells.has(label))) {
        header = { row: i, cells };
        break;
      }
    }
    if (!header) {
      if (sheet.actualRowCount) errors.push({ sheet: sheet.name, message: '缺少工段、名称、数量或放置位置表头' });
      continue;
    }
    sheet.eachRow((row, rowNumber) => {
      if (rowNumber <= header.row) return;
      const value = label => header.cells.has(label) ? textValue(row.getCell(header.cells.get(label)).value).trim() : '';
      const input = Object.fromEntries(fields.map(([key, label]) => [key, value(label)]));
      const rawQuantity = value('数量');
      if (!rawQuantity && Object.values(input).every(value => !value)) return;
      if (rows.length + errors.length >= maxRows) throw new ApiError(400, `一次最多导入${maxRows}行`);
      const source = { sheet: sheet.name, row: rowNumber };
      const digits = rawQuantity.normalize('NFKC');
      const quantity = /^\d+$/.test(digits) && Number(digits) <= maxQuantity ? Number(digits) : null;
      try {
        if (rawQuantity.length > 200) throw new ApiError(400, '原表数量最多200个字符');
        rows.push({ ...validateEntry({ ...input, quantity }), ...source, rawQuantity, duplicateCandidate: false });
      } catch (error) {
        errors.push({ ...source, message: error.message });
      }
    });
  }
  if (!rows.length && !errors.length) throw new ApiError(400, '台账中没有可读取的工具记录');
  return { fileHash: createHash('sha256').update(buffer).digest('hex'), rows, errors };
}

async function importPreview(db, parsed, { inserting = false } = {}) {
  const [[imported]] = await db.query('SELECT id, row_count AS rowCount FROM tool_ledger_imports WHERE file_hash=?', [parsed.fileHash]);
  const [existing] = await db.query('SELECT section_name AS section, tool_name AS name, model, location FROM tool_ledger_entries WHERE active=1 AND deleted_at IS NULL');
  const keys = new Set(existing.map(matchKey));
  const counts = new Map();
  for (const row of parsed.rows) {
    const key = matchKey(row);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const rows = parsed.rows.map(row => {
    const key = matchKey(row);
    return { ...row, duplicateCandidate: counts.get(key) > 1 || ((!imported || inserting) && keys.has(key)) };
  });
  return { ...parsed, imported: imported || null, rows };
}

async function transaction(pool, run) {
  const db = await pool.getConnection();
  try {
    await db.beginTransaction();
    const result = await run(db);
    await db.commit();
    return result;
  } catch (error) {
    await db.rollback();
    throw error;
  } finally {
    db.release();
  }
}

async function commitImport(pool, parsed, { fileName, actorId = null, acknowledged = false }) {
  if (!parsed.rows.length || parsed.errors.length) throw new ApiError(400, '请修正原表中的错误行后重新预览');
  try {
    return await transaction(pool, async db => {
      const [batch] = await db.query(
        'INSERT INTO tool_ledger_imports (file_hash,file_name,actor_id,row_count) VALUES (?,?,?,?)',
        [parsed.fileHash, fileName, actorId, parsed.rows.length]
      );
      const preview = await importPreview(db, parsed, { inserting: true });
      const rows = preview.rows;
      if (!acknowledged && rows.some(row => row.quantity === null || row.duplicateCandidate)) {
        throw new ApiError(409, '请确认数量待核对项和疑似重复项，再提交导入');
      }
      for (let offset = 0; offset < rows.length; offset += 200) {
        const values = rows.slice(offset, offset + 200).map(row => [
          row.section, row.name, row.model, row.quantity, row.location, row.notes,
          batch.insertId, row.sheet, row.row, row.rawQuantity, Number(row.duplicateCandidate)
        ]);
        await db.query(`INSERT INTO tool_ledger_entries
          (section_name,tool_name,model,quantity,location,notes,import_id,source_sheet,source_row,source_quantity,duplicate_candidate)
          VALUES ?`, [values]);
      }
      return { id: batch.insertId, rowCount: rows.length, alreadyImported: false };
    });
  } catch (error) {
    if (error.code !== 'ER_DUP_ENTRY') throw error;
    const [[batch]] = await pool.query('SELECT id,row_count AS rowCount FROM tool_ledger_imports WHERE file_hash=?', [parsed.fileHash]);
    if (!batch) throw error;
    return { ...batch, alreadyImported: true };
  }
}

function filter(query, manager) {
  const scope = manager && query.status === 'recycled'
    ? { condition: 'e.deleted_at IS NOT NULL', params: [] }
    : { condition: 'e.active=? AND e.deleted_at IS NULL', params: [manager && query.status === 'inactive' ? 0 : 1] };
  const where = [scope.condition];
  const params = [...scope.params];
  if (query.status === 'review') where.push('(e.quantity IS NULL OR e.duplicate_candidate=1)');
  for (const [key, column] of [['section', 'section_name'], ['location', 'location']]) {
    if (typeof query[key] !== 'string' || !query[key].trim()) continue;
    where.push(`e.${column}=?`);
    params.push(query[key].trim().slice(0, 200));
  }
  if (typeof query.q === 'string' && query.q.trim()) {
    const pattern = '%' + query.q.trim().slice(0, 180).replace(/[!%_]/g, '!$&') + '%';
    where.push("(e.tool_name LIKE ? ESCAPE '!' OR e.model LIKE ? ESCAPE '!')");
    params.push(pattern, pattern);
  }
  return { where: where.join(' AND '), params, scope };
}

async function lockedEntry(db, id, revision) {
  const [[before]] = await db.query(`SELECT ${columns} FROM tool_ledger_entries WHERE id=? FOR UPDATE`, [id]);
  if (!before) throw new ApiError(404, '工具记录不存在');
  if (before.revision !== revision) throw new ApiError(409, '这条工具记录已被更新，请刷新后重试');
  return before;
}

function selectionFingerprint(rows) {
  return createHash('sha256').update(JSON.stringify(rows.map(({ id, revision }) => [id, revision]))).digest('hex');
}

async function filteredSelection(db, filters, lock = false) {
  if (!filters || typeof filters !== 'object' || Array.isArray(filters) || filters.status === 'recycled') {
    throw new ApiError(400, '请选择有效的工具台账筛选条件');
  }
  const { where, params } = filter(filters, true);
  const fields = lock ? columns : 'id, revision, tool_name AS name, section_name AS section, location';
  const [rows] = await db.query(`SELECT ${fields} FROM tool_ledger_entries e
    WHERE ${where} ORDER BY e.id LIMIT ?${lock ? ' FOR UPDATE' : ''}`, [...params, maxSelection + 1]);
  if (rows.length > maxSelection) throw new ApiError(400, '结果超过 10000 条，请按工段或放置位置缩小范围');
  return { rows, fingerprint: selectionFingerprint(rows) };
}

async function changeRecycleState(pool, { entries, restore = false, snapshot }) {
  if (!Array.isArray(entries) || !entries.length || entries.length > maxSelection
      || entries.some(item => !Number.isInteger(item?.id) || item.id < 1 || item.id > 4294967295
        || !Number.isInteger(item.revision) || item.revision < 1 || item.revision > 4294967295)
      || new Set(entries.map(item => item.id)).size !== entries.length) {
    throw new ApiError(400, '请选择 1 至 10000 条有效且不重复的工具记录');
  }
  if (snapshot !== undefined && (restore || typeof snapshot?.fingerprint !== 'string'
    || !/^[a-f0-9]{64}$/.test(snapshot.fingerprint))) throw new ApiError(400, '请重新选择筛选结果');
  const ids = entries.map(item => item.id).sort((a, b) => a - b);
  return transaction(pool, async db => {
    let matched;
    if (snapshot) {
      const found = await filteredSelection(db, snapshot.filters, true);
      if (found.fingerprint !== snapshot.fingerprint) throw new ApiError(409, '筛选结果已变化，请重新选择');
      matched = found.rows;
    } else {
      [matched] = await db.query(`SELECT ${columns} FROM tool_ledger_entries WHERE id IN (?) ORDER BY id FOR UPDATE`, [ids]);
    }
    const previous = new Map(matched.map(row => [row.id, row]));
    for (const { id, revision } of entries) {
      const row = previous.get(id);
      if (!row || row.revision !== revision || Boolean(row.deletedAt) !== restore) {
        throw new ApiError(409, '所选工具记录已变化，请重新选择');
      }
    }
    await db.query(`UPDATE tool_ledger_entries SET deleted_at=${restore ? 'NULL' : 'CURRENT_TIMESTAMP'},
      revision=revision+1 WHERE id IN (?)`, [ids]);
    return { count: entries.length };
  });
}

async function saveEntry(pool, { id, body }) {
  if (!body || typeof body.active !== 'boolean') throw new ApiError(400, '请选择台账状态');
  const entry = validateEntry(body);
  return transaction(pool, async db => {
    let before = null;
    if (id) {
      before = await lockedEntry(db, id, body.revision);
      if (before.deletedAt) throw new ApiError(409, '请先从回收站恢复这条工具记录');
    }
    const after = {
      ...entry,
      deletedAt: null,
      active: body.active === false ? 0 : 1,
      duplicateCandidate: body.clearDuplicate === true ? 0 : before?.duplicateCandidate || 0
    };
    const values = [after.section, after.name, after.model, after.quantity, after.location, after.notes, after.active, after.duplicateCandidate];
    let entryId = id;
    if (before) {
      await db.query(`UPDATE tool_ledger_entries SET section_name=?, tool_name=?, model=?, quantity=?, location=?, notes=?,
        active=?, duplicate_candidate=?, revision=revision+1 WHERE id=?`, [...values, id]);
    } else {
      const [result] = await db.query(`INSERT INTO tool_ledger_entries
        (section_name,tool_name,model,quantity,location,notes,active,duplicate_candidate) VALUES (?,?,?,?,?,?,?,?)`, values);
      entryId = result.insertId;
    }
    return { id: entryId, revision: (before?.revision || 0) + 1, ...after };
  });
}

module.exports = { canRead, canManage, ensureSchema, parseWorkbook, importPreview, commitImport, saveEntry, changeRecycleState, filteredSelection, filter, columns, uploadLimit };
