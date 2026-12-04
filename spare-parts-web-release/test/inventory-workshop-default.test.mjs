import test from 'node:test';
import assert from 'node:assert/strict';
import {canReadAllStockWorkshops,defaultInventoryWorkshop,initialInventoryWorkshop,stockReadScope} from '../src/utils/inventory-scope.mjs';
import {canReadFeature} from '../src/utils/feature-access.mjs';
test('inventory starts in the account workshop and system admin always defaults to raw grain',()=>{
 for(const role of ['raw_grain','qu_making','brewing'])assert.equal(defaultInventoryWorkshop({role}),role);
 assert.equal(defaultInventoryWorkshop({role:'viewer',staffWorkshopCode:'qu_making'}),'qu_making');
 assert.equal(defaultInventoryWorkshop({role:'admin',workshopCode:'qu_making'}),'raw_grain');
});

test('ordinary staff stay in their workshop even with another workshop in a direct or saved scope',()=>{
 const employee={role:'viewer',staffWorkshopCode:'brewing',staffPosition:'employee'};
 const requested={workshopCode:'raw_grain',warehouseAreaName:'旧货区',partType:'旧类型',searchKeyword:'传感器'};
 assert.equal(initialInventoryWorkshop(employee,{scope:'1',...requested}), 'brewing');
 assert.deepEqual(stockReadScope(employee,requested),{workshopCode:'brewing',warehouseAreaName:'',partType:'',searchKeyword:'传感器'});
 assert.equal(stockReadScope(employee,{workshopCode:'brewing',warehouseAreaName:'本车间货区'}).warehouseAreaName,'本车间货区');
 assert.equal(canReadFeature({role:'viewer',staffPosition:'employee'},'/inventory'),false);
 for(const staffPosition of ['group_leader','shift_leader']) {
   const leader={...employee,staffPosition};
   assert.equal(canReadAllStockWorkshops(leader),true);
   assert.deepEqual(stockReadScope(leader,requested),requested);
 }
});
test('old all-workshop and saved cross-workshop selections cannot replace the account default',()=>{
 assert.equal(initialInventoryWorkshop({role:'admin'},{},{workshopCode:'qu_making'}),'raw_grain');
 assert.equal(initialInventoryWorkshop({role:'qu_making'},{scope:'1',workshopCode:''},{workshopCode:'raw_grain'}),'qu_making');
 assert.equal(initialInventoryWorkshop({role:'admin'},{scope:'1'}),'raw_grain');
 assert.equal(initialInventoryWorkshop({role:'admin'},{scope:'1',workshopCode:'qu_making'}),'qu_making');
});
