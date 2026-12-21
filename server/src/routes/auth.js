const express = require('express');
const rateLimit = require('express-rate-limit');
const { pool } = require('../db');
const { ApiError, asyncHandler } = require('../utils');
const { publicUser, createSession, requireAuth, setAssetCookie, clearAssetCookie } = require('../auth');
const { validatePassword } = require('../password-policy');
const { hashPassword, verifyPassword } = require('../password');

const router = express.Router();
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, msg: '登录尝试过多，请15分钟后再试' }
});

const passwordChangeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: true, legacyHeaders: false,
  keyGenerator: req => String(req.user.id),
  message: { success: false, msg: '密码验证尝试过多，请15分钟后再试' }
});

router.post('/login', loginLimiter, asyncHandler(async (req, res) => {
  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');
  if (!username || !password) throw new ApiError(400, '请输入用户名和密码');

  const [rows] = await pool.query(
    `SELECT id, username, password_hash, display_name, role, staff_workshop_code, staff_position,
            enabled, token_version, inquiry_unlimited
     FROM app_users WHERE username = ? AND CAST(username AS BINARY) = CAST(? AS BINARY) LIMIT 1`,
    [username, username]
  );
  const user = rows[0];
  const valid = user ? await verifyPassword(password, user.password_hash) : false;
  if (!valid || !Number(user.enabled)) throw new ApiError(401, '用户名或密码错误');

  const connection = await pool.getConnection();
  let token, account;
  try {
    await connection.beginTransaction();
    const [latest] = await connection.query(
      `SELECT id, username, password_hash, display_name, role, staff_workshop_code, staff_position,
              enabled, token_version, inquiry_unlimited FROM app_users WHERE id = ? FOR UPDATE`, [user.id]);
    const current = latest[0];
    if (!current || !Number(current.enabled) || current.password_hash !== user.password_hash
      || Number(current.token_version) !== Number(user.token_version)) throw new ApiError(401, '账号状态已变化，请重新登录');
    // 首次登录就返回与 /auth/me 相同的角色和个人设置，避免首屏短暂显示受限入口。
    if (current.role === 'admin') {
      account = publicUser(current);
    } else {
      const role = 'role:' + current.role;
      const subject = 'account:' + current.id;
      const [settings] = await connection.query(
        'SELECT subject, rules, entry_visibility FROM app_feature_permissions WHERE subject IN (?, ?)',
        [role, subject]
      );
      const inherited = settings.find(item => item.subject === role);
      const individual = settings.find(item => item.subject === subject);
      account = publicUser({
        ...current,
        role_feature_rules: inherited?.rules,
        role_entry_visibility: inherited?.entry_visibility,
        account_feature_rules: individual?.rules,
        account_entry_visibility: individual?.entry_visibility
      });
    }
    await connection.query('UPDATE app_users SET last_login_at = NOW() WHERE id = ?', [user.id]);
    token = await createSession(user.id, connection, req);
    await connection.commit();
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
  setAssetCookie({get:()=>`Bearer ${token}`}, res);
  account.fireAccess = await require('../fire-access').loadFireAccess(account, pool);
  res.json({ success: true, data: { token, user: account } });
}));

router.get('/me', requireAuth, asyncHandler(async (req, res) => {
  setAssetCookie(req, res);
  const user = { ...req.user, fireAccess: await require('../fire-access').loadFireAccess(req.user, pool) };
  res.json({ success: true, data: { user } });
}));

router.patch('/profile', requireAuth, asyncHandler(async (req, res) => {
  const displayName = require('../personal-profile').profileName(req.body);
  await pool.query('UPDATE app_users SET display_name = ? WHERE id = ?', [displayName, req.user.id]);
  const user = { ...req.user, displayName, fireAccess: await require('../fire-access').loadFireAccess(req.user, pool) };
  res.json({ success: true, data: { user } });
}));

router.post('/logout', requireAuth, asyncHandler(async (req, res) => {
  await pool.query('DELETE FROM app_sessions WHERE id = ?', [req.sessionId]);
  clearAssetCookie(res);
  res.json({ success: true, msg: '已退出登录' });
}));

router.post('/change-password', requireAuth, passwordChangeLimiter, asyncHandler(async (req, res) => {
  const oldPassword = String(req.body?.oldPassword || '');
  const newPassword = validatePassword(req.body?.newPassword);
  const [rows] = await pool.query('SELECT password_hash, token_version FROM app_users WHERE id = ? LIMIT 1', [req.user.id]);
  if (!rows.length || !(await verifyPassword(oldPassword, rows[0].password_hash))) {
    throw new ApiError(400, '原密码不正确');
  }
  if (await verifyPassword(newPassword, rows[0].password_hash)) throw new ApiError(400, '新密码不能与原密码相同');
  const passwordHash = await hashPassword(newPassword);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [latest] = await connection.query('SELECT password_hash, token_version, enabled FROM app_users WHERE id = ? FOR UPDATE', [req.user.id]);
    const current = latest[0];
    if (!current || !Number(current.enabled) || current.password_hash !== rows[0].password_hash
      || Number(current.token_version) !== Number(rows[0].token_version)) throw new ApiError(401, '账号状态已变化，请重新登录');
    await connection.query('UPDATE app_users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?', [passwordHash, req.user.id]);
    await connection.query('DELETE FROM app_sessions WHERE user_id = ?', [req.user.id]);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
  clearAssetCookie(res);
  res.json({ success: true, msg: '密码修改成功，请重新登录' });
}));

module.exports = router;
