<template>
  <section class="knowledge-navigation" :class="{'is-compact':compact}" aria-label="知识入口">
    <div v-if="(canManage || canConfigure) && !compact" class="navigation-heading"><strong>知识分类</strong><el-button text @click="openManager">管理入口</el-button></div>
    <p v-if="error" class="navigation-error" role="alert">{{error}} <el-button text @click="load">重试</el-button></p>
    <nav class="knowledge-library-navigator" aria-label="知识资料库">
      <div v-for="item in visibleItems" :key="item.id" class="knowledge-library-group" :class="{'is-open':activeId===item.id}">
        <button type="button" class="knowledge-library-button" :aria-expanded="expanded && activeId===item.id" @click="selectEntry(item)"><span aria-hidden="true">{{expanded&&activeId===item.id?'⌄':'›'}}</span><span>{{item.label}}</span></button>
        <div v-if="expanded && activeId===item.id" class="knowledge-library-children">
          <button v-for="child in item.children" :key="child.id" type="button" class="knowledge-category-button" :aria-pressed="(item.source==='parts'?family:category)===child.value" @click="selectChild(item,child)"><span>{{child.label}}</span><b v-if="item.source!=='parts'">{{counts.find(row=>row.category===child.value)?.total||0}}</b></button>
          <p v-if="!item.children.length && canManage && !compact" class="navigation-empty">暂无下级分类，可在管理入口中新增</p>
        </div>
      </div>
    </nav>
    <div v-if="!compact" class="sidebar-foot">累计查阅 {{views}} 次</div>
    <el-dialog v-model="managerVisible" class="knowledge-navigation-manager" top="3vh" title="知识库管理" width="min(880px,96vw)" :close-on-click-modal="false" :before-close="beforeClose" :close-on-press-escape="!saving" :show-close="!saving" append-to-body>
      <el-tabs v-model="managerTab" @tab-change="tab=>{if(tab==='options')emit('configure')}"><el-tab-pane v-if="canManage" label="入口与分类" name="navigation"/><el-tab-pane v-if="canConfigure" label="工序与标签" name="options"/></el-tabs>
      <section v-if="managerTab==='navigation' && canManage">
      <div class="navigation-manager-tools"><el-button type="primary" plain :disabled="saving" @click="addEntry">新增入口</el-button><el-button :disabled="saving" @click="reloadDraft">重新加载</el-button><el-switch v-model="filterSettings" active-text="筛选设置" aria-label="筛选设置" :disabled="saving"/></div>
      <div ref="editorRoot">
      <el-form :disabled="saving" label-position="left" size="small">
        <section v-for="(item,index) in draft" :key="item.id" class="navigation-editor-entry">
          <div class="navigation-entry-fields">
            <el-form-item label="入口名称" :error="fieldError(item.id,'label')" :data-field="item.id+'-label'"><el-input v-model="item.label" maxlength="80" aria-label="入口名称" placeholder="入口名称"/></el-form-item>
            <el-form-item label="资料类型"><el-select v-model="item.source" aria-label="资料类型" :disabled="['maintenance','equipment','parts'].includes(item.id)" @change="item.children=[]"><el-option label="维保 / 故障知识" value="maintenance"/><el-option label="设备文档" value="equipment"/><el-option label="备件资料" value="parts"/></el-select></el-form-item>
            <div class="navigation-row-actions"><el-button :disabled="index===0" @click="move(draft,index,-1)">上移</el-button><el-button :disabled="index===draft.length-1" @click="move(draft,index,1)">下移</el-button><el-button type="danger" text @click="removeEntry(index)">删除入口</el-button></div>
          </div>
          <div v-for="(child,childIndex) in item.children" :key="child.id" class="navigation-child-fields" :class="{'show-filters':filterSettings}">
            <el-form-item label="分类名称" :error="fieldError(child.id,'label')" :data-field="child.id+'-label'"><el-input :model-value="child.label" @update:model-value="value=>updateChildLabel(item,child,value)" maxlength="80" aria-label="分类名称" placeholder="分类名称"/></el-form-item>
            <el-form-item v-if="filterSettings" :label="item.source==='parts'?'实际部件类别':'实际检索分类'" :error="fieldError(child.id,'value')" :data-field="child.id+'-value'">
              <el-select v-if="item.source==='parts'" :model-value="child.value" @update:model-value="value=>updateChildValue(child,value)" aria-label="实际部件类别"><el-option v-for="value in spareDocumentFamilies" :key="value" :value="value" :label="value"/></el-select>
              <el-select v-else-if="item.source==='maintenance'" :model-value="child.value" @update:model-value="value=>updateChildValue(child,value)" filterable allow-create default-first-option aria-label="实际检索分类"><el-option v-for="value in ['AGV','工作站']" :key="value" :value="value" :label="value"/></el-select>
              <el-input v-else :model-value="child.value" @update:model-value="value=>updateChildValue(child,value)" maxlength="80" aria-label="实际检索分类" placeholder="与资料中的分类一致"/>
            </el-form-item>
            <div class="navigation-row-actions"><el-button :disabled="childIndex===0" @click="move(item.children,childIndex,-1)">上移</el-button><el-button :disabled="childIndex===item.children.length-1" @click="move(item.children,childIndex,1)">下移</el-button><el-button type="danger" text @click="removeChild(item,childIndex)">删除</el-button></div>
            <p v-if="!filterSettings && fieldError(child.id,'value')" class="navigation-row-error" role="alert">{{fieldError(child.id,'value')}}（筛选设置）</p>
          </div>
          <el-button text type="primary" @click="addChild(item)">＋ 新增分类</el-button>
          <span v-if="item.source==='parts' && !unusedFamily(item)" class="navigation-exhausted">部件类别已全部添加</span>
        </section>
      </el-form>
      </div>
      <p v-if="saveError" role="alert" class="navigation-error">{{saveError}}</p>
      </section>
      <section v-if="managerTab==='options' && canConfigure"><slot name="options"/></section>
      <template #footer><el-button :disabled="saving" @click="beforeClose(()=>managerVisible=false)">关闭</el-button><el-button v-if="managerTab==='navigation' && canManage" type="primary" :loading="saving" @click="save">保存入口与分类</el-button></template>
    </el-dialog>
  </section>
</template>

<script setup>
import {ref,computed,watch,nextTick,onMounted,onBeforeUnmount} from 'vue'
import {ElMessage,ElMessageBox} from 'element-plus'
import {getToken,getUser,clearSession} from '../../auth'
import {clientPlatform} from '../../utils/client-platform.mjs'
import {spareDocumentFamilies} from '../../utils/spare-documents.mjs'
import {createKnowledgeNavigationState} from '../../utils/knowledge-navigation-state.mjs'
const props=defineProps({navigation:Object,library:String,category:String,family:String,counts:{type:Array,default:()=>[]},views:Number,canManage:Boolean,canConfigure:Boolean,compact:Boolean,ownFaultOnly:Boolean})
const emit=defineEmits(['select','updated','configure'])
const managerTab=ref('navigation')
const navigation=props.navigation||createKnowledgeNavigationState({ref,getToken,getUser,clearSession,clientPlatform})
const {items,revision,activeId,error}=navigation
const expanded=ref(true),managerVisible=ref(false),draft=ref([]),saving=ref(false),saveError=ref('')
const filterSettings=ref(false),editorRoot=ref(null)
// Draft-only linking: saved labels are aliases, never a migration instruction.
const linkedChildren=new Set()
let disposed=false,baseline=''
const trimmed=value=>typeof value==='string'?value.trim():''
const controlCharacters=/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u
const validationErrors=computed(()=>{
  const errors=[]
  const add=(row,field,message)=>errors.push({id:row.id,field,message})
  function checkText(row,field,name){
    const raw=row[field]
    if(!trimmed(raw))add(row,field,`${name}不能为空`)
    else if(raw.length>80||controlCharacters.test(raw))add(row,field,`${name}限80字符，不能包含控制字符`)
  }
  function duplicates(rows,field,name){
    const counts=new Map()
    for(const row of rows){const value=trimmed(row[field]);if(value)counts.set(value,(counts.get(value)||0)+1)}
    for(const row of rows)if(counts.get(trimmed(row[field]))>1)add(row,field,`${name}重复，请修改`)
  }
  duplicates(draft.value,'label','入口名称')
  for(const item of draft.value){
    checkText(item,'label','入口名称')
    duplicates(item.children,'label','分类名称');duplicates(item.children,'value','实际筛选值')
    for(const child of item.children){
      checkText(child,'label','分类名称');checkText(child,'value','实际筛选值')
      const value=trimmed(child.value)
      if(value && value!==child.value)add(child,'value','实际筛选值不能含首尾空格')
      if(value && (item.source==='parts'?!spareDocumentFamilies.includes(value):value==='备件资料'))add(child,'value',item.source==='parts'?'请选择有效的部件类别':'此资料类型不能使用“备件资料”筛选值')
    }
  }
  return errors
})
const fieldError=(rowId,field)=>validationErrors.value.filter(error=>error.id===rowId&&error.field===field).map(error=>error.message).join('；')
function updateChildLabel(item,child,value){
  if(!props.canManage||saving.value)return
  child.label=value
  if(item.source!=='parts'&&linkedChildren.has(child.id))child.value=value
}
function updateChildValue(child,value){
  if(!props.canManage||saving.value)return
  const previous=child.value
  if(!trimmed(child.label)||child.label===previous)child.label=value
  child.value=value;linkedChildren.delete(child.id)
}
function uniqueName(base,used){let name=base,index=2;while(used.has(name))name=`${base}${index++}`;return name}
const unusedFamily=item=>spareDocumentFamilies.find(value=>!item.children.some(child=>trimmed(child.value)===value))
const visibleItems=computed(()=>props.ownFaultOnly?(items.value||[]).filter(item=>item.source==='maintenance'):(items.value||[]))
const clone=value=>JSON.parse(JSON.stringify(value))
const id=()=> 'custom_'+crypto.randomUUID().replaceAll('-','')
function syncActive(){if(!visibleItems.value.some(item=>item.id===activeId.value&&item.source===props.library))activeId.value=visibleItems.value.find(item=>item.source===props.library)?.id||''}
watch(()=>props.library,syncActive)
watch(items,value=>{syncActive();if(!value){managerVisible.value=false;draft.value=[];baseline='';saveError.value='';linkedChildren.clear()}},{flush:'sync'})
async function load(){await navigation.load();if(!disposed)syncActive()}
function selectEntry(item){
  if(activeId.value===item.id&&props.library===item.source){if(props.category||props.family){expanded.value=true;emit('select',{entryId:item.id,source:item.source,category:'',family:''})}else expanded.value=!expanded.value;return}
  activeId.value=item.id;expanded.value=true;emit('select',{entryId:item.id,source:item.source,category:'',family:''})
}
function selectChild(item,child){emit('select',{entryId:item.id,source:item.source,category:item.source==='parts'?'':child.value,family:item.source==='parts'?child.value:''})}
function resetDraft(){draft.value=clone(items.value||[]);baseline=JSON.stringify(draft.value);saveError.value='';filterSettings.value=false;linkedChildren.clear()}
async function openManager(){if(!props.canManage&&!props.canConfigure)return;managerTab.value=props.canManage?'navigation':'options';resetDraft();managerVisible.value=true;if(managerTab.value==='options')emit('configure')}
async function beforeClose(done){if(saving.value)return;if(JSON.stringify(draft.value)!==baseline){try{await ElMessageBox.confirm('入口配置尚未保存，是否放弃本次修改？','尚未保存',{confirmButtonText:'放弃修改',cancelButtonText:'继续编辑',type:'warning'})}catch{return}}done()}
async function reloadDraft(){if(JSON.stringify(draft.value)!==baseline){try{await ElMessageBox.confirm('重新加载会放弃本次未保存修改，是否继续？','重新加载',{type:'warning'})}catch{return}}await load();if(!error.value)resetDraft()}
function move(rows,index,delta){if(!props.canManage||saving.value||index<0||index>=rows.length||index+delta<0||index+delta>=rows.length)return;const [row]=rows.splice(index,1);rows.splice(index+delta,0,row)}
function addEntry(){if(!props.canManage||saving.value)return;draft.value.push({id:id(),label:uniqueName('设备资料',new Set(draft.value.map(item=>trimmed(item.label)))),source:'equipment',children:[]})}
function addChild(item){
  if(!props.canManage||saving.value)return
  const value=item.source==='parts'?unusedFamily(item):uniqueName('新分类',new Set(item.children.flatMap(child=>[trimmed(child.label),trimmed(child.value)])))
  if(!value)return ElMessage.warning('部件类别已全部添加，请编辑已有分类')
  const child={id:id(),label:uniqueName(value,new Set(item.children.map(child=>trimmed(child.label)))),value}
  item.children.push(child)
  if(item.source!=='parts')linkedChildren.add(child.id)
}
async function removeEntry(index){if(!props.canManage)return;if(draft.value.length<=1)return ElMessage.warning('至少保留一个入口');try{await ElMessageBox.confirm('只移除该入口及其下级导航，知识正文和附件不会删除。保存后生效。','删除入口',{type:'warning'});draft.value.splice(index,1)}catch{}}
async function removeChild(item,index){if(!props.canManage)return;try{await ElMessageBox.confirm('只移除分类导航，不修改或删除原知识。保存后生效。','删除分类',{type:'warning'});item.children.splice(index,1)}catch{}}
async function save(){
  if(!props.canManage||saving.value)return
  const first=validationErrors.value[0]
  const count=draft.value.reduce((total,item)=>total+item.children.length,draft.value.length)
  if(first||!draft.value.length||count>120){
    saveError.value=first?'请修正标红行后再保存':'请保留至少一个入口，导航总计最多120项'
    if(first){
      if(first.field==='value')filterSettings.value=true
      await nextTick()
      const row=editorRoot.value?.querySelector?.(`[data-field="${first.id}-${first.field}"]`)
      row?.scrollIntoView?.({block:'nearest',behavior:'smooth'});row?.querySelector?.('input')?.focus?.()
    }
    return
  }
  saving.value=true;saveError.value=''
  // The server trims display labels but requires exact (untrimmed) query values.
  const payload=draft.value.map(item=>({...item,label:item.label.trim(),children:item.children.map(child=>({...child,label:child.label.trim()}))}))
  try{const result=await navigation.save({revision:revision.value,items:payload});if(disposed)return;items.value=result.items;revision.value=result.revision;syncActive();managerVisible.value=false;emit('updated');ElMessage.success('入口与分类已保存')}
  catch(e){saveError.value=e.message}
  finally{saving.value=false}
}
onMounted(()=>{if(!items.value)void load();else syncActive()})
onBeforeUnmount(()=>{disposed=true;if(!props.navigation)navigation.dispose()})
</script>

<style scoped>
.navigation-heading,.navigation-manager-tools,.navigation-row-actions{display:flex;align-items:center;justify-content:space-between;gap:8px}.navigation-heading{padding:4px 8px 10px}.knowledge-library-navigator{display:grid;gap:4px}.knowledge-library-group+.knowledge-library-group{border-top:1px solid var(--line,#e5e7eb);padding-top:8px}.knowledge-library-button,.knowledge-category-button{display:flex;align-items:center;gap:12px;width:100%;border:0;background:transparent;text-align:left;cursor:pointer;min-height:46px;padding:10px 12px;color:inherit;border-radius:8px}.knowledge-library-button{font-size:16px;font-weight:650}.is-open>.knowledge-library-button,.knowledge-category-button[aria-pressed=true]{background:var(--primary-soft,#edf8f8);color:var(--primary,#00838a)}.knowledge-library-button:hover,.knowledge-category-button:hover{background:#edf8f8}.knowledge-library-children{padding:4px 0 6px 18px}.knowledge-category-button{font-size:14px;justify-content:space-between}.knowledge-category-button b{font-size:12px;font-weight:400}.sidebar-foot{border-top:1px solid var(--line,#e5e7eb);padding:14px 10px 4px;font-size:13px}.navigation-empty{color:#667085;font-size:13px;line-height:1.7}.navigation-empty{padding:0 8px}.navigation-error{color:#b42318;line-height:1.6}.is-compact .knowledge-library-navigator{display:flex;overflow-x:auto}.is-compact .knowledge-library-group{flex:0 0 auto;border:0;padding:0}.is-compact .knowledge-library-children{display:none}
.navigation-manager-tools{justify-content:flex-start;flex-wrap:wrap;margin:4px 0 8px}.navigation-manager-tools .el-switch{margin-left:auto}.navigation-editor-entry{border:1px solid #dfe5e8;border-radius:6px;padding:8px 10px;margin:8px 0}.navigation-entry-fields{display:grid;grid-template-columns:minmax(160px,1fr) minmax(180px,1fr) auto;gap:8px;align-items:start;margin-bottom:6px}.navigation-row-actions{grid-column:auto;display:flex;justify-content:flex-end;gap:4px;margin:0;white-space:nowrap}.navigation-row-actions .el-button+.el-button{margin-left:0}.navigation-child-fields{display:grid;grid-template-columns:minmax(180px,1fr) auto;gap:4px 8px;align-items:start;margin:0 0 4px 12px}.navigation-child-fields.show-filters{grid-template-columns:minmax(160px,1fr) minmax(190px,1.2fr) auto}.navigation-editor-entry :deep(.el-form-item){margin:0;min-width:0}.navigation-editor-entry :deep(.el-form-item__label){padding-right:6px;white-space:nowrap;font-size:12px}.navigation-editor-entry :deep(.el-form-item__content){min-width:0}.navigation-editor-entry :deep(.el-form-item__error){position:static;line-height:1.4;padding:2px 0}.navigation-editor-entry :deep(.el-select){width:100%}.navigation-row-error{grid-column:1/-1;color:#b42318;font-size:12px;margin:0;line-height:1.4}.navigation-exhausted{font-size:12px;color:#667085;margin-left:8px}
@media(max-width:760px){.navigation-entry-fields{grid-template-columns:minmax(120px,1fr) minmax(150px,1fr);gap:6px}.navigation-entry-fields>.navigation-row-actions{grid-column:1/-1}.navigation-child-fields,.navigation-child-fields.show-filters{grid-template-columns:minmax(0,1fr) auto;margin-left:0}.navigation-child-fields.show-filters>.el-form-item:nth-child(2){grid-column:1;grid-row:2}.navigation-child-fields>.navigation-row-actions{grid-column:2;grid-row:1}.navigation-editor-entry{padding:8px}.navigation-row-actions{justify-content:flex-end}}
@media(max-width:420px){.navigation-entry-fields{grid-template-columns:1fr}.navigation-manager-tools{gap:4px}.navigation-manager-tools .el-switch{margin-left:0}.navigation-child-fields,.navigation-child-fields.show-filters{grid-template-columns:minmax(0,1fr)}.navigation-child-fields>.navigation-row-actions{grid-column:1;grid-row:auto}.navigation-child-fields.show-filters>.el-form-item:nth-child(2){grid-row:auto}}
/* The dialog is teleported; isolate viewport sizing from other dialogs. */
:global(body .el-dialog.knowledge-navigation-manager){display:flex;flex-direction:column;box-sizing:border-box;max-height:94vh!important;max-height:94dvh!important;margin:3vh auto!important;margin:3dvh auto!important;overflow:hidden}
:global(body .knowledge-navigation-manager>.el-dialog__body){flex:1 1 auto;min-height:0!important;max-height:none!important;overflow-y:auto!important;overscroll-behavior:contain}
:global(body .knowledge-navigation-manager>.el-dialog__header),:global(body .knowledge-navigation-manager>.el-dialog__footer){flex-shrink:0}
</style>
