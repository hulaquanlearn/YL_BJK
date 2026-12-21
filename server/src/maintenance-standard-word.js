'use strict';
// Only structural table properties and the twelve writing rules are retained from the reference.
const layout = require('./maintenance-standard-template.json');
const archiver = require('archiver');
const sharp = require('sharp');
const ns = 'http://schemas.openxmlformats.org/';
const office = ns+'officeDocument/2006/relationships';
const decl = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const escapeText = v => String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  .replaceAll('\n','</w:t><w:br/><w:t xml:space="preserve">');
const date = s => s.replace('-','年').replace('-','月')+'日';
function cell(pr,value,{bold=false,center=false,size=21,image=false}={}) {
  const text='<w:t xml:space="preserve">'+escapeText(value)+'</w:t>';
  return '<w:tc>'+pr+'<w:p><w:pPr><w:snapToGrid w:val="0"/><w:spacing w:before="0" w:after="0" w:line="264" w:lineRule="auto"/><w:jc w:val="'+(center?'center':'left')+'"/></w:pPr>'+
    '<w:r><w:rPr><w:rFonts w:ascii="宋体" w:eastAsia="宋体" w:hAnsi="宋体"/>'+(bold?'<w:b/>':'')+'<w:sz w:val="'+size+'"/></w:rPr>'+
    (image?value:text)+'</w:r></w:p></w:tc>';
}
function row(i,values,pictures='') {
  const height=i<3?590:i===11?700:395;
  const keep=i===11&&pictures.split('<w:drawing>').length>3?'':'<w:cantSplit/>';
  return '<w:tr><w:trPr>'+keep+'<w:trHeight w:val="'+height+'" w:hRule="atLeast"/></w:trPr>'+
    values.map((v,j)=>cell(layout.rows[i][j],v,{
      bold:i<3||j===0&&i!==11||i===10||i===11&&j===1,
      center:i<3||j===0||i===10||i===11&&(j===1||j===4),size:i<3?24:21,
      image:i===11&&j===4&&Boolean(pictures)
    })).join('')+'</w:tr>';
}
async function drawing(photo,media) {
  const buffer=Buffer.from(photo.split(',')[1],'base64');
  const {width,height}=await sharp(buffer).metadata();
  const scale=Math.min(2160000/width,1620000/height);
  const x=Math.round(width*scale), y=Math.round(height*scale), id=media.push(buffer);
  return `<w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">
    <wp:extent cx="${x}" cy="${y}"/><wp:docPr id="${id}" name="图示${id}"/>
    <a:graphic><a:graphicData uri="${ns}drawingml/2006/picture"><pic:pic>
    <pic:nvPicPr><pic:cNvPr id="${id}" name="图示${id}"/><pic:cNvPicPr/></pic:nvPicPr>
    <pic:blipFill><a:blip r:embed="rId${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
    <pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${x}" cy="${y}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>
    </pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing>`;
}
function guide() {
  const rows=layout.rules.map(values=>'<w:tr>'+values.map((s,j)=>cell(layout.guideCells[j],s,{bold:!j,center:!j,size:18})).join('')+'</w:tr>');
  return '<w:p><w:pPr><w:spacing w:line="20" w:lineRule="exact"/>'+layout.pages[0]+'</w:pPr></w:p><w:tbl>'+layout.guide+rows.join('')+'</w:tbl>'+layout.pages[1];
}
async function word(d) {
  const media=[];
  const labor=d.people+'人×'+d.hours+'小时='+Math.round(d.people*d.hours*100)/100+'人工时。';
  const rows=[
    [d.title,'文件编号',d.code,'发布日期',date(d.published),'实施日期',date(d.effective)],
    ['','作业名称',d.operation,'编制',d.writer],['','审核',d.reviewer,'批准',d.approver],
    ['作业前准备'],['作业条件',d.conditions],['个人防护要求',d.protection],['物料备件',d.parts],
    ['维修工具',d.tools],['工时定额',labor],['作业内容和要求'],
    ['序号','作业工序','作业方法/要点','技术标准与安全注意事项','图示']
  ].map((cells,i)=>row(i,cells));
  for (const [i,s] of d.steps.entries()) {
    const images=[];
    for (const photo of s.photos) images.push(await drawing(photo,media));
    const pictures=images.join('<w:br/>');
    rows.push(row(11,[i+1,s.name,s.method,s.safety,pictures||'无图'],pictures));
  }
  rows.push(row(12,['维修验收要求',d.acceptance]));
  const documentXml=decl+`<w:document xmlns:w="${ns}wordprocessingml/2006/main" xmlns:r="${office}"
    xmlns:wp="${ns}drawingml/2006/wordprocessingDrawing" xmlns:a="${ns}drawingml/2006/main" xmlns:pic="${ns}drawingml/2006/picture">
    <w:body><w:tbl>${layout.main}${rows.join('')}</w:tbl>${guide()}</w:body></w:document>`;
  const zip=archiver('zip');
  const chunks=[];
  const bytes=new Promise((resolve,reject)=>{
    zip.on('data',b=>chunks.push(b)).on('error',reject).on('end',()=>resolve(Buffer.concat(chunks)));
  });
  const add=(name,body)=>zip.append(body,{name});
  const rels=items=>decl+'<Relationships xmlns="'+ns+'package/2006/relationships">'+items.map(([type,target],i)=>
    '<Relationship Id="rId'+(i+1)+'" Type="'+office+'/'+type+'" Target="'+target+'"/>').join('')+'</Relationships>';
  add('[Content_Types].xml',decl+'<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  add('_rels/.rels',rels([['officeDocument','word/document.xml']]));
  add('word/document.xml',documentXml);
  add('word/_rels/document.xml.rels',rels(media.map((b,i)=>{
    const name='media/photo'+(i+1)+'.jpg';
    add('word/'+name,b);
    return ['image',name];
  })));
  await Promise.all([zip.finalize(),bytes]);
  return bytes;
}
module.exports={word};
