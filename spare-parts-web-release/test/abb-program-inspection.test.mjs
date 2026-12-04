import test from 'node:test'
import assert from 'node:assert/strict'
import {backupSignals,rapidDeclarations} from '../src/utils/abb-program-inspection.mjs'

test('backup I/O includes configured signals regardless of runtime use and preserves the device mapping',()=>{
 const report={files:[{name:'EIO.cfg',readable:true,text:'PN_INTERNAL_DEVICE:\n -Name "PN_Internal_Device" \\\n -Network "PROFINET"\n#\nEIO_SIGNAL:'}],
  signals:[{name:'daiji',type:'di',device:'PN_Internal_Device',map:'0',fileId:'eio',line:8},{name:'transfer',type:'do',device:'unlisted',map:'12'}]}
 const [input,output]=backupSignals(report)
 assert.deepEqual(input,{name:'daiji',type:'DI',device:'PN_Internal_Device',map:'0',fileId:'eio',line:8,network:'PROFINET'})
 assert.equal(input.value,undefined)
 assert.equal(output.network,'')
})

test('RAPID data preserves multiline initializers, quoted semicolons, dimensions and routine scope',()=>{
 const [target,message,count]=rapidDeclarations([{id:'main',name:'MainModule.mod',kind:'program',readable:true,task:'T_ROB1',module:'MainModule',
  text:'MODULE MainModule\nTASK PERS robtarget p{2}:=[\n [1,2,3], ! example\n [4,5,6]];\nPROC main()\nVAR string message:="ready;go!";\nVAR num count;\nENDPROC\nENDMODULE',
  routines:[{name:'main',startLine:5,endLine:8}]}])
 assert.equal(target.storage,'TASK PERS')
 assert.equal(target.dimensions,'{2}')
 assert.equal(target.initial,'[\n [1,2,3], \n [4,5,6]]')
 assert.equal(target.scope,'')
 assert.equal(message.initial,'"ready;go!"')
 assert.equal(message.scope,'main')
 assert.equal(message.line,6)
 assert.equal(count.initial,'')
})
