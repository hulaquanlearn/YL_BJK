const test = require('node:test');
const assert = require('node:assert/strict');
const { setTimeout: pause } = require('node:timers/promises');
const {
  retentionWindow, purgeExpiredFireMonths, initializeFireRecordArchiveSchema, startFireRecordArchive
} = require('../src/fire-record-archive');
const Q = require('../src/fire-query');
const S = require('../src/fire-store');

test('month expiry uses Beijing Jan 8, leap year and the entire seventh day',()=>{
 const first=t=>retentionWindow(new Date(t)).keepFrom;
 assert.equal(first('2027-01-07T15:59:59.999Z'),'2026-12');
 assert.equal(first('2027-01-07T16:00:00Z'),'2027-01');
 assert.equal(first('2028-03-01T00:00:00Z'),'2028-02');
 assert.deepEqual(retentionWindow(new Date('2026-12-20T03:00:00Z')),{keepFrom:'2026-12',draftCutoff:'2026-11-30 16:00:00'});
});
test('unlinked old photos only, no mutation of protected cycles',async()=>{
 const seen=[];
 const db={query:async(sql,args)=>{seen.push([sql,args]);return sql.startsWith('SELECT')?[[{m:'2026-12'}]]:[{affectedRows:2}]}};
 const result=await purgeExpiredFireMonths(db,new Date('2026-12-20T00:00:00Z'));
 assert.deepEqual(result,{keepFrom:'2026-12',months:[],drafts:2});
 assert.match(seen[1][0],/record_id IS NULL AND issue_id IS NULL AND issue_event_id IS NULL AND created_at</);
});
test('fire listing and export exclude archives while authorized issue evidence and completion remain accessible', async () => {
  const access = { canManage: false, canRead: true, areaIds: [2] };
  const active = { id: 9, area_id: 2, cycle_id: 3, cycle_name: '当前', point_snapshot: {}, items_json: [] };
  const archive = { id: 8, area_id: 2, cycle_id: 3, cycle_name: '历史', point_snapshot: {}, items_json: [], archived_at: '2026-11-28 00:10:00' };
  const original = { id: 18, record_id: 8, mime: 'image/jpeg' };
  const db = { query: async (sql, args) => {
    if (sql.includes('FROM fire_issues i JOIN fire_records r')) {
      assert.match(sql, /i\.area_id IN \(\?\)/);
      assert.doesNotMatch(sql, /archived_at/);
      assert.doesNotMatch(sql, /i\.status<>'closed'/);
      return [sql.startsWith('SELECT COUNT') ? [{ total: 1 }] : [{ ...archive, id: 6, record_id: archive.id, status: 'resolved' }]];
    }
    if (sql.includes('FROM fire_issue_events') || sql.startsWith('SELECT id,issue_id')) return [[]];
    if (sql.startsWith('SELECT id,record_id')) return [[...(args.includes(archive.id) ? [original] : [])]];
    if (sql.startsWith('SELECT ra.asset_id,r.id AS record_id')) {
      assert.match(sql, /LEFT JOIN fire_records r ON r\.id=ra\.record_id AND r\.archived_at IS NULL/);
      return [[{ asset_id: 10, record_id: null, result: null, actor_name: null, actual_checked_at: null }]];
    }
    if (sql.startsWith('SELECT * FROM fire_records WHERE id=')) {
      return [sql.includes('archived_at IS NULL') ? [] : [archive]];
    }
    if (sql.startsWith('SELECT id,asset_id')) return [[original]];
    if (sql.includes('FROM fire_records r')) {
      assert.match(sql, /r\.archived_at IS NULL/);
      assert.match(sql, /r\.area_id IN \(\?\)/);
      return [sql.startsWith('SELECT COUNT') ? [{ total: 1 }] : [active]];
    }
    throw Error(sql);
  } };
  const listing = await Q.records(db, access);
  assert.equal(listing.total, 1);
  assert.deepEqual(listing.items.map(record => record.id), [active.id]);
  assert.deepEqual((await Q.recordsForExport(db, access)).map(record => record.id), [active.id]);
  const [issue] = (await Q.issues(db, access)).items;
  assert.equal(issue.recordId, archive.id);
  assert.equal(issue.status, 'resolved');
  assert.equal(issue.photos[0].id, original.id);
  const point = S.inspectionPoint({ assets: [{ id: 10 }] }, await S.assetMappings(db, 3, 4));
  assert.equal(point.assets[0].inspectionStatus, 'checked');
  assert.equal(point.assets[0].lastRecordId, null);
  assert.equal(await S.record(db, archive.id, { includeArchived: false }), null);
  assert.equal((await S.record(db, archive.id)).photos[0].id, original.id);
});

test('fire archive boot runs and hourly scheduling retries without overlapping', async () => {
  const release = Promise.withResolvers();
  const logged = [];
  let calls = 0;
  const job = startFireRecordArchive({}, { purge: async () => {
    if (++calls === 1) await release.promise;
    return {months:[],drafts:0};
  }, intervalMs: 8, log: { error: error => logged.push(error) } });
  try {
    await pause(24);
    assert.equal(calls, 1);
    release.resolve();
    await job.ready;
    await pause(24);
    assert.ok(calls >= 2);
    assert.equal(logged.length, 0);
  } finally {
    release.resolve();
    job.stop();
  }
});

test('fire archive schema uses repeatable column and index checks before any archival write', async () => {
  const capture = [];
  const connection = { query: async sql => capture.push(sql) };
  await initializeFireRecordArchiveSchema(connection);
  await initializeFireRecordArchiveSchema(connection);
  assert.equal(capture.length, 16);
  assert.deepEqual(capture.slice(0, 8), capture.slice(8));
  assert.match(capture[0], /ALTER TABLE fire_records ADD COLUMN archived_at DATETIME DEFAULT NULL/);
  assert.match(capture[0], /FROM information_schema\.COLUMNS/);
  assert.match(capture[4], /ADD INDEX idx_fire_record_archive \(archived_at,actual_checked_at,id\)/);
  assert.match(capture[4], /FROM information_schema\.STATISTICS/);
});

test('expired recycle batches are removed atomically, count mismatch rolls back',async()=>{
 for(const drift of [false,true]){
  const actions=[];
  const month='2024-11';
  const c={
   beginTransaction:async()=>actions.push('begin'), commit:async()=>actions.push('commit'),
   rollback:async()=>actions.push('rollback'),release:()=>actions.push('release'),
   query:async(sql,args)=>{
    if(sql.includes('GET_LOCK'))return [[{acquired:1}]];
    if(sql.includes('RELEASE_LOCK'))return [[]];
    if(sql.includes('FROM fire_cycles'))return [[]];
    if(sql.startsWith('SELECT * FROM fire_month_recycle_batches'))return [[{
      id:'expired',manifest_json:JSON.stringify({month,selection:{photos:[31],records:[7]},counts:{photos:1,records:1}})
    }]];
    assert.match(sql,/^DELETE FROM /);
    actions.push(sql.split(' ')[2]);
    if(sql.includes('recycle_fire_photos'))assert.deepEqual(args,[[31]]);
    return [{affectedRows:drift?0:1}];
   }
  };
  const db={getConnection:async()=>c,query:async sql=>sql.startsWith('SELECT')?[[{m:month}]]:[{affectedRows:0}]};
  const run=purgeExpiredFireMonths(db,new Date('2024-12-08T00:00:00Z'));
  if(drift){
   await assert.rejects(run,/scope changed/);
   assert.deepEqual(actions,['begin','recycle_fire_photos','rollback','release']);
  }else{
   assert.equal((await run).months[0].counts.records,1);
   assert.deepEqual(actions,['begin','recycle_fire_photos','recycle_fire_records','fire_month_recycle_batches','commit','release']);
  }
 }
});

test('pending workbook lists actual assets with no invented inspector or time',async()=>{
 const {pendingWorkbook}=require('../src/fire-records-export');
 const Excel=require('exceljs');
 const book=new Excel.Workbook();
 await book.xlsx.load(await pendingWorkbook([{cycleName:'2026年12月',pointSnapshot:{sectionName:'工段',areaName:'区域',location:'门旁'},items:[{assetSnapshot:{code:'005',name:'灭火器'}}]}]));
 const sheet=book.getWorksheet('消防未点检清单');
 assert.deepEqual(sheet.getRow(3).values.slice(1),['未点检','005','灭火器','工段','区域','门旁']);
 assert.doesNotMatch(sheet.getRow(2).values.join(' '),/点检人|时间|整改|复核/);
});
