'use strict';

const { createHash } = require('node:crypto');
const { family, stationName } = require('./maintenance-records');
const { normalizeAgvTerms } = require('./agv-terms');

const casePattern = /^### 现场维修案例\r?\n([\s\S]*?)^### 案例结束[ \t]*$/gm;
const sectionNames = { fault: '故障现象', cause: '故障原因', action: '维修措施' };
const listMarker = /^(?:[-*•]\s+|\d{1,3}(?:[.．]\s+|[、)]\s*)|[（(]\d{1,3}[）)]\s*)/;

function textLines(value) {
  return String(value || '').split(/\r?\n/).map(line => line.trim()
    .replace(/^#{1,6}\s+/, '').replace(listMarker, '').replace(listMarker, '')
    .replace(/^(?:故障现象|故障原因|原因分析|维修处理|维修措施|处理方法|处理措施|补充排查)(?:\s*[：:]\s*|\s*$)/, '')
    .trim()).filter(line => line && !/^故障类型[：:]/.test(line));
}

function comparable(value) {
  return normalizeAgvTerms(String(value || '')).normalize('NFC')
    .replace(/[！-～]/g, character => String.fromCharCode(character.charCodeAt(0) - 0xfee0))
    .replace(/\s+/g, ' ').trim().replace(/[。；;]+$/, '');
}

function keyOf(lines) {
  return JSON.stringify(lines.map(comparable).filter(Boolean));
}

function fieldsOf(data) {
  return Object.fromEntries(Object.keys(sectionNames).map(key => [key, textLines(data[key])]));
}

function tripletKey(fields) {
  return Object.keys(sectionNames).map(key => keyOf(fields[key]));
}

function repairCases(solution) {
  const cases = [];
  const base = String(solution || '').replace(casePattern, (block, content) => {
    const sections = content.trim().split(/^#### (故障现象|故障原因|维修措施)[ \t]*\r?$/m);
    const headings = Object.values(sectionNames);
    if (sections.length !== 7 || !headings.every((name, index) => sections[index * 2 + 1] === name)) return block;
    const item = Object.fromEntries(Object.keys(sectionNames).map((key, index) => [key, textLines(sections[(index + 1) * 2])]));
    if (!Object.keys(sectionNames).every(key => item[key].length)) return block;
    cases.push(item);
    return '';
  }).trim();
  return { base, cases };
}

function appendRepairCase(solution, fields) {
  const lines = ['### 现场维修案例'];
  for (const [key, name] of Object.entries(sectionNames)) {
    lines.push(`#### ${name}`, ...fields[key].map(line => `- ${line}`));
  }
  lines.push('### 案例结束');
  return [String(solution || '').trim(), lines.join('\n')].filter(Boolean).join('\n\n');
}

function knownCases(entry) {
  const current = fieldsOf(entry);
  const { base, cases } = repairCases(entry.action);
  if (!base && cases.length) return cases.map(item => ({ ...item, exactEligible: true }));
  const groups = new Map(current.cause.map(line => [line, []]));
  let measures = [];
  let declared = false;
  for (const line of base.split(/\r?\n/)) {
    const heading = line.trim().match(/^#{2,6}\s+原因[：:]\s*(.+)$/);
    if (heading) {
      declared = true;
      const cause = current.cause.find(text => comparable(text) === comparable(heading[1]));
      measures = groups.get(cause) || [];
    } else if (/^#{2,6}\s+补充排查\s*$/.test(line.trim())) {
      measures = [];
    } else {
      measures.push(...textLines(line));
    }
  }
  if (!declared && groups.size === 1) {
    groups.set(current.cause[0], textLines(base));
  }
  // Aggregated symptoms do not identify which incident a legacy cause and measure came from.
  const legacy = [...groups].map(([cause, action]) => ({
    fault: current.fault, cause: [cause], action, exactEligible: current.fault.length === 1
  }));
  return [...cases.map(item => ({ ...item, exactEligible: true })), ...legacy];
}

const agvFamilies = {
  潜伏车: /潜伏|背负/,
  翻曲车: /翻曲(?:车|AGV)/i,
  平衡重: /平衡重|叉车/
};
const agvNames = { 潜伏车: '潜伏式AGV', 翻曲车: '翻曲AGV', 平衡重: '平衡重AGV' };

function equipmentName(record) {
  if (record.type === 'agv') return agvNames[family(record.vehicleNo)] || '';
  return String(record.equipmentName || '').trim() ||
    (record.station === 'BHL' ? stationName(record.station) : record.station ? `${record.floor}楼 ${record.station}工作站` : '');
}

function sameDevice(record, entry) {
  const name = String(entry.equipmentName || '').replace(/[（(]\s*涉及车号[：:][^）)]*[）)]/g, '').trim();
  if (record.type === 'agv') {
    const families = Object.keys(agvFamilies).filter(label => agvFamilies[label].test(name || entry.title));
    return families.length === 1 && families[0] === family(record.vehicleNo);
  }
  const equipment = comparable(equipmentName(record));
  return Boolean(equipment && comparable(name) === equipment);
}

function idOf(value) { return String(value ?? ''); }

function draftFrom(record) {
  const fields = fieldsOf(record);
  if (!equipmentName(record) || !Object.keys(sectionNames).every(key => fields[key].some(comparable))) return null;
  const scope = record.type === 'agv' ? [family(record.vehicleNo)] : [record.floor, record.station, comparable(record.equipmentName)];
  const triplet = tripletKey(fields);
  const fingerprint = createHash('sha256').update(JSON.stringify([record.type, scope, triplet])).digest('hex');
  return { ...record, id: idOf(record.id), equipment: equipmentName(record), fields, fingerprint, triplet };
}

function compareDraft(draft, knowledge) {
  return knowledge.filter(entry => sameDevice(draft, entry)).map(entry => {
    const linked = idOf(entry.id) === idOf(draft.referenceId);
    const comparisons = (entry.cases || knownCases(entry)).map(({ exactEligible, ...fields }) => {
      const same = tripletKey(fields).map((value, i) => value !== '[]' && value === draft.triplet[i]);
      const exact = exactEligible && same.every(Boolean);
      return { fields, same, exact, score: Number(exact) * 16 + Number(same[0]) * 4 + Number(same[1]) * 2 + Number(same[2]) };
    });
    if (!comparisons.length) comparisons.push({ fields: fieldsOf(entry), same: [false, false, false], exact: false, score: 0 });
    comparisons.sort((a, b) => b.score - a.score);
    return { id: idOf(entry.id), title: entry.title, revision: Number(entry.revision), linked, ...comparisons[0] };
  }).sort((a, b) => b.score - a.score || Number(b.linked) - Number(a.linked));
}

module.exports = { appendRepairCase, comparable, compareDraft, draftFrom, equipmentName, fieldsOf, knownCases, repairCases, sameDevice };
