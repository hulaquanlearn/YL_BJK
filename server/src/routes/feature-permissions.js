const express = require('express');
const { requireRole } = require('../auth');
const { ApiError, asyncHandler } = require('../utils');
const { catalog, roles, normalizeRules, storedRules, normalizeVisibility, storedVisibility } = require('../feature-permissions');

const {transaction}=require('../repair-orders');
const {permissionsChanged,publish}=require('../messages');

async function target(pool, scope, id) {
  if (scope === 'role' && roles.has(id)) return { subject: `role:${id}`, role: id };
  if (scope !== 'account' || !/^[1-9]\d{0,18}$/.test(id)) throw new ApiError(400, '无效的权限设置对象');
  const [[account]] = await pool.query('SELECT id, role FROM app_users WHERE id = ?', [id]);
  if (!account) throw new ApiError(404, '账号不存在');
  if (!roles.has(account.role)) throw new ApiError(403, '系统管理员账号保有完整的管理权限');
  return { subject: `account:${account.id}`, role: account.role };
}

function createRouter(pool) {
  const router = express.Router();
  router.use(requireRole('admin'));
  router.get('/:scope/:id', asyncHandler(async (req, res) => {
    const { subject, role } = await target(pool, req.params.scope, req.params.id);
    const roleSubject = `role:${role}`;
    const [rows] = await pool.query('SELECT subject, rules, entry_visibility, revision FROM app_feature_permissions WHERE subject IN (?, ?)', [subject, roleSubject]);
    const record = rows.find(row => row.subject === subject);
    const roleRecord = rows.find(row => row.subject === roleSubject);
    res.json({ success: true, data: {
      catalog, role, rules: storedRules(record?.rules), revision: record?.revision ?? 0,
      roleRules: storedRules(roleRecord?.rules),
      visibility: storedVisibility(record?.entry_visibility),
      roleVisibility: storedVisibility(roleRecord?.entry_visibility)
    } });
  }));

  router.put('/:scope/:id', asyncHandler(async (req, res) => {
    const { subject } = await target(pool, req.params.scope, req.params.id);
    const rules = JSON.stringify(normalizeRules(req.body?.rules));
    const visibility = req.body?.visibility === undefined ? null : JSON.stringify(normalizeVisibility(req.body.visibility));
    const revision = req.body?.revision;
    if (!Number.isInteger(revision) || revision < 0) throw new ApiError(400, '权限版本无效');
    const recipients=await transaction(pool,async connection=>{
      if (revision === 0) {
        try {
          await connection.query('INSERT INTO app_feature_permissions (subject, rules, entry_visibility, updated_by) VALUES (?, ?, ?, ?)', [subject, rules, visibility, req.user.id]);
        } catch (error) {
          if (error.code !== 'ER_DUP_ENTRY') throw error;
          throw new ApiError(409, '权限已被其他管理员更新，请重新打开后再修改');
        }
      } else {
        const [result] = await connection.query('UPDATE app_feature_permissions SET rules = ?, entry_visibility = COALESCE(?, entry_visibility), revision = revision + 1, updated_by = ? WHERE subject = ? AND revision = ?', [rules, visibility, req.user.id, subject, revision]);
        if (!result.affectedRows) throw new ApiError(409, '权限已被其他管理员更新，请重新打开后再修改');
      }
      return permissionsChanged(connection,req.params.scope,req.params.id);
    });
    publish(recipients);
    res.json({ success: true, data: { revision: revision + 1 } });
  }));
  return router;
}

module.exports = { createRouter };
