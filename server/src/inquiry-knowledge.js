'use strict';

const { makeExcerpt, evidenceLink } = require('./knowledge-search');
const { referenceMetadata } = require('./knowledge-reference');
const { knownCases } = require('./maintenance-knowledge-match');
const { isOwnWorkshopFaultReader } = require('./knowledge-fault-access');
const { isRawEmployee } = require('./raw-staff-access');
const { normalizeQuestion, MODEL_CODE } = require('./inquiry-intent');

const asciiIdentifier = /^[A-Za-z0-9][A-Za-z0-9._/+:-]*$/;
const escapeRegex = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function identifierPattern(value) {
  return `(^|[^0-9A-Za-z._/+-])${escapeRegex(value)}($|[^0-9A-Za-z._/+-])`;
}

function includesTerm(value, term) {
  const text = normalizeQuestion(value);
  return asciiIdentifier.test(term)
    ? new RegExp(identifierPattern(term), 'i').test(text)
    : text.toLowerCase().includes(term.toLowerCase());
}

function subjectTerms(subject) {
  const blocks = subject.match(/[A-Za-z0-9][A-Za-z0-9._/+:-]*|[\p{Script=Han}]+/gu) || [];
  // A precise identifier with modifiers may be stored across separate metadata
  // fields. Keep those modifiers conjunctive instead of stripping to a code
  // that could match a different manufacturer's model.
  if (blocks.some(block => MODEL_CODE.test(block)) &&
      blocks.length > 1 && blocks.length <= 5 && blocks.every(block => block.length >= 2)) return blocks;
  return [subject];
}

const fieldText = value => `CONVERT(COALESCE(${value},'') USING utf8mb4) COLLATE utf8mb4_general_ci`;
const combine = (...values) => `CONCAT_WS(' ',${values.map(fieldText).join(',')})`;
const normalized = sql => `REPLACE(REPLACE(${sql},'背负式AGV','潜伏式AGV'),'背负式 AGV','潜伏式AGV')`;
const modelMetadata = "JSON_UNQUOTE(JSON_EXTRACT(k.reference_metadata,'$.models'))";
const manufacturerMetadata = "JSON_UNQUOTE(JSON_EXTRACT(k.reference_metadata,'$.manufacturer'))";
const identity = normalized(combine('k.title','k.equipment_name',
  "REGEXP_REPLACE(COALESCE(k.original_filename,''),'[.][A-Za-z0-9]{1,8}$','')",modelMetadata,manufacturerMetadata));

function identityMatch(value, term) {
  const text = normalizeQuestion(value);
  const positive = text.replace(new RegExp(`(?:非|排除|不适用(?:于)?|不包含)\\s*[:：]?\\s*${escapeRegex(term)}`, 'gi'), '');
  return includesTerm(positive,term);
}

function primaryTitle(value, terms) {
  const text = normalizeQuestion(value).replace(/^(?:(?:\[[^\]]+\]|【[^】]+】|\d{1,2}楼|\d{8}[-_ ])\s*)+/, '');
  const lower = text.toLowerCase();
  if (!terms.every(term=>identityMatch(text,term)) ||
      !terms.some(term=>lower.startsWith(term.toLowerCase()))) return false;
  // A title which only narrates another device handling the named object is
  // not an identity record. Explicit equipment or model metadata wins.
  const about = text.slice(0,Math.max(...terms.map(term=>lower.indexOf(term.toLowerCase())+term.length))+10);
  return !/(?:转运|搬运|经过|附近|周边|旁边|用于|关联|对比|比较|配套|和另一|与另一|兼容性)/.test(about);
}

function authoritativeIdentity(row, subject, title, filename, equipmentName, meta) {
  const terms = subjectTerms(subject);
  if (terms.every(term=>identityMatch(equipmentName,term))) return true;
  const models = terms.filter(term=>MODEL_CODE.test(term));
  const listedModels = meta?.models || [];
  const existingModels = (equipmentName.match(/[A-Za-z0-9][A-Za-z0-9._/+:-]*/g) || []).filter(term=>MODEL_CODE.test(term));
  if (row.category === '备件资料' && models.length && models.every(term=>listedModels.some(value=>identityMatch(value,term))) &&
      existingModels.every(value=>models.some(term=>identityMatch(value,term))) &&
      terms.every(term=>[meta.manufacturer,equipmentName,title,...listedModels].some(value=>identityMatch(value,term)))) return true;
  if (equipmentName) return false;
  return [title,filename].some(value=>primaryTitle(value,terms));
}

function sqlTerm(field, term) {
  return asciiIdentifier.test(term)
    ? [`REGEXP_LIKE(${field},?,'i')`, identifierPattern(term)]
    : [`LOCATE(?,${field})>0`, term];
}

function canReadKnowledge(user) {
  return !isRawEmployee(user) || isOwnWorkshopFaultReader(user);
}

function faultExcerpt(row, topics) {
  const eligible = knownCases({ fault: row.fault, cause: row.cause, action: row.action })
    .filter(item => topics.some(term => item.fault.some(line => includesTerm(line, term))));
  const cases = eligible.slice(0, 3).flatMap(item => [
    item.fault.length ? '故障现象：' + item.fault.join('；') : '',
    item.cause.length && item.exactEligible ? '资料列出的原因：' + item.cause.join('；') : '',
    item.action.length && item.exactEligible ? '资料中的对应措施：' + item.action.join('；') : ''
  ]).filter(Boolean);
  if (cases.length) return cases.join('\n').slice(0, 800);
  const matching = [row.fault, row.summary].filter(value => topics.some(term => includesTerm(value, term)));
  return makeExcerpt(matching.map(normalizeQuestion), topics, 480);
}

function documentExcerpt(row, subject, topics) {
  const metadata = referenceMetadata(row.referenceMetadata);
  if (topics.includes('型号') && metadata?.models.length) {
    return '资料标注的适用型号：' + metadata.models.join('、').slice(0, 320);
  }
  const fields = [row.summary, row.contentText].filter(Boolean);
  const subjectMatch = value => subjectTerms(subject).every(term => includesTerm(value, term));
  const paragraphs = fields.flatMap(value => String(value).split(/\r?\n\s*\r?\n/)).map(normalizeQuestion).filter(Boolean);
  // A manual explicitly assigned to this equipment need not repeat its name in
  // every paragraph. Keep topic matching mandatory for diagnosis; otherwise a
  // generic manual paragraph could masquerade as evidence for this symptom.
  const assigned = normalizeQuestion(row.equipmentName).toLowerCase() === subject.toLowerCase();
  const direct = paragraphs.map(value=> makeExcerpt([value], topics.length ? topics : [subject], 480))
    .filter(value => (assigned || subjectMatch(value)) && (!topics.length || topics.some(term => includesTerm(value, term))));
  const summary = normalizeQuestion(row.summary);
  const safeSummary = subjectMatch(summary) || normalizeQuestion(row.equipmentName).toLowerCase() === subject.toLowerCase()
    ? summary : '';
  return makeExcerpt(direct.length ? direct : [safeSummary].filter(value => !topics.length || topics.some(term => includesTerm(value,term))), [...topics, subject], 480);
}

function sourceItem(row, subject, topics) {
  const title = normalizeQuestion(row.title);
  const equipmentName = normalizeQuestion(row.equipmentName);
  const meta = referenceMetadata(row.referenceMetadata);
  const filename = String(row.originalFilename || '').replace(/\.[^.]+$/, '');
  if (!authoritativeIdentity(row,subject,title,filename,equipmentName,meta)) return null;
  const id = String(row.id);
  const library = row.category === '备件资料' ? 'parts' : row.entryType === 'fault' ? 'maintenance' : 'equipment';
  const excerpt = row.entryType === 'fault'
    ? (topics.length ? faultExcerpt(row, topics) : makeExcerpt([row.fault, row.summary, row.cause, row.action].map(normalizeQuestion), [subject], 900))
    : documentExcerpt(row, subject, topics);
  return { id, title, excerpt, entryType: row.entryType, workshopCode: row.workshopCode,
    url: evidenceLink('knowledge', id) + '&library=' + library };
}

async function readKnowledge(db, user, { workshopCode, subject, topics, kind, symptomsOnly = false }) {
  const where = ["k.status='active'"];
  const args = [];
  if (isOwnWorkshopFaultReader(user)) {
    where.push("k.workshop_code='raw_grain'", "k.entry_type='fault'", "(k.category IS NULL OR k.category<>'备件资料')");
  } else {
    // Fault diagnosis can be supported by a fault case OR the matching device's
    // manual. Own-workshop fault-only readers remain restricted by the branch above.
    if (kind === 'maintenance') where.push("(k.entry_type='fault' OR k.entry_type='document')", "(k.category IS NULL OR k.category<>'备件资料')");
    if (workshopCode) {
      where.push(kind === 'maintenance'
        ? 'k.workshop_code=?'
        : "(k.workshop_code=? OR (k.category='备件资料' AND JSON_UNQUOTE(JSON_EXTRACT(k.reference_metadata,'$.applicability'))='shared'))");
      args.push(workshopCode);
    }
  }

  for (const term of subjectTerms(subject)) {
    const [clause, arg] = sqlTerm(identity, term);
    where.push(clause);
    args.push(arg);
  }
  if (topics.length) {
    const field = normalized(combine('k.title','k.summary','k.fault_symptom','k.content_text','k.original_filename',modelMetadata));
    const pairs = topics.map(term => sqlTerm(field, term));
    where.push('(' + pairs.map(([clause]) => clause).join(' OR ') +
      (topics.includes('型号') ? ` OR JSON_LENGTH(JSON_EXTRACT(k.reference_metadata,'$.models'))>0` : '') + ')');
    args.push(...pairs.map(([, arg]) => arg));
  }
  if (symptomsOnly) where.push("k.entry_type='fault'");
  const [rows] = await db.query(`SELECT k.id,k.workshop_code AS workshopCode,k.title,k.equipment_name AS equipmentName,
    k.entry_type AS entryType,k.category,k.tags,k.original_filename AS originalFilename,
    LEFT(k.summary,3000) AS summary,LEFT(k.fault_symptom,4000) AS fault,
    LEFT(k.fault_cause,4000) AS cause,LEFT(k.solution,12000) AS action,
    LEFT(k.content_text,32000) AS contentText,k.reference_metadata AS referenceMetadata
    FROM fermentation_knowledge_entries k WHERE ${where.join(' AND ')}
    ORDER BY (k.equipment_name=?) DESC,k.updated_at DESC,k.id DESC LIMIT 24`, [...args, subject]);
  if (symptomsOnly) {
    // Use exactly the identity and access checks applied to the full record.
    return rows.filter(row => row.entryType === 'fault' && sourceItem(row,subject,[]))
      .map(row => [String(row.fault || ''), ...knownCases(row).flatMap(c => c.fault)]
        .flatMap(line => line.split(/\r?\n/)).filter(Boolean));
  }
  return rows.map(row => sourceItem(row, subject, topics)).filter(Boolean).slice(0, 8);
}

module.exports = { readKnowledge, canReadKnowledge, identifierPattern, includesTerm, subjectTerms };
