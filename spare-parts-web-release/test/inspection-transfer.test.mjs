import test from 'node:test'
import assert from 'node:assert/strict'
import {draftFromInspection,draftPayload,validateMaintenanceForm} from '../src/utils/maintenance-records.mjs'

test('点检转维修只带入明确位置、设备和完整现象，保留来源但不预选已修复',()=>{
 const draft=draftFromInspection({id:'99',specialty:'agv',location:'4楼，29号车',equipment:'潜伏式AGV',description:'行驶时重启'})
 assert.deepEqual([draft.type,draft.floor,draft.vehicleNo,draft.fault,draft.cause,draft.action,draft.result],
  ['agv',4,29,'行驶时重启','','',''])
 assert.equal(draftPayload(draft).inspectionId,'99')
 assert.equal('inspectionLocation' in draftPayload(draft),false)
 const electrical=draftFromInspection({id:'100',specialty:'electrical',location:'曲库1 · S03 · 2F',equipment:'电机',description:'有异响'})
 assert.deepEqual([electrical.floor,electrical.station,electrical.equipmentName],[2,'S03','电机'])
 const ambiguous=draftFromInspection({id:'101',specialty:'agv',location:'3层与4层、29号车及30号车',description:'无法启动'})
 assert.deepEqual([ambiguous.floor,ambiguous.vehicleNo],['',''])
 const explicit=draftFromInspection({id:'103',specialty:'agv',vehicleNo:29,location:'4楼 30号车附近',description:'重启'})
 assert.equal(explicit.vehicleNo,29)
 const long=draftFromInspection({id:'102',specialty:'agv',location:'3楼 29号车',description:'异'.repeat(2001)})
 assert.equal(long.fault.length,2001)
 assert.match(validateMaintenanceForm({...long,result:'pending',cause:'待查',action:'待处理'}),/故障现象请精简到2000字/)
})

test('转维修使用点检选定的楼层与工作站，区域文字不参与推断',()=>{
 const location='2楼 · 布勒设备 · 3楼 S03 旁通道'
 const electrical=draftFromInspection({id:'105',specialty:'electrical',location,floor:2,station:'BHL'})
 assert.deepEqual([electrical.floor,electrical.station,electrical.inspectionLocation],[2,'BHL',location])
 const agv=draftFromInspection({id:'106',specialty:'agv',floor:4,vehicleNo:51,location:'4楼 · 5楼货梯入口'})
 assert.deepEqual([agv.floor,agv.vehicleNo],[4,51])
})
