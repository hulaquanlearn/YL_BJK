import {rapidTokens} from './rapid-reader.mjs'

const separatorLine=/^[\s!#.,:;=~*_\-()[\]{}\\/—─]+$/u
const blockEnd=/^(?:ENDMODULE|ENDPROC|ENDFUNC|ENDTRAP|ENDRECORD|ENDIF|ENDTEST|ENDFOR|ENDWHILE)\s*;?$/i
const sourceLines=file=>typeof file.text==='string'?file.text.split(/\r\n|\n|\r/):[]
const commentText=text=>text.trim().replace(/^(?:【(?:源码事实|名称推测|现场待确认)】\s*)+/u,'').trim().replace(/[。.!！]+$/u,'')

export function isRobotAnnotationLine(line,kind='program'){
 const text=line?.trim()
 if(!text||separatorLine.test(text))return false
 if(kind!=='program')return true
 const comment=text.includes('!')?rapidTokens(text).find(token=>token.kind==='comment'):undefined
 const statement=comment?text.slice(0,-comment.text.length).trim():text
 return !statement||(!separatorLine.test(statement)&&!blockEnd.test(statement))
}

function sourceAnnotationMatches(line,noteText,kind='program'){
 if(!isRobotAnnotationLine(line,kind)||typeof noteText!=='string'||!noteText.trim())return false
 const text=line.trim()
 const prefix=kind==='program'?'!':'#'
 return !text.startsWith(prefix)||commentText(text.slice(1))!==commentText(noteText)
}

function groupByFile(notes){
 const byFile=new Map()
 for(const note of notes||[]){
  if(!note?.fileId)continue
  if(!byFile.has(note.fileId))byFile.set(note.fileId,[])
  byFile.get(note.fileId).push(note)
 }
 return byFile
}

export function annotationsForFile(file,notes=[]){
 if(file.readable===false)return []
 const matches=(notes||[]).filter(note=>note?.fileId===file.id&&Number.isInteger(note.line)&&note.line>0)
 if(!matches.length)return []
 const lines=sourceLines(file)
 return matches.filter(note=>sourceAnnotationMatches(lines[note.line-1],note.text,file.kind))
}

export function readableRobotAnnotations(files,notes=[]){
 const byFile=groupByFile(notes)
 return files.flatMap(file=>annotationsForFile(file,byFile.get(file.id)))
}

export function annotationBatchState(state={},notes=[]){
 const byFile=groupByFile(notes)
 return Object.fromEntries(Object.entries(state||{}).filter(([key,batch])=>{
  if(batch?.status!=='done')return true
  const match=key.match(/^(.+):(\d+)-(\d+)$/)
  return match&&byFile.get(match[1])?.some(note=>note.line>=Number(match[2])&&note.line<=Number(match[3]))
 }))
}

function addAnnotationBatches(batches,file,lines,first,last,size){
 for(let startLine=first;startLine<=last;startLine+=size){
  const endLine=Math.min(startLine+size-1,last)
  if(lines.slice(startLine-1,endLine).some(line=>isRobotAnnotationLine(line,file.kind))){
   batches.push({key:file.id+':'+startLine+'-'+endLine,fileId:file.id,startLine,endLine})
  }
 }
}

export function annotationBatches(report,size=150){
 const batches=[]
 for(const file of report.files.filter(f=>f.readable&&f.kind==='program'))addAnnotationBatches(batches,file,sourceLines(file),1,file.lineCount,size)
 return batches
}
export function annotationCoverage(file,notes=[]){
 const lines=new Set(annotationsForFile(file,notes).map(n=>n.line))
 return {lines:lines.size,routines:file.routines.filter(r=>[...lines].some(n=>n>=r.startLine&&n<=r.endLine)).length,totalRoutines:file.routines.length}
}
export function missingRoutineBatches(file,notes=[],batchState={}){
 const lines=annotationsForFile(file,notes).map(n=>n.line),source=sourceLines(file)
 return file.routines.flatMap(routine=>{
  const covered=lines.some(line=>line>=routine.startLine&&line<=routine.endLine)
  const batches=[]
  addAnnotationBatches(batches,file,source,routine.startLine,routine.endLine,150)
  return covered?batches.filter(batch=>batchState[batch.key]?.status==='failed'):batches
 })
}
// Targeted review flags, not a RAPID semantic verifier. Keep model text intact.
export function explanationReview(text=''){
 const flags=[]
 if(/(?:ERROR|异常|错误)[^。\n]{0,100}(?:不会|不可能|绝不)[^。\n]{0,30}(?:触发|发生|执行)/i.test(text))flags.push('异常路径结论需复核：单个等待未设超时，不能证明整个例程的错误处理永不触发。')
 if(/(?:工具朝下|与基座[^。\n]{0,12}对齐|姿态[^。\n]{0,12}单位四元数)/.test(text))flags.push('姿态结论需复核：核对robtarget四元数、轴配置以及工具和工件坐标，不能只凭名称或轴配置判断朝向。')
 return flags
}
