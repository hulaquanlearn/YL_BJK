const heading = /^(?:(?:故障现象|故障原因|原因分析|维修处理|维修措施|处理方法|处理措施|补充排查)(?:\s*[：:]\s*|\s*$))/
const marker = /^(?:[-*•]\s+|\d{1,3}(?:[.．]\s+|[、)]\s*)|[（(]\d{1,3}[）)]\s*)/
const displayKey = text => text.normalize('NFKC').replace(/\s+/g,' ').trim().replace(/[。；;]+$/,'')

function uniqueBy(items, key) {
 const seen=new Set()
 return items.filter(item=>{
  const value=key(item)
  if(seen.has(value)) return false
  seen.add(value)
  return true
 })
}

export function faultLines(value = '') {
 return String(value || '').split(/\r?\n/).map(line => {
  let text = line.trim().replace(/^#{1,6}\s+/, '').replace(marker, '').replace(marker, '')
  if (/^故障类型[：:]/.test(text)) return ''
  return text.replace(heading, '').trim()
 }).filter(Boolean)
}

export function equipmentSummary(value) {
 const text = String(value || '').trim()
 const match = text.match(/[（(]\s*涉及车号\s*[：:]([^）)]*)[）)]/)
 return {
  name: match ? text.replace(match[0], '').trim() : text,
  vehicles: match ? match[1].split(/[、,，]/).map(item => item.trim()).filter(Boolean) : []
 }
}

const caseHeadings = { fault: '故障现象', cause: '故障原因', action: '维修措施' }

export function repairCases(value) {
 const cases = []
 const base = String(value || '').replace(/^### 现场维修案例\r?\n([\s\S]*?)^### 案例结束[ \t]*$/gm,(block, raw)=>{
  const sections = raw.trim().split(/^#### (故障现象|故障原因|维修措施)[ \t]*\r?$/m)
  if (sections.length !== 7 || !Object.values(caseHeadings).every((name,index)=>sections[index*2+1]===name)) return block
  const item = Object.fromEntries(Object.keys(caseHeadings).map((key,index)=>[key,faultLines(sections[(index+1)*2])]))
  if (!Object.keys(caseHeadings).every(key=>item[key].length)) return block
  cases.push(item)
  return ''
 }).trim()
 return { base, cases }
}

export function repairCaseText(fields) {
 const lines = ['### 现场维修案例']
 for (const [key,name] of Object.entries(caseHeadings)) {
  lines.push('#### '+name,...fields[key].map(line=>'- '+line))
 }
 return [...lines,'### 案例结束'].join('\n')
}

export function faultKnowledgeContent({fault,cause,action}) {
 const {base,cases}=repairCases(action)
 const caseOnly = !base && cases.length > 0
 const symptoms = caseOnly ? [] : uniqueBy(faultLines(fault),displayKey)
 const causes = caseOnly ? [] : uniqueBy(faultLines(cause),displayKey).map(text => ({text, measures:[]}))
 const byText = new Map(causes.map(item => [displayKey(item.text),item]))
 const otherMeasures = []
 let measures = otherMeasures
 let declared = false
 for (const line of base.split(/\r?\n/)) {
  const reference = line.trim().match(/^#{2,6}\s+原因[：:]\s*(.+)$/)
  if(reference) {
   declared = true
   measures = byText.get(displayKey(reference[1]))?.measures || otherMeasures
   continue
  }
  if (/^#{2,6}\s+补充排查\s*$/.test(line.trim())) {
   measures = otherMeasures
   continue
  }
  measures.push(...faultLines(line))
 }
 for(const item of causes) item.measures=uniqueBy(item.measures,displayKey)
 const distinctCases=uniqueBy(cases.map(item=>({
  fault:uniqueBy(item.fault,displayKey),cause:uniqueBy(item.cause,displayKey),action:uniqueBy(item.action,displayKey)
 })),item=>JSON.stringify(Object.values(item).map(lines=>lines.map(displayKey))))
 return {symptoms,causes,otherMeasures:uniqueBy(otherMeasures,displayKey),declared,...(distinctCases.length ? {cases:distinctCases} : {})}
}
