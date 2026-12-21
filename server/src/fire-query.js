const F = require('./fire-inspection');
const { compareBusinessNames } = require('./business-order');
const S = require('./fire-store');
const {sectionExpression,filterSection}=require('./fire-section');
const { parseJson } = require('./utils');

const { beijingMonth, cycleView } = F;
const RECORD_ORDER = 'r.actual_checked_at DESC,r.id DESC';
const RECORD_PHOTO = 'p.record_id=r.id AND p.point_id=r.point_id AND p.discarded_at IS NULL';
function pageQuery(query) {
 const integer = (value, fallback, max) => { if (value === undefined || value === '') return fallback; if (!/^\d+$/.test(String(value)) || Number(value) < 1 || Number(value) > max) F.fail(400, '分页参数无效'); return Number(value); };
 return { page: integer(query.page, 1, 100000), pageSize: integer(query.pageSize, 20, 100) };
}
function filters(access, query, alias, args) {
 const conditions = [S.scope(access, `${alias}.area_id`, args)];
 for (const [key, column] of [['cycleId', 'cycle_id'], ['areaId', 'area_id']]) if (query[key]) { const value = F.id(query[key]); if (key === 'areaId') F.assertArea(access, value); conditions.push(`${alias}.${column}=?`); args.push(value); }
 filterSection(query,conditions,args,`${alias}.point_id`,'r.point_snapshot');
 return conditions;
}
function recordFilters(access, query, alias, args) {
 const conditions = filters(access, query, alias, args);
 conditions.push(`${alias}.archived_at IS NULL`);
 if(query.requiredMonth){
  conditions.push(`${alias}.cycle_id IN (SELECT id FROM fire_cycles WHERE ${require('./fire-month-recycle').cycleMonth}=?)`);
  args.push(query.requiredMonth);
 }
 if (query.result) { if (!['normal', 'abnormal'].includes(query.result)) F.fail(400, '检查结果筛选无效'); conditions.push(`${alias}.result=?`); args.push(query.result); }
 if (query.actorId) { conditions.push(`${alias}.actor_id=?`); args.push(F.id(query.actorId)); }
 if (!!query.from !== !!query.to) F.fail(400, '请同时选择开始和结束日期');
 if (query.from) {
  const date = value => { const s = String(value); if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || !Number.isFinite(Date.parse(s)) || new Date(s).toISOString().slice(0, 10) !== s) F.fail(400, '日期筛选无效'); return Date.parse(s + 'T00:00:00+08:00'); };
  const from = date(query.from), to = date(query.to); if (to < from || to - from > 365 * 86400000) F.fail(400, '每次最多查询连续366天');
  conditions.push(`${alias}.actual_checked_at>=? AND ${alias}.actual_checked_at<?`); args.push(F.dbTime(new Date(from)), F.dbTime(new Date(to + 86400000)));
 }
 if (query.type) { if (!['extinguisher', 'hydrant'].includes(query.type)) F.fail(400, '器材类型筛选无效'); conditions.push(`JSON_CONTAINS(${alias}.items_json,JSON_OBJECT('assetSnapshot',JSON_OBJECT('type',?)))`); args.push(query.type); }
 if (query.q) { conditions.push(`CONCAT_WS(' ',${alias}.actor_name,${alias}.remark,${alias}.point_snapshot,${alias}.items_json) LIKE ?`); args.push(`%${F.text(query.q, 200)}%`); }
 return conditions;
}
function recordView(row, photos = []) {
 const out = F.recordRow(row, photos), target = out.pointSnapshot.submissionTargetAssetId;
 out.pointSnapshot={...out.pointSnapshot,sectionName:out.pointSnapshot.sectionName||row.section_name||''};
 return { ...out, cycleName: row.cycle_name, assetIds: out.items.map(i => Number(i.assetId)), targetAssetId: target == null ? null : Number(target), source: out.pointSnapshot.recognition ? 'ai_photo' : 'manual', recognition: out.pointSnapshot.recognition || null };
}
async function pendingAssets(db,access,query){
 if(!query.cycleId)F.fail(400,'请选择点检月份');
 const {items,cycle}=await S.points(db,access,{cycleId:query.cycleId,sectionName:query.sectionName,areaId:query.areaId});
 if(query.requiredMonth && cycle.inspectionMonth!==query.requiredMonth)return [];
 const q=F.text(query.q,200).toLowerCase();
 const rows=[];
 for(const point of items){
   const {id,code,name,location,sectionName,areaName}=point;
   for(const asset of point.assets){
     if(asset.inspectionStatus!=='pending'||(query.type&&asset.type!==query.type))continue;
     if(q&&![asset.code,asset.name,location,name,code,areaName,sectionName].join(' ').toLowerCase().includes(q))continue;
     rows.push({pending:true,cycleName:cycle.name,pointId:id,assetId:asset.id,pointSnapshot:{code,name,location,sectionName,areaName},
       items:[{assetId:asset.id,assetSnapshot:asset}]});
   }
 }
 return rows;
}
function rosterFilter(query){
 if(query.assetState!=='checked')return '';
 return " AND EXISTS (SELECT 1 FROM fire_record_assets ra JOIN fire_cycle_points cp ON cp.cycle_id=ra.cycle_id AND cp.point_id=ra.point_id WHERE ra.record_id=r.id AND JSON_CONTAINS(cp.snapshot_json,JSON_OBJECT('id',ra.asset_id),'$.assets'))";
}
async function records(db, access, query = {}) {
 if(query.assetState==='pending'){
   const paging=pageQuery(query), start=(paging.page-1)*paging.pageSize;
   const rows=await pendingAssets(db,access,query);
   return {...paging,total:rows.length,items:rows.slice(start,start+paging.pageSize)};
 }
 const paging = pageQuery(query), args = [], conditions = recordFilters(access, query, 'r', args).join(' AND ') + rosterFilter(query);
 const [[count]] = await db.query(`SELECT COUNT(*) AS total FROM fire_records r WHERE ${conditions}`, args);
 const [rows] = await db.query(`SELECT r.*,c.name AS cycle_name,${sectionExpression('r.point_id','r.point_snapshot')} AS section_name FROM fire_records r JOIN fire_cycles c ON c.id=r.cycle_id WHERE ${conditions} ORDER BY ${RECORD_ORDER} LIMIT ? OFFSET ?`, [...args, paging.pageSize, (paging.page - 1) * paging.pageSize]);
 let photos = [];
 if (rows.length) [photos] = await db.query(`SELECT id,record_id,asset_id,mime,filename,created_at FROM fire_photos WHERE record_id IN (${rows.map(() => '?').join(',')}) ORDER BY id`, rows.map(r => r.id));
 return { items: rows.map(r => recordView(r, photos.filter(p => Number(p.record_id) === Number(r.id)).map(F.photoRow))), total: Number(count.total), ...paging };
}
async function recordsForExport(db, access, query = {}) {
 if(query.assetState==='pending')return pendingAssets(db,access,query);
 const args = [], conditions = recordFilters(access, query, 'r', args).join(' AND ') + rosterFilter(query);
 const [rows] = await db.query(`
  SELECT r.*,c.name AS cycle_name,c.inspection_month,c.created_at AS cycle_created_at,
   ${sectionExpression('r.point_id','r.point_snapshot')} AS section_name,
   (SELECT COUNT(*) FROM fire_photos p WHERE ${RECORD_PHOTO}) AS photo_count
  FROM fire_records r JOIN fire_cycles c ON c.id=r.cycle_id
  WHERE ${conditions} ORDER BY ${RECORD_ORDER} LIMIT 10001
 `, args);
 if (rows.length > 10000) F.fail(400, '导出超过10000条，请按周期、工段或区域筛选');
 return rows.map(row => {
  const cycle = cycleView({id: row.cycle_id, name: row.cycle_name, inspection_month: row.inspection_month, created_at: row.cycle_created_at});
  return {...recordView(row), cycleName: cycle.name, photoCount: Number(row.photo_count)};
 });
}
async function listRecordPhotosForExport(db, access, records, signal) {
 const recordIds = records.filter(record => record.photoCount > 0).map(record => record.id);
 const photoIndex = [];
 for (let offset = 0; offset < recordIds.length; offset += 100) {
  signal?.throwIfAborted();
  const ids = recordIds.slice(offset, offset + 100), args = [...ids];
  const scope = S.scope(access, 'r.area_id', args);
  const [photos] = await db.query(`
   SELECT p.id,p.record_id,p.asset_id,p.filename,p.created_at,p.byte_size
   FROM fire_photos p JOIN fire_records r ON ${RECORD_PHOTO}
   WHERE r.id IN (${ids.map(() => '?').join(',')}) AND r.archived_at IS NULL AND ${scope}
   ORDER BY p.id
  `, args);
  const order = new Map(ids.map((id, index) => [id, index]));
  photos.sort((a, b) => order.get(Number(a.record_id)) - order.get(Number(b.record_id)));
  photoIndex.push(...photos);
 }
 return photoIndex;
}
async function* recordPhotosForExport(db, access, records, signal, photoIndex) {
 const photos = photoIndex ?? await listRecordPhotosForExport(db, access, records, signal);
 // Photo bytes stay immutable after being attached to a record. Read originals
 // in small batches and check associations again before handing them to Excel.
 for (let index = 0; index < photos.length; index += 4) {
  signal?.throwIfAborted();
  const batch = photos.slice(index, index + 4), photoArgs = batch.map(photo => photo.id);
  const photoScope = S.scope(access, 'r.area_id', photoArgs);
  const [images] = await db.query(`
   SELECT p.id,p.image,p.record_id,p.asset_id,p.filename,p.created_at,p.byte_size
   FROM fire_photos p JOIN fire_records r ON ${RECORD_PHOTO}
   WHERE p.id IN (${batch.map(() => '?').join(',')}) AND r.archived_at IS NULL AND ${photoScope}
  `, photoArgs);
  signal?.throwIfAborted();
  const byId = new Map(images.map(row => [String(row.id), row]));
  for (const photo of batch) {
   const row = byId.get(String(photo.id));
   const same = row && String(row.record_id) === String(photo.record_id) && String(row.asset_id) === String(photo.asset_id)
    && row.filename === photo.filename && F.isoTime(row.created_at) === F.isoTime(photo.created_at) && Number(row.byte_size) === Number(photo.byte_size);
   yield {...photo, image: same ? row.image : undefined};
  }
 }
}
function issueFilters(access, query, args) {
 const conditions = filters(access, query, 'i', args);
 if (query.type) { if (!['extinguisher', 'hydrant'].includes(query.type)) F.fail(400, '器材类型筛选无效'); conditions.push("(JSON_CONTAINS(r.items_json,JSON_OBJECT('result','abnormal','assetSnapshot',JSON_OBJECT('type',?))) OR JSON_CONTAINS(r.items_json,JSON_OBJECT('result','missing','assetSnapshot',JSON_OBJECT('type',?))))"); args.push(query.type, query.type); }
 if (query.q) { conditions.push("CONCAT_WS(' ',i.remark,r.actor_name,r.point_snapshot,r.items_json) LIKE ?"); args.push(`%${F.text(query.q, 200)}%`); }
 return conditions.join(' AND ');
}
const ISSUE_JOIN = 'FROM fire_issues i JOIN fire_records r ON r.id=i.record_id JOIN fire_cycles c ON c.id=i.cycle_id';
const ISSUE_FIELDS = `i.*,c.name AS cycle_name,${sectionExpression('i.point_id','r.point_snapshot')} AS section_name,r.actor_name,r.actual_checked_at,r.point_snapshot,r.items_json`;
async function issues(db, access, query = {}) {
 const paging = pageQuery(query), args = [], where = issueFilters(access, query, args);
 const [[count]] = await db.query(`SELECT COUNT(*) AS total ${ISSUE_JOIN} WHERE ${where}`, args);
 const [rows] = await db.query(`SELECT ${ISSUE_FIELDS} ${ISSUE_JOIN} WHERE ${where} ORDER BY i.id DESC LIMIT ? OFFSET ?`, [...args, paging.pageSize, (paging.page - 1) * paging.pageSize]);
 const photos = await originalIssuePhotos(db, rows);
 return { items: rows.map(row => {
  const point = parseJson(row.point_snapshot, {});
  return {
   ...issueView(row, photos),
   cycleName: row.cycle_name,
   pointSnapshot: {...point, sectionName: point.sectionName || row.section_name || ''},
   assets: parseJson(row.items_json, []).filter(i => i.result !== 'normal').map(i => i.assetSnapshot)
  };
 }), total: Number(count.total), ...paging };
}

// Only fetch original inspection evidence for records in the authorized result.
async function originalIssuePhotos(db, rows) {
 const byRecord = new Map();
 if (!rows.length) return byRecord;
 const ids = rows.map(row => row.record_id);
 const [photos] = await db.query(
  'SELECT id,record_id,asset_id,mime,filename,created_at FROM fire_photos WHERE record_id IN (' +
  ids.map(() => '?').join(',') + ') AND issue_id IS NULL AND issue_event_id IS NULL AND discarded_at IS NULL ORDER BY id', ids);
 for (const photo of photos) {
  const key = String(photo.record_id);
  if (!byRecord.has(key)) byRecord.set(key, []);
  byRecord.get(key).push(F.photoRow(photo));
 }
 return byRecord;
}

function issueView(row, photos) {
 return {
  id: Number(row.id), recordId: Number(row.record_id), pointId: Number(row.point_id),
  areaId: Number(row.area_id), cycleId: Number(row.cycle_id), status: row.status,
  remark: row.remark, createdAt: F.isoTime(row.created_at),
  source: row.has_recognition || parseJson(row.point_snapshot, {})?.recognition ? 'ai_photo' : 'manual',
  actorName: row.actor_name, actualCheckedAt: F.isoTime(row.actual_checked_at),
  photos: photos.get(String(row.record_id)) || [], events: []
 };
}

async function pointIssues(db, access, pointId) {
 const args = [pointId];
 const [rows] = await db.query(`SELECT i.*,r.actor_name,r.actual_checked_at,
  JSON_CONTAINS_PATH(r.point_snapshot,'one','$.recognition') AS has_recognition
  FROM fire_issues i JOIN fire_records r ON r.id=i.record_id
  WHERE i.point_id=? AND ${S.scope(access,'i.area_id',args)} ORDER BY i.id DESC`, args);
 const photos = await originalIssuePhotos(db, rows);
 return rows.map(row => issueView(row, photos));
}
async function issuesForExport(db, access, query = {}, signal) {
 const args = [], where = issueFilters(access, query, args);
 const [rows] = await db.query(`SELECT ${ISSUE_FIELDS},c.inspection_month,c.created_at AS cycle_created_at
  ${ISSUE_JOIN} WHERE ${where} ORDER BY i.id DESC LIMIT 10001`, args);
 signal?.throwIfAborted();
 if (rows.length > 10000) F.fail(400, '导出超过10000条，请按工段或区域筛选');
 return rows.map(row => {
  const point = parseJson(row.point_snapshot, {});
  const cycle = cycleView({ id: row.cycle_id, name: row.cycle_name, inspection_month: row.inspection_month, created_at: row.cycle_created_at });

  return {
   id: Number(row.id), cycleName: cycle.name, status: row.status, remark: row.remark,
   createdAt: F.isoTime(row.created_at), actualCheckedAt: F.isoTime(row.actual_checked_at), actorName: row.actor_name,
   point: { code: point.code, name: point.name, location: point.location, areaName: point.areaName, sectionName: point.sectionName || row.section_name },
   items: parseJson(row.items_json, []).filter(item => item.result !== 'normal'),

  };
 });
}

async function issuePhotoRows(db, access, ids, withImage) {
 const args = [...ids], scope = S.scope(access, 'i.area_id', args);
 const allowed = `${withImage ? 'p.id' : 'i.id'} IN (${ids.map(() => '?').join(',')}) AND ${scope}`;
 const fields = `p.id,i.id AS export_issue_id,p.issue_event_id,p.asset_id,p.filename,p.created_at,p.byte_size${withImage ? ',p.image' : ''}`;
 return (await db.query(`
  SELECT ${fields},'inspection' AS stage
  FROM fire_issues i JOIN fire_records r ON r.id=i.record_id AND r.point_id=i.point_id AND r.area_id=i.area_id
  JOIN fire_photos p ON p.record_id=r.id AND p.point_id=r.point_id AND p.issue_id IS NULL AND p.issue_event_id IS NULL
  WHERE p.discarded_at IS NULL AND ${allowed}
  ORDER BY id`, args))[0];
}
async function listIssuePhotosForExport(db, access, issues, signal) {
 const ids = issues.map(issue => issue.id), photos = [];

 for (let offset = 0; offset < ids.length; offset += 100) {
  signal?.throwIfAborted();
  const rows = await issuePhotoRows(db, access, ids.slice(offset, offset + 100), false);
  for (const photo of rows) {
   if (photo.stage === 'inspection') photos.push(photo);
  }
 }
 return photos;
}
async function* issuePhotosForExport(db, access, issues, signal, photoIndex) {
 const photos = photoIndex ?? await listIssuePhotosForExport(db, access, issues, signal);
 for (let offset = 0; offset < photos.length; offset += 4) {
  signal?.throwIfAborted();
  const batch = photos.slice(offset, offset + 4), rows = await issuePhotoRows(db, access, batch.map(photo => photo.id), true);
  signal?.throwIfAborted();
  const byId = new Map(rows.map(row => [String(row.id), row]));
  for (const photo of batch) {
   const row = byId.get(String(photo.id));
   const matches = row && ['export_issue_id', 'stage', 'issue_event_id', 'asset_id', 'filename', 'byte_size'].every(key => String(row[key]) === String(photo[key]))
    && F.isoTime(row.created_at) === F.isoTime(photo.created_at);
   yield { ...photo, image: matches ? row.image : undefined };
  }
 }
}
async function dashboard(db, access, query = {}) {
 if (query.areaId) F.assertArea(access, F.id(query.areaId));
 let cycleId = query.cycleId ? F.id(query.cycleId) : null;
 if (!cycleId) { const args = [], [rows] = await db.query(`SELECT DISTINCT c.id FROM fire_cycles c JOIN fire_cycle_points cp ON cp.cycle_id=c.id WHERE ${S.scope(access, 'cp.area_id', args)} ORDER BY c.id DESC LIMIT 1`, args); cycleId = rows.length ? Number(rows[0].id) : null; }
 if (!cycleId) return { cycle: null, dispatchStatus: 'unassigned', overall: null, areas: [] };
 const { items, cycle } = await S.points(db, access, { cycleId, ...(query.areaId ? { areaId: query.areaId } : {}), ...(query.sectionName ? {sectionName:query.sectionName} : {}) });
 const args = [cycleId], conditions = ['i.cycle_id=?', S.scope(access, 'i.area_id', args)]; if (query.areaId) { conditions.push('i.area_id=?'); args.push(F.id(query.areaId)); }
 filterSection(query,conditions,args,'i.point_id',null);
 const [open] = await db.query(`SELECT i.area_id,COUNT(*) AS total FROM fire_issues i WHERE ${conditions.join(' AND ')} GROUP BY i.area_id`, args);
 const grouped = new Map(), zero = () => ({ totalAssets: 0, checkedAssets: 0, pendingAssets: 0, progress: 0, totalPoints: 0, checkedPoints: 0, pendingPoints: 0, abnormalPoints: 0, openIssues: 0 });
 for (const p of items) {
  if (!grouped.has(p.areaId)) grouped.set(p.areaId, { areaId: p.areaId, name: p.areaName, ...zero(), lastCheckedAt: null, lastCheckedBy: '' });
  const a = grouped.get(p.areaId); a.totalAssets += p.assetCount; a.checkedAssets += p.checkedAssetCount; a.totalPoints++; a.checkedPoints += p.status === 'checked' ? 1 : 0; a.abnormalPoints += p.hasIssue ? 1 : 0;
  if (p.lastCheckedAt && (!a.lastCheckedAt || p.lastCheckedAt > a.lastCheckedAt)) { a.lastCheckedAt = p.lastCheckedAt; a.lastCheckedBy = p.lastCheckedBy; }
 }
 for (const issue of open) { const areaId = Number(issue.area_id); if (grouped.has(areaId)) grouped.get(areaId).openIssues = Number(issue.total); }
 const overall = zero(); for (const area of grouped.values()) { area.pendingAssets = area.totalAssets - area.checkedAssets; area.pendingPoints = area.totalPoints - area.checkedPoints; area.progress = area.totalAssets ? Math.round(area.checkedAssets * 1000 / area.totalAssets) / 10 : 0; for (const key of Object.keys(overall).filter(k => k !== 'progress')) overall[key] += area[key]; }
 overall.progress = overall.totalAssets ? Math.round(overall.checkedAssets * 1000 / overall.totalAssets) / 10 : 0;
 return { cycle, dispatchStatus: 'assigned', overall, areas: [...grouped.values()].sort((a, b) => compareBusinessNames(a.name,b.name)||a.areaId-b.areaId) };
}
module.exports = { beijingMonth, cycleView, pageQuery, recordFilters, records, recordsForExport, listRecordPhotosForExport, recordPhotosForExport, issues, pointIssues, issuesForExport, listIssuePhotosForExport, issuePhotosForExport, dashboard, recordView };
