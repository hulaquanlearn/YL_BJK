const test=require('node:test'),assert=require('node:assert/strict');
const {compareBusinessNames:compare}=require('../src/business-order');
const {listWarehouseAreas}=require('../src/warehouse-areas');
const {buildAreaStats}=require('../src/stats-summary');

test('Chinese numbered workshops stay together in numeric order and real words retain their meaning',()=>{
 const names=['四部原粮一车间','四部原粮七车间','四部原粮三车间','四部原粮二车间','四部原粮五粮破碎','四部原粮五车间','四部原粮六车间','四部原粮四车间'];
 const sorted=[...names].sort(compare);
 assert.deepEqual(sorted,['一','二','三','四','五','六','七'].map(n=>'四部原粮'+n+'车间').concat('四部原粮五粮破碎'));
 assert.equal(names[1],'四部原粮七车间');assert.ok(compare('五粮二楼','五粮十楼')<0);assert.ok(compare('五粮工段','五粮二楼')!==0);
});
test('Arabic, full-width and Chinese ordinals use numeric values without changing the labels',()=>{
 assert.deepEqual(['第十一车间','第二车间','第一车间','第十车间'].sort(compare),['第一车间','第二车间','第十车间','第十一车间']);
 assert.deepEqual(['A10','A2','A1'].sort(compare),['A1','A2','A10']);
 assert.deepEqual(['十号','２号','一号','二十号','一百零二号'].sort(compare),['一号','２号','十号','二十号','一百零二号']);
 assert.deepEqual(['未指定','11层','2层','一层'].sort(compare),['一层','2层','11层','未指定']);
 assert.equal(compare('二号','2号'),0);assert.equal(compare('两号','二号'),0);assert.equal(compare('〇一号','1号'),0);
 assert.deepEqual(['十','七','一','二','十一'].sort(compare),['一','二','七','十','十一']);
});
test('warehouse options keep identifier/name pairs, workshop scope and deduplication intact',async()=>{
 const rows=[{code:'A10',name:'十号货区'},{code:'A2',name:'二号货区'},{code:'A1',name:'一号货区'},{code:'other',name:'未分区'},{code:'duplicate',name:'二号货区'}];
 const output=await listWarehouseAreas({query:async()=>[rows]},'raw_grain');assert.deepEqual(output.map(r=>r.code),['A1','A2','A10','other']);assert.ok(output.every(r=>r.workshopCode==='raw_grain'));assert.equal(rows[0].code,'A10');
});
test('statistics keep count priority while equal-count locations, shelves and layers follow natural order',()=>{
 const rows=[{area:'二区',shelf:'十',layer:'十',inventoryCount:1,totalStock:1,unit:'件'},{area:'二区',shelf:'二',layer:'十',inventoryCount:1,totalStock:1,unit:'件'},{area:'二区',shelf:'二',layer:'二',inventoryCount:1,totalStock:1,unit:'件'},{area:'一区',shelf:'1',layer:'1',inventoryCount:3,totalStock:3,unit:'件'},{area:'十区',shelf:'1',layer:'1',inventoryCount:8,totalStock:8,unit:'件'}];
 const out=buildAreaStats(rows);assert.deepEqual(out.map(r=>r.area),['十区','一区','二区']);assert.deepEqual(out[2].shelves.map(r=>r.shelfNo),['二','十']);assert.deepEqual(out[2].shelves[0].layers.map(r=>r.layer),['二','十']);assert.equal(out[2].count,3);
});
