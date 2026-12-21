import {rapidTokens} from './rapid-reader.mjs'

const a1BrewingBackup = '01b7a45ee4996486ec6c300d249b1f1628ad152d23c1530c5fe31e42362406ad'
// Four-workshop A1, zone 7. TIA V17 hardware view and 149-70 PLC tag export.
const a1TagNotes = {
 di12_rb_poweroff_l:'PLC 变量无明确用途',
 di13_rb_poweroff_r:'PLC 标为预留',
 do101_szwancheng_tuichuzhong:'PLC 标为预留',
 do105_gaiding:'PLC 标为预留',
 gi432_447_bc_kaishi_saliao_geshu:'PLC 标为预留',
 gi448_463_bc_qidianshijian:'PLC 标为预留',
 gi464_479_bc_jieshusaliaogeshu:'PLC 标为预留',
 gi480_495_bc_jiandasangaodu:'PLC 标为预留',
 do66_dakai_tanwen:'PLC 未找到对应变量',
 do67_shouqi_tanwen:'PLC 未找到对应变量',
}

export function abbSignalDirection(type) {
 if (/^(DI|GI|AI)$/i.test(type)) return 'input'
 if (/^(DO|GO|AO)$/i.test(type)) return 'output'
 return 'other'
}

function firstMappedBit(map) {
 const address = String(map ?? '').trim()
 if (!/^\d+(?:\s*[-,]\s*\d+)*$/.test(address)) return Infinity
 return Math.min(...address.match(/\d+/g).map(Number))
}

export function groupAbbSignals(rows) {
 const devices = new Map()
 for (const row of rows) {
  const device = [row.network, row.device].filter(Boolean).join(' / ')
  if (!devices.has(device)) devices.set(device, {input: [], output: [], other: []})
  devices.get(device)[abbSignalDirection(row.type)].push(row)
 }
 const groups = []
 for (const [device, directions] of [...devices].sort(([a], [b]) => Number(!a) - Number(!b) || a.localeCompare(b))) {
  for (const [direction, signals] of Object.entries(directions)) {
   if (!signals.length) continue
   signals.sort((a, b) => firstMappedBit(a.map) - firstMappedBit(b.map))
   groups.push({device, direction, rows: signals})
  }
 }
 return groups
}

function a1PlcMapping(signal) {
 if (signal.device?.toLowerCase() !== 'pn_internal_device') return {address: ''}
 const match = /^(\d+)(?:-(\d+))?$/.exec(signal.map)
 const direction = abbSignalDirection(signal.type)
 if (!match || direction === 'other') return {address: ''}
 const start = Number(match[1]), end = Number(match[2] ?? match[1])
 if (end < start || end >= 128 * 8) return {address: ''}
 const area = direction === 'input' ? '%Q' : '%I'
 const byte = 500 + Math.floor(start / 8)
 const bit = offset => `${area}${500 + Math.floor(offset / 8)}.${offset % 8}`
 const name = signal.name.toLowerCase()
 if (start === 320 && end === 336 && name === 'go320_336_sifu_weizhi') {
  return {address: '%IW540', note: '位宽差 1 位', detail: 'PLC 使用 %IW540（320–335），ABB 多配置的第 336 位落在 %I542.0。'}
 }
 const address = start === end ? bit(start) : start % 8 === 0 && end - start === 15 ? `${area}W${byte}` : `${bit(start)}–${bit(end)}`
 // FC7002 network 3 copies 64 bytes from DB7002 to Q500–563. FC7001 reads 74 bytes from I500–573.
 const copiedBits = (direction === 'input' ? 64 : 74) * 8
 if (end >= copiedBits) {
  return {address, note:'超出 PLC 批量映射', detail:direction === 'input' ? 'FC7002 输出复制范围为 Q500–563。' : 'FC7001 输入复制范围为 I500–573。'}
 }
 return {address, note: a1TagNotes[name]}
}

export function backupSignals(report) {
 const devices = new Map()
 for (const file of report?.files || []) {
  if (!file.readable || !/EIO\.cfg$/i.test(file.name)) continue
  let deviceSection = ''
  let device = null
  for (const line of file.text.split(/\r\n|\n|\r/)) {
   const section = line.match(/^\s*([A-Z_]+):\s*$/i)
   if (section || /^\s*#/.test(line)) {
    const name = section?.[1] || ''
    deviceSection = /^(?:EIO_UNIT|EIO_DEVICE|\w+_INTERNAL_DEVICE|\w+_DEVICE)$/i.test(name) ? name : ''
    device = null
   }
   if (!deviceSection) continue
   const name = line.match(/^\s*-Name\s+"([^"]+)"/i)?.[1]
   if (name) {
    device = {network: /^(?:PN|PROFINET)_/i.test(deviceSection) ? 'PROFINET' : ''}
    devices.set(name.toLowerCase(), device)
   }
   const network = line.match(/-(?:Bus|Network)\s+(?:"([^"]+)"|([^\s\\]+))/i)
   if (device && network) device.network = network[1] || network[2]
  }
 }
 return (report?.signals || []).filter(signal => signal.name).map(signal => {
  const configured = {...signal, type:(signal.type || '').toUpperCase(), network:signal.network || devices.get(signal.device?.toLowerCase())?.network || ''}
  if (report.sha256 === a1BrewingBackup) configured.plc = a1PlcMapping(configured)
  return configured
 })
}

export function rapidDeclarations(files = []) {
 const declarations = []
 for (const file of files) {
  if (!file.readable || file.kind !== 'program') continue
  const lines = file.text.split(/\r\n|\n|\r/)
  const routines = new Map((file.routines || []).map(item => [item.startLine,item.name]))
  let pending = null, scope = '', record = false
  lines.forEach((text, index) => {
   const line = index + 1
   const code = rapidTokens(text).filter(token => token.kind !== 'comment').map(token => token.text).join('')
   if (/^\s*RECORD\b/i.test(code)) record = true
   if (/^\s*ENDRECORD\b/i.test(code)) record = false
   if (record) return
   if (routines.has(line)) scope = routines.get(line)
   if (/^\s*END(?:PROC|FUNC|TRAP|MODULE)\b/i.test(code)) { scope = ''; pending = null }
   const match = code.match(/^\s*((?:(?:LOCAL|TASK)\s+)*(?:CONST|VAR|PERS))\s+([A-Z_]\w*)\s+([A-Z_]\w*)([\s\S]*)$/i)
   if (match) {
    pending = {fileId:file.id, file:file.name, task:file.task, module:file.module, scope,
     storage:match[1].toUpperCase(), type:match[2], name:match[3], line, tail:match[4]}
   } else if (pending) pending.tail += '\n'+code
   if (!pending) return
   const end = rapidTokens(pending.tail).findIndex(token => token.kind !== 'string' && token.text.includes(';'))
   if (end < 0) return
   const {tail, ...entry} = pending
   const tokens = rapidTokens(tail), terminator = tokens[end]
   const body = tokens.slice(0,end).map(token => token.text).join('')+terminator.text.split(';')[0]
   const assignment = body.indexOf(':=')
   declarations.push({...entry, endLine:line, dimensions:(assignment < 0 ? body : body.slice(0,assignment)).trim(),
    initial:assignment < 0 ? '' : body.slice(assignment+2).trim()})
   pending = null
  })
 }
 return declarations
}
