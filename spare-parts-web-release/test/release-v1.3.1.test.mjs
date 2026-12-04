import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const read=name=>fs.readFileSync(new URL('../src/views/'+name,import.meta.url),'utf8');
test('knowledge defaults to a keyboard-accessible compact list without empty summaries',()=>{
  const source=read('Knowledge.vue');
  assert.match(source,/entryView=ref\('list'\)/);
  assert.match(source,/@keydown.enter="openDetail\(item\)"/);
  assert.match(source,/@keydown.space.prevent="openDetail\(item\)"/);
  assert.match(source,/pageSize:24/);
  assert.match(source,/v-if="filters.library==='maintenance'" class="fault-result-preview"/);
  assert.match(source,/v-if="showFaultPreview\(item\)"/);
  assert.match(source,/v-for="\(pair,index\) in faultPreview\(item\).pairs"/);
  assert.match(source,/<p v-else-if="documentSummary\(item\)">\{\{ documentSummary\(item\) \}\}<\/p>/);
  const previewFunctions=source.match(/function faultPreview\(item\)[\s\S]+?(?=\r?\nconst filters=)/)?.[0];
  assert.ok(previewFunctions);
  const {documentSummary,showFaultPreview}=vm.runInNewContext(previewFunctions+'\n({ documentSummary, showFaultPreview })');
  assert.equal(documentSummary({category:'设备资料'}),'');
  assert.equal(documentSummary({category:'设备资料',summary:'设备原理和接线说明。'}),'设备原理和接线说明。');
  assert.equal(documentSummary({category:'备件资料',summary:'已保留可读取的原始PDF与首页型号；共12页。仅完成来源与型号归档。'}),'');
  assert.equal(showFaultPreview({title:'AGV - 无法启动',faultPreview:{fault:'无法启动'}}),false);
  assert.equal(showFaultPreview({title:'AGV - 无法启动',faultPreview:{fault:'通电后红灯闪烁'}}),true);
});
test('warehouse search rows fit multiple lines and locator cannot override hidden models',()=>{const s=read('Warehouse3D.vue');assert.match(s,/popper-class="warehouse-part-options"/);assert.match(s,/height:auto;min-height:60px/);assert.doesNotMatch(s,/replaceWithCustomModel\(markerAnchor, fallback/);assert.match(s,/parent.remove\(child\)/);assert.match(s,/customModelCache.delete\(absoluteUrl\)/);assert.doesNotMatch(s,/未绑定3D模型/)});
test('inventory overview and statistics carry explicit scopes and price details',()=>{const i=read('Inventory.vue'),s=read('Statistics.vue');assert.match(i,/getDashboard\(\{\.\.\.query\}\)/);assert.match(i,/inventoryRouteQuery\(query,extra\)/);assert.match(i,/hasRouteScope/);assert.match(s,/getStats\(\{ \.\.\.scope/);assert.doesNotMatch(s,/getDashboard|typeBreakdownVisible/);assert.match(s,/detailsScope\.value=\{\.\.\.scope/);assert.match(s,/getParts\(\{\.\.\.detailsScope\.value/);assert.match(s,/不含税单价/);assert.match(s,/scopeBreakdown/);assert.match(s,/dateFrom=dateKey\(start\)/)});
test('named model resource uses one unified editor for name, image, GLB and saved front direction',()=>{const s=read('ModelLibrary.vue');assert.doesNotMatch(s,/renameCategory\(item\)/);assert.match(s,/@edit="openCategoryDialog"/);assert.match(s,/updatePartCategoryModel\(categoryDialog.id, data\)/);assert.match(s,/data.append\('image'/);assert.match(s,/data.append\('frontRotationY'/);assert.match(s,/模型名称留空保留原绑定/)});

