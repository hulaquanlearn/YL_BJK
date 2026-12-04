const test = require('node:test');
const assert = require('node:assert/strict');
const { appendRepairCase, compareDraft, draftFrom, fieldsOf, repairCases } = require('../src/maintenance-knowledge-match');
const { groupsOf } = require('../src/maintenance-knowledge-feedback');
const { canEditFault } = require('../src/knowledge-fault-access');
const { enforceReadOnly } = require('../src/workshop-scope');
const { enforceRawEmployeeAccess } = require('../src/raw-staff-access');
const { assertInspectionSource } = require('../src/maintenance-inspection-source');

const record = {
  id: '1', type: 'agv', vehicleNo: 29, floor: 3, repairDate: '2026-11-21',
  fault: '行驶中重启', cause: '接头松动', action: '1、恢复接头\n2、试运行确认'
};
const entry = {
  id: '5', revision: 3, title: '潜伏式AGV - 重启', equipmentName: '潜伏式AGV（涉及车号：29号）',
  fault: record.fault, cause: record.cause, action: '### 原因：接头松动\n- 恢复接头\n- 试运行确认'
};

test('only the complete triplet in the same device family matches automatically', () => {
  const compare = change => compareDraft(draftFrom({...record, ...change}), [entry])[0];
  assert.equal(compare({}).exact, true);
  assert.deepEqual(compare({fault:'启动时重启'}).same, [false,true,true]);
  assert.deepEqual(compare({cause:'插针损坏'}).same, [true,false,true]);
  assert.deepEqual(compare({action:'试运行确认\n恢复接头'}).same, [true,true,false]);
  assert.deepEqual(compare({action:'更换接头\n试运行确认'}).same, [true,true,false]);
  assert.equal(compare({vehicleNo:16}), undefined);
  assert.equal(compare({referenceId:'9',vehicleNo:18}), undefined);
  const ambiguous = {...entry, fault:'行驶中重启\n启动时重启'};
  assert.equal(compareDraft(draftFrom(record), [ambiguous])[0].exact, false);
  const unrelatedPairing = {...entry, cause:'接头松动\n插针损坏', action:'恢复接头\n试运行确认'};
  assert.equal(compareDraft(draftFrom(record), [unrelatedPairing])[0].exact, false);
});

test('a different repair method remains independently selectable and compares against any stored case', async () => {
  const another = {...record, action:'更换接头\n试运行确认'};
  const updated = {...entry, action:appendRepairCase(entry.action, fieldsOf(another))};
  const parsed = repairCases(updated.action);
  assert.deepEqual(parsed.cases, [fieldsOf(another)]);
  assert.equal(parsed.base, entry.action);
  assert.equal(compareDraft(draftFrom(record), [updated])[0].exact, true);
  assert.equal(compareDraft(draftFrom(another), [updated])[0].exact, true);
  const web = await import('../../spare-parts-web-release/src/utils/fault-knowledge-content.mjs');
  const rendered = web.faultKnowledgeContent(updated);
  assert.deepEqual(rendered.causes[0].measures, ['恢复接头', '试运行确认']);
  assert.deepEqual(rendered.cases, parsed.cases);
  assert.deepEqual(web.faultKnowledgeContent({...updated, action:web.repairCaseText(parsed.cases[0])}).causes, []);
});

test('repeated repairs group without another comparison, while ambiguous knowledge and corrections remain pending', () => {
  const another = {...record,id:'2',vehicleNo:22,referenceId:'5',action:'恢复接头。\n试运行确认'};
  const same = groupsOf([record, another], [entry], []);
  assert.equal(same.length,1);
  assert.deepEqual([same[0].state, same[0].sourceCount, same[0].target.id], ['matched', 2, '5']);
  assert.equal(groupsOf([record],[entry,{...entry,id:'6'}],[])[0].state,'pending');
  const fingerprint = same[0].fingerprint;
  const reviewed = [{fingerprint,decision:'dismiss'}];
  assert.equal(groupsOf([record],[],reviewed)[0].state,'dismiss');
  assert.equal(groupsOf([{...record,action:'修复焊点'}],[],reviewed)[0].state,'pending');
  assert.ok(draftFrom({...record,type:'electrical',vehicleNo:null,station:'S03',equipmentName:''}));
});

test('only own-workshop repair roles and administrators may edit fault content', () => {
  const row = {entryType:'fault',workshopCode:'qu_making'};
  const worker = {role:'viewer',staffWorkshopCode:'qu_making',staffPosition:'maintenance'};
  const manufacturer = {...worker,staffPosition:'manufacturer_maintenance'};
  const raw = {...worker,staffWorkshopCode:'raw_grain'};
  for (const user of [worker, manufacturer, {role:'admin'}, {role:'qu_making'}]) assert.equal(canEditFault(row,user), true);
  for (const user of [raw,{...worker,staffPosition:'employee'},{role:'brewing'},{}]) assert.equal(canEditFault(row,user),false);
  assert.equal(canEditFault({...row,category:'备件资料'},worker),false);
  assert.equal(canEditFault({...row,entryType:'document'},worker),false);
  const gate = (fn,user,method,path) => {
    let status = null;
    fn({user,method,path},{},error=>{status=error?.status||200;});
    return status;
  };
  assert.equal(gate(enforceReadOnly,worker,'PATCH','/knowledge/1/fault-content'),200);
  assert.equal(gate(enforceReadOnly,worker,'PUT','/knowledge/1'),403);
  assert.equal(gate(enforceReadOnly,worker,'DELETE','/knowledge/1'),403);
  assert.equal(gate(enforceRawEmployeeAccess,raw,'GET','/knowledge'),200);
  assert.equal(gate(enforceRawEmployeeAccess,raw,'GET','/knowledge/1/download'),403);
  assert.equal(gate(enforceRawEmployeeAccess,{...raw,staffPosition:'employee'},'GET','/knowledge'),403);
});

test('inspection transfer requires both role scopes and rejects missing, mismatched or already transferred sources', async () => {
  const user = {id:10,username:'maint',role:'viewer',staff_workshop_code:'qu_making',staff_position:'maintenance'};
  const source = {workshop_code:'qu_making',specialty:'electrical'};
  const fake = (issue, duplicate) => ({
    query: async sql => [[sql.includes('FROM professional_inspection_issues')?issue:duplicate]]
  });
  const data = {inspectionId:'123', type:'electrical'};
  await assertInspectionSource(fake(source),user,data);
  await assert.rejects(assertInspectionSource(fake(source,{record_id:5}),user,data), {status:409});
  await assert.rejects(assertInspectionSource(fake(source),user,{...data,type:'agv'}), {status:400});
  await assert.rejects(assertInspectionSource(fake(),user,data), {status:404});
  await assert.rejects(assertInspectionSource(fake(source),{...user,role:'qu_making'},data), {status:403});
});
