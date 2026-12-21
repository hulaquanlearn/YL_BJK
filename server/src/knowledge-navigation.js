'use strict';

const { ApiError } = require('./utils');
const { FAMILIES } = require('./knowledge-reference');

const SOURCES = ['maintenance', 'equipment', 'parts'];
const MAX_ENTRIES = 120;
const MAX_LABEL_LENGTH = 80;
const MAX_ID_LENGTH = 80;
const CUSTOM_ID = /^custom_[A-Za-z0-9][A-Za-z0-9_-]*$/;
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u;

function defaultNavigation() {
  return {
    revision: 1,
    items: [
      { id: 'maintenance', label: '维保知识', source: 'maintenance', children: [
        { id: 'custom_maintenance_agv', label: 'AGV', value: 'AGV' },
        { id: 'custom_maintenance_station', label: '工作站', value: '工作站' }
      ] },
      { id: 'equipment', label: '设备资料', source: 'equipment', children: [
        { id: 'custom_equipment_documents', label: '设备资料', value: '设备资料' },
        { id: 'custom_equipment_process', label: '工艺资料', value: '工艺资料' },
        { id: 'custom_equipment_plc', label: 'PLC程序', value: 'PLC程序' },
        { id: 'custom_equipment_robot', label: '机器人程序', value: '机器人程序' },
        { id: 'custom_equipment_safety', label: '安全规范', value: '安全规范' },
        { id: 'custom_equipment_operations', label: '操作规程', value: '操作规程' },
        { id: 'custom_equipment_other', label: '其他', value: '其他' }
      ] },
      { id: 'parts', label: '备件资料', source: 'parts', children: FAMILIES.map((value, index) => ({
        // Fixed identifiers: renaming a label never changes its filter or identity.
        id: ['custom_parts_bearings', 'custom_parts_pneumatics', 'custom_parts_electrical',
          'custom_parts_transmission', 'custom_parts_seals', 'custom_parts_conveying', 'custom_parts_other'][index],
        label: value, value
      })) }
    ]
  };
}

function objectWithKeys(value, keys, field) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some(key => !keys.includes(key))) {
    throw new ApiError(400, `${field}格式无效或包含不支持的字段`);
  }
}

function text(value, max, field) {
  if (typeof value !== 'string' || !value.trim() || value.length > max || CONTROL.test(value)) {
    throw new ApiError(400, `${field}须为1至${max}字符且不能包含控制字符`);
  }
  return value.trim();
}

function validateNavigation(value) {
  objectWithKeys(value, ['revision', 'items'], '导航配置');
  if (!Number.isSafeInteger(value.revision) || value.revision < 1) throw new ApiError(400, '导航版本无效');
  if (!Array.isArray(value.items) || value.items.length < 1 || value.items.length > MAX_ENTRIES) {
    throw new ApiError(400, `导航须保留至少1个入口，且每层最多${MAX_ENTRIES}项`);
  }
  let count = value.items.length;
  const ids = new Set();
  const labels = new Set();
  function identifier(raw, top = false) {
    const id = text(raw, MAX_ID_LENGTH, '导航ID');
    if (id !== raw || !(CUSTOM_ID.test(id) || (top && SOURCES.includes(id)))) throw new ApiError(400, '导航ID须为内置ID或custom_开头的字母数字标识');
    if (ids.has(id)) throw new ApiError(400, '导航ID不能重复');
    ids.add(id);
    return id;
  }
  const items = value.items.map(item => {
    objectWithKeys(item, ['id', 'label', 'source', 'children'], '导航入口');
    const id = identifier(item.id, true);
    const label = text(item.label, MAX_LABEL_LENGTH, '导航名称');
    if (labels.has(label)) throw new ApiError(400, '同级导航名称不能重复');
    labels.add(label);
    if (!SOURCES.includes(item.source) || (SOURCES.includes(id) && id !== item.source)) throw new ApiError(400, '导航资料类型无效');
    if (!Array.isArray(item.children) || item.children.length > MAX_ENTRIES) throw new ApiError(400, `子导航每层最多${MAX_ENTRIES}项`);
    count += item.children.length;
    if (count > MAX_ENTRIES) throw new ApiError(400, `导航总计最多${MAX_ENTRIES}个入口`);
    const childLabels = new Set(), filters = new Set();
    const children = item.children.map(child => {
      objectWithKeys(child, ['id', 'label', 'value'], '子导航');
      const childId = identifier(child.id);
      const childLabel = text(child.label, MAX_LABEL_LENGTH, '子导航名称');
      const filter = text(child.value, 80, '子导航筛选值');
      // These strings are category/referenceFamily filter VALUES, never SQL or new partitions.
      if (filter !== child.value || (item.source === 'parts' && !FAMILIES.includes(filter)) ||
          (item.source !== 'parts' && filter === '备件资料')) throw new ApiError(400, '子导航筛选值无效');
      if (childLabels.has(childLabel)) throw new ApiError(400, '同级子导航名称不能重复');
      if (filters.has(filter)) throw new ApiError(400, '同级子导航筛选值不能重复');
      childLabels.add(childLabel);
      filters.add(filter);
      return { id: childId, label: childLabel, value: filter };
    });
    return { id, label, source: item.source, children };
  });
  return { revision: value.revision, items };
}

function createNavigationStore(pool) {
  let schemaPromise;
  function ensureSchema() {
    if (!schemaPromise) {
      schemaPromise = (async () => {
        await pool.query(`CREATE TABLE IF NOT EXISTS knowledge_navigation_config (
          id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
          revision BIGINT UNSIGNED NOT NULL,
          configuration JSON NOT NULL,
          updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
        await pool.query(`CREATE TABLE IF NOT EXISTS knowledge_navigation_history (
          revision BIGINT UNSIGNED NOT NULL PRIMARY KEY,
          configuration JSON NOT NULL,
          changed_by BIGINT UNSIGNED NULL,
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
        await pool.query(`INSERT INTO knowledge_navigation_config (id,revision,configuration)
          VALUES (1,1,?) ON DUPLICATE KEY UPDATE id=id`, [JSON.stringify(defaultNavigation())]);
      })().catch(error => {
        schemaPromise = undefined;
        throw error;
      });
    }
    return schemaPromise;
  }

  function decode(row) {
    // Never silently replace malformed stored data with defaults, which could lose edits.
    if (!row) throw new ApiError(500, '导航配置不存在');
    const data = validateNavigation(typeof row.configuration === 'string' ? JSON.parse(row.configuration) : row.configuration);
    if (data.revision !== Number(row.revision)) throw new ApiError(500, '导航配置版本不一致');
    return data;
  }

  return {
    ensureSchema,
    async get() {
      await ensureSchema();
      const [[row]] = await pool.query('SELECT revision,configuration FROM knowledge_navigation_config WHERE id=1');
      return decode(row);
    },
    async put(body, user) {
      const input = validateNavigation(body);
      await ensureSchema();
      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        const [[row]] = await connection.query('SELECT revision,configuration FROM knowledge_navigation_config WHERE id=1 FOR UPDATE');
        const current = decode(row);
        if (input.revision !== current.revision || current.revision === Number.MAX_SAFE_INTEGER) {
          throw new ApiError(409, '导航已被更新，请刷新后重试');
        }
        const next = { revision: current.revision + 1, items: input.items };
        // Keep the complete pre-edit snapshot, including deleted navigation IDs/filters.
        // Recovery: read configuration by revision from history, set its revision to the
        // current GET revision, and submit via the same administrator PUT endpoint.
        await connection.query(`INSERT INTO knowledge_navigation_history (revision,configuration,changed_by)
          VALUES (?,?,?)`, [current.revision, JSON.stringify(current), Number(user?.id) || null]);
        const [result] = await connection.query(`UPDATE knowledge_navigation_config
          SET revision=?,configuration=? WHERE id=1 AND revision=?`,
        [next.revision, JSON.stringify(next), current.revision]);
        if (!result.affectedRows) throw new ApiError(409, '导航已被更新，请刷新后重试');
        await connection.commit();
        return next;
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }
    }
  };
}

module.exports = { defaultNavigation, validateNavigation, createNavigationStore, MAX_ENTRIES };
