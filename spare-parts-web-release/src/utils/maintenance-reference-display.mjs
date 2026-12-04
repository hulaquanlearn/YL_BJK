import { maintenanceResults, maintenanceStationName } from './maintenance-records.mjs'
import { equipmentSummary } from './fault-knowledge-content.mjs'

function conciseLine(value) {
 const text = (value || '').replace(/^.*?故障现象[：:]\s*/s, '')
 const line = text.split(/[\n。；]/).map(part => part.replace(/^[\s#*•-]+/, '').trim()).find(Boolean)
 return line?.replace(/\s+/g, ' ') || ''
}

export function referenceRow(source) {
 if (source.kind === 'history') {
  const device = source.type === 'agv' && source.vehicleNo
   ? source.vehicleNo + '号车'
   : [maintenanceStationName(source.station), source.equipmentName].filter(Boolean).join(' ')
  return {
   label: conciseLine(source.fault) || source.title,
   meta: [device || source.title, source.repairDate, maintenanceResults[source.result]].filter(Boolean).join(' · ')
  }
 }
 const equipment = equipmentSummary(source.equipmentName).name
 const [first, ...rest] = (source.title || '').split(/\s+[-—–]\s+|\s*[—–]\s*/)
 const splitByEquipment = rest.length && (first === equipment || /AGV|翻曲车|平衡重|潜伏车/.test(first))
 const label = splitByEquipment ? rest.join(' · ') : conciseLine(source.title) || conciseLine(source.fault)
 return {
  label: label || '故障知识',
  meta: [splitByEquipment ? first : equipment, source.exactAlarm ? '报警码匹配' : ''].filter(Boolean).join(' · ')
 }
}

export function referenceFieldValues(source) {
 return { fault: (source.fault || '').slice(0, 2000), cause: (source.cause || '').slice(0, 2000), action: (source.action || '').slice(0, 4000) }
}
