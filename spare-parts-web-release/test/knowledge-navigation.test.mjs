import * as navigationHelpers from '../src/utils/knowledge-navigation-state.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import {parse} from '@babel/parser'
import {parse as parseSfc,compileScript} from '@vue/compiler-sfc'
import {ref,computed,watch,nextTick} from 'vue'
const source=fs.readFileSync(new URL('../src/components/knowledge/KnowledgeNavigation.vue',import.meta.url),'utf8')
const {descriptor,errors}=parseSfc(source)
const script=descriptor.scriptSetup.content
const ast=parse(script,{sourceType:'module'})
const code=ast.program.body.filter(n=>n.type!=='ImportDeclaration').map(n=>script.slice(n.start,n.end)).join('\n')
function subject({admin=true,configure=false,failSave=false,ownFaultOnly=false,initialItems,confirm=async()=>{},editor=null}={}){
 const calls=[],emits=[],listeners={},warnings=[]
 let token='session',config={revision:1,items:initialItems||[{id:'equipment',label:'设备资料',source:'equipment',children:[{id:'custom_a',label:'设备资料',value:'设备资料'}]}]}
 const c=vm.createContext({...navigationHelpers,clientPlatform:()=>'web',clearSession(){},ref,computed,watch,nextTick,crypto:{randomUUID:()=>String(Math.random()).slice(2)},defineProps:()=>({library:'equipment',category:'',family:'',counts:[],views:0,canManage:admin,canConfigure:configure,ownFaultOnly}),defineEmits:()=> (...args)=>emits.push(args),getUser:()=>({id:1}),createKnowledgeNavigationState:options=>navigationHelpers.createKnowledgeNavigationState({...options,requestFetch:(...args)=>c.fetch(...args)}),getToken:()=>token,clearSession:()=>{},clientPlatform:()=> 'web',spareDocumentFamilies:['轴承与轴承座','气动元件'],ElMessage:{success:()=>{},warning:message=>warnings.push(message)},ElMessageBox:{confirm},onMounted:fn=>listeners.mount=fn,onBeforeUnmount:fn=>listeners.unmount=fn,fetch:async(url,options)=>{calls.push({url,options});if(options.method==='PUT'){if(failSave)return {ok:false,status:409,json:async()=>({success:false,msg:'配置已变化，请重新加载'})};const body=JSON.parse(options.body);config={...body,revision:body.revision+1}}return {ok:true,status:200,json:async()=>({success:true,data:structuredClone(config)})}}})
 vm.runInContext(code+';globalThis.s={items,revision,draft,activeId,error,saveError,saving,managerVisible,managerTab,filterSettings,editorRoot,validationErrors,fieldError,updateChildLabel,updateChildValue,move,reloadDraft,openManager,save,load,addEntry,addChild,removeEntry,removeChild,selectEntry,selectChild,visibleItems,beforeClose}',c)
 c.s.editorRoot.value=editor
 return {s:c.s,calls,emits,listeners,warnings}
}
test('navigation SFC compiles and only system admins receive management controls',()=>{assert.deepEqual(errors,[]);assert.ok(compileScript(descriptor,{id:'test',inlineTemplate:true}).content);assert.match(descriptor.template.content,/v-if="\(canManage \|\| canConfigure\) && !compact"/);assert.match(descriptor.template.content,/v-if="canManage" label="入口与分类"/);assert.match(fs.readFileSync(new URL('../src/views/Knowledge.vue',import.meta.url),'utf8'),/:can-manage="isAdmin"/)})
test('admin adds, edits and removes entries and children, then saves persisted configuration',async()=>{const {s,calls}=subject();await s.load();await s.openManager();s.addEntry();const entry=s.draft.value[1];entry.label='新设备入口';s.addChild(entry);entry.children[0].label='安全文件';entry.children[0].value='安全规范';await s.save();assert.equal(s.items.value[1].label,'新设备入口');assert.equal(s.revision.value,2);await s.openManager();await s.removeChild(s.draft.value[1],0);await s.removeEntry(0);await s.save();assert.equal(s.items.value.length,1);assert.equal(s.items.value[0].children.length,0);assert.equal(calls.filter(c=>c.options.method==='PUT').length,2)})
test('non-admin cannot open, mutate or save manager even through direct handler calls',async()=>{const {s,calls}=subject({admin:false});await s.load();await s.openManager();const item=s.items.value[0],child=item.children[0];s.updateChildLabel(item,child,'越权名称');s.updateChildValue(child,'越权值');s.addChild(item);s.addEntry();s.move(s.items.value,0,1);await s.removeChild(item,0);await s.removeEntry(0);await s.save();assert.equal(item.children.length,1);assert.equal(child.label,'设备资料');assert.equal(child.value,'设备资料');assert.equal(s.managerVisible.value,false);assert.equal(calls.filter(c=>c.options.method==='PUT').length,0)})
test('workshop editor can manage options but cannot mutate global navigation',async()=>{const {s,calls,emits}=subject({admin:false,configure:true});await s.load();await s.openManager();assert.equal(s.managerVisible.value,true);assert.equal(s.managerTab.value,'options');assert.deepEqual(emits[0],['configure']);s.addEntry();s.addChild(s.draft.value[0]);await s.save();assert.equal(s.draft.value.length,1);assert.equal(s.draft.value[0].children.length,1);assert.equal(calls.filter(c=>c.options.method==='PUT').length,0)})
test('merged options retain editor bindings without a second dialog or fixed category display',()=>{const parent=fs.readFileSync(new URL('../src/views/Knowledge.vue',import.meta.url),'utf8');assert.match(parent,/<template #options>/);assert.match(parent,/@configure="loadNavigationOptions"/);assert.ok(!parent.includes('v-model="stageVisible"'));assert.ok(!parent.includes('openStageManager'));assert.match(parent,/<template v-if="stageWorkshopCode!=='qu_making'">/);assert.ok(!parent.includes('v-for="item in maintenanceCategories" :key="item" effect="plain"'))})
test('conflict keeps unsaved draft and does not overwrite persisted navigation',async()=>{const {s}=subject({failSave:true});await s.load();await s.openManager();s.draft.value[0].label='新名字';await s.save();assert.match(s.saveError.value,/配置已变化/);assert.equal(s.items.value[0].label,'设备资料');assert.equal(s.draft.value[0].label,'新名字');assert.equal(s.managerVisible.value,true);assert.equal(s.saving.value,false)})
test('child display rename retains actual query value; cannot remove final entry',async()=>{const {s,emits}=subject();await s.load();await s.openManager();s.updateChildLabel(s.draft.value[0],s.draft.value[0].children[0],'新的显示名');await s.save();s.selectChild(s.items.value[0],s.items.value[0].children[0]);assert.equal(emits[1][1].category,'设备资料');await s.openManager();await s.removeEntry(0);assert.equal(s.draft.value.length,1)})

test('compact editor has one labeled primary child field, closed global filter settings and no long help',async()=>{
 const {s}=subject();await s.load();await s.openManager()
 assert.equal(s.filterSettings.value,false)
 const template=descriptor.template.content
 assert.doesNotMatch(template,/el-alert|navigation-help/)
 assert.match(template,/active-text="筛选设置" aria-label="筛选设置"/)
 assert.match(template,/<el-form-item label="分类名称"/)
 assert.match(template,/<el-form-item v-if="filterSettings"/)
 assert.match(template,/实际检索分类/)
 assert.match(template,/<slot name="options"/)
})

test('teleported manager keeps its footer inside short and mobile viewports with a scrollable body',()=>{
 assert.match(descriptor.template.content,/class="knowledge-navigation-manager" top="3vh"/)
 const css=descriptor.styles.map(style=>style.content).join('\n')
 assert.match(css,/:global\(body \.el-dialog\.knowledge-navigation-manager\)\{[^}]*max-height:94vh!important;max-height:94dvh!important;[^}]*margin:3vh auto!important;\s*margin:3dvh auto!important/)
 assert.match(css,/:global\(body \.knowledge-navigation-manager>\.el-dialog__body\)\{[^}]*flex:1 1 auto;min-height:0!important;max-height:none!important;overflow-y:auto!important/)
 assert.match(css,/:global\(body \.knowledge-navigation-manager>\.el-dialog__footer\)\{flex-shrink:0\}/)
})

test('screenshot regression: editing actual values replaces equal default labels instead of duplicating 设备资料',async()=>{
 const children=['潜伏车','平衡重','翻曲车','AGV相关'].map((value,index)=>({id:`custom_screenshot_${index}`,label:'设备资料',value:'设备资料'}))
 const {s,calls}=subject({initialItems:[{id:'equipment',label:'设备资料',source:'equipment',children}]})
 await s.load();await s.openManager()
 const names=['潜伏车','平衡重','翻曲车','AGV相关']
 s.draft.value[0].children.forEach((child,index)=>s.updateChildValue(child,names[index]))
 assert.deepEqual(Array.from(s.draft.value[0].children,child=>child.label),names)
 assert.equal(s.validationErrors.value.length,0)
 await s.save();assert.equal(calls.filter(call=>call.options.method==='PUT').length,1)
})

test('actual value edits sync only blank or still-equal labels and never clobber an alias',async()=>{
 const {s}=subject();await s.load();await s.openManager()
 const child=s.draft.value[0].children[0]
 s.updateChildValue(child,'潜伏车');assert.equal(child.label,'潜伏车')
 s.updateChildValue(child,'平衡重');assert.equal(child.label,'平衡重')
 s.updateChildLabel(s.draft.value[0],child,'叉车资料')
 s.updateChildValue(child,'翻曲车');assert.equal(child.label,'叉车资料')
 child.label='  ';s.updateChildValue(child,'AGV相关');assert.equal(child.label,'AGV相关')
})

test('existing saved aliases retain exact binding on rename and opening/saving never migrates data',async()=>{
 const child={id:'custom_alias',label:'叉车资料',value:'设备资料'}
 const {s,calls}=subject({initialItems:[{id:'equipment',label:'设备资料',source:'equipment',children:[child]}]})
 await s.load();await s.openManager();assert.equal(s.draft.value[0].children[0].value,'设备资料')
 await s.save();assert.deepEqual(JSON.parse(calls.at(-1).options.body).items[0].children[0],child)
 await s.openManager();s.updateChildLabel(s.draft.value[0],s.draft.value[0].children[0],'潜伏车')
 assert.equal(s.draft.value[0].children[0].value,'设备资料')
})

test('unsaved new labels follow typing until actual binding is explicitly customized',async()=>{
 const {s,calls}=subject();await s.load();await s.openManager();const entry=s.draft.value[0]
 s.addChild(entry);const child=entry.children.at(-1)
 s.updateChildLabel(entry,child,'潜伏车');assert.equal(child.value,'潜伏车')
 s.updateChildLabel(entry,child,'平衡重');assert.equal(child.value,'平衡重')
 s.updateChildValue(child,'原分类');assert.equal(child.label,'原分类')
 s.updateChildLabel(entry,child,'显示别名');assert.equal(child.value,'原分类')
 await s.save();assert.equal(JSON.parse(calls.at(-1).options.body).items[0].children.at(-1).value,'原分类')
 await s.openManager();const saved=s.draft.value[0].children.at(-1)
 s.updateChildLabel(s.draft.value[0],saved,'再次改名');assert.equal(saved.value,'原分类')
})

test('duplicate names and actual values are inline row errors and cannot reach PUT',async()=>{
 const {s,calls}=subject();await s.load();await s.openManager();const entry=s.draft.value[0]
 s.addEntry();s.draft.value[1].label=' 设备资料 '
 s.addChild(entry);const child=entry.children.at(-1);child.label=' 设备资料 ';child.value='设备资料'
 await s.save()
 assert.match(s.fieldError(entry.id,'label'),/重复/)
 assert.match(s.fieldError(child.id,'label'),/重复/)
 assert.match(s.fieldError(child.id,'value'),/重复/)
 assert.match(s.saveError.value,/标红/)
 assert.equal(calls.filter(call=>call.options.method==='PUT').length,0)
 assert.equal(s.managerVisible.value,true)
})

test('required and invalid filters are caught locally, hidden invalid values open settings and focus safely',async()=>{
 const focused=[]
 const editor={querySelector:selector=>{focused.push(selector);return {scrollIntoView:()=>focused.push('scroll'),querySelector:()=>({focus:()=>focused.push('focus')})}}}
 const {s,calls}=subject({editor});await s.load();await s.openManager();const child=s.draft.value[0].children[0]
 child.value='';await s.save();assert.match(s.fieldError(child.id,'value'),/不能为空/)
 assert.equal(s.filterSettings.value,true);assert.ok(focused.includes('focus'))
 child.label='';await s.save();assert.match(s.fieldError(child.id,'label'),/不能为空/)
 child.label='正常';child.value=' 设备资料 ';await s.save();assert.match(s.fieldError(child.id,'value'),/首尾空格/)
 child.value='备件资料';await s.save();assert.match(s.fieldError(child.id,'value'),/不能使用/)
 child.value='x\u0000';await s.save();assert.match(s.fieldError(child.id,'value'),/控制字符/)
 child.value='x'.repeat(81);await s.save();assert.match(s.fieldError(child.id,'value'),/80字符/)
 assert.equal(calls.filter(call=>call.options.method==='PUT').length,0)
})

test('label trimming matches server without silently rewriting exact query bindings',async()=>{
 const {s,calls}=subject();await s.load();await s.openManager()
 s.draft.value[0].label=' 设备资料 ';s.draft.value[0].children[0].label=' 别名 '
 await s.save();const item=JSON.parse(calls.at(-1).options.body).items[0]
 assert.equal(item.label,'设备资料');assert.equal(item.children[0].label,'别名');assert.equal(item.children[0].value,'设备资料')
})

test('repeated adds create unique valid labels and values; parts exhaust without inventing a family',async()=>{
 const {s,warnings}=subject();await s.load();await s.openManager();s.addEntry();s.addEntry()
 assert.equal(new Set(s.draft.value.map(item=>item.label)).size,3)
 const entry=s.draft.value[1];s.addChild(entry);s.addChild(entry);s.addChild(entry)
 assert.equal(new Set(entry.children.map(child=>child.label)).size,3)
 assert.equal(new Set(entry.children.map(child=>child.value)).size,3)
 const parts=s.draft.value[2];parts.source='parts';s.addChild(parts);s.addChild(parts);s.addChild(parts)
 assert.deepEqual(Array.from(parts.children,child=>child.value),['轴承与轴承座','气动元件'])
 assert.match(warnings.at(-1),/全部添加/)
 assert.equal(s.validationErrors.value.length,0)
 parts.children[0].value='无效类别';await s.save();assert.match(s.fieldError(parts.children[0].id,'value'),/有效的部件类别/)
})

test('dirty close protects label, advanced binding, new rows, source, delete and order edits',async()=>{
 const mutations=[s=>s.updateChildLabel(s.draft.value[0],s.draft.value[0].children[0],'别名'),s=>s.updateChildValue(s.draft.value[0].children[0],'潜伏车'),s=>s.addEntry(),s=>s.addChild(s.draft.value[0]),s=>{s.draft.value[0].source='maintenance'},s=>{s.draft.value[0].children=[]},s=>s.move(s.draft.value,0,1)]
 for(const mutate of mutations){
  let prompted=0,closed=false
  const {s}=subject({confirm:async()=>{prompted++;throw new Error('cancel')},initialItems:[{id:'equipment',label:'设备资料',source:'equipment',children:[{id:'custom_a',label:'设备资料',value:'设备资料'}]},{id:'custom_other',label:'其他入口',source:'equipment',children:[]}]})
  await s.load();await s.openManager();mutate(s);await s.beforeClose(()=>closed=true)
  assert.equal(prompted,1);assert.equal(closed,false)
 }
})

test('own-fault filter and selection continue using exact underlying values',async()=>{
 const {s,emits}=subject({ownFaultOnly:true,initialItems:[{id:'equipment',label:'设备资料',source:'equipment',children:[]},{id:'maintenance',label:'维保',source:'maintenance',children:[{id:'custom_agv',label:'潜伏车',value:'AGV'}]}]})
 await s.load();assert.equal(s.visibleItems.value.length,1);assert.equal(s.visibleItems.value[0].id,'maintenance')
 s.selectChild(s.visibleItems.value[0],s.visibleItems.value[0].children[0]);assert.equal(emits.at(-1)[1].category,'AGV')
})
