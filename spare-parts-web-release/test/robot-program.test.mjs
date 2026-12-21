import test from 'node:test'
import assert from 'node:assert/strict'
import {annotationBatches,annotationBatchState,annotationCoverage,annotationsForFile,explanationReview,missingRoutineBatches} from '../src/utils/robot-program.mjs'
const programText=lines=>Array.from({length:lines},()=> 'WaitTime 1;').join('\n')
test('batches preserve source ranges and exclude binary, config and wholly unannotatable blocks',()=>{
 const report={files:[{id:'a',kind:'program',readable:true,lineCount:301,text:programText(301)},{id:'b',kind:'program',readable:false,lineCount:10,text:programText(10)},{id:'c',kind:'config',readable:true,lineCount:20,text:programText(20)},{id:'d',kind:'program',readable:true,lineCount:2,text:'\n! -----'}]}
 const batches=annotationBatches(report);assert.deepEqual(batches.map(b=>[b.startLine,b.endLine]),[[1,150],[151,300],[301,301]]);assert.equal(new Set(batches.map(b=>b.key)).size,3)
})
test('coverage counts routines containing notes, never implies all source lines are explained',()=>{
 const file={id:'a',text:programText(10),routines:[{startLine:3,endLine:6},{startLine:8,endLine:10}]}
 const note=(fileId,line)=>({fileId,line,text:'等待延时'})
 assert.deepEqual(annotationCoverage(file,[note('a',1),note('a',4),note('a',4),note('b',9)]),{lines:2,routines:1,totalRoutines:2})
})
test('known unsupported motion and error-path claims receive explicit review flags',()=>{
 assert.equal(explanationReview('ERROR分支不会被触发。').length,1)
 assert.equal(explanationReview('姿态接近单位四元数，与基座坐标对齐。').length,1)
 assert.deepEqual(explanationReview('WaitDI等待diReady为1；本行没有MaxTime参数。'),[])
})
test('supplement targets only routines with no notes and respects 150-line maximum',()=>{
 const file={id:'a',text:programText(160),routines:[{startLine:2,endLine:5},{startLine:8,endLine:160}]}
 assert.deepEqual(missingRoutineBatches(file,[{fileId:'a',line:3,text:'说明'}]).map(b=>[b.startLine,b.endLine]),[[8,157],[158,160]])
})

test('legacy annotations retain useful comments and syntax while discarding blank, separator, duplicate and bare ending lines',()=>{
 const file={id:'main',kind:'program',readable:true,lineCount:8,routines:[{startLine:1,endLine:5},{startLine:6,endLine:8}],
  text:[' ', '! ───', 'ENDPROC; ! 结束', '! 夹具压力不足禁止启动。', 'TPWrite "!";', 'LoopAgain:', 'ELSE', 'RETURN;'].join('\r\n')}
 const lines=[{line:1,text:'空行'},{line:2,text:'分隔线'},{line:3,text:'例程结束'},{line:4,text:'【源码事实】 夹具压力不足禁止启动！'},
  {line:4,text:'压力确认与下面的输入等待对应'},{line:5,text:'输出带叹号的提示'},{line:6,text:'程序跳转目标'},{line:7,text:'条件不满足的分支'},{line:8,text:'返回调用方'}]
 const notes=lines.map(note=>({fileId:file.id,...note}))
 const surviving=annotationsForFile(file,notes)
 assert.deepEqual(surviving.map(note=>note.line),[4,5,6,7,8])
 assert.deepEqual(annotationBatches({files:[file]},3).map(batch=>[batch.startLine,batch.endLine]),[[4,6],[7,8]])
 assert.deepEqual(annotationBatchState({'main:1-3':{status:'done'},'main:4-6':{status:'done'},'main:7-8':{status:'failed'}},surviving),
  {'main:4-6':{status:'done'},'main:7-8':{status:'failed'}})
})
