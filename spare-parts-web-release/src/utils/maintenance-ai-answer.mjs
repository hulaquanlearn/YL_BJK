const section = /^(?:\d{1,2}[.．、)）]\s*|[一二三四五六七八九]、\s*)?(结论|原因核对|可能原因|优先核对|现场核对|检查项|排查步骤|可观察、可核对的检查项|对应措施|维修措施|处置建议|还需确认|待确认|现象核对|对应依据|参考资料)(?:[（(][^）)]{1,24}[）)])?\s*(?:[：:]\s*(.*)|$)/

export function maintenanceAnswerBlocks(answer) {
 const blocks=[]
 let heading='', lines=[]
 const flush=()=>{
  const body=lines.join('\n').replace(/\[\s*(?:知识|备件)\s*#\s*\d+\s*\]/g,'').trim()
  if(body&&heading!=='对应依据'&&heading!=='参考资料')blocks.push({heading,body})
  lines=[]
 }
 for(const line of String(answer||'').split(/\r?\n/)){
  const match=line.trim().replace(/^#{1,6}\s+/,'').replace(/\*\*/g,'').match(section)
  if(!match){lines.push(line);continue}
  flush()
  heading=match[1]
  if(match[2])lines.push(match[2])
 }
 flush()
 return blocks
}
