const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const express = require('express');

const sourceRoot = process.env.KNOWLEDGE_PREVIEW_TEST_ROOT || path.join(__dirname, '../src');
const source = fs.readFileSync(path.join(sourceRoot, 'routes/knowledge.js'), 'utf8');
const helper = source.slice(source.indexOf('async function sendDocumentPreview('), source.indexOf('\nfunction libraryWhere('));

test('protected preview supports length, byte ranges, HEAD, invalid ranges and private response headers', async t => {
  const folder = path.resolve(__dirname, '../../.local/pdf-progressive-20261211/range-test');
  fs.mkdirSync(folder, {recursive:true});
  const file = path.join(folder, 'fixture.pdf'), bytes = Buffer.from('%PDF-1.4\n' + '0123456789'.repeat(30000));
  fs.writeFileSync(file, bytes);
  const context = vm.createContext({path, console, cleanText:v=>v, ApiError:Error,
    previewDocument:async()=>({filePath:file,contentType:'application/pdf',mode:'direct'})});
  vm.runInContext(helper+'\nthis.sendPreview=sendDocumentPreview;', context);
  const app = express();
  app.use((req,res,next)=>{res.set('Cache-Control','private, no-store');if(req.headers.authorization!=='Bearer allowed')return res.sendStatus(401);next();});
  app.get('/preview', (req,res,next)=>context.sendPreview(res,file,'fixture.pdf').catch(next));
  const server = app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}/preview`;
  const get = (range, options={}) => fetch(url,{...options,headers:{Authorization:'Bearer allowed',...(range?{Range:range}:{}),...options.headers}});
  const anonymous = await fetch(url,{headers:{Range:'bytes=0-9'}});
  assert.equal(anonymous.status,401);
  const full = await get();
  assert.equal(full.status,200); assert.equal(full.headers.get('content-length'),String(bytes.length));
  assert.equal(full.headers.get('accept-ranges'),'bytes'); assert.equal(full.headers.get('cache-control'),'private, no-store');
  assert.deepEqual(Buffer.from(await full.arrayBuffer()),bytes);
  for (const [range,start,end] of [['bytes=0-65535',0,65535],['bytes=299999-',299999,bytes.length-1],['bytes=-10',bytes.length-10,bytes.length-1]]) {
    const partial = await get(range);
    assert.equal(partial.status,206);assert.equal(partial.headers.get('content-range'),`bytes ${start}-${end}/${bytes.length}`);
    assert.deepEqual(Buffer.from(await partial.arrayBuffer()),bytes.subarray(start,end+1));
  }
  const head = await get(null,{method:'HEAD'});
  assert.equal(head.status,200);assert.equal(head.headers.get('content-length'),String(bytes.length));assert.equal((await head.arrayBuffer()).byteLength,0);
  for (const range of ['bytes=999999999-','bytes=100-10']) {
    const invalid=await get(range);assert.equal(invalid.status,416);assert.equal(invalid.headers.get('content-range'),`bytes */${bytes.length}`);
  }
});

test('only knowledge preview range pieces bypass download count; all auth and account limits remain before them',()=>{
  const app=fs.readFileSync(path.join(sourceRoot,'app.js'),'utf8');
  assert.ok(app.indexOf("app.use('/api', requireAuth)")<app.indexOf('const previewRange'));
  assert.ok(app.indexOf("app.use('/api', accessLimits.account, accessLimits.hourly)")<app.indexOf('const previewRange'));
  const code=app.slice(app.indexOf("app.use('/api', (req, res, next) => {"),app.indexOf("app.use('/api/data-management'"));
  let middleware;
  vm.runInNewContext(code,{app:{use:(_path,fn)=>{middleware=fn}},accessLimits:{download:(_req,_res,next)=>next('download')}});
  const run=(method,path,range)=>{let result='next';middleware({method,path,headers:{range}},null,value=>{if(value)result=value});return result;};
  assert.equal(run('GET','/knowledge/20/preview','bytes=0-65535'),'next');
  assert.equal(run('GET','/knowledge/20/preview',undefined),'download');
  assert.equal(run('GET','/knowledge/20/download','bytes=0-65535'),'download');
  assert.equal(run('POST','/knowledge/20/preview','bytes=0-65535'),'download');
  assert.equal(run('GET','/knowledge/20/preview','garbage'),'download');
  assert.ok(source.indexOf('await sendDocumentPreview(res, fullPath, originalFilename)')>source.indexOf("router.get('/knowledge/:id/preview'"));
});
