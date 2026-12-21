const test=require('node:test'),assert=require('node:assert/strict');
const {businessCatalog}=require('../src/business-data-catalog');
test('business catalog links active fire and authorization storage; retired tables stay inaccessible with exact counts without reading sensitive rows',async()=>{
 const queries=[],metadata=['agv_repair_reports','agv_messages','fire_areas','fire_members','fire_photos','fire_records','fire_imports','agv_floors','app_users','part_model_reviews','fire_qa_20261026_records','untrusted`table'].map(name=>({name,bytes:4096,rowCount:999}));
 const catalog=await businessCatalog({query:async sql=>{queries.push(sql);return [[{recordCount:sql.includes('agv_repair_reports')?3:2}]];}},metadata);
 assert.equal(catalog.some(c=>c.id.startsWith('agv')),false);assert.equal(catalog.find(c=>c.id==='fire_photos').count,2);assert.equal(catalog.find(c=>c.id==='fire_imports').items[0].protected,true);
 assert.ok(catalog.find(c=>c.id==='accounts').items.every(i=>i.protected));assert.ok(!queries.some(q=>/agv_|fire_members/.test(q)));
 assert.ok(catalog.find(c=>c.id==='fire_records').items.some(item=>item.id==='fire_areas'&&item.protected));
 assert.ok(queries.every(q=>/^SELECT COUNT\(\*\) AS recordCount FROM `[a-z_]+`/.test(q)));assert.match(queries.find(q=>q.includes('part_model_reviews')),/WHERE NOT EXISTS.*business_record_archive/);assert.ok(!queries.some(q=>/fire_qa|untrusted|secret|token|SELECT \*/.test(q)));assert.equal(catalog.find(c=>c.id==='inventory_records').count,0);
});
test('inspection and maintenance tables point to their protected business workflows',async()=>{
 const tables=['professional_inspection_issues','professional_inspection_photos','qu_maintenance_records','qu_maintenance_photos','qu_maintenance_inspection_sources']
 const metadata=tables.map(name=>({name,bytes:4096}))
 const groups=await businessCatalog({query:async()=>[[{recordCount:3}]]},metadata)
 for(const [id,link,names] of [
  ['professional_inspection','/professional-inspection',tables.slice(0,2)],
  ['maintenance_records','/maintenance-records',tables.slice(2)]
 ]){
  const group=groups.find(entry=>entry.id===id)
  assert.equal(group.count,3)
  assert.deepEqual(group.items.map(item=>item.id),names)
  assert.ok(group.items.every(item=>item.protected&&item.link===link&&item.title))
 }
});
test('each stock business table exposes its own admin record kind and business link',async()=>{
 const tables=['parts','inventory','stock_movements','inventory_orders'];
 const groups=await businessCatalog({query:async()=>[[{recordCount:1}]]},tables.map(name=>({name,bytes:4})));
 const items=groups.find(group=>group.id==='inventory_records').items;
 assert.deepEqual(items.map(item=>[item.id,item.recordKind,item.link]),[
  ['parts','parts','/inventory'],['inventory',undefined,'/inventory'],['stock_movements','stock_movements','/movements']
 ]);
 assert.equal(groups.find(group=>group.id==='inventory_orders').items[0].recordKind,undefined);
});
test('new ledger, maintenance and account storage exposes protected counts only',async()=>{
 const names=['tool_ledger_entries','tool_ledger_imports','repair_orders','repair_images','repair_delivery','maintenance_standards','app_user_avatars','app_feature_permissions','fire_assets'];
 const queries=[];
 const catalog=await businessCatalog({query:async sql=>{queries.push(sql);return [[{recordCount:2}]]}},names.map(name=>({name,bytes:128})));
 const items=catalog.flatMap(group=>group.items);
 assert.equal(items.length,names.length);
 assert.ok(items.every(item=>item.protected && item.title && item.link && !item.recordKind));
 assert.ok(queries.every(sql=>sql.startsWith('SELECT COUNT(*) AS recordCount')));
 assert.equal(queries.filter(sql=>sql.endsWith('WHERE active=1')).length,2);
});
