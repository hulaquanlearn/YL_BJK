const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const utils = require('../src/utils');

function loadKnowledgeRoute({ pool, uploadDir, extractDocumentText = async () => '' }) {
  const handlers = new Map();
  let uploadCalls = 0;
  const router = Object.fromEntries(['get', 'post', 'put', 'patch', 'delete'].map(method => [
    method,
    (url, ...chain) => handlers.set(`${method} ${url}`, chain)
  ]));
  router.use = () => {};
  const multer = () => ({ single: () => (_req, _res, next) => { uploadCalls += 1; next(); } });
  multer.diskStorage = () => ({});
  const rateLimit = () => (_req, _res, next) => next();
  const module = { exports: {} };
  const mocks = {
    '../business-order': require('../src/business-order'),
    express: { Router: () => router },
    crypto: require('node:crypto'),
    fs,
    path,
    multer,
    'express-rate-limit': rateLimit,
    '../config': { knowledge: { uploadDir, maxFileSize: 500 * 1024 * 1024 } },
    '../db': { pool },
    '../auth': { requireRole: () => (_req, _res, next) => next() },
    '../workshop-scope': {
      WORKSHOPS: [{ code: 'raw_grain', name: '原粮车间' }],
      normalizeWorkshopCode: value => value || 'raw_grain',
      canWriteWorkshop: () => true,
      assertWorkshopWrite: () => {},
      requireAnyWorkshopEditor: (_req, _res, next) => next()
    },
    '../utils': { ...utils, asyncHandler: fn => fn },
    '../knowledge-utils': require('../src/knowledge-utils'),
    '../knowledge-reference': require('../src/knowledge-reference'),
    '../knowledge-fault-access': require('../src/knowledge-fault-access'),
    '../maintenance-knowledge-feedback': require('../src/maintenance-knowledge-feedback'),
    '../knowledge-maintenance-search': require('../src/knowledge-maintenance-search'),
    '../agv-terms': require('../src/agv-terms'),
    '../document-service': {
      extractDocumentText,
      getDocumentCapabilities: async () => ({}),
      previewDocument: async () => ({ body: '', contentType: 'text/html', mode: 'text' })
    }
  };
  const source = fs.readFileSync(path.join(__dirname, '../src/routes/knowledge.js'), 'utf8');
  vm.runInNewContext(source, { require: name => mocks[name] ?? require(name), module, console, Buffer, Date, setTimeout, clearTimeout });
  return { handlers, getUploadCalls: () => uploadCalls };
}

function responseCapture() {
  return {
    statusCode: 200,
    body: null,
    status(value) { this.statusCode = value; return this; },
    json(value) { this.body = value; return this; }
  };
}

function request({ userId = 7, role = 'raw_grain', body = {}, revisionNo = '1' } = {}) {
  return {
    params: { id: '9', revisionNo }, body, file: null,
    user: { id: userId, role, username: `u${userId}`, displayName: `用户${userId}` },
    query: {}, get: () => ''
  };
}

test('repair staff can patch only their workshop fault fields and archive the previous version', async () => {
  const calls = [];
  const row = {workshopCode:'qu_making', entryType:'fault', category:'设备维修', revisionNo:7, cause:'原原因', action:'原措施'};
  const connection = {
    async beginTransaction(){},
    async query(sql, args){
      calls.push({sql,args});
      return sql.startsWith('SELECT') ? [[row]] : [{affectedRows:1}];
    },
    async commit(){calls.push({commit:true});},
    async rollback(){calls.push({rollback:true});},
    release(){}
  };
  const pool = {getConnection:async()=>connection};
  const app = loadKnowledgeRoute({pool,uploadDir:path.join(os.tmpdir(),'knowledge-library-route-tests')});
  const patch = app.handlers.get('patch /knowledge/:id/fault-content').at(-1);
  const req = request({role:'viewer',body:{revisionNo:7,faultCause:'新原因',solution:'新措施',title:'不能改标题',workshopCode:'brewing'}});
  Object.assign(req.user,{staffWorkshopCode:'qu_making',staffPosition:'maintenance'});
  const res=responseCapture();
  await patch(req,res);
  assert.equal(res.body.data.revisionNo,8);
  assert.match(calls[1].sql,/INSERT INTO knowledge_entry_revisions/);
  assert.match(calls[2].sql,/SET fault_cause=\?,solution=\?,revision_no=revision_no\+1 WHERE id=\?/);
  assert.deepEqual([...calls[2].args],['新原因','新措施',9]);
  assert.equal(calls[3].commit,true);
  calls.length=0;
  req.body.revisionNo=6;
  await assert.rejects(patch(req,responseCapture()),{status:409});
  assert.equal(calls[1].rollback,true);
  req.user.staffWorkshopCode='brewing';
  await assert.rejects(patch(req,responseCapture()),{status:403});
});

for (const [name, query, expected] of [
  ['default engineering', {}, "(category IS NULL OR category<>'备件资料')"],
  ['explicit engineering', { library: 'engineering', category: '备件资料' }, "(category IS NULL OR category<>'备件资料')"],
  ['spare library', { library: 'parts' }, "category='备件资料'"],
  ['older spare category links', { category: '备件资料' }, "category='备件资料'"]
]) {
  test(`knowledge ${name} scopes both pagination queries and every statistics query`, async () => {
    const calls = [];
    const pool = { query: async (sql, params) => {
      calls.push({ sql, params });
      if (/COUNT\(\*\) AS total/.test(sql) && !/GROUP BY/.test(sql)) return [[{ total: 0 }]];
      return [[]];
    } };
    const app = loadKnowledgeRoute({ pool, uploadDir: path.join(os.tmpdir(), 'knowledge-library-route-tests') });
    const req = request();
    req.query = { ...query, workshopCode: 'raw_grain', page: 2, pageSize: 12, search: 'UCP308', referenceManufacturer: 'SKF' };
    const list = responseCapture();
    await app.handlers.get('get /knowledge').at(-1)(req, list);
    assert.equal(calls.length, 2);
    assert.equal(list.body.page, 2);
    assert.equal(list.body.pageSize, 12);
    for (const call of calls) {
      assert.ok(call.sql.includes(expected), call.sql);
      assert.match(call.sql, /category='备件资料' AND JSON_UNQUOTE/);
      assert.ok(call.params.includes('SKF'));
      assert.ok(call.params.includes('%UCP308%'));
      assert.ok(call.params.includes('raw_grain'));
    }
    assert.deepEqual([...calls[1].params].slice(-2), [12, 12]);
    calls.length = 0;
    await app.handlers.get('get /knowledge/stats').at(-1)(req, responseCapture());
    assert.equal(calls.length, 4);
    for (const call of calls) {
      assert.ok(call.sql.includes(expected), call.sql);
      assert.deepEqual([...call.params], ['raw_grain']);
    }
  });
}

test('unknown knowledge library is rejected before querying the database', async () => {
  const app = loadKnowledgeRoute({ pool: { query: () => { throw Error('database must not be queried'); } }, uploadDir: path.join(os.tmpdir(), 'knowledge-library-route-tests') });
  const req = request(); req.query = { library: 'all' };
  for (const route of ['get /knowledge', 'get /knowledge/stats']) {
    await assert.rejects(() => app.handlers.get(route).at(-1)(req, responseCapture()), error => error.status === 400);
  }
});

test('knowledge PUT rejects a non-owner before upload and extraction middleware run', async () => {
  let extractionCalls = 0;
  const pool = { query: async () => [[{ uploadedBy: 8 }]] };
  const app = loadKnowledgeRoute({
    pool,
    uploadDir: fs.mkdtempSync(path.join(os.tmpdir(), 'knowledge-auth-')),
    extractDocumentText: async () => { extractionCalls += 1; return ''; }
  });
  const chain = app.handlers.get('put /knowledge/:id');
  let nextCalled = false;
  await assert.rejects(() => chain[0](request(), {}, () => { nextCalled = true; }), error => error.status === 403);
  assert.equal(nextCalled, false);
  assert.equal(app.getUploadCalls(), 0);
  assert.equal(extractionCalls, 0);
});

test('knowledge PUT snapshots the locked revision before updating to the next version', async () => {
  const calls = [];
  const current = {
    id: 9, workshopCode: 'raw_grain', entryType: 'document', title: '旧标题', category: '设备资料',
    processStage: null, equipmentName: null, summary: '旧摘要', faultSymptom: null, faultCause: null,
    solution: null, preventiveAction: null, contentText: '已建索正文', tags: '电机',
    originalFilename: 'manual.docx', storedFilename: 'stored.docx', mimeType: 'application/docx',
    fileSize: 120, uploadedBy: 7, revisionNo: 3, indexStatus: 'ready', indexMessage: null,
    indexedAt: '2026-09-05 08:00:00'
  };
  const connection = {
    async beginTransaction() { calls.push('begin'); },
    async commit() { calls.push('commit'); },
    async rollback() { calls.push('rollback'); },
    release() { calls.push('release'); },
    async query(sql, params = []) {
      if (/SELECT id,workshop_code/.test(sql)) return [[current]];
      if (/INSERT INTO knowledge_entry_revisions/.test(sql)) { calls.push({ kind: 'snapshot', sql, params }); return [{ affectedRows: 1 }]; }
      if (/UPDATE fermentation_knowledge_entries SET workshop_code/.test(sql)) { calls.push({ kind: 'update', sql, params }); return [{ affectedRows: 1 }]; }
      throw new Error(`unexpected SQL: ${sql}`);
    }
  };
  const pool = { getConnection: async () => connection, query: async () => [[]] };
  const app = loadKnowledgeRoute({ pool, uploadDir: fs.mkdtempSync(path.join(os.tmpdir(), 'knowledge-put-')) });
  const handler = app.handlers.get('put /knowledge/:id').at(-1);
  const res = responseCapture();
  await handler(request({ body: { entryType: 'document', title: '新标题', category: '设备资料', summary: '新摘要', tags: '电机' } }), res);
  const snapshotIndex = calls.findIndex(item => item?.kind === 'snapshot');
  const updateIndex = calls.findIndex(item => item?.kind === 'update');
  assert.ok(snapshotIndex >= 0 && updateIndex > snapshotIndex);
  const update = calls[updateIndex];
  assert.equal(update.params[11], '已建索正文');
  assert.equal(update.params[17], 4);
  assert.equal(res.body.data.revisionNo, 4);
  assert.ok(calls.includes('commit'));
});

test('knowledge PUT rolls back when the optimistic revision snapshot no longer matches', async () => {
  let updates = 0;
  const state = { rolledBack: false };
  const current = {
    id: 9, workshopCode: 'raw_grain', entryType: 'document', title: '标题', category: '设备资料',
    contentText: '正文', originalFilename: 'manual.docx', storedFilename: 'stored.docx', mimeType: 'application/docx',
    fileSize: 120, uploadedBy: 7, revisionNo: 4, indexStatus: 'ready'
  };
  const connection = {
    async beginTransaction() {}, async commit() {}, async rollback() { state.rolledBack = true; }, release() {},
    async query(sql) {
      if (/SELECT id,workshop_code/.test(sql)) return [[current]];
      if (/INSERT INTO knowledge_entry_revisions/.test(sql)) return [{ affectedRows: 0 }];
      if (/UPDATE fermentation_knowledge_entries/.test(sql)) { updates += 1; return [{ affectedRows: 1 }]; }
      throw new Error(`unexpected SQL: ${sql}`);
    }
  };
  const app = loadKnowledgeRoute({ pool: { getConnection: async () => connection }, uploadDir: fs.mkdtempSync(path.join(os.tmpdir(), 'knowledge-conflict-')) });
  await assert.rejects(
    () => app.handlers.get('put /knowledge/:id').at(-1)(request({ body: { entryType: 'document', title: '新标题', category: '设备资料' } }), responseCapture()),
    error => error.status === 409
  );
  assert.equal(updates, 0);
  assert.equal(state.rolledBack, true);
});

test('reindex failure keeps the prior searchable body and records the failure', async t => {
  const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'knowledge-reindex-'));
  t.after(() => fs.rmSync(uploadDir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(uploadDir, 'stored.pdf'), 'fixture');
  const calls = [];
  const pool = { async query(sql, params = []) {
    if (/SELECT id,uploaded_by/.test(sql)) return [[{
      id: 9, uploadedBy: 7, storedFilename: 'stored.pdf', originalFilename: 'manual.pdf',
      contentText: '仍可检索的旧正文', revisionNo: 2
    }]];
    if (/UPDATE fermentation_knowledge_entries SET content_text/.test(sql)) { calls.push({ sql, params }); return [{ affectedRows: 1 }]; }
    throw new Error(`unexpected SQL: ${sql}`);
  } };
  const app = loadKnowledgeRoute({ pool, uploadDir, extractDocumentText: async () => { throw new Error('OCR 未安装'); } });
  const res = responseCapture();
  await app.handlers.get('post /knowledge/:id/reindex').at(-1)(request(), res);
  assert.equal(calls[0].params[0], '仍可检索的旧正文');
  assert.equal(calls[0].params[1], 'failed');
  assert.match(calls[0].params[2], /OCR 未安装/);
  assert.equal(res.body.data.indexStatus, 'failed');
});

test('restore requires owner permission and archives the current version before restoring', async () => {
  const calls = [];
  const current = { id: 9, uploadedBy: 7, revisionNo: 5 };
  const revision = {
    workshop_code: 'raw_grain', entry_type: 'document', title: 'V2 标题', category: '设备资料',
    process_stage: null, equipment_name: null, summary: '旧摘要', fault_symptom: null, fault_cause: null,
    solution: null, preventive_action: null, content_text: 'V2 正文', tags: '历史',
    original_filename: 'v2.docx', stored_filename: 'stored-v2.docx', mime_type: 'application/docx',
    file_size: 222, index_status: 'ready', index_message: null, indexed_at: '2026-09-01 08:00:00',
    reference_metadata: {family:'气动元件',manufacturer:'AirTAC',models:['SC40'],verification:'partial',fileSha256:'a'.repeat(64)}
  };
  const connection = {
    async beginTransaction() {}, async commit() { calls.push('commit'); }, async rollback() { calls.push('rollback'); }, release() {},
    async query(sql, params = []) {
      if (/SELECT id,uploaded_by AS uploadedBy,revision_no/.test(sql)) return [[current]];
      if (/SELECT \* FROM knowledge_entry_revisions/.test(sql)) return [[revision]];
      if (/INSERT INTO knowledge_entry_revisions/.test(sql)) { calls.push({ kind: 'snapshot', params }); return [{ affectedRows: 1 }]; }
      if (/UPDATE fermentation_knowledge_entries SET workshop_code/.test(sql)) { calls.push({ kind: 'update', params }); return [{ affectedRows: 1 }]; }
      throw new Error(`unexpected SQL: ${sql}`);
    }
  };
  const app = loadKnowledgeRoute({ pool: { getConnection: async () => connection }, uploadDir: fs.mkdtempSync(path.join(os.tmpdir(), 'knowledge-restore-')) });
  const handler = app.handlers.get('post /knowledge/:id/revisions/:revisionNo/restore').at(-1);
  await assert.rejects(() => handler(request({ userId: 8, revisionNo: '2' }), responseCapture()), error => error.status === 403);
  assert.equal(calls.some(item => item?.kind === 'snapshot'), false);

  const res = responseCapture();
  await handler(request({ userId: 7, revisionNo: '2' }), res);
  const snapshotIndex = calls.findIndex(item => item?.kind === 'snapshot');
  const updateIndex = calls.findIndex(item => item?.kind === 'update');
  assert.ok(snapshotIndex >= 0 && updateIndex > snapshotIndex);
  assert.equal(calls[updateIndex].params[11], 'V2 正文');
  assert.equal(calls[updateIndex].params[17], 6);
  assert.equal(JSON.parse(calls[updateIndex].params[21]).fileSha256,'a'.repeat(64));
  assert.equal(res.body.data.revisionNo, 6);
  assert.ok(calls.includes('commit'));
});

test('spare document upload stores actual attachment hash and normalized provenance',async t=>{
 const uploadDir=fs.mkdtempSync(path.join(os.tmpdir(),'knowledge-reference-upload-'));
 t.after(()=>fs.rmSync(uploadDir,{recursive:true,force:true}));
 const attachment=path.join(uploadDir,'vendor.pdf'),bytes=Buffer.from('%PDF-1.7\nfixture');fs.writeFileSync(attachment,bytes);
 let inserted;
 const pool={query:async(sql,params)=>{assert.match(sql,/INSERT INTO fermentation_knowledge_entries/);inserted=params;return [{insertId:16}]}};
 const app=loadKnowledgeRoute({pool,uploadDir,extractDocumentText:async()=>'SC40 dimension table'});
 const req=request({body:{entryType:'document',title:'SC样本',category:'备件资料',referenceMetadata:JSON.stringify({family:'气动元件',manufacturer:'AirTAC',models:['SC40'],sourceUrl:'https://www.airtac.com/manual.pdf',fileSha256:'0'.repeat(64)})}});
 req.file={path:attachment,filename:'vendor.pdf',originalname:'SC样本.pdf',mimetype:'application/pdf',size:bytes.length};
 const res=responseCapture();await app.handlers.get('post /knowledge').at(-1)(req,res);
 assert.equal(res.statusCode,201);
 const metadata=JSON.parse(inserted[23]);
 assert.equal(metadata.fileSha256,require('node:crypto').createHash('sha256').update(bytes).digest('hex'));
 assert.equal(metadata.applicability,'shared');assert.deepEqual(metadata.models,['SC40']);
});

test('spare library filters remain parameterized and include shared documents across workshops',async t=>{
 const uploadDir=fs.mkdtempSync(path.join(os.tmpdir(),'knowledge-reference-query-'));
 t.after(()=>fs.rmSync(uploadDir,{recursive:true,force:true}));
 const calls=[],pool={query:async(sql,params)=>{calls.push({sql,params});return /COUNT\(\*\)/.test(sql)?[[{total:0}]]:[[]]}};
 const app=loadKnowledgeRoute({pool,uploadDir}),req=request();
 req.query={workshopCode:'qu_making',category:'备件资料',referenceFamily:'气动元件',referenceManufacturer:"AirTAC' OR 1=1 --",search:'SC40'};
 const res=responseCapture();await app.handlers.get('get /knowledge').at(-1)(req,res);
 assert.equal(res.body.total,0);assert.equal(calls.length,2);
 for(const call of calls){
  assert.match(call.sql,/applicability'\)\)='shared'/);
  assert.equal(call.sql.includes(req.query.referenceManufacturer),false);
  assert.ok(call.params.includes(req.query.referenceManufacturer));
  assert.equal((call.sql.match(/\?/g)||[]).length,call.params.length);
 }
});

test('metadata-only revision preserves the prior attachment hash and snapshot',async t=>{
 const uploadDir=fs.mkdtempSync(path.join(os.tmpdir(),'knowledge-reference-edit-'));
 t.after(()=>fs.rmSync(uploadDir,{recursive:true,force:true}));
 const meta={family:'气动元件',manufacturer:'AirTAC',models:['SC40'],fileSha256:'b'.repeat(64)};
 const current={id:9,workshopCode:'raw_grain',category:'备件资料',storedFilename:'vendor.pdf',originalFilename:'SC.pdf',uploadedBy:7,revisionNo:2,referenceMetadata:JSON.stringify(meta)};
 let saved,snapshot;
 const connection={beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},release(){},query:async(sql,params)=>{
  if(/FOR UPDATE/.test(sql))return [[current]];
  if(/INSERT INTO knowledge_entry_revisions/.test(sql)){snapshot=sql;return [{affectedRows:1}]}
  if(/UPDATE fermentation_knowledge_entries/.test(sql)){saved=params;return [{affectedRows:1}]}
  throw Error(sql);
 }};
 const app=loadKnowledgeRoute({pool:{getConnection:async()=>connection},uploadDir});
 await app.handlers.get('put /knowledge/:id').at(-1)(request({body:{entryType:'document',title:'更正摘要',category:'备件资料'}}),responseCapture());
 assert.match(snapshot,/reference_metadata/);assert.equal(JSON.parse(saved[21]).fileSha256,'b'.repeat(64));
 assert.equal(JSON.parse(saved[21]).manufacturer,'AirTAC');
});


test('knowledge list and detail omit imported internal attributions while retaining real uploaders and provenance',async t=>{
 const uploadDir=fs.mkdtempSync(path.join(os.tmpdir(),'knowledge-attribution-'));
 t.after(()=>fs.rmSync(uploadDir,{recursive:true,force:true}));
 const meta={family:'气动元件',manufacturer:'AirTAC',sourceUrl:'https://www.airtac.com/manual.pdf',verifiedScope:'原厂尺寸图',limitations:'内部结构待核'};
 const rows=[{id:9,entryType:'document',category:'备件资料',uploadedBy:null,uploadedByName:'资料整理（Codex与DSH）',referenceMetadata:JSON.stringify(meta),storedFilename:'vendor.pdf',viewCount:0},{id:10,uploadedBy:null,uploadedByName:'内部资料导入',viewCount:0},{id:11,uploadedBy:7,uploadedByName:'张工',viewCount:0}];
 const pool={query:async(sql,params)=>{
  if(/COUNT/.test(sql))return [[{total:rows.length}]];
  if(/UPDATE/.test(sql))return [{affectedRows:1}];
  if(/WHERE k.id=/.test(sql))return [[rows.find(r=>r.id===Number(params[0]))]];
  return [rows];
 }};
 const app=loadKnowledgeRoute({pool,uploadDir}),list=responseCapture();
 await app.handlers.get('get /knowledge').at(-1)(request(),list);
 assert.deepEqual(Array.from(list.body.data,r=>r.uploadedByName),['','','张工']);
 assert.equal(list.body.data[0].referenceMetadata.sourceUrl,meta.sourceUrl);
 assert.equal(list.body.data[0].referenceMetadata.verifiedScope,meta.verifiedScope);
 assert.equal(list.body.data[0].hasFile,true);
 for(const row of rows){const req=request();req.params.id=String(row.id);const res=responseCapture();await app.handlers.get('get /knowledge/:id').at(-1)(req,res);assert.equal(res.body.data.uploadedByName,row.uploadedBy?'张工':'');assert.equal(res.body.data.canEdit,row.uploadedBy===7);}
});
