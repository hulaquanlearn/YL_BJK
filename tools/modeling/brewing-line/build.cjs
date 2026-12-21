const fs=require('node:fs'),path=require('node:path')
const web=path.resolve('spare-parts-web-release'),tmp='.local/brewing-line-v1/',out='output/brewing-line-v1/'
for(const dir of [tmp,out])fs.mkdirSync(dir,{recursive:true})
const es=require(web+'/node_modules/esbuild')
const bundle=(entry,platform)=>es.buildSync({entryPoints:[__dirname+'/'+entry+'.mjs'],bundle:true,platform,format:platform==='node'?'esm':'iife',nodePaths:[web+'/node_modules'],target:'es2022',charset:'utf8',minify:true,write:false}).outputFiles[0].text
if(process.argv.includes('--cell'))fs.writeFileSync(tmp+'cell.mjs',bundle('export-cell','node'))
else{
 const assets={},packed={}
 for(const name of ['irb6700-150-320','tool-640','gujing-pot','line']){
  const bytes=fs.readFileSync((name==='line'?tmp:web+'/public/models/abb-irb6700/')+name+'.glb')
  assets[name]=bytes.toString('base64')
  packed[name]=require('node:zlib').gzipSync(bytes,{level:9}).toString('base64')
 }
 const html=fs.readFileSync(__dirname+'/index.html','utf8'),js=bundle('view','browser')
 const program=data=>'const models='+JSON.stringify(data)+';\n'+js
 fs.writeFileSync(out+'line.html',html.replace('/*BUNDLE*/',()=>program(assets).replaceAll('</script','<\\/script')))
 // Production serves /models under session authentication with script-src 'self'.
 const modelDir=path.join(web,'public/models/brewing-line')
 fs.mkdirSync(modelDir,{recursive:true})
 fs.writeFileSync(path.join(modelDir,'line.js'),program(packed))
 fs.writeFileSync(path.join(modelDir,'line.html'),html.replace('<script>/*BUNDLE*/</script>','<script src="./line.js"></script>'))
}
