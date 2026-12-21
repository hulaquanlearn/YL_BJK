'use strict';

const M = require('./maintenance-records');
const { normalizeAgvTerms } = require('./agv-terms');
const { searchTokens } = require('./knowledge-search');
const { AGV_KNOWLEDGE_TERMS } = require('./knowledge-utils');

const knowledgeSelect = 'SELECT k.id,k.title,k.revision_no AS revision,k.fault_symptom AS fault,' +
  'k.fault_cause AS cause,k.solution AS action,k.equipment_name AS equipmentName';
const knowledgeScope = "k.workshop_code='qu_making' AND k.entry_type='fault' " +
  "AND k.status='active' AND (k.category IS NULL OR k.category<>'备件资料')";
const agvKnowledge = `(CASE
  WHEN k.entry_type='fault' AND k.category IN ('AGV','工作站','AGV维修','电气维修') THEN k.category IN ('AGV','AGV维修')
  ELSE REGEXP_LIKE(CONCAT_WS(' ',k.title,k.category,k.equipment_name),'${AGV_KNOWLEDGE_TERMS}','i')
 END)`;
const vehicleFamilies = { 平衡重: ['平衡重', '叉车'], 翻曲车: ['翻曲车', '翻曲'], 潜伏车: ['潜伏', '背负'] };
const stationTerms = station => station === 'BHL' ? ['布勒', 'Bühler', 'Buhler', 'BHL'] : station ? [station] : [];
const historyColumns = 'SELECT r.id,r.workshop_code AS workshopCode,r.repair_type AS type,r.vehicle_no AS vehicleNo,r.station,r.floor,r.location_text AS location,' +
  'r.equipment_name AS equipmentName,CAST(r.repair_date AS CHAR) AS repairDate,r.result,' +
  'r.fault,r.cause,r.action_text AS action,c.note AS completionNote';
const historySelect = historyColumns + ',(SELECT COALESCE(MAX(revision),0) FROM qu_maintenance_corrections WHERE record_id=r.id) AS revision';
const historyFrom = 'FROM qu_maintenance_records r LEFT JOIN qu_maintenance_completions c ON c.record_id=r.id';

function referenceInput(value) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 2) M.fail(400, '最多关联一条故障知识和一条历史维修');
  const kinds = new Set();
  return value.map(item => {
    if (!item || !['knowledge', 'history'].includes(item.kind) || kinds.has(item.kind)) {
      M.fail(400, '维修参考来源无效或重复');
    }
    kinds.add(item.kind);
    const revision = item.revision;
    if (!Number.isSafeInteger(revision) || revision < (item.kind === 'knowledge' ? 1 : 0)) {
      M.fail(400, '维修参考版本无效');
    }
    if (item.kind === 'history' && !Object.hasOwn(M.RESULTS, item.result)) M.fail(400, '参考记录状态无效');
    return { kind: item.kind, id: M.id(item.id), revision, ...(item.kind === 'history' ? { result: item.result } : {}) };
  }).sort((a, b) => a.kind.localeCompare(b.kind));
}

function searchInput(q) {
  if (!['knowledge', 'history'].includes(q.kind) || (typeof q.type !== 'string' || !Object.hasOwn(M.TYPES, q.type))) M.fail(400, '维修参考类别无效');
  const vehicleNo = q.vehicleNo ? Number(q.vehicleNo) : null;
  const station = q.station || '';
  if (q.scope !== undefined && !['current', 'related', 'all'].includes(q.scope)) M.fail(400, '参考范围无效');
  const page = Number(q.page ?? 1);
  if ((vehicleNo !== null && !M.family(vehicleNo)) || (station && !M.STATIONS.includes(station)) ||
      !Number.isInteger(page) || page < 1 || page > 1000) M.fail(400, '维修参考筛选无效');
  const scope = q.type === 'agv' && vehicleNo
    ? q.kind === 'knowledge' || q.scope === 'current' ? 'current' : 'related'
    : q.scope;
  return {
    kind: q.kind, type: q.type, vehicleNo: q.type === 'agv' ? vehicleNo : null,
    station: q.type === 'electrical' ? station : '',
    equipmentName: q.type !== 'agv' ? M.text(q.equipmentName, '设备或部位', 150) : '',
    q: normalizeAgvTerms(M.text(q.q, '参考关键词', 200)), page,
    ...(scope === undefined ? {} : { scope })
  };
}

function snapshot(kind, row) {
  const basic = {
    kind, id: String(row.id), revision: Number(row.revision) || (kind === 'knowledge' ? 1 : 0),
    fault: row.fault || '', cause: row.cause || '', action: row.action || ''
  };
  if (kind === 'knowledge') {
    for (const key of ['fault', 'cause', 'action']) basic[key] = normalizeAgvTerms(basic[key]);
    return { ...basic, title: normalizeAgvTerms(row.title), equipmentName: normalizeAgvTerms(row.equipmentName) || '' };
  }
  const legacy=M.legacyEquipment(row.workshopCode,row.type,row.vehicleNo);
  if(legacy)row={...row,type:'other',equipmentName:row.equipmentName||legacy,vehicleNo:null};
  return {
    ...basic, type: row.type,
    title: row.type === 'agv' && row.vehicleNo ? row.vehicleNo + '号车 · ' + M.family(row.vehicleNo) : row.equipmentName || M.TYPES[row.type],
    repairDate: row.repairDate, result: row.result, floor: Number(row.floor)||null, location:row.location||'',
    vehicleNo: row.vehicleNo, station: row.station, equipmentName: row.equipmentName,
    completionNote: row.completionNote || ''
  };
}

function matches(fields, tokens) {
  return tokens.length ? tokens.map(() => '(LOCATE(?,' + fields + ')>0)').join('+') : '0';
}

function scopeCondition(filter) {
  if (filter.scope === 'all') return '';
  if (filter.kind === 'knowledge') {
    if (filter.type === 'agv') {
      return filter.scope === 'related' ? 'deviceRank>0' : filter.vehicleNo ? 'deviceRank>=2' : 'FALSE';
    }
    return filter.scope === 'related' ? 'deviceRank>0' : (filter.equipmentName || filter.station) ? 'deviceRank>=2' : 'FALSE';
  }
  if (filter.type === 'agv') {
    if (!filter.vehicleNo) return 'FALSE';
    return filter.scope === 'related' ? 'deviceRank>=2' : 'deviceRank=4';
  }
  if (filter.station && filter.equipmentName) return filter.scope === 'related' ? 'deviceRank IN (2,4)' : 'deviceRank=4';
  if (filter.station) return 'deviceRank=2';
  return filter.equipmentName ? 'deviceRank=3' : 'FALSE';
}

function searchStatement(filter) {
  const knowledge = filter.kind === 'knowledge';
  if(knowledge&&!['agv','electrical'].includes(filter.type))M.fail(400,'知识参考类别无效');
  const fields = knowledge
    ? "REPLACE(REPLACE(CONCAT_WS(' ',k.title,k.equipment_name,k.summary,k.fault_symptom,k.fault_cause,k.solution,k.tags,k.content_text),'背负式AGV','潜伏式AGV'),'背负式 AGV','潜伏式AGV')"
    : "CONCAT_WS(' ',r.equipment_name,r.location_text,r.fault,r.cause,r.action_text,c.note)";
  const codes = [...new Set(filter.q.match(/[A-Za-z0-9]+(?:[_.\/-][A-Za-z0-9]+)*/g) || [])]
    .filter(code => code.length <= 40 && (/[a-z]/i.test(code) && /\d/.test(code) || /^\d{3,}$/.test(code))).slice(0, 4);
  const exact = codes.length ? 'REGEXP_LIKE(' + fields + ", ?, 'i')" : '0';
  // Treat a hyphen, underscore, slash or dot between alphanumeric parts as part of the alarm code.
  const codePattern = codes.map(code => code.replace(/\./g, '[.]')).join('|');
  const exactArgs = codes.length
    ? ['(?<![a-z0-9])(?<![a-z0-9][_.\\/-])(?:' + codePattern + ')(?![a-z0-9]|[_.\\/-][a-z0-9])']
    : [];
  const codeTokens = new Set(codes.flatMap(code => [code, ...code.split(/[_.\\/-]+/)]).map(code => code.toLowerCase()));
  const keywords = searchTokens(filter.q, 10).filter(token => !filter.scope || !codeTokens.has(token.toLowerCase()));
  const knowledgeDevice = "CONCAT_WS(' ',k.title,k.category,k.equipment_name,k.tags)";
  let device = '0';
  let deviceArgs = [];
  if (knowledge && filter.type === 'agv') {
    deviceArgs = vehicleFamilies[M.family(filter.vehicleNo)] || (filter.scope ? [] : ['AGV']);
    device = '(' + matches(knowledgeDevice, deviceArgs) +
      ")*2+(LOCATE('AGV',UPPER(" + (filter.scope ? knowledgeDevice : fields) + '))>0)';
  } else if (knowledge) {
    const context = filter.scope ? knowledgeDevice : "CONCAT_WS(' ',k.title,k.category,k.equipment_name,k.tags,k.summary)";
    deviceArgs = filter.scope ? [filter.equipmentName, ...stationTerms(filter.station)].filter(Boolean)
      : [...searchTokens(filter.equipmentName, 6), ...stationTerms(filter.station)];
    device = '(' + matches(context, deviceArgs) + ")*2+(LOCATE('电气'," + context + ')>0)';
  } else if (filter.vehicleNo) {
    const familyNos = Array.from({ length: 57 }, (_, index) => index + 1)
      .filter(number => M.family(number) === M.family(filter.vehicleNo));
    device = 'CASE WHEN r.vehicle_no=? THEN 4 WHEN r.vehicle_no IN (?) THEN 2 ELSE 0 END';
    deviceArgs = [filter.vehicleNo, familyNos];
  } else if (filter.station || filter.equipmentName) {
    device = "CASE WHEN r.station=? AND r.station<>'' AND r.equipment_name=? AND r.equipment_name<>'' THEN 4 " +
      "WHEN r.equipment_name=? AND r.equipment_name<>'' THEN 3 WHEN r.station=? AND r.station<>'' THEN 2 ELSE 0 END";
    deviceArgs = [filter.station, filter.equipmentName, filter.equipmentName, filter.station];
  }
  const columns = knowledge ? knowledgeSelect : historySelect;
  const from = knowledge ? 'FROM fermentation_knowledge_entries k' : historyFrom;
  const where = knowledge
    ? knowledgeScope + ' AND ' + (filter.type === 'agv' ? agvKnowledge : 'NOT ' + agvKnowledge)
    : M.typeColumn(filter.workshopCode||'qu_making')+'=? AND r.deleted_at IS NULL AND r.workshop_code=?';
  const conditions = [];
  if (filter.scope) {
    const deviceCondition = scopeCondition(filter);
    if (deviceCondition) conditions.push(deviceCondition);
    if (filter.q) conditions.push('(exactAlarm>0 OR keywordHits>0)');
  } else if (filter.q) {
    conditions.push('(exactAlarm>0 OR keywordHits>0 OR deviceRank>0)');
  }
  const candidate = conditions.length ? 'HAVING ' + conditions.join(' AND ') : '';
  const order = knowledge ? 'exactAlarm DESC,deviceRank DESC,keywordHits DESC,id DESC'
    : 'deviceRank DESC,exactAlarm DESC,keywordHits DESC,repairDate DESC,id DESC';
  return {
    sql: [columns + ',' + exact + ' AS exactAlarm,' + matches(fields, keywords) + ' AS keywordHits,' + device + ' AS deviceRank',
      from, 'WHERE', where, candidate, 'ORDER BY', order, 'LIMIT 21 OFFSET ?'].join(' '),
    args: [...exactArgs, ...keywords, ...deviceArgs, ...(knowledge ? [] : [filter.type,filter.workshopCode||'qu_making']), (filter.page - 1) * 20]
  };
}

async function findReferences(db, filter) {
  const { sql, args } = searchStatement(filter);
  const [rows] = await db.query(sql, args);
  return {
    items: rows.slice(0, 20).map(row => ({ ...snapshot(filter.kind, row), exactAlarm: Boolean(row.exactAlarm) })),
    hasMore: rows.length > 20 && filter.page < 1000
  };
}

async function saveReferences(db, recordId, references, workshopCode='qu_making') {
  for (const reference of references) {
    const isKnowledge = reference.kind === 'knowledge';
    const sql = isKnowledge ? knowledgeSelect + ' FROM fermentation_knowledge_entries k WHERE k.id=? AND ' + knowledgeScope + ' FOR SHARE'
      : historyColumns + ' ' + historyFrom + ' WHERE r.id=? AND r.deleted_at IS NULL AND r.workshop_code=? FOR SHARE';
    const [[row]] = await db.query(sql, isKnowledge?[reference.id]:[reference.id,workshopCode]);
    if (!row) M.fail(409, '参考来源已不可用，请移除后再保存');
    if (!isKnowledge) {
      const [[latest]] = await db.query('SELECT revision FROM qu_maintenance_corrections WHERE record_id=? ORDER BY revision DESC LIMIT 1 FOR SHARE', [reference.id]);
      row.revision = latest?.revision;
    }
    const source = snapshot(reference.kind, row);
    if (source.revision !== reference.revision || (!isKnowledge && source.result !== reference.result)) {
      M.fail(409, '参考来源已有更新，请移除旧引用并重新选择');
    }
    await db.query('INSERT INTO qu_maintenance_references(record_id,kind,snapshot) VALUES(?,?,?)',
      [recordId, source.kind, JSON.stringify(source)]);
  }
}

module.exports = { referenceInput, searchInput, findReferences, saveReferences, agvKnowledge, vehicleFamilies, stationTerms };
