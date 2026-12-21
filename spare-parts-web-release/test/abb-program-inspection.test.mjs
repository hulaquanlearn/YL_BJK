import test from 'node:test'
import assert from 'node:assert/strict'
import {backupSignals,groupAbbSignals,rapidDeclarations} from '../src/utils/abb-program-inspection.mjs'
import {programSignalLabel,programSignalValue} from '../src/utils/abb-signal-display.mjs'
import {describeProgramPoint,prepareProgramMotion} from '../src/utils/abb-program-motion.mjs'

test('backup I/O includes configured signals regardless of runtime use and preserves the device mapping',()=>{
 const report={files:[{name:'EIO.cfg',readable:true,text:'PN_INTERNAL_DEVICE:\n -Name "PN_Internal_Device" \\\n -Network "PROFINET"\n#\nEIO_SIGNAL:'}],
  signals:[{name:'daiji',type:'di',device:'PN_Internal_Device',map:'0',fileId:'eio',line:8},{name:'transfer',type:'do',device:'unlisted',map:'12'}]}
 const [input,output]=backupSignals(report)
 assert.deepEqual(input,{name:'daiji',type:'DI',device:'PN_Internal_Device',map:'0',fileId:'eio',line:8,network:'PROFINET'})
 assert.equal(input.value,undefined)
 assert.equal(output.network,'')
})

test('DeviceMap ordering keeps input and output offsets independent for each device',()=>{
 const rows=[
  {name:'out0',type:'DO',device:'a',network:'PROFINET',map:'0'},
  {name:'input100',type:'DI',device:'a',network:'PROFINET',map:'100'},
  {name:'input20',type:'DI',device:'a',network:'PROFINET',map:'20'},
  {name:'bytesReversed',type:'AI',device:'a',network:'PROFINET',map:'24-31,16-23'},
  {name:'local',type:'DI'},
  {name:'inputMissing',type:'DI',device:'a',network:'PROFINET',map:''},
  {name:'input0',type:'DI',device:'a',network:'PROFINET',map:'0'},
  {name:'otherDevice0',type:'GI',device:'b',network:'PROFINET',map:'0-15'}
 ]
 const [input,output,otherDevice,unbound]=groupAbbSignals(rows)
 assert.equal(input.device,'PROFINET / a')
 assert.equal(input.direction,'input')
 assert.deepEqual(input.rows.map(row=>row.name),['input0','bytesReversed','input20','input100','inputMissing'])
 assert.equal(input.rows[1].map,'24-31,16-23')
 assert.deepEqual(output,{device:'PROFINET / a',direction:'output',rows:[rows[0]]})
 assert.deepEqual(otherDevice.rows,[rows[7]])
 assert.deepEqual(unbound.rows,[rows[4]])
 assert.equal(rows[0].name,'out0')
})

test('A1 PLC addresses are scoped to the matched backup and preserve ABB width differences',()=>{
 const sha256='01b7a45ee4996486ec6c300d249b1f1628ad152d23c1530c5fe31e42362406ad'
 const signals=[
  {name:'di04_robot_staet',type:'DI',map:'4'},
  {name:'di101_SZ_jieshu_shou',type:'DI',map:'101'},
  {name:'do101_SZwancheng_tuichuzhong',type:'DO',map:'101'},
  {name:'GI320_335xiangji_weizhi',type:'GI',map:'320-335'},
  {name:'Go320_336_sifu_weizhi',type:'GO',map:'320-336'},
  {name:'GI512_527_BC_HongWaiLingDian',type:'AI',map:'512-527'},
 ].map(row=>({...row,device:'PN_Internal_Device'}))
 const verified=backupSignals({sha256,signals})
 assert.deepEqual(verified.map(row=>row.plc.address),['%Q500.4','%Q512.5','%I512.5','%QW540','%IW540','%QW564'])
 assert.equal(verified[2].plc.note,'PLC 标为预留')
 assert.equal(verified[4].map,'320-336')
 assert.match(verified[4].plc.detail,/%I542\.0/)
 assert.equal(verified[5].plc.note,'超出 PLC 批量映射')
 assert.equal(programSignalLabel(verified[1]),'手动结束上甑')
 assert.equal(backupSignals({sha256:'different',signals})[0].plc,undefined)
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

test('brewing signal label and feedback values retain the original identifiers',()=>{
 const profile='brewing-cell@1',signal={name:'GI320_335xiangji_weizhi'}
 assert.equal(programSignalLabel(signal,profile),'红外相机位置反馈')
 assert.equal(programSignalValue(signal,1,profile),'1（左甑到位）')
 assert.equal(programSignalValue(signal,2,profile),'2（右甑到位）')
 assert.equal(programSignalValue(signal,4,profile),'4')
 assert.equal(programSignalLabel({...signal,label:'现场配置说明'},'other-cell'),'现场配置说明')
 assert.equal(programSignalLabel({name:'di04_robot_staet'},profile),'从当前程序指针启动')
 assert.equal(signal.name,'GI320_335xiangji_weizhi')
})

test('a literal MoveL target is readable even when its work object requires runtime data',()=>{
 const action={instruction:'MoveL',line:352,target:{resolution:'static',pose:{pos:[-677.69,-416.84,1077.15]}},wobj:{ref:'WobjBarrelR',resolution:'runtime'}}
 assert.deepEqual(describeProgramPoint(action),{name:'直线运动',coordinateFrame:'右甑坐标',coordinates:'X -677.69 · Y -416.84 · Z 1077.15 mm',issue:'右甑坐标由程序运行时确定'})
 assert.throws(()=>prepareProgramMotion(action,[0,0,0,0,90,0]),/WobjBarrelR 未确定/)
})
