'use strict';
const { VISIBLE_MOVEMENT } = require('./stock-movement-archive');
const { visibleRecord } = require('./business-record-archive');
// Fixed identifiers only. Read exact counts, never business rows, photos or credentials.
const GROUPS=[
 ['inventory_records','库存与出入库','inventory','/inventory',['parts','inventory','stock_movements']],
 ['inventory_orders','盘点单与明细','inventory_orders','/check',['inventory_orders','inventory_order_items']],
 ['tool_ledger','工具台账','tool_ledger_entries','/tool-ledger',['tool_ledger_entries','tool_ledger_imports']],
 ['fire_records','消防台账与点检','fire_assets','/fire-inspection',['fire_areas','fire_points','fire_assets','fire_cycles','fire_cycle_points','fire_records','fire_record_assets','fire_issues','fire_issue_events','fire_admin_events']],
 ['fire_photos','消防照片','fire_photos','/fire-inspection',['fire_photos']],
 ['fire_imports','消防导入资料','fire_imports','/fire-inspection',['fire_imports']],
 ['professional_inspection','专业点检','professional_inspection_issues','/professional-inspection',['professional_inspection_issues','professional_inspection_photos']],
 ['maintenance_records','维修记录','qu_maintenance_records','/maintenance-records',['qu_maintenance_records','qu_maintenance_people','qu_maintenance_photos','qu_maintenance_completions','qu_maintenance_references','qu_maintenance_corrections','qu_maintenance_inspection_sources','qu_maintenance_knowledge_reviews']],
 ['model_reviews','模型核对记录','part_model_reviews','/model-library',['part_model_reviews']],
 ['repair_orders','维修工单','repair_orders','/repair-orders',['repair_orders','repair_targets','repair_images','repair_messages','repair_delivery']],
 ['maintenance_standards','维修作业标准','maintenance_standards','/maintenance-records',['maintenance_standards']],
 ['accounts','账号与会话','app_users','/account?tab=users',['app_users','app_sessions','app_user_avatars','app_feature_permissions']]
];
const NAMES={parts:'备件台账',inventory:'库存台账',stock_movements:'出入库流水',inventory_orders:'盘点单',inventory_order_items:'盘点明细',fire_areas:'消防区域',fire_points:'消防点位',fire_assets:'消防器材',fire_cycles:'点检月份',fire_cycle_points:'月份器材快照',fire_records:'点检记录',fire_record_assets:'检查项目明细',fire_issues:'消防异常',fire_issue_events:'异常登记与历史事件',fire_admin_events:'消防管理记录',fire_photos:'点检照片与上传草稿',fire_imports:'导入原文件及核对预览',part_model_reviews:'模型核对及历史',app_users:'账号',app_sessions:'登录会话'};
Object.assign(NAMES,{
 tool_ledger_entries:'工具台账条目',tool_ledger_imports:'工具导入记录',
 repair_orders:'维修工单',repair_targets:'工单接单人',repair_images:'工单图片',repair_messages:'工单消息',repair_delivery:'通知投递记录',
 maintenance_standards:'维修作业标准',app_user_avatars:'账号头像',app_feature_permissions:'功能权限配置',
 professional_inspection_issues:'专业点检问题',professional_inspection_photos:'专业点检照片',
 qu_maintenance_records:'维修台账',qu_maintenance_people:'维修人员记录',qu_maintenance_photos:'维修照片',
 qu_maintenance_completions:'维修完成记录',qu_maintenance_references:'维修关联资料',qu_maintenance_corrections:'维修修订记录',
 qu_maintenance_inspection_sources:'点检转维修记录',qu_maintenance_knowledge_reviews:'维修知识核对记录'
});
async function businessCatalog(pool,metadata){
 const tables=new Map(metadata.map(t=>[t.name,t]));
 const names=[...new Set(GROUPS.flatMap(g=>g[4]))].filter(n=>tables.has(n));
 const counts=new Map(await Promise.all(names.map(async name=>{
  const filter={fire_assets:' WHERE active=1',tool_ledger_entries:' WHERE active=1',stock_movements:` sm WHERE ${VISIBLE_MOVEMENT}`,
   inventory_orders:` WHERE ${visibleRecord('inventory_orders','inventory_orders.id')}`,
   inventory_order_items:` WHERE ${visibleRecord('inventory_orders','inventory_order_items.order_id')}`,
   part_model_reviews:` WHERE ${visibleRecord('model_reviews','part_model_reviews.id')}`
  }[name] || '';
  const [[row]]=await pool.query('SELECT COUNT(*) AS recordCount FROM `'+name+'`'+filter);
  return [name,Number(row.recordCount)];
 })));
 return GROUPS.map(([id,title,primary,link,group])=>{
  const items=group.filter(n=>tables.has(n)).map(name=>({
   id:name,title:NAMES[name],recordCount:counts.get(name),bytes:Number(tables.get(name).bytes),protected:true,
   link:name==='stock_movements'?'/movements':link,
   ...(id==='inventory_records' && name!=='inventory'?{recordKind:name}:{})
  }));
  return {id,title,count:counts.get(primary)||0,unit:'条',bytes:items.reduce((sum,r)=>sum+r.bytes,0),storageKind:'database',description:'展示真实记录数及数据库分配空间。通过对应功能维护，历史、引用和授权数据受保护。',items};
 });
}
module.exports={businessCatalog,GROUPS};
