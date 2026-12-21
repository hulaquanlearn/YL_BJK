'use strict';
const sharp = require('sharp');
const M = require('./maintenance-records');
const scope = require('./repair-scope');
const { asyncHandler } = require('./utils');
const { rules } = require('./maintenance-standard-template.json');

async function ensureSchema(db) {
  await db.query(`CREATE TABLE IF NOT EXISTS maintenance_standards (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    workshop_code VARCHAR(30) NOT NULL,
    record_id BIGINT UNSIGNED NULL,
    author_id BIGINT UNSIGNED NOT NULL,
    filename VARCHAR(128) NOT NULL,
    title VARCHAR(180) NOT NULL,
    operation VARCHAR(180) NOT NULL,
    file_code VARCHAR(80) NOT NULL,
    content MEDIUMTEXT NOT NULL,
    revision INT UNSIGNED NOT NULL DEFAULT 1,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_standard_scope(workshop_code,updated_at,id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
}

const labels = {
  unit:'作业主体', equipment:'设备名称或类型', code:'文件编号', published:'发布日期',
  effective:'实施日期', operation:'作业名称', writer:'编制', reviewer:'审核', approver:'批准',
  conditions:'作业条件', protection:'个人防护要求', parts:'物料备件', tools:'维修工具',
  people:'作业人数', hours:'每人工时', acceptance:'维修验收要求'
};

function clean(value, limit) {
  if (value == null) return '';
  if (typeof value !== 'string' || value.length > limit || /[\x00-\x08\x0b\x0c\x0e-\x1f\uFFFE\uFFFF]/.test(value))
    M.fail(400,'字段格式有误或超过 '+limit+' 字');
  return value.trim().replace(/\r\n?/g,'\n');
}

function checkExport(doc) {
  const missing = Object.keys(labels).filter(k=>!doc[k]).map(k=>labels[k]);
  if (missing.length) M.fail(400,'请补充'+missing.join('、'));
  if (/^注意安全[！!。]*$/.test(doc.protection)) M.fail(400,'请列出具体的个人防护用品');
  doc.steps.forEach((s,i)=>{
    if (!s.name || !s.method || !s.safety) M.fail(400,'请补齐第 '+(i+1)+' 道工序、作业方法及技术与安全要求');
  });
}

async function picture(value, existing) {
  if (typeof value !== 'string' || !/^data:image\/(jpeg|webp|png);base64,/.test(value)) M.fail(400,'图示格式无效');
  if (existing.has(value)) return value;
  try {
    const input = sharp(Buffer.from(value.split(',')[1],'base64'),{limitInputPixels:24000000});
    const meta = await input.metadata();
    if (!['jpeg','webp','png'].includes(meta.format)) throw Error();
    const jpeg = await input.rotate().resize(1200,1200,{fit:'inside',withoutEnlargement:true})
      .flatten({background:'#fff'}).jpeg({quality:87}).toBuffer();
    return 'data:image/jpeg;base64,'+jpeg.toString('base64');
  } catch { M.fail(400,'请更换损坏或过大的图示'); }
}

async function normalize(body, previous) {
  const doc = {};
  for (const key of Object.keys(labels)) {
    if (key==='people' || key==='hours') continue;
    const limit = ['conditions','protection','parts','tools','acceptance'].includes(key) ? 4000 : key==='operation'?180:80;
    doc[key] = clean(body[key],limit);
  }
  for (const k of ['published','effective']) if (doc[k]) M.date(doc[k]);
  if (doc.published && doc.effective && doc.published>doc.effective) M.fail(400,'实施日期不能早于发布日期');
  for (const k of ['people','hours']) {
    const n = body[k];
    if (n==null || n==='') {doc[k]=null;continue;}
    if (!/^\d{1,4}(\.\d{1,2})?$/.test(String(n)) || !(Number(n)>0) || (k==='people'&&!Number.isInteger(+n)))
      M.fail(400,'请核对'+labels[k]);
    doc[k]=Number(n);
  }
  doc.title = doc.unit+doc.equipment+'维修作业标准';
  doc.filename = clean(body.filename,125).replace(/\.docx$/i,'').trim() || doc.title;
  if (doc.filename.length>115 || /[<>:"/\\|?*\x00-\x1f]|\.$|^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(doc.filename))
    M.fail(400,'文件名请限制在 115 字以内，且不含路径或特殊符号');
  if (!doc.equipment && doc.filename===doc.title) M.fail(400,'请填写设备名称或自定义文件名');
  if (!Array.isArray(body.steps) || !body.steps.length || body.steps.length>50) M.fail(400,'工序应为 1 至 50 项');
  const existing = new Set(previous?.steps.flatMap(s=>s.photos));
  doc.steps=[];
  let length=0;
  for (const s of body.steps) {
    const photos=[];
    if (!s || !Array.isArray(s.photos) || s.photos.length>4) M.fail(400,'每道工序最多 4 张图示');
    for (const p of s.photos) {
      const photo=await picture(p,existing);
      length+=photo.length;
      if (length>7*1024*1024) M.fail(400,'图示总量过大，请压缩图片');
      photos.push(photo);
    }
    doc.steps.push({name:clean(s.name,120),method:clean(s.method,4000),safety:clean(s.safety,4000),photos});
  }
  if (Buffer.byteLength(JSON.stringify(doc))>8*1024*1024) M.fail(400,'文件内容过大，请减少图片');
  return doc;
}

function summary(user,r) {
  const result={id:String(r.id), workshopCode:r.workshop_code, actorId:String(r.author_id),
    recordId:r.record_id==null?null:String(r.record_id), revision:Number(r.revision),
    filename:r.filename, title:r.title, code:r.file_code, operation:r.operation};
  return {...result,canEdit:M.canEdit(user,result)};
}

function createStore(db) {
  async function detail(user,id) {
    const code=scope.workshop(user);
    const [[row]]=await db.query('SELECT * FROM maintenance_standards WHERE id=?'+(code?' AND workshop_code=?':''),code?[id,code]:[id]);
    if (!row) M.fail(404,'找不到该作业标准');
    return {...JSON.parse(row.content),...summary(user,row)};
  }
  return {
    detail,
    async list(user,query) {
      const code=scope.workshop(user,query.workshopCode), q=clean(query.q,100);
      const offset=Math.max(0, Math.min(100000,parseInt(query.offset,10)||0));
      const [rows]=await db.query("SELECT id,workshop_code,author_id,record_id,filename,title,operation,file_code,revision FROM maintenance_standards WHERE (?='' OR workshop_code=?) AND (?='' OR LOCATE(?,filename)>0 OR LOCATE(?,title)>0 OR LOCATE(?,file_code)>0 OR LOCATE(?,operation)>0) ORDER BY updated_at DESC,id DESC LIMIT 21 OFFSET ?",[code,code,q,q,q,q,q,offset]);
      return {items:rows.slice(0,20).map(r=>summary(user,r)),more:rows.length>20};
    },
    async save(user,id,body) {
      if (!M.canWrite(user)) M.fail(403,'当前账号只可查看');
      if (!body || typeof body!=='object' || !body.workshopCode) M.fail(400,'请选择车间');
      const code=scope.workshop(user,body.workshopCode);
      if (!code) M.fail(400,'请选择车间');
      const source=body.recordId==null?null:M.id(body.recordId);
      const prior=id?await detail(user,id):null;
      if (prior) {
        if (!prior.canEdit) M.fail(403,'仅编写人和管理员可修改');
        if (prior.workshopCode!==code || prior.recordId!==source) M.fail(400,'不能修改来源或车间');
        if (body.revision!==prior.revision) M.fail(409,'标准已更新，请重新打开后编辑');
      } else if (source) {
        const [[r]]=await db.query('SELECT id FROM qu_maintenance_records WHERE id=? AND workshop_code=? AND deleted_at IS NULL',[source,code]);
        if (!r) M.fail(404,'未找到来源维修记录');
      }
      const doc=await normalize(body,prior);
      const values=[doc.filename,doc.title,doc.operation,doc.code,JSON.stringify(doc)];
      if (prior) {
        const [r]=await db.query('UPDATE maintenance_standards SET filename=?,title=?,operation=?,file_code=?,content=?,revision=revision+1,updated_at=UTC_TIMESTAMP() WHERE id=? AND revision=?',[...values,id,prior.revision]);
        if (!r.affectedRows) M.fail(409,'标准已更新，请重新打开后编辑');
      } else {
        const [r]=await db.query('INSERT INTO maintenance_standards (filename,title,operation,file_code,content,workshop_code,author_id,record_id,updated_at) VALUES (?,?,?,?,?,?,?,?,UTC_TIMESTAMP())',[...values,code,user.id,source]);
        id=String(r.insertId);
      }
      return {...doc,id,workshopCode:code,recordId:source,revision:(prior?.revision||0)+1,canEdit:true};
    }
  };
}

function createRouter(store) {
  const router=require('express').Router();
  const upload=require('multer')({limits:{fields:1,files:0,fieldSize:10*1024*1024}}).none();
  router.use((req,res,next)=>req.user.featureVisibility?.['maintenance-records']==='hide'
    ?res.status(403).json({success:false,msg:'没有维修记录权限'}):next());
  router.get('/',asyncHandler(async(req,res)=>res.json({success:true,data:{...await store.list(req.user,req.query),rules}})));
  router.get('/:id',asyncHandler(async(req,res)=>res.json({success:true,data:await store.detail(req.user,M.id(req.params.id))})));
  router.get('/:id/export',asyncHandler(async(req,res)=>{
    const doc=await store.detail(req.user,M.id(req.params.id));
    if (Number(req.query.revision)!==doc.revision) M.fail(409,'标准已更新，请重新打开后导出');
    checkExport(doc);
    const bytes=await require('./maintenance-standard-word').word(doc);
    res.attachment(doc.filename+'.docx').type('application/vnd.openxmlformats-officedocument.wordprocessingml.document').send(bytes);
  }));
  router.post(['/','/:id'],(req,res,next)=>{
    if (!M.canWrite(req.user)) return res.status(403).json({success:false,msg:'当前账号只可查看'});
    upload(req,res,err=>err?res.status(400).json({success:false,msg:'内容过大或格式无效，请减少图片'}):next());
  },asyncHandler(async(req,res)=>{
    let body;
    try { body=JSON.parse(req.body?.payload); } catch { M.fail(400,'标准格式无效'); }
    res.json({success:true,data:await store.save(req.user,req.params.id?M.id(req.params.id):null,body)});
  }));
  return router;
}

module.exports={createStore,createRouter,ensureSchema,checkExport};

