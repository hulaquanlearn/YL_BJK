const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = process.env.KNOWLEDGE_ORDER_TEST_ROOT || path.join(__dirname, '../src');
const source = fs.readFileSync(path.join(root, 'routes/knowledge.js'), 'utf8');
const route = source.slice(source.indexOf("router.get('/knowledge',"), source.indexOf("router.get('/knowledge/:id',"));
const libraryHelper = source.slice(source.indexOf('function libraryWhere('), source.indexOf('// Register before /knowledge/:id:'));
const order = 'ORDER BY COALESCE(k.view_count, 0) DESC, CONVERT(k.title USING gbk) ASC, k.title ASC, k.id ASC LIMIT ? OFFSET ?';

for (const library of ['engineering', 'equipment', 'parts', 'maintenance']) {
  test(`${library}: views descend, Chinese document names ascend, deterministic ties before pagination`, async () => {
    let handler, response;
    const calls = [];
    const context = {
      router: {get: (_url, fn) => { handler = fn; }}, asyncHandler: fn => fn,
      positiveInt: (v, fallback) => Number(v) || fallback,
      cleanText: v => String(v || ''), isOwnWorkshopFaultReader: () => false,
      normalizeWorkshopCode: v => v, ApiError: Error,
      require: name => { assert.equal(name, '../agv-terms'); return {normalizeAgvTerms:v=>v}; },
      ENTRY_SELECT: 'SELECT * FROM fermentation_knowledge_entries k',
      ENTRY_LIST_SELECT: 'SELECT LEFT(fault_symptom, 350) AS faultSymptom, k.title FROM fermentation_knowledge_entries k',
      pool: {query: async (sql, params) => { calls.push({sql, params}); return sql.includes('COUNT(*)') ? [[{total:80}]] : [[{id:9,title:'维修手册',viewCount:30}]]; }},
      toEntry: row => row, maintenanceSearch: () => ({condition:'fault_symptom LIKE ?',params:['%报警%']}),
      maintenancePreview: () => [],
    };
    vm.runInNewContext(libraryHelper + '\n' + route, context);
    await handler({query:{library,page:'2',pageSize:'12',category:library==='parts'?'备件资料':'',workshopCode:'qu_making',processStage:'AGV',search:'报警'},user:{role:'admin'}}, {json:body=>{response=body;}});
    assert.equal(calls.length,2);
    assert.ok(calls[1].sql.includes(order));
    assert.ok(calls[1].sql.indexOf(order) > calls[1].sql.indexOf('WHERE'));
    assert.doesNotMatch(calls[1].sql,/ORDER BY k.created_at/);
    assert.deepEqual(Array.from(calls[1].params.slice(-2)),[12,12]);
    assert.deepEqual(Array.from(calls[1].params.slice(0,-2)),Array.from(calls[0].params));
    assert.match(calls[1].sql,/k.status='active'/);
    assert.match(calls[1].sql,/process_stage=\?/);
    assert.match(calls[1].sql,/k.workshop_code=\?/);
    assert.equal(response.total,80);
    assert.equal(response.page,2);
    assert.equal(response.data[0].viewCount,30);
    if(library==='equipment') assert.match(calls[1].sql,/entry_type='document'/);
    if(library==='maintenance') assert.match(calls[1].sql,/entry_type='fault'/);
    if(library==='parts') assert.match(calls[1].sql,/category='备件资料'/);
  });
}

test('own-workshop readers keep their data scope with the new order', async () => {
  let handler,sql;
  vm.runInNewContext(libraryHelper+'\n'+route, {
    router:{get:(_url,fn)=>{handler=fn;}}, asyncHandler:fn=>fn,
    positiveInt:(_v,fallback)=>fallback,cleanText:()=>'',require:()=>({normalizeAgvTerms:v=>v}),
    isOwnWorkshopFaultReader:()=>true, ownFaultWhere:"workshop_code='raw_grain' AND entry_type='fault'",ApiError:Error,
    ENTRY_LIST_SELECT:'SELECT * FROM fermentation_knowledge_entries k',
    pool:{query:async query=>{if(query.includes('COUNT(*)'))return [[{total:0}]];sql=query;return [[]];}},toEntry:row=>row
  });
  await handler({query:{library:'maintenance'},user:{role:'viewer'}},{json:()=>{}});
  assert.match(sql,/k.workshop_code='raw_grain' AND entry_type='fault'/);
  assert.ok(sql.includes(order));
});
