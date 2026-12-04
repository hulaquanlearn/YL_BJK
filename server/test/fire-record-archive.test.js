const test = require('node:test');
const assert = require('node:assert/strict');
const { setTimeout: pause } = require('node:timers/promises');
const {
  archiveCutoff, archiveExpiredFireRecords, initializeFireRecordArchiveSchema, startFireRecordArchive
} = require('../src/fire-record-archive');
const Q = require('../src/fire-query');
const S = require('../src/fire-store');

test('fire retention rolls three Beijing calendar months and clamps shorter months', () => {
  const cutoff = value => archiveCutoff(new Date(value));
  assert.equal(cutoff('2026-11-28T15:59:59Z'), '2026-08-27 16:00:00');
  assert.equal(cutoff('2026-11-28T16:00:00Z'), '2026-08-28 16:00:00');
  assert.equal(cutoff('2026-05-31T05:00:00Z'), '2026-02-27 16:00:00');
  assert.equal(cutoff('2028-05-31T05:00:00Z'), '2028-02-28 16:00:00');
  assert.equal(cutoff('2026-01-01T05:00:00Z'), '2025-09-30 16:00:00');
});

test('fire retention marks only older records in bounded batches without touching evidence', async () => {
  const at = new Date('2026-11-28T00:01:00Z');
  const expired = Array.from({ length: 1002 }, (_, index) => ({
    id: index + 1, actual_checked_at: '2026-08-27 15:59:59', archived_at: null, remark: '原记录'
  }));
  const exactlyAtCutoff = { id: 1003, actual_checked_at: '2026-08-27 16:00:00', archived_at: null };
  const alreadyArchived = { id: 1004, actual_checked_at: '2026-01-01 00:00:00', archived_at: '2026-10-10 00:00:00' };
  const photos = [{ id: 12, record_id: 1, image: Buffer.from([1, 2, 3]) }];
  const issues = [{ id: 14, record_id: 1, status: 'resolved' }];
  const evidence = structuredClone({ photos, issues });
  const records = [...expired, exactlyAtCutoff, alreadyArchived];
  let queries = 0;
  const db = { query: async (sql, [cutoff]) => {
    queries++;
    assert.match(sql, /^\s*UPDATE fire_records SET archived_at=UTC_TIMESTAMP\(\)\s+WHERE archived_at IS NULL AND actual_checked_at<\?\s+ORDER BY actual_checked_at,id LIMIT 1000\s*$/);
    const batch = records.filter(row => !row.archived_at && row.actual_checked_at < cutoff).slice(0, 1000);
    for (const row of batch) row.archived_at = '2026-11-28 00:01:00';
    return [{ affectedRows: batch.length }];
  } };
  assert.deepEqual(await archiveExpiredFireRecords(db, at), { archived: 1002, cutoff: '2026-08-27 16:00:00' });
  assert.equal(queries, 2);
  assert.equal(records.length, 1004);
  assert.ok(expired.every(record => record.archived_at && record.remark === '原记录'));
  assert.equal(exactlyAtCutoff.archived_at, null);
  assert.equal(alreadyArchived.archived_at, '2026-10-10 00:00:00');
  assert.equal((await archiveExpiredFireRecords(db, at)).archived, 0);
  assert.deepEqual(structuredClone({ photos, issues }), evidence);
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
      assert.match(sql, /i\.status<>'closed'/);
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
  const job = startFireRecordArchive({ query: async () => {
    if (++calls === 1) await release.promise;
    return [{ affectedRows: 0 }];
  } }, { intervalMs: 8, log: { error: error => logged.push(error) } });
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
