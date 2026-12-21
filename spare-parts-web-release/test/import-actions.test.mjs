import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {createContext,runInContext} from 'node:vm'
const require=createRequire(import.meta.url)
const {baseParse}=require('@vue/compiler-dom')
const {compile,createRenderer,h,reactive,nextTick,ref,computed,watch}=require('vue/dist/vue.cjs.js')

function footer(file,model){
 const source=readFileSync(new URL('../src/views/'+file,import.meta.url),'utf8').split('<script')[0]
 const tree=baseParse(source),find=(n,p)=>p(n)?n:(n.children||[]).map(c=>find(c,p)).find(Boolean)
 const dialog=find(tree,n=>n.tag==='el-dialog'&&n.props.some(p=>p.name==='model'&&p.exp?.content===model))
 const slot=find(dialog,n=>n.tag==='template'&&n.props.some(p=>p.name==='slot'&&p.arg?.content==='footer'))
 return slot.children.map(n=>n.loc.source).join('')
}
function mount(template,state){
 const node=type=>({type,children:[],props:{}}),root=node('root')
 const renderer=createRenderer({createElement:node,createText:text=>({...node('text'),text}),createComment:()=>node('comment'),setText:(n,text)=>{n.text=text},setElementText:(n,text)=>{n.text=text},patchProp:(n,k,o,v)=>{n.props[k]=v},insert:(n,p,anchor)=>{n.parent=p;const i=p.children.indexOf(anchor);if(i<0)p.children.push(n);else p.children.splice(i,0,n)},remove:n=>{const i=n.parent.children.indexOf(n);n.parent.children.splice(i,1)},parentNode:n=>n.parent,nextSibling:n=>n.parent?.children[n.parent.children.indexOf(n)+1]})
 const app=renderer.createApp({setup:()=>state,render:compile(template)})
 app.component('ElButton',{inheritAttrs:false,props:['disabled','loading'],setup:(props,{slots,attrs})=>()=>h('button',{...attrs,disabled:props.disabled||props.loading},slots.default?.())})
 app.directive('write',{})
 app.mount(root)
 const text=n=>(n.text||'')+n.children.map(text).join('')
 const buttons=()=>{const walk=n=>[...(n.type==='button'?[n]:[]),...n.children.flatMap(walk)];return walk(root).map(n=>({label:text(n),disabled:!!n.props.disabled,click:()=>{if(!n.props.disabled)n.props.onClick?.()}}))}
 return {buttons,unmount:()=>app.unmount()}
}

for(const [file,model,settings] of [
 ['Inventory.vue','importVisible',{file:'importFile',plan:'importPreview',checking:'importPreviewing',saving:'importSubmitting',validate:'previewImport',apply:'submitImport',scope:'importWorkshopCode'}],
 ['ModelLibrary.vue','bindingImport.visible',{file:'file',plan:'plan',checking:'loading',saving:'saving',validate:'checkBindingImport',apply:'applyBindingImport',nested:true}]
])test(file+' requires a valid row before enabling the single import action',async()=>{
 let validations=0,writes=0
 const value=reactive({[settings.file]:null,[settings.plan]:null,[settings.checking]:false,[settings.saving]:false,visible:true})
 const state=settings.nested?reactive({bindingImport:value}):value
 if(!settings.nested){state.importVisible=true;state.nativeAndroid=false;state.errorReportDownloading=false;state[settings.scope]='raw_grain'}
 state[settings.validate]=()=>{validations++;value[settings.plan]=settings.nested?{errors:[{reason:'invalid'}]}:{errorCount:1,validCount:0}}
 state[settings.apply]=()=>{writes++}
 const view=mount(footer(file,model),state)
 try{
  assert.deepEqual(view.buttons().map(b=>b.label),['取消','校验文件'])
  assert.equal(view.buttons()[1].disabled,true)
  value[settings.file]={name:'test.xlsx'};await nextTick();view.buttons()[1].click();await nextTick()
  assert.equal(validations,1);assert.equal(writes,0)
  if(settings.nested)assert.equal(view.buttons()[1].label,'校验文件')
  else {assert.equal(view.buttons()[1].disabled,true);view.buttons()[1].click();assert.equal(writes,0)}
  value[settings.plan]=settings.nested?{errors:[]}:{errorCount:1,validCount:1};await nextTick()
  assert.deepEqual(view.buttons().map(b=>b.label),['取消','确认导入'])
  view.buttons()[1].click();assert.equal(writes,1)
  value[settings.saving]=true;await nextTick();assert.ok(view.buttons().every(b=>b.disabled))
  value[settings.saving]=false;value[settings.plan]=null;await nextTick()
  assert.equal(view.buttons()[1].label,'校验文件')
 }finally{view.unmount()}
})

function inventoryImport(role, browsingWorkshop) {
 const source=readFileSync(new URL('../src/views/Inventory.vue',import.meta.url),'utf8')
 const settings=source.slice(source.indexOf('const importBusy'),source.indexOf('const templateDownloading'))
 const actions=source.slice(source.indexOf('function canImportInCurrentSession'),source.indexOf('function openStock'))
 const targetWatcher=source.split('\n').find(line=>line.startsWith('watch([importWorkshopCode,importMode],'))
 const workshopRoles={raw_grain:'raw_grain',qu_making:'qu_making',brewing:'brewing'}
 const uploads=[]
 let token='active-session'
 const state={
  viewAlive:true, initialViewToken:token, canEditAny:role==='admin'||Boolean(workshopRoles[role]),
  getToken:()=>token, getUser:()=>({role}),
  canEditWorkshop:code=>role==='admin'||workshopRoles[role]===code,
  computed, watch, FormData,
  importVisible:ref(false), importSubmitting:ref(false), importPreviewing:ref(false),
  importMode:ref('add'),importWorkshopCode:ref(''), importFile:ref(null), importPreview:ref(null), importUploadRef:ref(null),
  query:{workshopCode:browsingWorkshop}, refreshAll:()=>{}, workshopChanged:()=>{}, workshopName:code=>code,
  ElMessage:{warning:()=>{},success:()=>{},error:()=>{}},
  previewPartsImport:async form=>{
   const workshopCode=form.get('workshopCode')
   uploads.push(['preview',workshopCode,form.get('file').name])
   return {data:{workshopCode,mode:form.get('mode'),total:1,validCount:1,validRows:[2],updateRows:[],errorCount:0}}
  },
  importParts:async form=>{assert.equal(form.get('mode'),'add');assert.equal(form.get('approvedRows'),'[2]');uploads.push(['submit',form.get('workshopCode'),form.get('file').name]);return {data:{skipped:0}}}
 }
 const context=createContext(state)
 runInContext([settings,actions,targetWatcher].join('\n'),context)
 return {state,uploads,changeSession:()=>{token='different-session'}}
}

test('stock ledger imports follow the account workshop while administrators explicitly select a target',async()=>{
 const filename='stock.xlsx',file=new File(['workbook placeholder'],filename)
 const worker=inventoryImport('qu_making','brewing')
 worker.state.openImport()
 assert.equal(worker.state.importWorkshopCode.value,'qu_making')
 worker.state.importWorkshopCode.value='brewing'
 worker.state.handleImportFile({raw:file})
 await worker.state.previewImport()
 assert.deepEqual(worker.uploads,[])
 worker.state.openImport()
 worker.state.handleImportFile({raw:file})
 await worker.state.previewImport()
 await worker.state.submitImport()
 assert.deepEqual(worker.uploads,[['preview','qu_making',filename],['submit','qu_making',filename]])

 const admin=inventoryImport('admin','raw_grain')
 admin.state.openImport()
 assert.equal(admin.state.importWorkshopCode.value,'')
 admin.state.handleImportFile({raw:file})
 await admin.state.previewImport()
 assert.deepEqual(admin.uploads,[])
 admin.state.importWorkshopCode.value='brewing'
 await admin.state.previewImport()
 admin.state.importWorkshopCode.value='qu_making'
 assert.equal(admin.state.importPreview.value,null)
 await admin.state.submitImport()
 await admin.state.previewImport()
 admin.state.importMode.value='overwrite'
 assert.equal(admin.state.importPreview.value,null)
 await admin.state.submitImport()
 await admin.state.previewImport()
 assert.equal(admin.state.importPreview.value.mode,'overwrite')
 admin.changeSession()
 await admin.state.submitImport()
 assert.deepEqual(admin.uploads,[['preview','brewing',filename],['preview','qu_making',filename],['preview','qu_making',filename]])

 const viewer=inventoryImport('viewer','qu_making')
 viewer.state.openImport()
 assert.equal(viewer.state.importVisible.value,false)
 await viewer.state.previewImport()
 await viewer.state.submitImport()
 assert.deepEqual(viewer.uploads,[])
})
