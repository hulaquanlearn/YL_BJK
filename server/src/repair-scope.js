'use strict';
const { WORKSHOPS, workshopForRole, normalizeWorkshopCode } = require('./workshop-scope');
const { ApiError } = require('./utils');

function assigned(user) {
  if (user?.role === 'viewer') return WORKSHOPS.find(w => w.code === user.staffWorkshopCode)?.code;
  return workshopForRole(user?.role);
}
function allowed(user, feature, write = false) {
  if (user?.role === 'admin') return true;
  const rule = user?.featurePermissions?.[feature];
  return Boolean(assigned(user)) && rule !== 'deny' && !(write && rule === 'read');
}
function workshop(user, requested = '', creating = false) {
  const code = normalizeWorkshopCode(requested);
  // Legacy clients created only 制曲 records. New admins choose a workshop on the form.
  if (user?.role === 'admin') return code || (creating ? 'qu_making' : '');
  const own = assigned(user);
  if (!own || (code && code !== own)) throw new ApiError(403, '只能操作所属车间的维修数据');
  return own;
}
function kinds(code) {
  if (code === 'qu_making') return ['agv','electrical','other'];
  if (code === 'raw_grain' || code === 'brewing') return ['mechanical','electrical','other'];
  return [];
}
function manualKinds(code){
  return code==='qu_making'?['agv','electrical']:kinds(code);
}
// Only reuse visible workshop history. Stock bins and knowledge categories aren't repair locations.
async function recentSites(db,user){
  const sites=[];
  for(const {code} of options(user)){
    if(code==='qu_making')continue;
    const canUse=feature=>allowed(user,feature)&&user.featureVisibility?.[feature]!=='hide';
    const sources=[];
    if(canUse('repair-orders'))sources.push("SELECT kind AS category,equipment,location,created_at FROM repair_orders WHERE workshop_code=?");
    if(canUse('maintenance-records'))sources.push("SELECT repair_type AS category,equipment_name AS equipment,location_text AS location,created_at FROM qu_maintenance_records WHERE workshop_code=? AND deleted_at IS NULL AND source_order_id IS NULL");
    if(!sources.length)continue;
    const [rows]=await db.query(`SELECT category,equipment,location FROM (${sources.join(' UNION ALL ')}) recent
      WHERE category IN ('mechanical','electrical','other') AND equipment<>'' AND location<>''
      GROUP BY category,equipment,location ORDER BY MAX(created_at) DESC LIMIT 60`,sources.map(()=>code));
    sites.push(...rows.map(row=>({...row,workshopCode:code})));
  }
  return sites;
}
function options(user) {
  return WORKSHOPS.filter(w => user.role === 'admin' || w.code === assigned(user)).map(({code,name}) => ({code,name,kinds:kinds(code),manualKinds:manualKinds(code)}));
}
function name(code) { return WORKSHOPS.find(w => w.code === code)?.name || ''; }
async function ensureWorkshop(db, table) {
  if (!['repair_orders','qu_maintenance_records'].includes(table)) throw Error('Unknown repair table');
  const [columns] = await db.query("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME='workshop_code'", [table]);
  if (!columns.length) {
    try { await db.query("ALTER TABLE " + table + " ADD COLUMN workshop_code VARCHAR(30) NOT NULL DEFAULT 'qu_making'"); }
    catch (e) { if (e.code !== 'ER_DUP_FIELDNAME') throw e; }
  }
}
module.exports = { kinds, manualKinds, recentSites, assigned, allowed, workshop, options, name, ensureWorkshop };
