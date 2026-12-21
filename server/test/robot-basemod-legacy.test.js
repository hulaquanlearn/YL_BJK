'use strict';
// Guards for the 2025-09-29 readable BaseMod copy embedded in
// server/src/robot-basemod-legacy.js: the text must stay byte-identical to the
// extracted source, and it must only be registered when the 2026 backup's
// BaseMod is unreadable.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const legacy = require('../src/robot-basemod-legacy');
const { programFor } = require('../src/robot-sim');
const ROOT = path.resolve(__dirname, '..', '..');
const realBackupPath = path.join(ROOT, '.local', 'abb-flow-20261105', 'report.json');
const hasRealBackup = fs.existsSync(realBackupPath);
const rawReport = hasRealBackup ? JSON.parse(fs.readFileSync(realBackupPath, 'utf8')) : null;
const realReport = rawReport ? legacy.withLegacySource(rawReport) : null;

test('embedded legacy source is byte-identical to the recorded 2025 extraction', () => {
  const lines = legacy.SOURCE.split('\n');
  legacy.ROUTINES.forEach((routine, index) => {
    const text = lines.slice(routine.startLine - 1, routine.endLine).join('\n') + '\n';
    const sha = crypto.createHash('sha256').update(text).digest('hex');
    assert.equal(sha, legacy.PROVENANCE.routines[index].textSha256, routine.name + ' body hash');
    assert.equal(routine.kind, legacy.PROVENANCE.routines[index].kind);
    assert.equal(routine.name, legacy.PROVENANCE.routines[index].name);
  });
  assert.deepEqual(legacy.routineNames, ['MidPosCal', 'guodu', 'guodu_SAFE']);
});

test('fileFor slices only the requested routines with fresh line ranges', () => {
  const file = legacy.fileFor(['guodu']);
  assert.equal(file.routines.length, 1);
  assert.equal(file.routines[0].name, 'guodu');
  assert.match(file.text, /PROC guodu\(/);
  assert.doesNotMatch(file.text, /PROC guodu_SAFE/);
  assert.ok(file.routines[0].startLine > 0 && file.routines[0].endLine > file.routines[0].startLine);
  const all = legacy.fileFor(legacy.routineNames);
  assert.equal(all.routines.length, 3);
  for (const routine of all.routines) assert.match(all.text.split('\n')[routine.startLine - 1], /^\s*(PROC|FUNC)\s+/);
});

test('legacy source registers only for the exact protected BaseMod of the 2026 backup', { skip: !hasRealBackup }, () => {
  const baseMod = realReport.files.find(file => file.name === 'BaseMod.mod');
  assert.equal(legacy.PROVENANCE.baseMod2026.sha256, baseMod.sha256);
  assert.equal(baseMod.bytes, legacy.PROVENANCE.baseMod2026.bytes);
  const withProtected = programFor(realReport);
  assert.ok(withProtected.legacyBaseMod);
  assert.deepEqual([...withProtected.legacyBaseMod.applied].sort(), ['MidPosCal', 'guodu', 'guodu_SAFE']);
  const clone = {
    ...realReport,
    sha256: 'test-no-protected-basemod',
    files: realReport.files.filter(file => file.name !== 'BaseMod.mod'),
  };
  const withoutProtected = programFor(clone);
  assert.equal(withoutProtected.legacyBaseMod, null);
  assert.equal(withoutProtected.routines.get('name:T_ROB1:guodu'), undefined);
  assert.equal(withoutProtected.routines.get('name:T_ROB1:guodu_safe'), undefined);
  assert.equal(withoutProtected.routines.get('name:T_ROB1:midposcal'), undefined);
  // A different protected BaseMod (other program/version) must not borrow this source.
  const foreign = { ...realReport, sha256: 'test-foreign-basemod', files: realReport.files.map(file => file.name === 'BaseMod.mod' ? { ...file, sha256: '0'.repeat(64) } : file) };
  assert.equal(programFor(foreign).legacyBaseMod, null);
});

test('the original 2026 backup ZIP hash is unchanged', { skip: !hasRealBackup }, () => {
  assert.equal(realReport.sha256, '01b7a45ee4996486ec6c300d249b1f1628ad152d23c1530c5fe31e42362406ad');
  const zip=path.join(ROOT,'.local/review-20261018/robot-library',realReport.sha256,'backup.zip');
  if(fs.existsSync(zip))assert.equal(crypto.createHash('sha256').update(fs.readFileSync(zip)).digest('hex'),realReport.sha256);
});

test('readable compatibility copy is separate from native backup files and cannot poison a raw-report cache', { skip: !hasRealBackup }, () => {
  assert.equal(programFor(rawReport).legacyBaseMod,null);
  assert.ok(programFor(realReport).legacyBaseMod);
  assert.equal(realReport.files,rawReport.files);
  assert.equal(rawReport.simulationCompatibility,undefined);
  assert.equal(legacy.withLegacySource({...rawReport,sha256:'0'.repeat(64)}).simulationCompatibility,undefined);
});

test('height routine preserves lines 5–162 of the matched author module',()=>{
 const height=legacy.heightFile(),lines=height.text.split('\n')
 assert.match(lines[4],/PROC duqu_zaomian_gaodu\(\)/)
 assert.match(lines[161],/ENDPROC/)
 const body=lines.slice(4,162).join('\n')+'\n'
 assert.equal(crypto.createHash('sha256').update(body).digest('hex'),'22839f094a653f31f4bc9538f0e1d5d252d5654afb819a872c79cb29e0687ee3')
 assert.equal(height.routines[0].legacy.textSha256,'22839f094a653f31f4bc9538f0e1d5d252d5654afb819a872c79cb29e0687ee3')
})
function startHeight(){
 const {createSimulation}=require('../src/robot-sim')
 const start=createSimulation(realReport,{routine:'duqu_zaomian_gaodu',executionMode:'verify',automation:{profile:'brewing-cell@1',authorSource:true}})
 assert.ok(start.state)
 return start.state
}
function heightStep(state,values={},additional={}){
 const {advanceSimulation}=require('../src/robot-sim')
 return advanceSimulation(realReport,{state,manualFeedback:true,signals:values,...additional})
}
const readyHeight=value=>({di177_zaomian_celiang_ok:1,gi192_207_zaomian_gaodu1:value})
test('camera only supplies inputs, RAPID reads, records and caps height without the former deduction',{skip:!hasRealBackup},()=>{
 for(const mm of [0,157,825,950]){
  const state=startHeight()
  assert.equal(heightStep(state).stop.line,12)
  const read=heightStep(state,readyHeight(mm))
  assert.equal(read.stop.line,38)
  assert.equal(state.globals.gaodu1,mm)
  assert.equal(state.globals.regxiangji_gaodu.items[0],mm)
  assert.equal(state.globals.reg9,1)
  assert.equal(state.globals.stime1.items[0].items[0],'1')
  const job=heightStep(state)
  assert.equal(job.stop.kind,'job');assert.equal(job.stop.line,66)
  const result=heightStep(state,{gi256_271_robot_zuoye_lei_bie:2})
  assert.equal(result.stop.type,'end')
  assert.equal(state.globals.zhongtu,true)
  assert.equal(state.globals.ndiszoffs,Math.min(mm,900))
  assert.equal(state.signals.do178_duqu_zaomian_gaodu,0)
  assert.ok(result.events.some(e=>e.type==='height-step'&&e.line===149&&e.value===mm))
  assert.equal(result.events.some(e=>e.type==='substitution'),false)
 }
})
test('source times out after 14 seconds, resets request, waits 1 second and retries',{skip:!hasRealBackup},()=>{
 const state=startHeight(),off={di177_zaomian_celiang_ok:0}
 assert.equal(heightStep(state,off).stop.autoSeconds,14)
 assert.equal(heightStep(state,off,{elapsed:13}).stop.autoSeconds,1)
 const timeout=heightStep(state,off,{elapsed:1})
 assert.equal(timeout.stop.line,23);assert.equal(timeout.stop.seconds,1)
 assert.equal(state.globals.cs,true);assert.equal(state.signals.do178_duqu_zaomian_gaodu,0)
 const retry=heightStep(state,off)
 assert.equal(retry.stop.line,12);assert.equal(state.virtualTime,15)
 assert.equal(state.signals.do178_duqu_zaomian_gaodu,1)
 assert.equal(state.globals.cs,false)
 assert.ok(retry.events.some(e=>e.op==='goto'))
})
test('height difference waits for a real key and source handles retry or acceptance',{skip:!hasRealBackup},()=>{
 for(const key of [4,5]){
  const state=startHeight()
  state.globals.reggaodujishu=2;state.globals.regxiangji_gaodu.items[0]=20
  heightStep(state,{gi256_271_robot_zuoye_lei_bie:1})
  heightStep(state,readyHeight(170))
  const wait=heightStep(state)
  assert.equal(wait.stop.kind,'height-key')
  assert.equal(wait.stop.routine,'zaomian_gaodu_TP2')
  assert.equal(heightStep(state,{}, {operatorKey:1}).stop.kind,'height-key')
  const after=heightStep(state,{}, {operatorKey:key})
  if(key===4){
   assert.equal(after.stop.line,12);assert.equal(state.globals.ndiszoffs,0)
   assert.equal(state.signals.do178_duqu_zaomian_gaodu,1)
   heightStep(state,readyHeight(30))
   // The source does not clear gaodu_ERR before GOTO. A new key is required.
   assert.equal(heightStep(state).stop.kind,'height-key')
   assert.equal(heightStep(state,{}, {operatorKey:5}).stop.type,'end')
   assert.equal(state.globals.ndiszoffs,30)
  }else{
   assert.equal(after.stop.type,'end')
   assert.equal(state.globals.ndiszoffs,170)
  }
 }
})

test('preview, backup-only and author-source execution remain isolated across repeated runs',{skip:!hasRealBackup},()=>{
 const {createSimulation}=require('../src/robot-sim')
 function start(executionMode,authorSource=false){
  const result=createSimulation(realReport,{executionMode,routine:'main',automation:{profile:'brewing-cell@1',authorSource}})
  assert.ok(result.state,result.error?.message)
  return result.state
 }
 const preview=start(undefined)
 assert.equal(preview.verification,false)
 assert.ok(preview.legacyBaseMod)
 assert.equal(preview.legacyBaseMod.heightSource,undefined)
 for(const mode of ['verify','diagnose']){
  assert.equal(start(mode).legacyBaseMod,undefined)
  const matched=start(mode,true)
  assert.equal(matched.verification,true)
  assert.equal(matched.legacyBaseMod.heightSource.sourceFile,'yuanxin.mod')
 }
 assert.equal(start('preview',true).legacyBaseMod.heightSource,undefined)
})
