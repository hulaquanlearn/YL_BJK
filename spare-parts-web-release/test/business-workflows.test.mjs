import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import { canReadAllStockWorkshops, defaultInventoryWorkshop, inventoryScope, inventoryRouteQuery, stockReadScope, INVENTORY_SCOPE_KEYS } from '../src/utils/inventory-scope.mjs'
import { usesTextPartLocation } from '../src/utils/inventory-presentation.mjs'
import inventoryDisplay from '../../miniprogram/services/inventory-display.js'
const read = name => fs.readFileSync(new URL(name,import.meta.url),'utf8')

test('inventory navigation roundtrips all six filters and explicitly clears an empty scope',()=>{
  const source={workshopCode:'brewing',warehouseAreaName:'一货区',partType:'质保件',searchKeyword:'轴承',stockStatus:'zero',lowStock:'1'}
  const route=inventoryRouteQuery(source,{dateFrom:'2026-09-01',activeOnly:'1'})
  assert.deepEqual(inventoryScope(route),source)
  assert.equal(route.scope,'1');assert.equal(route.activeOnly,'1')
  assert.deepEqual(inventoryRouteQuery({}),{scope:'1'})
  assert.deepEqual(Object.keys(inventoryScope({})),INVENTORY_SCOPE_KEYS)
  assert.equal(inventoryScope({workshopCode:['raw_grain'],page:'6'}).workshopCode,'')
})

test('inventory overview and its breakdown dialog stay on inventory, not statistics',()=>{
  const inventory=read('../src/views/Inventory.vue'),stats=read('../src/views/Statistics.vue')
  assert.match(inventory,/inventory-summary/)
  assert.match(inventory,/typeBreakdownVisible/)
  assert.match(inventory,/getDashboard/)
  assert.match(inventory,/备件种类与价值分布/)
  assert.match(inventory,/function showLowStock\(\) \{ query\.lowStock = '1'; query\.stockStatus = '';/)
  assert.doesNotMatch(stats,/typeBreakdownVisible|备件种类与价值分布|data\.summary\.pendingApproval/)
  assert.match(stats,/data\.value\?\.scopeBreakdown/)
  assert.match(stats,/\.flatMap\(area => area\.typeSummaries/)
  assert.match(stats,/v-if="loadError"/)
  assert.match(stats,/三车间库存对比/)
  assert.match(stats,/流水统计周期/)
  assert.match(stats,/if \(path === '\/movements'\)/)
  assert.doesNotMatch(stats,/<h2>备件统计<\/h2>/)
  assert.ok(stats.indexOf('scope-panel') < stats.indexOf('activity-panel'))
  assert.match(stats,/is-fullscreen/)
})
test('changing replenishment filters explicitly clears remembered selections',()=>{
  const source=read('../src/views/Replenishment.vue')
  assert.match(source,/reserve-selection/)
  assert.match(source,/function search\(\) \{[^\n]*clearSelection\(\); selectedRows.value=\[\]/)
  assert.match(source,/function reset\(\)[^\n]*clearSelection\(\); selectedRows.value=\[\]/)
  assert.match(source,/selectedRowsFromIds\(wantedIds, rows\)/)
  assert.match(source,/collectParts\(getReplenishment, params/)
})

test('data quality preserves all inventory filters, clears stale area and watches route changes',async()=>{
  const source=read('../src/views/DataQuality.vue')
  const initial={workshopCode:'brewing',warehouseAreaName:'一货区',partType:'质保件',searchKeyword:'轴承',stockStatus:'zero',lowStock:'1',issue:'missing_reorder_point'}
  const route={query:initial},requests=[]
  let routeChanged
  const context={
    reactive:value=>value,ref:value=>({value}),computed:fn=>({get value(){return fn()}}),onMounted(){},watch:(_source,fn)=>{routeChanged=fn},
    useRoute:()=>route,inventoryScope,defaultInventoryWorkshop,canReadAllStockWorkshops,stockReadScope,usesTextPartLocation,getUser:()=>({role:'qu_making'}),
    getDataQuality:async query=>{requests.push({...query});return {data:[],total:0}},updatePartConfig:async()=>{},canEditWorkshop:()=>false,ElMessage:{success(){}}
  }
  const script=source.match(/<script setup>([\s\S]*?)<\/script>/)[1].replace(/^import .+$/gm,'')
  vm.runInNewContext(`${script}\nglobalThis.subject={query,load,workshopChanged,clearInheritedScope,inheritedScopeLabel}`,context)
  const {subject}=context
  await subject.load()
  assert.deepEqual(inventoryScope(requests[0]),inventoryScope(initial))
  assert.equal(requests[0].issueType,'missing_reorder_point')
  assert.match(subject.inheritedScopeLabel.value,/一货区.*质保件.*零库存/)
  subject.query.workshopCode='raw_grain';subject.workshopChanged()
  assert.equal(requests.at(-1).warehouseAreaName,'')
  route.query={workshopCode:'qu_making',warehouseAreaName:'制曲库',partType:'易损件',issue:'missing_price'};routeChanged()
  assert.equal(requests.at(-1).warehouseAreaName,'');assert.equal(requests.at(-1).issueType,'missing_price')
  subject.clearInheritedScope();assert.equal(requests.at(-1).partType,'');assert.equal(requests.at(-1).warehouseAreaName,'')
  assert.equal(requests.at(-1).workshopCode,'qu_making')
  route.query={};routeChanged()
  assert.equal(requests.at(-1).workshopCode,'qu_making')
  route.query={scope:'1'};routeChanged()
  assert.equal(requests.at(-1).workshopCode,'')
})

function miniPage(relative,mocks={}){
  let page;
  vm.runInNewContext(read(`../../miniprogram/pages/${relative}`),{require:key=>mocks[key]||(key.endsWith('/inventory-display.js')?inventoryDisplay:{}),Page:value=>page=value,console,wx:{showToast(){},...mocks.wx},setTimeout,clearTimeout});
  page.setData=function(value){Object.assign(this.data,value)};
  return page;
}

test('mini count records paginate beyond the first page and expose read-only details',async()=>{
 const calls=[];const page=miniPage('records/records.js',{'../../services/auth':{requireLogin:()=>true,canReadInventoryOrders:()=>true,canSubmitInventory:()=>false,userWorkshopCode:()=> 'qu_making'},'../../services/api':{getInventoryOrders:async query=>{calls.push(query);return {data:[{_id:String(query.page),approveStatus:'已完成',inventoryAllList:[]}],total:61}}}});
 await page.onLoad({workshopCode:'raw_grain'});assert.equal(page.data.rows.length,1);await page.load(false);assert.equal(page.data.rows.length,2);assert.equal(calls[1].page,2);assert.ok(calls.every(query=>query.workshopCode==='qu_making'));
});

test('mini inquiry displays the server’s separate units and evidence links',async()=>{
  const requests=[];
  const api={inquire:async request=>{
    requests.push({...request});
    if(request.question==='一共有多少库存')return {data:{kind:'inventory',answer:'原粮车间实时库存按单位统计为 20 个、13 米。'}};
    return {data:{kind:'maintenance',answer:'可核对轴承指南中的润滑要求。',items:[
      {id:'7',title:'轴承指南',excerpt:'检查润滑',workshopCode:'raw_grain',url:'/knowledge?entryId=7&library=maintenance'}
    ]}};
  }};
  const auth={requireLogin:()=>true,getUser:()=>({role:'raw_grain'}),getToken:()=> 'test-token',isRawEmployee:()=>false};
  const page=miniPage('aiAgent/aiAgent.js',{'../../services/api.js':api,'../../services/auth.js':auth});
  page.onShow();
  page.data.userQuestion='一共有多少库存';
  await page.callAi();
  assert.match(page.data.resultText,/20 个、13 米/);
  assert.doesNotMatch(page.data.resultText,/33/);
  page.data.userQuestion='轴承如何保养';
  await page.callAi();
  assert.equal(page.data.resultItems.length,1);
  assert.equal(page.data.resultItems[0].workshopName,'原粮车间');
  assert.equal(page.data.resultItems[0].knowledgeUrl,'/knowledge?entryId=7&library=maintenance');
  assert.deepEqual(requests,[
    {question:'一共有多少库存',mode:'auto'},
    {question:'轴承如何保养',mode:'auto'}
  ]);
});

test('mini authorized viewers can read inventory and source-only maintenance answers',async()=>{
  const requests=[];
  const api={inquire:async request=>{
    requests.push({...request});
    return request.question==='一共有多少库存'
      ? {data:{kind:'inventory',answer:'制曲车间实时库存按单位统计为 2 个。'}}
      : {data:{kind:'maintenance',answer:'在当前范围内没有找到直接相关的资料。',items:[]}};
  }};
  const auth={requireLogin:()=>true,getUser:()=>({role:'viewer',staffWorkshopCode:'qu_making'}),getToken:()=> 'test-token',isRawEmployee:()=>false};
  const page=miniPage('aiAgent/aiAgent.js',{'../../services/api.js':api,'../../services/auth.js':auth});
  page.onLoad?.({workshopCode:'raw_grain'});
  page.onShow();
  assert.equal(page.data.canReadKnowledge,true);
  page.data.userQuestion='一共有多少库存';
  await page.callAi();
  assert.match(page.data.resultText,/2 个/);
  page.data.userQuestion='轴承保养';
  await page.callAi();
  assert.equal(page.data.resultSource,'工程知识库');
  assert.match(page.data.resultText,/没有找到直接相关的资料/);
  assert.deepEqual(requests,[
    {question:'一共有多少库存',mode:'auto'},
    {question:'轴承保养',mode:'auto'}
  ]);
});

test('mini inquiry displays actual quota and accepts an allowance change on resubmission', async () => {
  const quota = { date: '2026-12-02', unlimited: false, limit: 3, used: 2, remaining: 1 };
  let calls = 0;
  const api = { inquire: async () => {
    if (++calls === 1) return { data: { kind: 'inventory', answer: '找到库存', quota } };
    if (calls === 3) return { data: { kind: 'inventory', answer: '找到新库存', quota: { date: quota.date, unlimited: true } } };
    throw Object.assign(new Error('quota'), { statusCode: 429, details: { quota: { ...quota, used: 3, remaining: 0 } } });
  }};
  const auth = { requireLogin: () => true, getUser: () => ({ role: 'viewer' }), getToken: () => 'test-token', isRawEmployee: () => false };
  const page = miniPage('aiAgent/aiAgent.js', { '../../services/api.js': api, '../../services/auth.js': auth });
  page.onShow();
  assert.equal(page.data.quotaText, '每日 3 次，北京时间零点重置');
  page.data.userQuestion = '查轴承库存';
  await page.callAi();
  assert.equal(page.data.quotaText, '今日剩余 1 / 3 次');
  page.data.userQuestion = '查其他库存';
  await page.callAi();
  assert.equal(calls, 2);
  assert.equal(page.data.quotaText, '今日剩余 0 / 3 次');
  assert.match(page.data.resultTitle, /次数已用完/);
  await page.callAi();
  assert.equal(page.data.quotaText, '智能问询不限次数');
  assert.equal(page.data.resultText, '找到新库存');
});

test('mini spare-part detail remains read-only',()=>{
  const js=read('../../miniprogram/pages/detail/detail.js'),view=read('../../miniprogram/pages/detail/detail.wxml')
  assert.match(js,/api\.getPart\(id\)/)
  assert.doesNotMatch(js,/requireWrite|canEditWorkshop|api\.(?:updateStock|deletePart|updatePart)/)
  assert.doesNotMatch(view,/出入库|库存调整|绑定模型|停用备件/)
})
