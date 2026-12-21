'use strict';

const M = require('./maintenance-records');
const { agvKnowledge, vehicleFamilies, stationTerms } = require('./maintenance-references');
const { makeExcerpt, searchTokens, citationLabel, evidenceLink } = require('./knowledge-search');
const { normalizeAgvTerms } = require('./agv-terms');
const { comparable, knownCases } = require('./maintenance-knowledge-match');

const diagramName = /电路图|电气图|接线图|原理图|接线原理|电气原理|图纸/;
const componentDiagram = /无线供|取电|EKK|超级电容/i;
const routineDocument = /清扫|清洁|润滑/;
const circuitTopics = [
  [/开不开机|开不了机|开不起机|开不起来|上不了电|开机|上电|启动|掉电|断电|重启|跳闸|供电|电源|保险丝/, ['无法上电','主电路','供电','稳压']],
  [/急停|复位|联锁|安全回路/, ['急停','复位','安全电路','安全回路']],
  [/走不动|不走|驱动|电机|编码器|轮子/, ['驱动控制','编码器','驱动器']],
  [/升降|顶升|举升/, ['升降','顶升','位置反馈']],
  [/导航|走偏|激光|读码|PGV|TIM/i, ['导航','PGV','TIM','激光']],
  [/通讯|通信|网络|CPE|CAN/i, ['CANBUS','通信','通讯','CPE']],
  [/灯带|指示灯|接线|超级电容|EKK|充电/i, ['灯带','指示灯','充电控制','超级电容','接线']]
];
const diagramTerms = ['电路图','电气图','接线图','原理图','接线原理','电气原理','图纸'];
const documentArea = `(CASE WHEN k.entry_type='document' AND k.process_stage IN ('AGV','工作站')
  THEN k.process_stage='AGV' ELSE ${agvKnowledge} END)`;
const familyFromText = text => Object.keys(vehicleFamilies).find(family =>
  vehicleFamilies[family].some(term => term !== '叉车' && text.includes(term)));
const deviceText = row => [row.title,row.equipmentName,row.originalFilename].filter(Boolean).join(' ');
const hits = (terms, sql) => terms.length ? terms.map(() => `(LOCATE(?,${sql})>0)`).join('+') : '0';

function requireMaintenanceAsker(user) {
  if (!M.canAssist(user) || !/^[1-9]\d*$/.test(String(user?.id))) M.fail(403, '仅制曲维修人员和管理员可使用维修辅助判断');
}

function maintenanceAssistantInput(body) {
  if (!body || typeof body !== 'object' || !['agv','electrical'].includes(body.type)) M.fail(400, '维修类别无效');
  const vehicleNo = body.type === 'agv' && body.vehicleNo ? M.vehicleNumber(body.vehicleNo) : null;
  const station = body.type === 'electrical' ? (body.station || '') : '';
  if (station && !M.STATIONS.includes(station)) M.fail(400, '工作站无效');
  const equipmentName = body.type === 'electrical' ? M.text(body.equipmentName, '设备或部位', 150) : '';
  let referenceId = null;
  let revision = null;
  let referenceCause = '';
  if (body.reference) {
    referenceId = M.id(body.reference.id);
    revision = body.reference.revision;
    if (!Number.isSafeInteger(revision) || revision < 1) M.fail(400, '参考资料版本无效');
    if (body.reference.cause !== undefined) referenceCause = M.text(body.reference.cause, '故障原因', 4000, true);
  }
  return { type:body.type, vehicleNo, station, equipmentName, referenceId, revision, referenceCause,
    fault:M.text(body.fault, '故障现象或报警', 2000, !referenceCause) };
}

function maintenanceQuestion(context) {
  const device = context.type === 'agv'
    ? [context.vehicleNo ? context.vehicleNo+'号车' : '', context.vehicleNo ? M.family(context.vehicleNo) : 'AGV']
    : [M.stationName(context.station), context.equipmentName, '电气设备'];
  if (context.referenceCause) {
    return `设备故障原因核对\n设备：${device.filter(Boolean).join(' ')}\n所选原因：${context.referenceCause.slice(0, 1200)}\n补充现场信息：${context.fault || '未填写'}\n请核对所选原因是否符合现场，以及资料中对应的措施是否适用。`;
  }
  return `设备故障辅助判断\n设备：${device.filter(Boolean).join(' ')}\n现场现象：${context.fault}`;
}

function focusedEvidence(row, referenceCause) {
  const key = lines => JSON.stringify(lines.map(comparable));
  const expected = key(referenceCause.split(/\r?\n/));
  const matches = row.entryType==='fault' ? knownCases(row).filter(item => key(item.cause) === expected) : [];
  if (!matches.length) M.fail(409, '所选故障原因已更新，请返回重新选择');
  const causes = matches[0].cause.join('；');
  const measures = [...new Map(matches.flatMap(item => item.action).map(action=>[comparable(action),action])).values()];
  return '故障原因：'+causes+'\n对应措施：'+(measures.length ? measures.join('\n') : '待核，原知识未提供对应措施');
}

async function retrieveMaintenanceEvidence(db, context) {
  const meta = "CONCAT_WS(' ',k.title,k.category,k.equipment_name,k.tags,k.original_filename)";
  const searchable = "CONCAT_WS(' ',k.title,k.category,k.equipment_name,k.tags,k.summary,k.fault_symptom,k.fault_cause,k.solution,k.content_text,k.original_filename)";
  const question = normalizeAgvTerms([context.fault,context.referenceCause].filter(Boolean).join(' '));
  const explicitDiagram = diagramName.test(question);
  const topicTerms = [...new Set(circuitTopics.filter(([pattern])=>pattern.test(question)).flatMap(([,terms])=>terms))];
  const tokens = [...new Set([...searchTokens(question, 12),...topicTerms])].slice(0,20);
  const componentTerms = context.type==='agv'&&componentDiagram.test(question)?['无线供','取电','EKK']:[];
  const mentionedVehicle = Number(question.match(/(?:^|[^0-9])([1-9]\d?)\s*(?:号车|号\s*AGV)/i)?.[1]);
  const explicitFamily = context.type === 'agv' ? (M.family(context.vehicleNo || mentionedVehicle) || familyFromText(question)) : '';
  const namedStation = context.station || (stationTerms('BHL').some(term=>question.toLowerCase().includes(term.toLowerCase()))?'BHL':'');
  const device = context.type === 'agv' ? (vehicleFamilies[explicitFamily] || [])
    : [...stationTerms(namedStation), context.equipmentName].filter(Boolean);
  const category = context.type === 'agv' ? documentArea : 'NOT ' + documentArea;
  const scope = device.length ? 'deviceHits>0 AND ' : '';
  const [rows] = await db.query(`SELECT k.id,k.title,k.entry_type AS entryType,k.revision_no AS revisionNo,
    k.original_filename AS originalFilename,k.equipment_name AS equipmentName,k.index_status AS indexStatus,k.summary,
    k.fault_symptom AS fault,k.fault_cause AS cause,LEFT(k.solution,20000) AS action,LEFT(k.content_text,24000) AS contentText,
    (${hits(device, meta)}) AS deviceHits,(${hits(tokens, searchable)}) AS textHits,
    (k.id=?) AS selected
    FROM fermentation_knowledge_entries k
    WHERE k.workshop_code='qu_making' AND k.status='active' AND k.entry_type IN ('fault','document')
      AND (k.category IS NULL OR k.category<>'备件资料') AND ${category}
    HAVING ${scope}(selected=1 OR textHits>0 OR (entryType='document' AND deviceHits>0))
    ORDER BY selected DESC,(deviceHits>0) DESC,textHits DESC,deviceHits DESC,k.id DESC LIMIT 16`,
  [...device,...tokens,context.referenceId]);
  let focusedExcerpt = '', selected;
  if (context.referenceId) {
    selected=rows.find(row=>String(row.id)===context.referenceId);
    if (!selected || Number(selected.revisionNo)!==context.revision) M.fail(409,'所选参考已更新或不属于当前设备，请返回重新选择');
    if (context.referenceCause) focusedExcerpt = focusedEvidence(selected, context.referenceCause);
  }
  const matchedFault = (!explicitDiagram||topicTerms.length)&&rows.find(row=>row.entryType==='fault'&&Number(row.textHits)>0);
  const matchingFamily = explicitFamily || (context.type==='agv'&&familyFromText(deviceText(selected||matchedFault||{})));
  const drawingDevices = device.length || context.type==='agv' ? device : [matchedFault?.equipmentName].filter(Boolean);
  const drawings = explicitDiagram || topicTerms.length
    ? await retrieveDrawings(db,{category,device:drawingDevices,matchingFamily,explicitDiagram,topicTerms,componentTerms})
    : [];
  const diagramIds = new Set(drawings.map(row=>String(row.id)));
  const uniqueRows = rows.filter(row=>!diagramIds.has(String(row.id)) &&
    (!matchingFamily||!familyFromText(deviceText(row))||familyFromText(deviceText(row))===matchingFamily) &&
    (row.entryType!=='document'||(!routineDocument.test(row.title)||routineDocument.test(question)) &&
      (!diagramName.test(row.title)||!componentDiagram.test(deviceText(row))||componentTerms.length)));
  const fault = selected || matchedFault;
  const ordered = [...(fault?[fault]:[]),...drawings,...uniqueRows.filter(row=>row!==fault)].slice(0,16);
  return ordered.map(row=>{
    const isDocument=row.entryType==='document';
    const diagram=diagramIds.has(String(row.id));
    const readable=!isDocument || Boolean(String(row.contentText||'').trim());
    const fields=isDocument?[row.contentText]:[row.fault,row.cause,row.action,row.summary];
    const focused=focusedExcerpt && String(row.id)===context.referenceId;
    return {sourceType:'knowledge',sourceId:String(row.id),title:normalizeAgvTerms(row.title),
      citation:citationLabel('knowledge',row.id),url:evidenceLink('knowledge',row.id)+'&library='+(isDocument?'equipment':'maintenance'),
      excerpt:focused?normalizeAgvTerms(focusedExcerpt).slice(0,3200):readable?makeExcerpt(fields.map(normalizeAgvTerms),diagram&&topicTerms.length?topicTerms:tokens,3200):'',
      context:{entryType:row.entryType,revisionNo:Number(row.revisionNo),indexStatus:row.indexStatus,
        metadataOnly:!readable,partial:focused?focusedExcerpt.length>3200:isDocument,
        deviceMatched:Number(row.deviceHits)>0,...(diagram?{diagram:true}:{}),...(focused?{focusedCause:true}:{})}};
  });
}

async function retrieveDrawings(db,{category,device,matchingFamily,explicitDiagram,topicTerms,componentTerms}) {
  const terms = vehicleFamilies[matchingFamily] || device;
  if (!terms.length&&!componentTerms.length&&!explicitDiagram) return [];
  const identity = "CONCAT_WS(' ',k.title,k.equipment_name,k.tags,k.summary)";
  const names = "CONCAT_WS(' ',k.title,k.original_filename)";
  const text = "CONCAT_WS(' ',k.title,k.summary,k.content_text)";
  const [rows] = await db.query(`SELECT k.id,k.title,k.entry_type AS entryType,k.revision_no AS revisionNo,
    k.original_filename AS originalFilename,k.equipment_name AS equipmentName,k.index_status AS indexStatus,
    k.summary,LEFT(k.content_text,100000) AS contentText,
    (${hits(terms,identity)}) AS deviceHits,(${hits(topicTerms,text)}) AS topicHits,(${hits(componentTerms,names)}) AS componentHits
    FROM fermentation_knowledge_entries k
    WHERE k.workshop_code='qu_making' AND k.status='active' AND k.entry_type='document' AND k.stored_filename IS NOT NULL
      AND (k.category IS NULL OR k.category<>'备件资料') AND ${category} AND (${hits(diagramTerms,names)})>0
    ${terms.length||componentTerms.length?'HAVING deviceHits>0 OR componentHits>0':''}
    ORDER BY componentHits DESC,topicHits DESC,deviceHits DESC,k.id DESC LIMIT 8`,[...terms,...topicTerms,...componentTerms,...diagramTerms]);
  return rows.filter(row=>row.entryType==='document'&&diagramName.test(deviceText(row))&&
    (!matchingFamily||!familyFromText(deviceText(row))||familyFromText(deviceText(row))===matchingFamily)&&
    (!componentDiagram.test(deviceText(row))||componentTerms.length)).slice(0,4);
}

module.exports = { requireMaintenanceAsker, maintenanceAssistantInput, maintenanceQuestion, retrieveMaintenanceEvidence, focusedEvidence };
