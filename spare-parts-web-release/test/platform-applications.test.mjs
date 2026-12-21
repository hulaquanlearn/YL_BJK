import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import * as Vue from 'vue'
import {renderToString} from '@vue/server-renderer'
import {parse,compileScript,compileStyle} from '@vue/compiler-sfc'
function component(file,ports={},expose=''){
 let source=fs.readFileSync(new URL('../src/components/'+file,import.meta.url),'utf8');if(expose)source=source.replace(/^defineExpose\([^\n]*\n/gm,'').replace('</script>','defineExpose({'+expose+'})\n</script>');const descriptor=parse(source).descriptor;
 for(const style of descriptor.styles)assert.deepEqual(compileStyle({source:style.content,filename:file,id:'platform-test',scoped:true}).errors,[]);
 const code=compileScript(descriptor,{id:'platform-test',inlineTemplate:true}).content.replace(/^import\s*\{([^}]+)\}\s*from\s*['"]vue['"];?/gm,(_,names)=>'const {'+names.replace(/\s+as\s+/g,':')+'}=Vue;').replace(/^import .+$/gm,'').replace('export default','this.Component=');
 const context=vm.createContext({Vue,...ports});vm.runInContext(code,context);return context.Component;
}
const Applications=component('ProviderApplications.vue');
test('the model table preserves source and account without displaying estimated costs or removed entries',async()=>{
 const inventory={checkedAt:'2026-11-03T04:00:00Z',sources:[{id:'couple',status:'unavailable'}],rows:[
  {app:'情侣',purpose:'排班照片识别',provider:'glm',model:'glm-4.5v',enabled:true,route:'直连 API'},
  {app:'智题工坊',purpose:'语音播报',provider:'glm',model:'glm-tts',enabled:true,route:'直连 API'},
  {app:'智题工坊',purpose:'翻译',provider:'deepseek',model:'deepseek-flash',enabled:true,route:'OpenClaw · translator',accountLabel:'原粮 bjk',
   expense:{min:0.58,max:1.13,estimatedCalls:2,unknownCalls:1},expenseFrom:'2026-11-01',expenseTo:'2026-11-03'},
  {app:'智题工坊',purpose:'出题',provider:'hunyuan',model:'hy3',enabled:true,route:'OpenClaw · question'},
  {app:'数字工作台',purpose:'对话',provider:'openai',model:'gpt-4.1-mini',enabled:true},
  {app:'数字工作台',purpose:'知识问答',provider:'deepseek',model:'deepseek-flash',enabled:true,route:'直连 API',accountLabel:'原粮 bjk'},
  {app:'数字工作台',purpose:'消防拍照识别',provider:'deepseek',model:'deepseek-flash',enabled:true,route:'直连 API',accountLabel:'原粮 bjk'},
  {app:'数字工作台',purpose:'机器人分析',provider:'deepseek',model:'deepseek-flash',enabled:true,route:'直连 API',accountLabel:'默认密钥'},
  {app:'智题工坊',purpose:'资料查找',provider:'deepseek',model:'deepseek-flash',enabled:true,route:'OpenClaw · lookup',accountLabel:'原粮 bjk'},
  {app:'数字工作台',purpose:'未启用功能',provider:'glm',model:'hidden-model',enabled:false}
 ]};
 const html=await renderToString(Vue.createSSRApp(Applications,{inventory}));
 for(const value of ['<table','情侣','glm-4.5v','glm-tts','直连 API','经 OpenClaw','deepseek-flash','原粮 bjk',
  'gpt-4.1-mini','配置读取于','情侣配置未读取','默认密钥','知识问答、消防拍照识别','机器人分析',
  '经 OpenClaw · translator','经 OpenClaw · lookup']) assert.ok(html.includes(value),value);
 assert.equal((html.match(/>数字工作台<\//g)||[]).length,1);
 assert.equal((html.match(/>智题工坊<\//g)||[]).length,1);
 assert.match(html,/<th[^>]*scope="rowgroup"[^>]*rowspan="3"[^>]*>数字工作台<\/th>/);
 assert.doesNotMatch(html,/hidden-model|hy3|未启用功能|腾讯混元|估算|0\.58|费用|共享账单/);
});
test('the usage screen reads platform data only, preserves zero balance and renders unavailable values honestly',async()=>{
 const fixture={checkedAt:'2026-11-03T04:00:00Z',deepseek:{status:'ok',available:true,balances:[{currency:'CNY',total:'0',toppedUp:'0',granted:'0'}]},glm:{status:'unavailable',message:'平台暂不可用'},hunyuan:{status:'empty',message:'无套餐'},codex:{status:'unconfigured'},applications:{rows:[],sources:[]}};
 let calls=0,state;const Empty={render:()=>null},Component=component('PersonalUsage.vue',{Vue:{...Vue,onMounted(){},onBeforeUnmount(){}},getPersonalUsage:async()=>{calls++;return{data:fixture}},getToken:()=> 'test-session',getUser:()=>({id:1,role:'admin'}),OpenaiPlatformUsage:Empty,ProviderApplications:Applications},'data,load,loading,error');
 const render=Component.setup({}, {expose:s=>{state=s}});await state.load();assert.equal(calls,1);
 const app=Vue.createSSRApp({render:()=>render({},[])});for(const n of ['ElButton','ElIcon','Refresh','ElProgress'])app.component(n,{setup:(_,s)=>()=>Vue.h('span',s.slots.default?.())});
 const html=await renderToString(app);assert.match(html,/¥0/);assert.match(html,/平台暂不可用/);assert.doesNotMatch(html,/刷新用量/);
 assert.doesNotMatch(html,/消费金额|平台未返回/);
 assert.doesNotMatch(html,/平台用量与模型|数字工作台接口设置|腾讯混元|无套餐/);assert.doesNotMatch(html,/本系统调用|已记录|查询用量|system-usage/);
 const account=fs.readFileSync(new URL('../src/views/Account.vue',import.meta.url),'utf8');assert.doesNotMatch(account,/label="调用记录"|value="records"|<AiCallLogs/);
 assert.match(account,/<nav v-if="showAppMenu" class="app-account-home"/)
 assert.doesNotMatch(account,/app-account-nav|app-usage-actions|desktop-usage-actions/)
});
test('DeepSeek lists synced key aliases separately from balances and GLM shows only the daily amount returned',async()=>{
 const data={
  deepseek:{status:'ok',available:true,balances:[{currency:'CNY',total:'18.05'}],keysCheckedAt:'2026-11-28T01:10:00Z',
   keys:[{label:'业务一',lastUsedAt:'2026-11-28',value:'internal-value-must-never-render'},{label:'业务二'}]},
  rawGrainBjk:{status:'unconfigured'},glm:{status:'ok',balance:'80.20',totalSpent:'16.30',todaySpent:null},applications:{rows:[],sources:[]}
 };
 let state;const Empty={render:()=>null},Component=component('PersonalUsage.vue',{
  Vue:{...Vue,onMounted(){},onBeforeUnmount(){}},getPersonalUsage:async()=>({data}),getToken:()=> 'test-session',getUser:()=>({id:1,role:'admin'}),
  OpenaiPlatformUsage:Empty,ProviderApplications:Applications
 },'load');
 const render=Component.setup({}, {expose:ref=>{state=ref}});
 async function html(){await state.load();const app=Vue.createSSRApp({render:()=>render({},[])});app.config.warnHandler=()=>{};return renderToString(app)}
 let report=await html();
 for(const label of ['账户可用余额','¥18.05','业务一','业务二','控制台同步于','最近使用 2026-11-28','按 Key 查看用量','累计消费','¥16.30'])assert.ok(report.includes(label),label);
 assert.doesNotMatch(report,/今日消费|原粮 bjk余额|internal-value-must-never-render/);
 data.glm.todaySpent='0';
 data.rawGrainBjk={status:'ok',accountLabel:'其他账户',balances:[{currency:'CNY',total:'33.10'}]};
 report=await html();
 assert.match(report,/<dt>今日消费<\/dt><dd>¥0<\/dd>/);
 assert.match(report,/<dt>其他账户余额<\/dt><dd>¥33\.10<\/dd>/);
});
test('an old account response cannot populate a new account usage page',async()=>{
 let token='first',resolve,state;const Empty={render:()=>null},Component=component('PersonalUsage.vue',{Vue:{...Vue,onMounted(){},onBeforeUnmount(){}},getPersonalUsage:()=>new Promise(r=>{resolve=r}),getToken:()=>token,getUser:()=>({id:1,role:'admin'}),OpenaiPlatformUsage:Empty,ProviderApplications:Applications},'data,load,loading');
 Component.setup({},{expose:s=>{state=s}});const task=state.load();token='second';resolve({data:{private:'OLD'}});await task;assert.equal(state.data.value,null);
});
test('the GPT card shows exact metrics and pending costs without the statistics explanation',async()=>{
 let calls=0,state
 const fixture={status:'partial',stale:true,source:'本机同步 · OpenAI 平台',from:'2026-11-01',to:'2026-11-02',
  checkedAt:'2026-11-03T04:00:00Z',totals:{modelCalls:307,totalTokens:19430097,inputTokens:19194937,
   outputTokens:235160,cachedTokens:16814326},costPending:true,costUsd:null,scope:'目标密钥的跨应用用量',message:'本机采集快照'}
 const Component=component('OpenaiPlatformUsage.vue',{
  Vue:{...Vue,onMounted(){},onBeforeUnmount(){}},getOpenaiPlatformUsage:async()=>{calls++;return{data:fixture}},
  getToken:()=> 'test-session',getUser:()=>({id:1,role:'admin'})
 },'load')
 const render=Component.setup({}, {expose:exposed=>{state=exposed}})
 await state.load()
 const app=Vue.createSSRApp({render:()=>render({},[])})
 app.component('ElButton',{setup:(_,ctx)=>()=>Vue.h('button',ctx.slots.default?.())})
 const html=await renderToString(app)
 for(const value of ['GPT API','19,430,097','待出账','快照超过 36 小时','2026-11-01 至 2026-11-02 · UTC']) assert.ok(html.includes(value),value)
 assert.doesNotMatch(html,/刷新快照|刷新统计|统计口径|目标密钥的跨应用用量|本机采集快照/)
 assert.ok(!html.includes(fixture.source))
 assert.equal(calls,1)
})
