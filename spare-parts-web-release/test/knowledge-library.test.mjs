import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import {parse} from '@babel/parser'
import {parse as parseSfc,compileScript} from '@vue/compiler-sfc'
import {ref,reactive,computed} from 'vue'
import {emptyReferenceMetadata,spareDocumentFamilies,spareDocumentKinds,referenceStatusLabels} from '../src/utils/spare-documents.mjs'
import {maintenanceAnswerBlocks} from '../src/utils/maintenance-ai-answer.mjs'
import {isKnowledgeAssistantPage,returnFromKnowledgeAssistant} from '../src/utils/mobile-workspace.mjs'

const source=fs.readFileSync(new URL('../src/views/Knowledge.vue',import.meta.url),'utf8')
const {descriptor,errors}=parseSfc(source)
const assistantDescriptor=parseSfc(fs.readFileSync(new URL('../src/components/knowledge/KnowledgeAssistantContent.vue',import.meta.url),'utf8')).descriptor
assert.deepEqual(errors,[])
const script=descriptor.scriptSetup.content,ast=parse(script,{sourceType:'module'})
// Execute original AST ranges, not a test-side reimplementation or regex-rewritten functions.
const executable=ast.program.body.filter(node=>node.type!=='ImportDeclaration').map(node=>script.slice(node.start,node.end)).join('\n')
const exposed=['libraries','desktopLibraries','requestedLibrary','libraryCategories','faultPreview','filters','entries','total','stats','categories','categoryOptions','tagSuggestions','reviewVisible','ownFaultOnly','canUseAssistant','applyLibrary','setLibrary','openLibrarySection','selectReferenceFamily','reset','setCategory','search','workshopChanged','routeQueryChanged','load','loadStats','loading','maintenanceAssistantAllowed','canAskEntry','maintenanceEntryType','maintenanceReference','openAssistant','askAssistant','maintenanceTypeChanged','assistantAuthChanged','invalidateAssistant','assistantSessionKey','assistantVisible','assistantMode','maintenanceType','aiContext','aiQuestion','aiAnswer','aiEvidence','aiMessages','aiTurns','aiLoading','openEvidenceSource','openDetail','detail','detailVisible','detailLoading','detailError','newAssistantConversation']
const plain=value=>value===undefined?undefined:JSON.parse(JSON.stringify(value))
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no});return {promise,resolve,reject}}
const settle=async()=>{for(let i=0;i<5;i++)await Promise.resolve()}
const fault=(overrides={})=>({id:'17',revisionNo:3,entryType:'fault',workshopCode:'qu_making',title:'潜伏式AGV急停',equipmentName:'潜伏式AGV',viewCount:1,...overrides})
function subject({library,user={id:1,role:'admin'},token='session-1',storage=new Map(),read=async id=>({data:fault({id})}),list=async()=>({data:[],total:0}),stats=async()=>({data:{total:0,categories:[],tags:[]}}),chat=async()=>({data:{answer:'普通回答',evidence:[]}}),assess=async()=>({answer:'维修回答',evidence:[]}),app=false,appQuery,historyState={}}={}){
 let currentUser=user,currentToken=token,mounted,unmount
 const calls=[],events=new Map(),query=appQuery||(library===undefined?{}:{library})
 const knowledgeRoute=query=>({path:'/knowledge',fullPath:'/knowledge'+(Object.keys(query).length?'?'+new URLSearchParams(query):''),query})
 const route=ref(app?knowledgeRoute(query):{query}),historyStack=[]
 const router={currentRoute:route,options:{history:{state:historyState}},
  replace:async value=>{calls.push({kind:'replace',value:plain(value)});route.value=app?knowledgeRoute(value.query):value},
  push:async value=>{calls.push({kind:'push',value});if(app){historyStack.push(route.value);router.options.history.state={...value.state,back:route.value.fullPath};route.value=knowledgeRoute(value.query)}},
  back:()=>{calls.push({kind:'back'});route.value=historyStack.pop()}}
 const c=vm.createContext({ref,reactive,computed,emptyReferenceMetadata,spareDocumentFamilies,spareDocumentKinds,referenceStatusLabels,isAppSurface:()=>app,useRouter:()=>router,isKnowledgeAssistantPage,returnFromKnowledgeAssistant,
  getUser:()=>currentUser,getToken:()=>currentToken,canEditAnyWorkshop:()=>['admin','raw_grain','qu_making','brewing'].includes(currentUser?.role),userWorkshopCode:()=>currentUser?.staffWorkshopCode||'raw_grain',isViewer:()=>currentUser?.role==='viewer',
  watch(){},useAppPullRefresh(){},onMounted:fn=>{mounted=fn},onBeforeUnmount:fn=>{unmount=fn},onBeforeRouteLeave(){},
  window:{addEventListener:(name,fn)=>events.set(name,fn),removeEventListener:name=>events.delete(name)},URL:{revokeObjectURL(){}},
  sessionStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>{calls.push({kind:'save',key});storage.set(key,value)}},marked:{setOptions(){}},
  ElMessage:{warning:message=>calls.push({kind:'warning',message})},
  getKnowledgeEntry:async id=>{calls.push({kind:'read',id});return read(id)},
  getKnowledgeEntries:async params=>{calls.push({kind:'list',params:plain(params)});return list(params)},
  getKnowledgeStats:async params=>{calls.push({kind:'stats',params:plain(params)});return stats(params)},
  getKnowledgeProcessStages:async()=>({data:[]}),getKnowledgeTags:async()=>({data:[]}),getKnowledgeReferenceFacets:async()=>({data:{manufacturers:[]}}),
  chatKnowledgeAssistant:async(messages,context)=>{calls.push({kind:'chat',messages:plain(messages),context:plain(context)});return chat(messages,context)},
  knowledgeFaultApi:{askCause:async(context,question,history)=>{calls.push({kind:'askCause',context:plain(context),question,history:plain(history)});return {answer:'按所选原因核对',evidence:[]}}},
  maintenanceApi:{assess:async (body,_signal,history)=>{calls.push({kind:'assess',body:plain(body),history:plain(history)});return assess(body)}}})
 vm.runInContext(executable+'\nthis.state={'+exposed.join(',')+'}',c,{filename:'Knowledge.vue'})
 return {s:c.state,calls,storage,router,events,mount:()=>mounted(),unmount:()=>unmount(),setAccount:(next,nextToken)=>{currentUser=next;currentToken=nextToken}}
}

test('the complete Vue SFC compiles, including real template bindings',()=>{
 const compiled=compileScript(parseSfc(source+'\n').descriptor,{id:'knowledge-library-regression',inlineTemplate:true})
 assert.ok(compiled.content.length>script.length)
})

test('repair answers split readable headings and remove internal citations without removing alarm codes',()=>{
 assert.deepEqual(maintenanceAnswerBlocks('## **可能原因（按依据排）**\n1. 供电异常 [知识#28]\n\n二、优先核对：记录报警 [E103][备件#4]\n对应依据\n[知识#28]\n还需确认'),
  [{heading:'可能原因',body:'1. 供电异常'},{heading:'优先核对',body:'记录报警 [E103]'}])
 assert.deepEqual(maintenanceAnswerBlocks('未找到直接依据。'),[{heading:'',body:'未找到直接依据。'}])
})

test('desktop library rail, App tabs and fault scopes are real template AST controls',()=>{
 const nodes=[]
 function visit(node){if(!node||typeof node!=='object')return;if(node.type===1)nodes.push(node);for(const child of node.children||[])visit(child)}
 // compileScript transforms its descriptor in place; inspect an independent raw AST.
 visit(parseSfc(source).descriptor.template.ast)
 const prop=(node,name,arg)=>node.props.find(p=>p.type===7&&p.name===name&&(!arg||p.arg?.content===arg))
 const classIs=(node,name)=>node.props.some(p=>p.type===6&&p.name==='class'&&p.value?.content===name)

 assert.deepEqual(Object.entries(plain(subject().s.libraries)),[['maintenance','维保知识'],['equipment','设备资料'],['parts','备件资料']])
 const desktop=nodes.find(n=>n.tag==='nav'&&classIs(n,'knowledge-library-navigator'))
 assert.ok(desktop)
 assert.equal(prop(desktop.children.find(n=>n.type===1),'for')?.exp?.content,'(label, key) in desktopLibraries')
 assert.ok(!nodes.some(n=>classIs(n,'knowledge-library-switch')))
 const parentButton=nodes.find(n=>n.tag==='button'&&classIs(n,'knowledge-library-button'))
 assert.equal(prop(parentButton,'on','click')?.exp?.content,'openLibrarySection(key)')
 assert.equal(prop(parentButton,'bind','aria-expanded')?.exp?.content,'filters.library===key')
 const category=nodes.find(n=>n.tag==='button'&&prop(n,'on','click')?.exp?.content==='setCategory(item.category)')
 assert.equal(prop(category,'for')?.exp?.content,'item in categories')
 assert.equal(category.children.find(n=>n.tag==='b')?.children[0]?.content?.content,'item.total')
 const settings=nodes.find(n=>n.tag==='button'&&classIs(n,'knowledge-category-settings'))
 assert.equal(prop(settings,'if')?.exp?.content,"key==='maintenance' && filters.library===key && $showControl(canMaintain)")
 const app=nodes.find(n=>n.tag==='nav'&&classIs(n,'app-library-tabs'))
 const appButton=app.children.find(n=>n.type===1&&n.tag==='button')
 assert.equal(prop(appButton,'for')?.exp?.content,'(label,key) in libraries')
 assert.equal(prop(appButton,'on','click')?.exp?.content,'setLibrary(key)')
 const scopes=nodes.filter(n=>n.tag==='el-select'&&prop(n,'model')?.exp?.content==='filters.faultField')
 assert.equal(scopes.length,2)
 for(const select of scopes){
  assert.equal(prop(select,'if')?.exp?.content,"filters.library==='maintenance'")
  assert.deepEqual(select.children.filter(n=>n.type===1&&n.tag==='el-option').map(n=>n.props.find(p=>p.name==='value')?.value?.content),['all','symptom','cause'])
 }
 assert.equal(nodes.filter(n=>n.tag==='KnowledgeAssistantContent'&&prop(n,'on','open-evidence')?.exp?.content==='openEvidenceSource').length,2)
 assert.match(assistantDescriptor.template.content,/@click="\$emit\('open-evidence',item\)"/)
})

test('App knowledge Q&A is a separate history entry that restores the verified source and successful turns', async()=>{
 const record=fault({category:'AGV'}),first=subject({app:true,library:'maintenance',read:async()=>({data:record})})
 first.s.filters.search='急停'
 const backQuery=plain(first.router.currentRoute.value.query)
 await first.s.openAssistant(record,'线路虚接')
 const openQuery=plain(first.router.currentRoute.value.query)
 assert.deepEqual(openQuery,{library:'maintenance',assistant:'1'})
 first.s.routeQueryChanged(openQuery,backQuery)
 assert.equal(first.s.filters.search,'急停')
 assert.equal(first.s.aiContext.value.revisionNo,3)
 assert.equal(first.s.maintenanceType.value,'agv')
 await first.s.askAssistant()
 const reload=subject({app:true,appQuery:openQuery,historyState:plain(first.router.options.history.state),storage:first.storage,read:async()=>({data:record})})
 await reload.mount();await settle()
 assert.equal(reload.s.assistantVisible.value,true)
 assert.equal(reload.s.aiContext.value.cause,'线路虚接')
 assert.equal(reload.s.aiTurns.value.length,1)
 reload.s.aiQuestion.value='下一步确认方法';await reload.s.askAssistant()
 const followUp=reload.calls.find(call=>call.kind==='assess')
 assert.deepEqual(followUp.body.reference,{id:'17',revision:3,cause:'线路虚接'})
 assert.deepEqual(followUp.history,[{role:'user',content:'核对所选原因与对应措施'},{role:'assistant',content:'维修回答'}])
 assert.equal(returnFromKnowledgeAssistant(first.router),true)
 first.s.routeQueryChanged(backQuery,openQuery)
 await settle()
 assert.equal(first.s.assistantVisible.value,false)
 assert.equal(first.s.detail.value.id,'17')
 assert.equal(first.s.filters.search,'急停')
})

test('the desktop rail displays workshop-specific maintenance counts and keeps search when clearing a category',async()=>{
 const scopedCounts=[{category:'AGV',total:2},{category:'工作站',total:2}]
 const {s,calls}=subject({stats:async()=>({data:{total:4,categories:scopedCounts}})})
 Object.assign(s.filters,{workshopCode:'qu_making',search:'急停',category:'AGV',page:2})
 await s.loadStats()
 assert.deepEqual(calls.find(call=>call.kind==='stats').params,{workshopCode:'qu_making',library:'maintenance'})
 assert.deepEqual(plain(s.categories.value),scopedCounts)
 s.openLibrarySection('maintenance')
 await settle()
 const query=calls.findLast(call=>call.kind==='list').params
 assert.deepEqual([query.library,query.category,query.page,query.search,query.workshopCode],['maintenance','',1,'急停','qu_making'])
 assert.ok(!calls.some(call=>call.kind==='replace'))
})

test('the desktop parts rail applies existing family filters and the parent clears its category filters',async()=>{
 const {s,calls}=subject()
 await s.openLibrarySection('parts')
 Object.assign(s.filters,{search:'轴承',documentKind:'尺寸图',referenceManufacturer:'SKF',page:3})
 s.selectReferenceFamily('轴承与轴承座')
 await settle()
 const latest=()=>calls.findLast(call=>call.kind==='list').params
 assert.deepEqual([latest().referenceFamily,latest().referenceManufacturer,latest().documentKind,latest().page],['轴承与轴承座','SKF','尺寸图',1])
 s.selectReferenceFamily('轴承与轴承座')
 assert.equal(latest().referenceFamily,'')
 assert.equal(latest().referenceManufacturer,'SKF')
 s.openLibrarySection('parts')
 assert.deepEqual([latest().library,latest().search,latest().referenceFamily,latest().referenceManufacturer,latest().documentKind],['parts','轴承','','',''])
})

for(const [input,expected] of [[undefined,'maintenance'],['engineering','equipment'],['unknown','equipment'],['equipment','equipment'],['parts','parts'],['maintenance','maintenance']]){
 test(`initial library ${String(input)} normalizes to ${expected}`,()=>{
  const {s}=subject({library:input});assert.equal(s.filters.library,expected);assert.equal(s.requestedLibrary({library:input}),expected)
  assert.equal(s.filters.type,expected==='maintenance'?'fault':'document');assert.equal(s.filters.faultField,'all')
 })
}
for(const staffPosition of ['maintenance','manufacturer_maintenance']){
 test(`raw_grain ${staffPosition} stays locked to maintenance across routes, reset and handlers`,async()=>{
  const {s,calls}=subject({library:'parts',user:{id:2,role:'viewer',staffPosition,staffWorkshopCode:'raw_grain'}})
  assert.equal(s.ownFaultOnly,true);assert.equal(s.filters.library,'maintenance');assert.equal(s.filters.workshopCode,'raw_grain')
  assert.deepEqual(Object.keys(plain(s.desktopLibraries)),['maintenance'])
  for(const library of ['equipment','engineering','parts','maintenance']){assert.equal(s.requestedLibrary({library}),'maintenance');await s.setLibrary(library)}
  s.routeQueryChanged({library:'parts',search:'轴承'});s.reset();await settle()
  assert.equal(s.filters.library,'maintenance');assert.equal(s.filters.workshopCode,'raw_grain');assert.equal(s.filters.type,'fault')
  assert.ok(calls.filter(c=>['list','stats'].includes(c.kind)).every(c=>c.params.library==='maintenance'))
 })
}

test('switching each library clears incompatible state and dialogs but preserves search',async()=>{
 const {s,calls}=subject()
 for(const library of ['parts','maintenance','equipment']){
  Object.assign(s.filters,{category:'旧分类',type:'wrong',faultField:'cause',referenceFamily:'轴承',referenceManufacturer:'SKF',documentKind:'尺寸图',page:3,search:'轴承'})
  s.entries.value=[{id:1}];s.total.value=130;s.stats.total=130;s.categories.value=[{category:'旧分类'}];s.tagSuggestions.value=['旧标签'];s.reviewVisible.value=true;s.assistantVisible.value=true;s.aiAnswer.value='旧答案'
  await s.setLibrary(library)
  assert.equal(s.filters.library,library);assert.equal(s.filters.type,library==='maintenance'?'fault':'document');assert.equal(s.filters.faultField,'all')
  for(const key of ['category','referenceFamily','referenceManufacturer','documentKind'])assert.equal(s.filters[key],'',key)
  assert.equal(s.filters.page,1);assert.equal(s.filters.search,'轴承');assert.equal(s.entries.value.length,0);assert.equal(s.total.value,0);assert.equal(s.stats.total,0)
  assert.equal(s.reviewVisible.value,false);assert.equal(s.assistantVisible.value,false);assert.equal(s.aiAnswer.value,'')
  const route=calls.filter(c=>c.kind==='replace').at(-1).value.query
  assert.equal(route.library,library==='maintenance'?undefined:library);assert.equal(route.entryId,undefined)
  if(library==='parts')assert.deepEqual(plain(s.categoryOptions.value),['备件资料'])
  else if(library==='maintenance')assert.deepEqual(plain(s.categoryOptions.value),['AGV','工作站'])
  else assert.ok(!s.categoryOptions.value.includes('备件资料')&&!s.categoryOptions.value.includes('故障经验'))
 }
 assert.deepEqual(calls.filter(c=>['list','stats'].includes(c.kind)).map(c=>[c.kind,c.params.library]),[['list','parts'],['stats','parts'],['list','maintenance'],['stats','maintenance'],['list','equipment'],['stats','equipment']])
})

test('real list requests carry scoped faultField; statistics intentionally ignore search fields',async()=>{
 for(const library of ['equipment','parts','maintenance']){
  const {s,calls}=subject({library});s.filters.search='轴承';s.filters.workshopCode='qu_making'
  for(const field of ['all','symptom','cause']){s.filters.faultField=field;await s.load();await s.loadStats();const last=calls.slice(-2)
   assert.equal(last[0].params.library,library);assert.equal(last[0].params.search,'轴承');assert.equal(last[0].params.faultField,library==='maintenance'?field:undefined)
   assert.deepEqual(last[1].params,{library,workshopCode:'qu_making'})
  }
 }
})

test('reset, category and workshop changes preserve the active library',async()=>{
 for(const library of ['equipment','parts','maintenance']){
  const {s,calls}=subject({library});Object.assign(s.filters,{faultField:'cause',category:'旧分类',search:'关键词',page:8})
  s.reset();await settle();assert.equal(s.filters.library,library);assert.equal(s.filters.search,'');assert.equal(s.filters.faultField,'all')
  Object.assign(s.filters,{referenceFamily:'轴承',referenceManufacturer:'SKF',documentKind:'尺寸图'})
  s.setCategory('新分类');assert.equal(s.filters.referenceFamily,'');assert.equal(s.filters.referenceManufacturer,'');assert.equal(s.filters.documentKind,'')
  s.filters.page=8;await s.workshopChanged();assert.equal(s.filters.page,1);assert.equal(s.filters.category,'')
  assert.ok(calls.filter(c=>['list','stats'].includes(c.kind)).every(c=>c.params.library===library))
 }
})

test('direct type handlers cannot escape the selected library type',async()=>{
 for(const library of ['equipment','parts','maintenance']){
  const {s}=subject({library})
  assert.equal(s.filters.type,library==='maintenance'?'fault':'document')
 }
 await settle()
})

test('same-page navigation normalizes legacy links and limits route search length',async()=>{
 const {s}=subject();s.routeQueryChanged({library:'maintenance',search:'轴承'});assert.equal(s.filters.library,'maintenance');assert.equal(s.filters.search,'轴承')
 s.routeQueryChanged({library:'parts',search:'x'.repeat(130)});assert.equal(s.filters.library,'parts');assert.equal(s.filters.search.length,100)
 s.routeQueryChanged({library:'engineering'});assert.equal(s.filters.library,'equipment');assert.equal(s.filters.search,'');await settle()
})

test('fault preview trusts API cause-action pairs, never parallel raw arrays',()=>{
 const {s}=subject()
 const item={faultSymptom:'原始现象',faultCause:'原因甲\n原因乙',solution:'措施甲\n措施乙',faultPreview:{fault:'核验现象',pairs:[{cause:'原因乙',action:'措施乙'},{cause:'原因甲',action:'措施甲'},{cause:'第三原因',action:'第三措施'}]}}
 assert.deepEqual(plain(s.faultPreview(item)),{fault:'核验现象',pairs:[{cause:'原因乙',action:'措施乙'},{cause:'原因甲',action:'措施甲'}]})
 assert.deepEqual(plain(s.faultPreview({...item,faultPreview:undefined})),{fault:'原始现象',pairs:[]})
 assert.deepEqual(plain(s.faultPreview({...item,faultPreview:{pairs:[{cause:'孤立原因'},null]}})).pairs,[{cause:'孤立原因',action:''},{cause:'',action:''}])
})

test('late list and statistics cannot overwrite a newer library',async()=>{
 const oldList=deferred(),oldStats=deferred()
 const {s}=subject({library:'equipment',list:p=>p.library==='equipment'?oldList.promise:Promise.resolve({data:[{id:'parts'}],total:1}),stats:p=>p.library==='equipment'?oldStats.promise:Promise.resolve({data:{total:1,categories:[{category:'备件资料'}],tags:['SKF']}})})
 const first=s.load(),second=s.loadStats();await s.setLibrary('parts')
 oldList.resolve({data:[{id:'old'}],total:90});oldStats.resolve({data:{total:90,categories:[{category:'旧分类'}],tags:['旧标签']}});await Promise.all([first,second])
 assert.equal(s.entries.value[0].id,'parts');assert.equal(s.total.value,1);assert.equal(s.stats.total,1);assert.deepEqual(plain(s.categoryOptions.value),['备件资料']);assert.deepEqual(plain(s.tagSuggestions.value),['SKF'])
})

for(const [label,user,allowed] of [
 ['admin',{role:'admin'},true],['workshop manager',{role:'qu_making'},true],['maintenance technician',{role:'viewer',staffPosition:'maintenance',staffWorkshopCode:'qu_making'},true],['manufacturer technician',{role:'viewer',staffPosition:'manufacturer_maintenance',staffWorkshopCode:'raw_grain'},true],['ordinary viewer',{role:'viewer',staffPosition:'operator'},false]
]){
 test(`maintenance AI permissions: ${label}`,async()=>{
  const {s,calls}=subject({library:'maintenance',user:{id:2,...user}});assert.equal(s.maintenanceAssistantAllowed(),allowed);assert.equal(s.canUseAssistant.value,allowed)
  await s.openAssistant();assert.equal(s.assistantVisible.value,allowed)
  s.assistantMode.value='maintenance';s.maintenanceType.value='agv';s.aiQuestion.value='急停故障';await s.askAssistant();assert.equal(calls.filter(c=>c.kind==='assess').length,allowed?1:0)
 })
}

test('entry AI permissions use the verified entry, not the surrounding library or stale role',async()=>{
 const technician={id:2,role:'viewer',staffPosition:'maintenance',staffWorkshopCode:'qu_making'}
 for(const library of ['equipment','parts','maintenance']){
  const {s,setAccount,calls}=subject({library,user:technician})
  assert.equal(s.canAskEntry(fault()),true);assert.equal(s.canAskEntry(fault({entryType:'document'})),false);assert.equal(s.canAskEntry(fault({workshopCode:'raw_grain'})),false)
  await s.openAssistant({id:17});assert.equal(s.assistantVisible.value,true);assert.equal(s.assistantMode.value,'maintenance')
  setAccount({id:2,role:'viewer',staffPosition:'operator'},'session-1')
  assert.equal(s.maintenanceAssistantAllowed(),false);assert.equal(s.canAskEntry(fault()),false)
  s.aiQuestion.value='不可绕过';await s.askAssistant();assert.equal(calls.filter(c=>c.kind==='assess').length,0)
 }
 const denied=subject({library:'maintenance',user:technician,read:async()=>({data:fault({entryType:'document'})})})
 await denied.s.openAssistant(fault());assert.equal(denied.s.assistantVisible.value,false);assert.equal(denied.s.aiContext.value,null)
})

test('classification requires an explicit single AGV/electrical signal on a qu_making fault',()=>{
 const {s}=subject()
 for(const text of ['AGV急停','agv报警'])assert.equal(s.maintenanceEntryType(fault({title:text,equipmentName:''})),'agv')
 for(const text of ['电气柜','电控','配电箱','PLC','变频器','断路器'])assert.equal(s.maintenanceEntryType(fault({title:text,equipmentName:''})),'electrical')
 assert.equal(s.maintenanceEntryType(fault({category:'工作站',title:'AGV对接工作站传感器故障'}),true),'electrical')
 assert.equal(s.maintenanceEntryType(fault({category:'AGV',title:'电气故障'}),true),'agv')
 for(const item of [fault({title:'设备故障',equipmentName:''}),fault({title:'AGV电控'}),fault({workshopCode:'raw_grain'}),fault({entryType:'document'})])assert.equal(s.maintenanceEntryType(item),'')
})

test('maintenance reference requires trusted workshop, fault kind, explicit revision and matching type',()=>{
 const {s}=subject();assert.deepEqual(plain(s.maintenanceReference(fault(),'agv')),{id:'17',revision:3})
 for(const item of [fault({workshopCode:'raw_grain'}),fault({entryType:'document'}),fault({title:'不明确设备',equipmentName:''}),fault({title:'AGV电气'}),fault({revisionNo:undefined}),fault({revisionNo:0}),fault({revisionNo:1.2}),fault({id:0}),fault({id:'17x'}),fault({id:-1})])assert.equal(s.maintenanceReference(item,'agv'),undefined,JSON.stringify(item))
 assert.equal(s.maintenanceReference(fault(),'electrical'),undefined)
 assert.equal(s.maintenanceReference(fault({title:'不明确设备',equipmentName:''}),''),undefined,'an empty classification must never create a reference')
})

test('opening an entry verifies server identity/revision and ignores client body and classification',async()=>{
 const {s,calls}=subject({read:async()=>({data:fault({id:'71',revisionNo:8,title:'PLC配电柜',equipmentName:'电控柜'})})})
 await s.openAssistant(fault({id:'17',revisionNo:1,contentText:'客户端伪造正文'}))
 assert.equal(calls.find(c=>c.kind==='read').id,'17');assert.equal(s.assistantMode.value,'maintenance');assert.equal(s.maintenanceType.value,'electrical')
 assert.deepEqual(plain(s.aiContext.value),{entryId:'71',revisionNo:8,title:'PLC配电柜',type:'electrical'})
 s.aiQuestion.value='频繁跳闸';await s.askAssistant()
 assert.deepEqual(calls.find(c=>c.kind==='assess').body,{type:'electrical',fault:'频繁跳闸',reference:{id:'71',revision:8}})
 assert.equal(calls.filter(c=>c.kind==='chat').length,0);assert.equal(s.aiAnswer.value,'维修回答');assert.equal(s.aiMessages.value.length,2)
 s.aiQuestion.value='还有什么要核对';await s.askAssistant()
 assert.deepEqual(calls.filter(c=>c.kind==='assess').at(-1).history,[{role:'user',content:'频繁跳闸'},{role:'assistant',content:'维修回答'}])
 s.newAssistantConversation();s.aiQuestion.value='新的故障';await s.askAssistant()
 assert.deepEqual(calls.filter(c=>c.kind==='assess').at(-1).history,[])
})

test('asking a specific knowledge cause keeps it separate from whole-entry questions and other causes',async()=>{
 const entry=fault({title:'交叉码垛电机编码器异常',equipmentName:''})
 const {s,calls}=subject({read:async()=>({data:entry})})
 await s.openAssistant(entry,'电机编码器信号异常')
 assert.equal(s.maintenanceType.value,'electrical')
 const first=s.assistantSessionKey()
 await s.askAssistant()
 assert.deepEqual(calls.find(c=>c.kind==='assess').body,{
  type:'electrical',fault:'',reference:{id:'17',revision:3,cause:'电机编码器信号异常'}
 })
 await s.openAssistant(entry,'电机抱闸线信号异常')
 assert.notEqual(s.assistantSessionKey(),first)
 assert.equal(s.aiTurns.value.length,0)
 s.aiQuestion.value='夹具停止后报警';await s.askAssistant()
 assert.equal(calls.filter(c=>c.kind==='assess').at(-1).body.reference.cause,'电机抱闸线信号异常')
 await s.openAssistant(entry,'电机编码器信号异常')
 assert.equal(s.assistantSessionKey(),first)
 assert.equal(s.aiTurns.value.length,1)
 await s.openAssistant(entry)
 assert.equal(s.aiContext.value,null)
 assert.equal(s.aiTurns.value.length,0)
})

test('a cause question respects entry access and the revision visible when clicked',async()=>{
 const entry=fault()
 const stale=subject({read:async()=>({data:{...entry,revisionNo:4}})})
 await stale.s.openAssistant(entry,'线路虚接')
 assert.equal(stale.s.assistantVisible.value,false)
 assert.match(stale.calls.find(c=>c.kind==='warning').message,/已更新/)
 const denied=subject({user:{id:10,role:'viewer',staffPosition:'maintenance',staffWorkshopCode:'raw_grain'}})
 await denied.s.openAssistant(entry,'线路虚接')
 assert.equal(denied.s.assistantVisible.value,false)
 assert.equal(denied.calls.some(c=>c.kind==='read'),false)
 const own=fault({workshopCode:'raw_grain'})
 const other=subject({read:async()=>({data:own})})
 await other.s.openAssistant(own,'线路虚接')
 await other.s.askAssistant()
 assert.equal(other.calls.find(c=>c.kind==='askCause').context.cause,'线路虚接')
 assert.equal(other.calls.some(c=>c.kind==='assess'),false)
 other.s.aiQuestion.value='下一步怎么确认';await other.s.askAssistant()
 assert.deepEqual(other.calls.filter(c=>c.kind==='askCause').at(-1).history,[
  {role:'user',content:'核对所选原因与对应措施'},{role:'assistant',content:'按所选原因核对'}
 ])
})

test('ambiguous/non-qu_making entries cannot supply maintenance references',async()=>{
 for(const verified of [fault({title:'设备异常',equipmentName:''}),fault({title:'AGV电气'}),fault({revisionNo:undefined})]){
  const {s,calls}=subject({library:'maintenance',read:async()=>({data:verified})});await s.openAssistant({id:17})
  assert.equal(s.aiContext.value,null,'unverified identity/classification must not become context')
  s.maintenanceType.value='agv';s.maintenanceTypeChanged();s.aiQuestion.value='故障';await s.askAssistant()
  assert.equal(calls.find(c=>c.kind==='assess').body.reference,undefined)
 }
 const {s,calls}=subject({library:'maintenance',read:async()=>({data:fault({workshopCode:'raw_grain'})})})
 await s.openAssistant({id:17});assert.equal(s.assistantMode.value,'general');s.aiQuestion.value='故障';await s.askAssistant()
 assert.equal(calls.filter(c=>c.kind==='assess').length,0);assert.equal(calls.filter(c=>c.kind==='chat').length,1)
})

test('library maintenance AI requires user-selected type, not a guess from question text',async()=>{
 const {s,calls}=subject({library:'maintenance'});await s.openAssistant();assert.equal(s.maintenanceType.value,'');assert.equal(s.aiContext.value,null)
 s.aiQuestion.value='AGV电气跳闸';await s.askAssistant();assert.equal(calls.filter(c=>c.kind==='assess').length,0);assert.equal(s.aiQuestion.value,'AGV电气跳闸')
 s.maintenanceType.value='electrical';s.maintenanceTypeChanged();assert.equal(s.aiQuestion.value,'AGV电气跳闸','choosing a required type preserves the question already entered');await s.askAssistant();assert.deepEqual(calls.find(c=>c.kind==='assess').body,{type:'electrical',fault:'AGV电气跳闸'})
})

test('changing maintenance type drops the previous reference and conversation',async()=>{
 const {s,calls}=subject();await s.openAssistant({id:17});s.aiQuestion.value='急停';await s.askAssistant()
 s.aiQuestion.value='跳闸';s.maintenanceType.value='electrical';s.maintenanceTypeChanged();assert.equal(s.aiContext.value,null);assert.equal(s.aiTurns.value.length,0);assert.equal(s.aiAnswer.value,'');assert.equal(s.aiQuestion.value,'跳闸','changing type clears stale context but keeps the draft question')
 await s.askAssistant();assert.equal(calls.filter(c=>c.kind==='assess').at(-1).body.reference,undefined)
})

test('ordinary documents retain general chat context and history, never maintenance assess',async()=>{
 const {s,calls}=subject({read:async()=>({data:fault({entryType:'document',revisionNo:4})})});await s.openAssistant({id:17})
 s.aiQuestion.value='怎么阅读';await s.askAssistant();s.aiQuestion.value='下一步';await s.askAssistant()
 assert.equal(s.assistantMode.value,'general');assert.equal(s.aiAnswer.value,'普通回答');assert.equal(s.aiMessages.value.length,4)
 const chats=calls.filter(c=>c.kind==='chat');assert.equal(chats.length,2);assert.equal(chats[0].context.entryId,17);assert.equal(chats[0].context.revisionNo,4);assert.equal(chats[1].messages[0].content,'怎么阅读');assert.equal(calls.filter(c=>c.kind==='assess').length,0)
})

for(const mode of ['general','maintenance'])for(const outcome of ['degraded','restricted','error','empty']){
 test(`${mode} ${outcome} keeps the question retryable without contaminating success history`,async()=>{
  let count=0
  const respond=async()=>{if(++count>1)return {answer:'重试成功',evidence:[]};if(outcome==='error')throw Error('服务暂不可用');return {answer:outcome==='empty'?'':'降级参考',[outcome]:true,evidence:[]}}
  const {s}=subject({library:mode==='maintenance'?'maintenance':'equipment',chat:async()=>({data:await respond()}),assess:respond})
  await s.openAssistant();if(mode==='maintenance'){s.maintenanceType.value='agv';s.maintenanceTypeChanged()}
  s.aiQuestion.value='保留原问题';await s.askAssistant();assert.equal(s.aiQuestion.value,'保留原问题');assert.equal(s.aiMessages.value.length,0);assert.equal(s.aiLoading.value,false);assert.equal(s.aiTurns.value[0].pending,false)
  if(outcome==='error')assert.match(s.aiTurns.value[0].error,/暂不可用/)
  await s.askAssistant();assert.equal(s.aiAnswer.value,'重试成功');assert.equal(s.aiQuestion.value,'');assert.equal(s.aiMessages.value.length,2)
 })
}

test('account/token changes discard late answers and do not persist them',async()=>{
 for(const mode of ['general','maintenance']){
  const gate=deferred(),{s,calls,setAccount}=subject({library:mode==='maintenance'?'maintenance':'equipment',chat:()=>gate.promise,assess:()=>gate.promise})
  await s.openAssistant();if(mode==='maintenance')s.maintenanceType.value='agv'
  s.aiQuestion.value='旧账号问题';const pending=s.askAssistant();setAccount({id:2,role:'admin'},'session-2');s.assistantAuthChanged()
  gate.resolve(mode==='maintenance'?{answer:'迟到答案'}:{data:{answer:'迟到答案'}});await pending
  assert.equal(s.aiAnswer.value,'');assert.equal(s.aiTurns.value.length,0);assert.equal(s.aiLoading.value,false);assert.equal(calls.filter(c=>c.kind==='save').length,0)
 }
})

test('context changes invalidate old completion without unlocking the next in-flight request',async()=>{
 const old=deferred(),next=deferred();let count=0
 const {s}=subject({library:'maintenance',assess:()=>++count===1?old.promise:next.promise});await s.openAssistant();s.maintenanceType.value='agv';s.aiQuestion.value='旧AGV';const first=s.askAssistant()
 s.maintenanceType.value='electrical';s.maintenanceTypeChanged();s.aiQuestion.value='新电气';const second=s.askAssistant()
 old.resolve({answer:'旧AGV答案'});await first;assert.equal(s.aiLoading.value,true);assert.equal(s.aiAnswer.value,'');assert.equal(s.aiTurns.value[0].question,'新电气')
 next.resolve({answer:'新电气答案',evidence:[]});await second;assert.equal(s.aiAnswer.value,'新电气答案');assert.equal(s.aiLoading.value,false)
})

test('switching library or unmounting discards in-flight verification and AI responses',async()=>{
 const readGate=deferred(),a=subject({read:()=>readGate.promise});const opening=a.s.openAssistant({id:17});await a.s.setLibrary('parts');readGate.resolve({data:fault()});await opening;assert.equal(a.s.assistantVisible.value,false);assert.equal(a.s.aiContext.value,null)
 const gate=deferred(),b=subject({library:'equipment',chat:()=>gate.promise});await b.s.openAssistant();b.s.aiQuestion.value='故障';const asking=b.s.askAssistant();b.unmount();gate.resolve({data:{answer:'迟到答案'}});await asking;assert.equal(b.s.aiAnswer.value,'');assert.equal(b.calls.filter(c=>c.kind==='save').length,0)
})

test('overlapping entry verification opens only the newest context; revoked access cannot reopen it',async()=>{
 const old=deferred(),next=deferred(),{s,setAccount}=subject({read:id=>id===17?old.promise:next.promise})
 const first=s.openAssistant({id:17}),second=s.openAssistant({id:18})
 next.resolve({data:fault({id:'18',revisionNo:7})});await second;old.resolve({data:fault({id:'17'})});await first
 assert.equal(s.aiContext.value.entryId,'18');assert.equal(s.aiContext.value.revisionNo,7)
 const gate=deferred(),b=subject({read:()=>gate.promise});const opening=b.s.openAssistant({id:17})
 b.setAccount({id:2,role:'viewer'},'session-2');gate.resolve({data:fault()});await opening
 assert.equal(b.s.assistantVisible.value,false);assert.equal(b.s.aiContext.value,null)
 setAccount({id:1,role:'viewer'},'session-1');s.aiQuestion.value='权限已变更';await s.askAssistant();assert.equal(s.aiLoading.value,false)
})

test('duplicate submits cannot create a second API request or a second pending turn',async()=>{
 for(const mode of ['general','maintenance']){
  const gate=deferred(),{s,calls}=subject({library:mode==='maintenance'?'maintenance':'equipment',chat:()=>gate.promise,assess:()=>gate.promise})
  await s.openAssistant();if(mode==='maintenance')s.maintenanceType.value='agv'
  s.aiQuestion.value='只发送一次';const pending=s.askAssistant();await s.askAssistant();await s.openAssistant({id:99})
  assert.equal(calls.filter(c=>['chat','assess'].includes(c.kind)).length,1);assert.equal(calls.filter(c=>c.kind==='read').length,0);assert.equal(s.aiTurns.value.length,1)
  gate.resolve(mode==='maintenance'?{answer:'完成'}:{data:{answer:'完成'}});await pending
 }
})

test('a renewed token with the same account id cannot accept a previous token answer',async()=>{
 const gate=deferred(),{s,setAccount,calls}=subject({library:'equipment',chat:()=>gate.promise});await s.openAssistant();s.aiQuestion.value='旧会话';const pending=s.askAssistant()
 setAccount({id:1,role:'admin'},'renewed-token');gate.resolve({data:{answer:'旧令牌答案'}});await pending
 assert.equal(s.aiAnswer.value,'');assert.equal(s.aiMessages.value.length,0);assert.equal(calls.filter(c=>c.kind==='save').length,0)
})

test('failed entry verification can retry and does not trust the original item',async()=>{
 let reads=0
 const {s,calls}=subject({read:async()=>{if(++reads===1)throw Error('offline');return {data:fault()}}})
 await s.openAssistant(fault());assert.equal(s.assistantVisible.value,false);assert.equal(s.aiContext.value,null);assert.equal(calls.filter(c=>c.kind==='warning').length,1)
 await s.openAssistant(fault());assert.equal(s.assistantVisible.value,true);assert.equal(s.aiContext.value.revisionNo,3)
})

test('evidence opens knowledge and inventory records from their source IDs',async()=>{
 const {s,calls}=subject();s.assistantVisible.value=true;await s.openEvidenceSource({sourceType:'knowledge',sourceId:'42'})
 assert.equal(s.assistantVisible.value,false);assert.equal(s.detail.value.id,'42')
 await s.openEvidenceSource({sourceType:'part',sourceId:'42',url:'/inventory?inventoryId=42'})
 for(const sourceId of [null,'//outside.invalid/42','42x',''])await s.openEvidenceSource({sourceType:'part',sourceId})
 assert.deepEqual(plain(calls.filter(c=>c.kind==='push').map(c=>c.value)),[{path:'/inventory',query:{inventoryId:'42'}}])
})

test('initial entryId is independent of list failure and detail failures are retryable',async()=>{
 const gate=deferred(),a=subject({list:async()=>{throw Error('列表失败')},read:()=>gate.promise});a.router.currentRoute.value.query.entryId='17'
 await a.mount();assert.equal(a.calls.filter(c=>c.kind==='read').length,1);assert.equal(a.s.detailVisible.value,true);assert.equal(a.s.detailLoading.value,true)
 gate.resolve({data:fault()});await settle();assert.equal(a.s.detail.value.id,'17');assert.equal(a.s.detailLoading.value,false)
 let count=0;const b=subject({read:async()=>{if(++count===1)throw Error('加载失败');return {data:fault()}}})
 b.s.routeQueryChanged({entryId:'17'},{});await settle();assert.match(b.s.detailError.value,/重试/);assert.equal(b.s.detail.value,null)
 await b.s.openDetail({id:'17'});assert.equal(b.s.detail.value.id,'17');assert.equal(b.s.detailError.value,'')
})

test('initial and same-page entryId deep links load the requested detail, removal cancels late detail',async()=>{
 const {s,router,mount,calls}=subject();router.currentRoute.value.query.entryId='17';await mount();assert.equal(s.detail.value.id,'17')
 s.routeQueryChanged({entryId:'18'},{entryId:'17'});await settle();assert.equal(s.detail.value.id,'18')
 const reads=calls.filter(c=>c.kind==='read').length;s.routeQueryChanged({entryId:'18'},{entryId:'18'});await settle();assert.equal(calls.filter(c=>c.kind==='read').length,reads)
 const gate=deferred(),b=subject({read:()=>gate.promise});b.s.routeQueryChanged({entryId:'21'},{});assert.equal(b.s.detailLoading.value,true)
 b.s.routeQueryChanged({},{entryId:'21'});gate.resolve({data:fault({id:'21'})});await settle();assert.equal(b.s.detailVisible.value,false);assert.equal(b.s.detail.value,null);assert.equal(b.s.detailLoading.value,false)
})
