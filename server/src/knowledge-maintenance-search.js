'use strict';

const { knownCases, fieldsOf, comparable } = require('./maintenance-knowledge-match');
const { normalizeAgvTerms } = require('./agv-terms');
const { ApiError } = require('./utils');

const fields = {
  symptom: { key: 'fault', column: 'k.fault_symptom', heading: '故障现象' },
  cause: { key: 'cause', column: 'k.fault_cause', heading: '故障原因' }
};

function maintenanceSearch(search, scope = 'all') {
  if (!['all', 'symptom', 'cause'].includes(scope)) throw new ApiError(400, '维保知识搜索范围无效');
  const selected = scope === 'all' ? Object.values(fields) : [fields[scope]];
  const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const params = [];
  const parts = selected.map(({ column, heading }) => {
    const caseSection = `^#### ${heading}[ \\t]*\\r?\\n(?:(?!^#{3,4} )[\\s\\S])*?${escaped}`;
    params.push(search, caseSection);
    return `(LOCATE(?,REPLACE(REPLACE(${column},'背负式AGV','潜伏式AGV'),'背负式 AGV','潜伏式AGV'))>0 OR REGEXP_LIKE(k.solution,?,'im'))`;
  });
  return { condition: '(' + parts.join(' OR ') + ')', params };
}

function maintenancePreview(row, search, scope = 'all') {
  const entry = { fault:row.searchFault ?? row.faultSymptom, cause:row.searchCause, action:row.searchSolution };
  const base = fieldsOf(entry);
  const normalized = text => normalizeAgvTerms(text).toLowerCase();
  const match = text => Boolean(search && normalized(text).includes(normalized(search)));
  const includes = lines => lines.some(match);
  const cases = knownCases(entry).filter(item => item.cause.length);
  const relevant = search ? cases.filter(item => (scope !== 'cause' && includes(item.fault)) ||
    (scope !== 'symptom' && includes(item.cause))) : cases;
  relevant.sort((a,b)=>Number(includes(b.cause)) - Number(includes(a.cause)) ||
    Number(Boolean(b.action.length)) - Number(Boolean(a.action.length)));
  const symptoms = [...new Set([...relevant.flatMap(item=>item.fault),...base.fault])];
  const fault = (symptoms.find(match) || symptoms[0] || '').slice(0,140);
  const grouped = new Map();
  for (const item of relevant) {
    const key = JSON.stringify(item.cause.map(comparable));
    if (!grouped.has(key)) grouped.set(key, { cause:item.cause, action:new Map() });
    const measures = grouped.get(key).action;
    for (const action of item.action) {
      const measure = comparable(action);
      if (!measures.has(measure)) measures.set(measure, action);
    }
  }
  const pairs = [...grouped.values()].slice(0,2).map(item=>({
    cause:item.cause.join('；').slice(0,140),
    action:[...item.action.values()].join('；').slice(0,220)
  }));
  return { fault, pairs };
}

module.exports = { maintenanceSearch, maintenancePreview };
