import {rapidTokens} from './rapid-reader.mjs'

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
 return (report?.signals || []).filter(signal => signal.name).map(signal => ({
  ...signal, type:(signal.type || '').toUpperCase(), network:signal.network || devices.get(signal.device?.toLowerCase())?.network || ''
 }))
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
