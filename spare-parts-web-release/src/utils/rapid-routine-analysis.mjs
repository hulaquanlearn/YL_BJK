import { rapidTokens } from './rapid-reader.mjs'

const commands = new Map(Object.entries({
  moveabsj: ['motion', '移动到关节目标'], movej: ['motion', '关节运动'],
  movel: ['motion', '直线运动'], movec: ['motion', '圆弧运动'],
  searchl: ['motion', '直线搜索'], searchc: ['motion', '圆弧搜索'],
  waittime: ['wait', '定时等待'], waituntil: ['wait', '等待条件'],
  waitdi: ['wait', '等待数字量输入'], waitdo: ['wait', '等待数字量输出'],
  waitgi: ['wait', '等待组输入'], waitgo: ['wait', '等待组输出'],
  waitai: ['wait', '等待模拟量输入'], waitao: ['wait', '等待模拟量输出'],
  stop: ['stop', '程序暂停'], stopmove: ['stop', '暂停运动'], startmove: ['control', '恢复运动'],
  goto: ['control', '跳转'], error: ['control', '错误处理'], retry: ['control', '重试'],
  trynext: ['control', '跳过出错指令'], raise: ['control', '抛出错误'],
  set: ['io', '输出置位'], reset: ['io', '输出复位'], setdo: ['io', '写数字输出'],
  setgo: ['io', '写组输出'], setao: ['io', '写模拟量输出'], pulsedo: ['io', '输出脉冲'],
  tpwrite: ['display', '示教器输出'], tperase: ['display', '清空示教器']
}))
const calculations = new Map(Object.entries({
  cjointt: '读取当前关节', crobt: '读取当前位姿', calcjointt: '位姿转关节',
  calcrobt: '关节转位姿', offs: '位置偏移', reltool: '工具坐标偏移', orientzyx: '欧拉角转姿态'
}))
const commandPattern = /^([a-z_]\w*)\b/i
const directPattern = /^[a-z_]\w*\s*(?:\/\*|\\|\s|;|$)/i

export function inspectRapidRoutine(lines, node, visibleRoutines) {
  const operations = [], calls = []
  for (let line = node.startLine + 1; line < node.endLine && line <= lines.length; line++) {
    const tokens = rapidTokens(lines[line - 1]).filter(token => token.kind !== 'comment')
    const statement = tokens.map(token => token.text).join('').trim()
    if (!statement) continue
    const code = tokens.map(token => token.kind === 'string' ? ' '.repeat(token.text.length) : token.text).join('').trim()
    const command = code.match(commandPattern)?.[1]?.toLowerCase()
    if (!command || /^(?:VAR|PERS|CONST|LOCAL|TASK|ALIAS)\b/i.test(code)) continue
    const ref = { fileId: node.fileId, startLine: line, endLine: line }
    const op = commands.get(command)
    const conditionalStop = command === 'if' && code.match(/\bTHEN\s+STOP\s*;?\s*$/i)
    if (op || conditionalStop) {
      const [category, label] = op || commands.get('stop')
      operations.push({ category, label, name: conditionalStop ? 'stop' : command, code: statement, ref })
    }
    const functions = [...code.matchAll(/\b([a-z_]\w*)\s*\(/gi)].map(match => match[1])
    const computed = [...new Set(functions.map(name => calculations.get(name.toLowerCase())).filter(Boolean))]
    if (/^\w+(?:\.[a-z_]\w*)*\.rax_[1-6]\s*:=/i.test(code)) computed.push('调整关节角度')
    if (computed.length) operations.push({ category: 'calculation', label: computed.join(' · '), name: '', code: statement, ref })
    for (const name of new Set(functions)) {
      if (!calculations.has(name.toLowerCase()) && visibleRoutines(name).some(routine => routine.kind === 'FUNC')) calls.push({ name, line, fromSource: 'FUNC' })
    }
    if (!op && directPattern.test(code) && !/^\w+\s*:/i.test(code) && visibleRoutines(command).some(routine => routine.kind === 'PROC')) {
      calls.push({ name: code.match(commandPattern)[1], line, fromSource: 'PROC' })
    }
  }
  return { operations, calls }
}
