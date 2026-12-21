'use strict';

// 使用同一份内存数据库。照片、工具和权限不会写到实际业务库。
async function mountFullReview(app, pool) {
  const { businessCatalog, GROUPS } = require('../../src/business-data-catalog');
  pool.db.exec(`
    ALTER TABLE app_feature_permissions ADD COLUMN revision INTEGER DEFAULT 1;
    CREATE UNIQUE INDEX preview_subject ON app_feature_permissions(subject);
    CREATE TABLE tool_ledger_entries(
      id INTEGER PRIMARY KEY, section_name TEXT, tool_name TEXT, model TEXT, quantity INTEGER,
      location TEXT, notes TEXT, active INTEGER DEFAULT 1, revision INTEGER DEFAULT 1,
      deleted_at TEXT, duplicate_candidate INTEGER DEFAULT 0
    );
    INSERT INTO tool_ledger_entries(section_name,tool_name,model,quantity,location,notes) VALUES
      ('维修','【本地合成】扭矩扳手','T-01',2,'一号柜',''),
      ('维修','【本地合成】游标卡尺','C-02',1,'二号柜','');
  `);
  const avatars = new Map();
  app.use('/api/auth/avatar',require('../../src/avatar').router({
    async query(sql,[id,image]){
      if(sql.startsWith('SELECT ')) return [avatars.has(id)?[{image:avatars.get(id)}]:[]];
      if(sql.startsWith('INSERT ')) avatars.set(id,image);
      else if(sql.startsWith('DELETE ')) avatars.delete(id);
      else throw Error('Unexpected avatar query');
      return [{}];
    }
  }));
  app.use('/api/tool-ledger',require('../../src/routes/tool-ledger').createRouter(pool));
  app.use('/api/users/feature-permissions',require('../../src/routes/feature-permissions').createRouter(pool));
  const {listStockRecords} = require('../../src/stock-record-management');
  const emptyStock = {query:async sql=>/^SELECT COUNT/i.test(sql.trim()) ? [[{total:0}]] : [[]]};
  app.get('/api/data-management/stock-records/:kind',require('../../src/utils').asyncHandler(async(req,res)=>{
    const data=await listStockRecords(emptyStock,req.user,req.params.kind,req.query);
    res.json({success:true,data});
  }));
  app.use('/api/knowledge', (req,res,next) => {
    if (req.path === '/navigation' && req.method === 'GET') {
      if (require('../../src/raw-staff-access').isRawEmployee(req.user)) return res.status(403).json({success:false,msg:'当前岗位无权读取全局分类'});
      return res.json({success:true,data:require('../../src/knowledge-navigation').defaultNavigation()});
    }
    next();
  });
  const tables = [...new Set(GROUPS.flatMap(group=>group[4]))].map(name=>({name,bytes:4096}));
  return businessCatalog({query:async sql=>[[{recordCount:sql.includes('tool_ledger_entries')?2:0}]]},tables);
}

// 隔离测试覆盖岗位权限、角色隐藏与个人覆盖。账号仅保存在预览进程内。
function seedRoleMatrix(ctx) {
 const {publicUser}=require('../../src/auth');
 const fixed=[['qa_brew','brewing'],['qa_qu_lead','viewer','qu_making','shift_leader'],['qa_raw_group','viewer','raw_grain','group_leader'],['qa_qu_group','viewer','qu_making','group_leader'],['qa_brew_staff','viewer','brewing','employee'],['qa_raw_staff','viewer','raw_grain','employee'],['qa_qu_staff','viewer','qu_making','employee'],['qa_qu_supervisor','qu_making'],['qa_transfer','viewer','qu_making','group_leader'],['qa_raw_vendor','viewer','raw_grain','manufacturer_maintenance']]
 for(let [i,[username,role,staffWorkshopCode,staffPosition]] of fixed.entries()){const id=75+i;ctx.users.push({id,name:'【隔离验收】岗位'+i,role,staffWorkshopCode,staffPosition,enabled:true});ctx.accounts[username]=id}
 for(let u of ctx.users){
  const v=publicUser({...u,staff_workshop_code:u.staffWorkshopCode,staff_position:u.staffPosition,
    role_entry_visibility:['raw_grain','viewer'].includes(u.role)?{'robot-program':'hide'}:{},
    account_feature_rules:u.featurePermissions||{},
    account_entry_visibility:u.id===ctx.accounts.qa_transfer?{'robot-program':'show'}:{}})
  Object.assign(u,{featurePermissions:v.featurePermissions,featureVisibility:v.featureVisibility,workshopCode:v.workshopCode})
 }
}

module.exports={mountFullReview,seedRoleMatrix};
