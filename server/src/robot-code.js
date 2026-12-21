'use strict';
// Shared by ZIP indexing, motion plans and the browser's offline interpreter.
function codePart(line){let quoted=false;for(let i=0;i<line.length;i++){if(line[i]==='"'){if(quoted&&line[i+1]==='"'){i++;continue}quoted=!quoted}else if(line[i]==='!'&&!quoted)return line.slice(0,i)}return line}
const separator = /^[\s!#.,:;=~*_\-()[\]{}\\/—─]+$/u;
const blockEnd = /^(?:ENDMODULE|ENDPROC|ENDFUNC|ENDTRAP|ENDRECORD|ENDIF|ENDTEST|ENDFOR|ENDWHILE)\s*;?$/i;

function isRobotAnnotationLine(line, kind = 'program') {
  const text = line?.trim();
  if (!text || separator.test(text)) return false;
  if (kind !== 'program') return true;
  const statement = codePart(text).trim();
  return !statement || (!separator.test(statement) && !blockEnd.test(statement));
}

function isRobotAnnotation(line, note, kind = 'program') {
  const comment = typeof note === 'string' ? note.trim() : '';
  if (!comment || !isRobotAnnotationLine(line, kind)) return false;
  const text = line.trim();
  const marker = kind === 'program' ? '!' : '#';
  if (!text.startsWith(marker)) return true;
  const normalize = value => value.replace(/^(?:【(?:源码事实|名称推测|现场待确认)】\s*)+/u, '').trim().replace(/[。.!！]+$/u, '');
  return normalize(text.slice(1).trim()) !== normalize(comment);
}

function filterRobotAnnotations(annotations, files) {
  const byId = new Map(files.filter(file => file.readable).map(file => [file.id, file]));
  const sourceLines = new Map();
  return annotations.filter(note => {
    const file = byId.get(note?.fileId);
    if (!file || !Number.isInteger(note.line) || typeof note.text !== 'string') return false;
    if (!sourceLines.has(file.id)) sourceLines.set(file.id, file.text.split(/\r\n|\n|\r/));
    return isRobotAnnotation(sourceLines.get(file.id)[note.line - 1], note.text, file.kind);
  });
}

module.exports={codePart,isRobotAnnotationLine,isRobotAnnotation,filterRobotAnnotations};
