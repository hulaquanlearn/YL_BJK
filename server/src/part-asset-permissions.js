const path = require('node:path');
const { ApiError, asyncHandler } = require('./utils');
const { workshopForRole, partsReadScope } = require('./workshop-scope');
const { isRawEmployee } = require('./raw-staff-access');

function assertAssetScope(user, workshops) {
  if (user?.role === 'admin') return;
  const own = workshopForRole(user?.role);
  if (!own || !['raw_grain', 'qu_making', 'brewing'].includes(user.role)
    || !workshops.length || workshops.some(code => code !== own)) {
    throw new ApiError(403, '共用物料资源仅系统管理员可修改；车间管理员只能修改本车间独占物料');
  }
}

async function withPartAssetWrite(pool, user, partIds, action, beforeLocks) {
  const ids = [...new Set(partIds.map(Number))].sort((a, b) => a - b);
  if (!ids.length || ids.some(id => !Number.isSafeInteger(id) || id < 1)) throw new ApiError(400, '备件ID无效');
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    if (beforeLocks) await beforeLocks(connection);
    // Adding inventory for an existing master also locks parts first. Keep the
    // ownership check and resource write under the same master locks.
    const placeholders = ids.map(() => '?').join(',');
    const [parts] = await connection.query(`SELECT id FROM parts WHERE id IN (${placeholders}) AND COALESCE(active,1)=1 ORDER BY id FOR UPDATE`, ids);
    if (parts.length !== ids.length) throw new ApiError(404, '部分备件不存在或已停用');
    const [rows] = await connection.query(`SELECT part_id,COALESCE(workshop_code,'raw_grain') AS workshopCode FROM inventory WHERE part_id IN (${placeholders}) AND COALESCE(active,1)=1 ORDER BY id FOR UPDATE`, ids);
    for (const id of ids) assertAssetScope(user, rows.filter(row => Number(row.part_id) === id).map(row => row.workshopCode));
    const result = await action(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
}

function partAssetReadScope(pool, { bundled = false } = {}) {
  return asyncHandler(async (req, _res, next) => {
    const workshop = partsReadScope(req.user);
    let relative;
    try { relative = decodeURIComponent(req.path); }
    catch { throw new ApiError(404, '备件资源不存在'); }
    if (relative.includes('\\') || relative.includes('\0')) throw new ApiError(404, '备件资源不存在');
    if (bundled && !/\.(?:jpe?g|png|gif|webp|bmp|glb|gltf)$/i.test(relative)) return next();
    const normalized = path.posix.normalize('/' + relative);
    if (bundled && normalized === '/warehouse-layouts/qu-making-room-v1.glb') {
      if (isRawEmployee(req.user) || (workshop && workshop !== 'qu_making')) throw new ApiError(404, '备件资源不存在');
      return next();
    }
    if (!workshop) return next();
    const url = req.baseUrl + normalized;
    const [[result]] = await pool.query(`SELECT COUNT(*) AS referencesFound, MAX(visible) AS visible FROM (
      SELECT COALESCE(p.active,1)=1 AND EXISTS (SELECT 1 FROM inventory i WHERE i.part_id=p.id
        AND COALESCE(i.active,1)=1 AND COALESCE(i.workshop_code,'raw_grain')=?) AS visible
      FROM parts p WHERE BINARY p.image_url=BINARY ?
      UNION ALL
      SELECT m.active=1 AND (m.workshop_code IS NULL OR m.workshop_code=? OR EXISTS (
        SELECT 1 FROM parts p JOIN inventory i ON i.part_id=p.id WHERE p.bound_model_id=m.id
        AND COALESCE(p.active,1)=1 AND COALESCE(i.active,1)=1 AND COALESCE(i.workshop_code,'raw_grain')=?
      )) AS visible
      FROM part_models m WHERE BINARY m.image_url=BINARY ? OR BINARY m.model_url=BINARY ?
    ) AS reference_records`, [workshop, url, workshop, workshop, url, url]);
    if (Number(result.visible) || (bundled && !Number(result.referencesFound))) return next();
    throw new ApiError(404, '备件资源不存在');
  });
}

module.exports = { assertAssetScope, withPartAssetWrite, partAssetReadScope };
