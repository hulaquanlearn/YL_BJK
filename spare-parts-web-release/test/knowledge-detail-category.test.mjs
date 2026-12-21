import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import {parse} from '@babel/parser'
import {parse as parseSfc,compileScript} from '@vue/compiler-sfc'
import {ref,reactive,computed,watch,nextTick} from 'vue'
import * as helpers from '../src/utils/knowledge-navigation-state.mjs'
import * as spare from '../src/utils/spare-documents.mjs'
const read=name=>fs.readFileSync(new URL(name,import.meta.url),'utf8')
const page=read('../src/views/Knowledge.vue'),nav=read('../src/components/knowledge/KnowledgeNavigation.vue')
const executable=source=>{const script=parseSfc(source).descriptor.scriptSetup.content;return parse(script,{sourceType:'module'}).program.body.filter(n=>n.type!=='ImportDeclaration').map(n=>script.slice(n.start,n.end)).join('\n')}
const plain=value=>JSON.parse(JSON.stringify(value))
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no});return {promise,resolve,reject}}
const response=(items,revision=1)=>({ok:true,status:200,json:async()=>({success:true,data:{items,revision}})})
const child=(value,label=value)=>({id:'custom_'+value,label,value})
const entry=(id,source,children)=>({id,label:id,source,children})
const screenshot=[entry('equipment','equipment',['潜伏车','平衡重','翻曲车'].map(value=>child(value))),entry('maintenance','maintenance',[child('AGV','叉车故障'),child('工作站')]),entry('parts','parts',[child('轴承与轴承座','轴承手册')])]
function storeSubject(fetcher=async()=>response(screenshot)){
 let token='one',user={id:1,role:'admin'},cleared=0
 const redirects=[],calls=[]
 const state=helpers.createKnowledgeNavigationState({ref,getToken:()=>token,getUser:()=>user,clearSession:()=>{cleared++;token='';user=null},clientPlatform:()=> 'web',requestFetch:async(...args)=>{calls.push(args);return fetcher(...args)},location:{pathname:'/knowledge',search:'?library=equipment',assign:url=>redirects.push(url)}})
 return {state,calls,redirects,get cleared(){return cleared},switch:(nextToken,nextUser)=>{token=nextToken;user=nextUser}}
}
function pageSubject({library='equipment',app=false,requestFetch=async()=>response(screenshot),deps={}}={}){
 const mounts=[],events=new Map(),calls=[],route=ref({query:{library}})
 const context=vm.createContext({...helpers,...spare,ref,reactive,computed,watch,nextTick,clientPlatform:()=> 'web',clearSession(){},getToken:()=> 'one',getUser:()=>({id:1,role:'admin'}),
  createKnowledgeNavigationState:options=>helpers.createKnowledgeNavigationState({...options,requestFetch}),
  isAppSurface:()=>app,isKnowledgeAssistantPage:()=>false,useAppPullRefresh(){},useRouter:()=>({currentRoute:route,replace:async value=>{route.value=value}}),
  canEditAnyWorkshop:()=>true,userWorkshopCode:()=> 'raw_grain',isViewer:()=>false,onMounted:fn=>mounts.push(fn),onBeforeUnmount(){},onBeforeRouteLeave(){},
  window:{addEventListener:(name,fn)=>events.set(name,fn)},marked:{setOptions(){}},ElMessage:{warning:message=>calls.push(message),success:message=>calls.push(message)},ElMessageBox:{confirm:async()=>{}},FormData,Blob,
  getKnowledgeEntries:async()=>({data:[],total:0}),getKnowledgeStats:async()=>({data:{categories:[{category:'PLC程序'}]}}),getKnowledgeReferenceFacets:async()=>({data:{manufacturers:[]}}),
  getKnowledgeProcessStages:async()=>({data:[]}),getKnowledgeTags:async()=>({data:[]}),...deps})
 vm.runInContext(executable(page)+';this.s={navigation,form,editingId,editingCategory,categoryOptions,formCategorySource,createVisible,openCreate,openEdit,loadStats,applyLibrary,selectNavigation,assistantAuthChanged,filters,appEntries,appCategories,referenceFamilyOptions,libraryLabel,categoryDisplayLabel,navigationUpdated,loadStages,loadTags,loadManagerData,stageWorkshopCode,activeStages,stageRows,tagRows,tagSuggestions,formWorkshopChanged,optionState,removeTag,saveStage,submit,closeEditor,formStageAvailable,submitting,detail}',context)
 return {s:context.s,mount:async()=>{for(const run of mounts)await run()},events,calls}
}
function navSubject(navigation){
 const emits=[],context=vm.createContext({...helpers,ref,computed,watch,nextTick,defineProps:()=>({navigation,library:'equipment',canManage:true}),defineEmits:()=> (...args)=>emits.push(args),onMounted(){},onBeforeUnmount(){},spareDocumentFamilies:spare.spareDocumentFamilies,ElMessage:{success(){},warning(){}},ElMessageBox:{confirm:async()=>{}},crypto:{randomUUID:()=> 'unique'}})
 vm.runInContext(executable(nav)+';this.s={load,openManager,draft,save,items,managerVisible,selectChild}',context)
 return {s:context.s,emits}
}

test('screenshot custom categories use saved values, not old full defaults; stats never overwrite them',async()=>{
 const {s}=pageSubject();await s.openCreate()
 assert.deepEqual(plain(s.categoryOptions.value),['潜伏车','平衡重','翻曲车'].map(value=>({label:value,value})))
 assert.equal(s.form.category,'潜伏车');await s.loadStats();assert.equal(s.categoryOptions.value.some(item=>item.value==='PLC程序'),false)
})
test('real sidebar save instantly updates the parent editor without another GET or label-to-value migration',async()=>{
 let revision=1
 const {s}=pageSubject({requestFetch:async(_url,options)=>options.method==='GET'?response(screenshot):response(JSON.parse(options.body).items,++revision)})
 await s.openCreate();const sidebar=navSubject(s.navigation)
 await sidebar.s.openManager();sidebar.s.draft.value[0].children=[child('原分类','潜伏车别名')]
 await sidebar.s.save()
 assert.deepEqual(plain(s.categoryOptions.value),[{label:'潜伏车别名',value:'原分类'}])
 assert.equal(s.navigation.revision.value,2);assert.deepEqual(sidebar.emits,[['updated']])
 assert.equal(s.form.category,'潜伏车','saved navigation must not silently migrate a current draft')
})
test('aliases merge by source/value and active entry has label priority, never confusing parts families or fault categories',()=>{
 const items=[entry('a','equipment',[child('旧类别','别名A')]),entry('b','equipment',[child('旧类别','别名B'),child('另一类')]),...screenshot.slice(1)]
 assert.deepEqual(helpers.navigationCategoryOptions({items,source:'equipment',activeId:'b'}),[{label:'别名B',value:'旧类别'},{label:'另一类',value:'另一类'}])
 assert.deepEqual(helpers.navigationCategoryOptions({items,source:'parts',legacy:'轴承与轴承座'}),[{label:'备件资料',value:'备件资料'}])
 const faults=helpers.navigationCategoryOptions({items:[entry('m','maintenance',[child('非法故障'),child('AGV','叉车故障')])],source:'maintenance',legacy:'非法故障'})
 assert.deepEqual(faults,[{label:'叉车故障',value:'AGV'},{label:'工作站',value:'工作站'}])
})
test('only current removed document category remains compatible; no global old categories leak into new records',async()=>{
 const {s}=pageSubject();await s.navigation.load();await s.openEdit({id:3,category:'已移除分类',entryType:'document'})
 assert.equal(s.form.category,'已移除分类');assert.deepEqual(plain(s.categoryOptions.value).map(item=>item.value),['潜伏车','平衡重','翻曲车','已移除分类'])
 await s.openCreate();assert.deepEqual(plain(s.categoryOptions.value).map(item=>item.value),['潜伏车','平衡重','翻曲车'])
})
test('library and actual editor entryType independently scope options, including parts fixed category and fault/document switches',async()=>{
 for(const library of ['equipment','maintenance','parts']){
  const {s}=pageSubject({library});await s.openCreate()
  assert.equal(s.formCategorySource.value,library)
  s.form.entryType='fault';await nextTick();assert.deepEqual(plain(s.categoryOptions.value).map(item=>item.value),['AGV','工作站']);assert.ok(['AGV','工作站'].includes(s.form.category))
  s.form.entryType='document';await nextTick();assert.equal(s.formCategorySource.value,library==='parts'?'parts':'equipment')
  if(library==='parts')assert.equal(s.form.category,'备件资料')
 }
 const {s}=pageSubject({library:'parts'});await s.navigation.load();await s.openEdit({id:9,category:'潜伏车',entryType:'document'})
 assert.equal(s.formCategorySource.value,'equipment','actual edited record overrides surrounding parts library')
 await s.openEdit({id:10,category:'备件资料',entryType:'document'});assert.deepEqual(plain(s.categoryOptions.value),[{label:'备件资料',value:'备件资料'}])
})
test('mobile page with no mounted sidebar still loads navigation on mount and creates with saved categories',async()=>{
 let requests=0;const {s,mount}=pageSubject({app:true,requestFetch:async()=>{requests++;return response(screenshot)}})
 await mount();await s.openCreate();assert.equal(requests,1);assert.equal(s.form.category,'潜伏车')
})
test('load failure safely falls back, an intentional empty config does not resurrect defaults, retry recovers',async()=>{
 let fail=true;const {state}=storeSubject(async()=>{if(fail)throw Error('offline');return response([entry('equipment','equipment',[])])})
 await state.load();assert.match(state.error.value,/offline/);assert.equal(state.items.value,null)
 assert.ok(helpers.navigationCategoryOptions({items:state.items.value,source:'equipment'}).some(item=>item.value==='设备资料'))
 fail=false;await state.load();assert.deepEqual(helpers.navigationCategoryOptions({items:state.items.value,source:'equipment'}),[])
 const gate=deferred(),cached=storeSubject(async()=>gate.promise),one=cached.state.load(),two=cached.state.load();assert.equal(one,two);gate.resolve(response(screenshot));await one;assert.equal(cached.calls.length,1)
})
test('stale GET cannot override a newer saved config and failed reload retains last good config',async()=>{
 const gate=deferred();let fail=false
 const {state}=storeSubject(async(_url,options)=>{if(options.method==='PUT')return response([entry('equipment','equipment',[child('新分类')])],2);if(fail)throw Error('offline');return gate.promise})
 const old=state.load();await state.save({revision:1,items:[]});gate.resolve(response(screenshot));await old
 assert.equal(state.revision.value,2);assert.equal(state.items.value[0].children[0].value,'新分类')
 fail=true;await state.load();assert.equal(state.items.value[0].children[0].value,'新分类')
})
test('401 is handled even for non-JSON responses, while stale-account 401 never logs out the new user',async()=>{
 const a=storeSubject(async()=>({status:401,json:async()=>{throw Error('html')}}));await a.state.load()
 assert.equal(a.cleared,1);assert.match(a.redirects[0],/^\/login\?redirect=/);assert.equal(a.state.items.value,null)
 const gate=deferred(),b=storeSubject(()=>gate.promise),pending=b.state.load();b.switch('two',{id:2});gate.resolve({status:401});await pending
 assert.equal(b.cleared,0);assert.equal(b.redirects.length,0)
})
test('user changes, JSON-body delays, stale saves and disposed pages cannot publish old navigation',async()=>{
 for(const method of ['load','save']){
  const body=deferred(),a=storeSubject(async()=>({ok:true,status:200,json:()=>body.promise}))
  const pending=(method==='save'?a.state.save({revision:1,items:[]}):a.state.load()).catch(()=>{})
  await Promise.resolve();await Promise.resolve();a.switch('one',{id:2,role:'admin'});a.state.authChanged();body.resolve({success:true,data:{items:screenshot,revision:1}});await pending
  // authChanged starts a new GET for user 2; it may legitimately share the mock body.
  a.state.dispose();assert.equal(a.state.items.value,null)
 }
 const gate=deferred(),a=storeSubject(()=>gate.promise),pending=a.state.load();a.state.dispose();gate.resolve(response(screenshot));await pending;assert.equal(a.state.items.value,null)
})
test('a same-token account change during delayed JSON or a PUT cannot publish another account configuration',async()=>{
 for(const method of ['load','save']){
  const body=deferred(),a=storeSubject(async()=>({ok:true,status:200,json:()=>body.promise}))
  const pending=(method==='save'?a.state.save({revision:1,items:[]}):a.state.load()).catch(()=>{})
  await Promise.resolve();await Promise.resolve();a.switch('one',{id:2,role:'admin'})
  body.resolve({success:true,data:{items:screenshot,revision:8}});await pending
  assert.equal(a.state.items.value,null);assert.equal(a.state.revision.value,1);assert.equal(a.cleared,0)
 }
})
test('auth reset immediately clears open manager and old categories before a new response',async()=>{
 const {state}=storeSubject();await state.load();const sidebar=navSubject(state);await sidebar.s.openManager();assert.equal(sidebar.s.managerVisible.value,true)
 state.dispose();assert.equal(sidebar.s.managerVisible.value,false);assert.deepEqual(plain(sidebar.s.draft.value),[])
})
test('App navigation, filters and family aliases use configured entries/order/value, including zero-count categories and empty configs',async()=>{
 const {s}=pageSubject({app:true});await s.navigation.load()
 const custom=entry('second','equipment',[child('潜伏车','别名'),child('零记录','新分类')]);custom.label='现场设备'
 s.navigation.items.value=[custom,...s.navigation.items.value];s.navigation.activeId.value='second'
 assert.equal(s.appEntries.value[0].label,'现场设备');assert.equal(s.libraryLabel.value,'现场设备')
 assert.deepEqual(plain(s.appCategories.value),[{label:'别名',value:'潜伏车'},{label:'新分类',value:'零记录'}])
 assert.equal(s.categoryDisplayLabel('潜伏车'),'别名')
 assert.equal(s.categoryDisplayLabel('轴承与轴承座',{category:'备件资料',entryType:'document'}),'轴承手册')
 await s.selectNavigation({entryId:'parts',source:'parts',category:'',family:'轴承与轴承座'})
 assert.equal(s.filters.referenceFamily,'轴承与轴承座');assert.equal(s.filters.category,'');await s.openCreate();assert.equal(s.form.referenceMetadata.family,'轴承与轴承座')
 assert.deepEqual(plain(s.referenceFamilyOptions.value),[{label:'轴承手册',value:'轴承与轴承座'}])
 s.navigation.items.value=[];assert.deepEqual(plain(s.appEntries.value),[]);assert.deepEqual(plain(s.appCategories.value),[]);assert.deepEqual(plain(s.referenceFamilyOptions.value),[])
 assert.deepEqual(helpers.navigationEntryOptions({items:screenshot,libraries:{},ownFaultOnly:true}).map(item=>item.source),['maintenance'])
 assert.ok(helpers.navigationFilterOptions({items:null,source:'maintenance'}).some(item=>item.value==='AGV'))
 assert.deepEqual(helpers.navigationFilterOptions({items:null,source:'equipment',categories:[{category:'历史分类'}]}),[{label:'历史分类',value:'历史分类'}])
})
test('actual navigation saves preserve valid filters on rename/reorder, and reconcile removed categories, families and sources',async()=>{
 let loads=0,revision=1
 const {s}=pageSubject({deps:{getKnowledgeEntries:async()=>{loads++;return {data:[],total:0}}},requestFetch:async(_url,options)=>options.method==='GET'?response(screenshot):response(JSON.parse(options.body).items,++revision)})
 await s.navigation.load();s.navigation.activeId.value='equipment';s.filters.category='潜伏车'
 const sidebar=navSubject(s.navigation);await sidebar.s.openManager();sidebar.s.draft.value[0].children[0].label='改名';sidebar.s.draft.value.reverse();await sidebar.s.save();await s.navigationUpdated()
 assert.equal(s.filters.category,'潜伏车');assert.equal(loads,0);assert.equal(s.categoryDisplayLabel('潜伏车'),'改名')
 await sidebar.s.openManager();sidebar.s.draft.value.find(item=>item.source==='equipment').children=[];await sidebar.s.save();await s.navigationUpdated()
 assert.equal(s.filters.category,'');assert.equal(loads,1)
 await s.selectNavigation({entryId:'parts',source:'parts',category:'',family:'轴承与轴承座'})
 s.navigation.items.value=s.navigation.items.value.map(item=>item.source==='parts'?{...item,children:[]}:item);await s.navigationUpdated();assert.equal(s.filters.referenceFamily,'')
 s.navigation.items.value=s.navigation.items.value.filter(item=>item.source==='maintenance');await s.navigationUpdated();assert.equal(s.filters.library,'maintenance')
})
test('manager stage/tag refresh stays separate from editor, deletions and disabled stages update only the matching workshop editor',async()=>{
 let tags=[{id:'t',name:'可选',status:'active'}],stages=[{id:'s',name:'工序',status:'active'}]
 const {s,calls}=pageSubject({deps:{getKnowledgeTags:async(_manage,workshop)=>({data:workshop==='raw_grain'?tags:[{name:'他车间',status:'active'}]}),getKnowledgeProcessStages:async()=>({data:stages}),deleteKnowledgeTag:async()=>{tags=[]},updateKnowledgeProcessStage:async()=>{stages=[{id:'s',name:'工序',status:'disabled'}]},getKnowledgeStats:async()=>({data:{tags:['历史已删除'],categories:[]}})}})
 s.form.workshopCode='raw_grain';await Promise.all([s.loadStages(),s.loadTags()]);s.form.tagList=['可选','旧标签'];s.form.tags='可选,旧标签';s.form.processStage='工序'
 s.stageWorkshopCode.value='brewing';await s.loadManagerData();assert.deepEqual(plain(s.tagSuggestions.value),['可选']);assert.equal(s.tagRows.value[0].name,'他车间')
 s.stageWorkshopCode.value='raw_grain';await s.removeTag({id:'t'});assert.deepEqual(plain(s.tagSuggestions.value),[]);assert.deepEqual(plain(s.form.tagList),['可选','旧标签']);await s.loadStats();assert.deepEqual(plain(s.tagSuggestions.value),[])
 await s.saveStage({id:'s',name:'工序',enabled:false,sortOrder:100});assert.deepEqual(plain(s.activeStages.value),[]);assert.equal(s.stageRows.value[0].enabled,false);assert.equal(s.form.processStage,'工序')
 s.form.title='保留旧工序';s.form.category='设备资料';await s.submit();assert.match(calls.at(-1),/工序.*停用.*重新选择或清空/)
})
test('changing editor workshop immediately clears suggestions and rejects delayed responses from the old workshop',async()=>{
 const oldStages=deferred(),oldTags=deferred(),newStages=deferred(),newTags=deferred()
 const {s}=pageSubject({deps:{getKnowledgeProcessStages:(_m,w)=>w==='raw_grain'?oldStages.promise:newStages.promise,getKnowledgeTags:(_m,w)=>w==='raw_grain'?oldTags.promise:newTags.promise}})
 s.form.workshopCode='raw_grain';const old=Promise.all([s.loadStages(),s.loadTags()]);s.activeStages.value=[{name:'旧'}];s.tagSuggestions.value=['旧']
 s.form.workshopCode='brewing';const latest=s.formWorkshopChanged();assert.deepEqual(plain(s.activeStages.value),[]);assert.deepEqual(plain(s.tagSuggestions.value),[])
 newStages.resolve({data:[{name:'新工序',status:'active'}]});newTags.resolve({data:[{name:'新标签',status:'active'}]});await latest
 oldStages.resolve({data:[{name:'旧工序',status:'active'}]});oldTags.resolve({data:[{name:'旧标签',status:'active'}]});await old
 assert.equal(s.activeStages.value[0].name,'新工序');assert.deepEqual(plain(s.tagSuggestions.value),['新标签'])
})
test('four option request channels reject superseded, cross-session, disposed and failed responses independently',async()=>{
 for(const kind of ['Stages','Tags'])for(const manage of [false,true]){
  let session='one',disposed=false,workshop='raw_grain';const pending=[],published=[]
  const fetcher=()=>{const task=deferred();pending.push(task);return task.promise}
  const state=helpers.createKnowledgeOptionState({getSession:()=>session,isDisposed:()=>disposed,editorWorkshop:()=>workshop,managerWorkshop:()=>workshop,fetchStages:fetcher,fetchTags:fetcher,publishStages:(rows,m)=>published.push([rows,m]),publishTags:(rows,m)=>published.push([rows,m])})
  const old=state.load(kind,manage,workshop),next=state.load(kind,manage,workshop);pending[1].resolve({data:['new']});await next;pending[0].resolve({data:['old']});await old;assert.deepEqual(published.at(-1),[['new'],manage])
  const account=state.load(kind,manage,workshop);session='two';pending[2].resolve({data:['other account']});await account;assert.deepEqual(published.at(-1),[[],manage])
  const closing=state.load(kind,manage,workshop);disposed=true;pending[3].reject(Error('old failure'));await closing;assert.deepEqual(published.at(-1),[[],manage])
  disposed=false;const failure=state.load(kind,manage,workshop);pending[4].reject(Error('current failure'));await assert.rejects(failure,/current failure/);assert.deepEqual(published.at(-1),[[],manage])
 }
})
test('late editor option loads cannot reopen after auth reset or repopulate a closed create editor',async()=>{
 const delayed=deferred(),{s}=pageSubject({deps:{getKnowledgeProcessStages:()=>delayed.promise,getKnowledgeTags:()=>delayed.promise}})
 const editing=s.openEdit({id:1,entryType:'document',category:'设备资料',workshopCode:'raw_grain'});s.assistantAuthChanged();delayed.resolve({data:[{name:'旧账号',status:'active'}]});await editing;assert.equal(s.createVisible.value,false);assert.deepEqual(plain(s.activeStages.value),[])
 const another=deferred(),other=pageSubject({deps:{getKnowledgeProcessStages:()=>another.promise,getKnowledgeTags:()=>another.promise}}).s
 await other.navigation.load();other.filters.workshopCode='raw_grain';const creating=other.openCreate();await Promise.resolve();assert.equal(other.createVisible.value,true);await other.closeEditor();another.resolve({data:[{name:'已关闭',status:'active'}]});await creating;assert.deepEqual(plain(other.tagSuggestions.value),[])
})
test('stage availability matches backend qu_making fault normalization and document legacy alias without loosening other workshops',()=>{
 const {s}=pageSubject();s.form.workshopCode='qu_making';s.form.entryType='fault';s.form.processStage='已停用旧名称';assert.equal(s.formStageAvailable(),true)
 s.form.entryType='document';for(const stage of ['AGV','工作站','AGV运维']){s.form.processStage=stage;assert.equal(s.formStageAvailable(),true)}
 s.form.processStage='其他工序';assert.equal(s.formStageAvailable(),false);s.form.workshopCode='brewing';s.form.processStage='AGV';assert.equal(s.formStageAvailable(),false)
 s.activeStages.value=[{name:'AGV'}];assert.equal(s.formStageAvailable(),true)
})
test('in-flight saves block editor replacement, and a stale account response cannot toast, reload or overwrite another editor',async()=>{
 let user={id:1,role:'admin'},loads=0;const task=deferred(),{s,calls}=pageSubject({deps:{getUser:()=>user,createKnowledgeEntry:()=>task.promise,getKnowledgeEntries:async()=>{loads++;return {data:[]}}}})
 Object.assign(s.form,{workshopCode:'raw_grain',entryType:'fault',category:'AGV',title:'正在保存',faultSymptom:'现象',solution:'措施'})
 const saving=s.submit();assert.equal(s.submitting.value,true);await s.openEdit({id:999,title:'不该打开'});await s.openCreate();assert.equal(s.form.title,'正在保存');assert.equal(s.editingId.value,'')
 user={id:2,role:'admin'};s.assistantAuthChanged();task.resolve({msg:'不该提示成功'});await saving;assert.equal(s.createVisible.value,false);assert.equal(s.submitting.value,false);assert.equal(loads,0);assert.equal(s.detail.value,null);assert.ok(!calls.includes('不该提示成功'))
})
test('detail template removes document information/CSS/component while preserving fault-only fields, attachment and all actions',()=>{
 const {descriptor}=parseSfc(page),template=descriptor.template.content
 const detail=template.slice(template.indexOf('v-model="detailVisible"'),template.indexOf('<KnowledgeFaultEditor'))
 assert.doesNotMatch(page,/detail-information|SpareDocumentInfo/)
 assert.match(detail,/<details v-if="detail.entryType==='fault'" class="fault-information">/)
 for(const marker of ['detail.faultSymptom','detail.faultCause','detail.solution','detail.preventiveAction','detail.equipmentName','detail.category','openPreview(detail)','download(detail)','command="history"','openEdit(detail)','openAssistant(detail)'])assert.ok(detail.includes(marker),marker)
 assert.match(template,/<el-option v-for="item in categoryOptions" :key="item.value" :label="item.label" :value="item.value"/)
 assert.match(template,/:navigation="navigation"/)
 for(const source of [page,nav])assert.ok(compileScript(parseSfc(source).descriptor,{id:'detail-category',inlineTemplate:true}).content)
})
