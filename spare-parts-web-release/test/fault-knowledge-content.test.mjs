import test from 'node:test'
import assert from 'node:assert/strict'
import {faultKnowledgeContent,faultLines,equipmentSummary} from '../src/utils/fault-knowledge-content.mjs'

test('legacy headings and duplicate bullets are removed while symptom data and alarm codes are preserved',()=>{
 assert.deepEqual(faultLines('故障类型：重启\n\n故障现象：\n- 1. 正常行驶中重启\r\n2、驱动器报 F7453\n3.14 V 异常'),
  ['正常行驶中重启','驱动器报 F7453','3.14 V 异常'])
 assert.deepEqual(faultLines('处理方法：\n- 检查接线端'),['检查接线端'])
 assert.deepEqual(equipmentSummary('潜伏式AGV（涉及车号：2号、10号）'),{name:'潜伏式AGV',vehicles:['2号','10号']})
})

test('measures follow explicit cause text and a missing association stays visible',()=>{
 const article={fault:'1、一动就重启',cause:'1、供电线松动\n2、故障码未消除\n3、超级电容对插未插上',
  action:'### 原因：故障码未消除\n1、查看代码\n\n### 原因：供电线松动\n1、检查供电线\n\n### 原因：超级电容对插未插上\n\n### 补充排查\n1、复测'}
 assert.deepEqual(faultKnowledgeContent(article),{
  symptoms:['一动就重启'],
  causes:[{text:'供电线松动',measures:['检查供电线']},{text:'故障码未消除',measures:['查看代码']},
   {text:'超级电容对插未插上',measures:[]}],
  otherMeasures:['复测'],declared:true
 })
 const edited=faultKnowledgeContent({...article,cause:'1、更新后的原因'})
 assert.deepEqual(edited.causes,[{text:'更新后的原因',measures:[]}])
 assert.deepEqual(edited.otherMeasures,['查看代码','检查供电线','复测'])
})

test('plain multi-cause legacy sources do not get guessed matches',()=>{
 const result=faultKnowledgeContent({fault:'故障现象：掉电',cause:'原因A\n原因B',action:'处理方法：\n1. 措施A\n2. 措施B'})
 assert.deepEqual(result.causes,[{text:'原因A',measures:[]},{text:'原因B',measures:[]}])
 assert.deepEqual(result.otherMeasures,['措施A','措施B'])
 assert.equal(result.declared,false)
})

test('repeated causes and measures display once within each cause, while other causes retain shared measures',()=>{
 const content=faultKnowledgeContent({fault:'报警\n报警。',cause:'线路松动\n线路松动。\n端子接触不良',
  action:'### 原因：线路松动\n复测\n复测。\n### 原因：线路松动。\n检查\n### 原因：端子接触不良\n复测'})
 assert.deepEqual(content.symptoms,['报警'])
 assert.deepEqual(content.causes,[{text:'线路松动',measures:['复测','检查']},{text:'端子接触不良',measures:['复测']}])
})
