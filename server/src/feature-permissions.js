const { ApiError } = require('./utils');

// These settings cap module access. The module's own data and operation
// checks still apply to every request that passes this gate.
const FEATURES = [
  ['inventory', '备件总览', true, /^\/(?:parts|warehouse-areas|dashboard)(?:\/|$)/i],
  ['tool-ledger', '工具台账', true, /^\/tool-ledger(?:\/|$)/i],
  ['replenishment', '补货清单', true, /^\/replenishment\/?$/i],
  ['movements', '库存流水', false, /^\/(?:stock-movements|movement-reasons)(?:\/|$)/i],
  ['inventory-count', '盘点管理', true, /^\/(?:inventory-orders|inventory-card-recognitions|inventory-count-photos)(?:\/|$)/i],
  ['statistics', '备件统计', false, /^\/stats(?:\/|$)/i],
  ['warehouse-3d', '3D 库位', true, /^\/(?:warehouse-layout|staging-points)(?:\/|$)/i],
  ['model-library', '备件模型', true, /^\/(?:part-models|part-model-library|part-category-models)(?:\/|$)|^\/parts\/(?:model-bindings|batch-model|batch-images)(?:\/|$)/i],
  ['data-quality', '数据检查', false, /^\/data-quality(?:\/|$)/i],
  ['knowledge', '知识库', true, /^\/(?:knowledge|ai\/chat)(?:\/|$)/i],
  ['intelligent-inquiry', '智能问询', false, /^\/ai\/inquiry\/?$/i],
  ['robot-program', 'ABB 机器人程序', true, /^\/robot-program(?:\/|$)/i],
  ['fire-inspection', '消防点检', true, /^\/fire-inspection(?:\/|$)/i],
  ['repair-orders', '维修工单', true, /^\/repair-orders(?:\/|$)/i],
  ['maintenance-records', '维修记录', true, /^\/maintenance-records(?:\/|$)/i],
  ['professional-inspection', '专业点检', true, /^\/professional-inspection(?:\/|$)/i],
  ['control-passwords', '中控密码管理', true, /^\/control-passwords(?:\/|$)/i]
];
const catalog = [
  ...FEATURES.map(([key, label, editable]) => ({ key, label, editable })),
  { key: 'agv-vehicles', label: '设备模型展示', editable: false }
];
const levels = new Map(catalog.map(({ key, editable }) => [key, editable ? ['deny', 'read', 'edit'] : ['deny', 'read']]));
const roles = new Set(['viewer', 'raw_grain', 'qu_making', 'brewing']);

function normalizeRules(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new ApiError(400, '权限设置格式无效');
  const entries = Object.entries(input);
  if (entries.some(([key, value]) => !levels.get(key)?.includes(value))) throw new ApiError(400, '存在无效的功能或权限级别');
  return Object.fromEntries(entries);
}

function storedRules(json) {
  if (json == null) return {};
  return normalizeRules(typeof json === 'string' ? JSON.parse(json) : json);
}

function normalizeVisibility(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new ApiError(400, '入口显示设置格式无效');
  const entries = Object.entries(input);
  if (entries.some(([key, value]) => !levels.has(key) || !['show', 'hide'].includes(value))) {
    throw new ApiError(400, '存在无效的功能或显示设置');
  }
  return Object.fromEntries(entries);
}

function storedVisibility(json) {
  return json == null ? {} : normalizeVisibility(typeof json === 'string' ? JSON.parse(json) : json);
}

function effectiveVisibility(row) {
  if (row.role === 'admin') return {};
  return { ...storedVisibility(row.role_entry_visibility), ...storedVisibility(row.account_entry_visibility) };
}

function effectiveRules(row) {
  if (row.role === 'admin') return {};
  return { ...storedRules(row.role_feature_rules), ...storedRules(row.account_feature_rules) };
}

function requiredFeatures(path, method, body) {
  const read = ['GET', 'HEAD', 'OPTIONS'].includes(method);
  const edit = !read && !/^\/ai\/(?:inquiry|chat)\/?$|^\/robot-program\/library\/[^/]+\/simulate\/?$/i.test(path);
  if (/^\/parts\/[^/]+\/movements\/?$/i.test(path)) return [['movements', false]];
  if (/^\/stock-movements\/batch\/?$/i.test(path)) return [['inventory', true]];
  if (/^\/parts\/[^/]+\/config\/?$/i.test(path) && body?.onlyMissingPrice === true) {
    return [['inventory', true], ['replenishment', true]];
  }
  // Model routes are nested below /parts, so match the more specific module first.
  const match = FEATURES.slice(1).find(feature => feature[3].test(path)) || (FEATURES[0][3].test(path) && FEATURES[0]);
  return match ? [[match[0], edit]] : [];
}

function enforceFeaturePermissions(req, _res, next) {
  const rules = req.user?.featurePermissions;
  if (!rules || req.user?.role === 'admin') return next();
  for (const [feature, edit] of requiredFeatures(req.path, req.method, req.body)) {
    if (rules[feature] === 'deny' || edit && rules[feature] === 'read') {
      return next(new ApiError(403, edit && rules[feature] === 'read' ? '当前账号对此功能仅有查看权限' : '当前账号无权使用此功能'));
    }
  }
  return next();
}

async function ensureSchema(pool) {
  await pool.query(`CREATE TABLE IF NOT EXISTS app_feature_permissions (
    subject VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
    rules JSON NOT NULL,
    entry_visibility JSON NULL,
    revision INT UNSIGNED NOT NULL DEFAULT 1,
    updated_by BIGINT UNSIGNED NOT NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB`);
  const [columns] = await pool.query("SHOW COLUMNS FROM app_feature_permissions LIKE 'entry_visibility'");
  if (columns.length) return;
  try {
    await pool.query('ALTER TABLE app_feature_permissions ADD COLUMN entry_visibility JSON NULL');
  } catch (error) {
    if (error.code !== 'ER_DUP_FIELDNAME') throw error;
  }
}

module.exports = { catalog, roles, normalizeRules, storedRules, effectiveRules, normalizeVisibility, storedVisibility, effectiveVisibility, enforceFeaturePermissions, ensureSchema };
