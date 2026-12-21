const crypto = require('crypto');
const config = require('./config');
const { pool } = require('./db');
const { ApiError, asyncHandler } = require('./utils');
const { workshopForRole } = require('./workshop-scope');
const { effectiveRules, effectiveVisibility } = require('./feature-permissions');
const ASSET_COOKIE = 'spare_parts_asset_session';
function assetCookieOptions(path) {
  return { httpOnly:true, secure:config.env==='production', sameSite:'strict', path };
}
function setAssetCookie(req, res) {
  const token = String(req.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (/^[A-Za-z0-9_-]{40,100}$/.test(token)) {
    for (const path of ['/uploads','/models']) res.cookie(ASSET_COOKIE, token, assetCookieOptions(path));
  }
}
function clearAssetCookie(res) { for (const path of ['/uploads','/models']) res.clearCookie(ASSET_COOKIE, assetCookieOptions(path)); }

function inquiryUnlimitedFor(role, value) {
  return role === 'admin' || Number(value) === 1;
}

function publicUser(row) {
  return {
    id: String(row.id),
    username: row.username,
    displayName: row.display_name,
    role: row.role,
    enabled: Boolean(row.enabled),
    workshopCode: workshopForRole(row.role) || row.staff_workshop_code || null,
    staffWorkshopCode: row.staff_workshop_code || null,
    staffPosition: row.staff_position || null,
    inquiryUnlimited: inquiryUnlimitedFor(row.role, row.inquiry_unlimited),
    featurePermissions: effectiveRules(row),
    featureVisibility: effectiveVisibility(row)
  };
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function isNativeApp(req) {
  return /\bDigitalWorkbench(?:Android|IOS|Harmony)\//.test(String(req?.get?.('user-agent') || ''));
}

async function createSession(userId, executor = pool, req) {
  const token = crypto.randomBytes(32).toString('base64url');
  const hours = Math.min(Math.max(Number(config.auth.sessionHours) || 8, 1), 168);
  const expiresAt = isNativeApp(req) ? null : new Date(Date.now() + hours * 60 * 60 * 1000);
  await executor.query('DELETE FROM app_sessions WHERE expires_at <= NOW()');
  await executor.query(
    'INSERT INTO app_sessions (user_id, token_hash, expires_at) VALUES (?, ?, ?)',
    [userId, hashToken(token), expiresAt]
  );
  return token;
}

const requireAuth = asyncHandler(async (req, _res, next) => {
  const authorization = String(req.get('authorization') || '');
  const match = authorization.match(/^Bearer\s+([A-Za-z0-9_-]{40,100})$/);
  if (!match) throw new ApiError(401, '请先登录');

  const [rows] = await pool.query(
    `SELECT u.id, u.username, u.display_name, u.role, u.staff_workshop_code, u.staff_position,
            u.enabled, u.inquiry_unlimited, s.id AS session_id, s.expires_at AS session_expires_at,
            rf.rules AS role_feature_rules, af.rules AS account_feature_rules,
            rf.entry_visibility AS role_entry_visibility, af.entry_visibility AS account_entry_visibility
     FROM app_sessions s
     INNER JOIN app_users u ON u.id = s.user_id
     LEFT JOIN app_feature_permissions rf ON rf.subject = CAST(CONCAT('role:', u.role) AS CHAR CHARACTER SET ascii) COLLATE ascii_bin
     LEFT JOIN app_feature_permissions af ON af.subject = CAST(CONCAT('account:', u.id) AS CHAR CHARACTER SET ascii) COLLATE ascii_bin
     WHERE s.token_hash = ? AND (s.expires_at IS NULL OR s.expires_at > NOW())
     LIMIT 1`,
    [hashToken(match[1])]
  );
  const user = rows[0];
  if (!user || !Number(user.enabled)) throw new ApiError(401, '登录已过期，请重新登录');
  if (isNativeApp(req) && user.session_expires_at != null) {
    // Upgrade only an existing, still-valid session. Revoked or expired tokens
    // cannot be resurrected by claiming to be an App client.
    const [result] = await pool.query(
      `UPDATE app_sessions s INNER JOIN app_users u ON u.id=s.user_id
       SET s.expires_at=NULL WHERE s.id=? AND s.token_hash=? AND s.expires_at>NOW() AND u.enabled=1`,
      [user.session_id, hashToken(match[1])]
    );
    if (!result.affectedRows) {
      const [current] = await pool.query(
        `SELECT s.id FROM app_sessions s INNER JOIN app_users u ON u.id=s.user_id
         WHERE s.id=? AND s.token_hash=? AND s.expires_at IS NULL AND u.enabled=1`,
        [user.session_id, hashToken(match[1])]
      );
      if (!current.length) throw new ApiError(401, '登录已过期，请重新登录');
    }
  }
  req.user = publicUser(user);
  req.sessionId = user.session_id;
  next();
});

function requireAssetAuth(req, res, next) {
  if (!['GET','HEAD'].includes(req.method)) return next(new ApiError(405, '资源仅供读取'));
  // Cookies are accepted only for read-only uploaded assets, never for API writes.
  if (!req.get('authorization')) {
    const value = String(req.get('cookie') || '').split(';').map(item => item.trim())
      .find(item => item.startsWith(ASSET_COOKIE + '='))?.slice(ASSET_COOKIE.length + 1);
    if (value) req.headers.authorization = `Bearer ${value}`;
  }
  return requireAuth(req, res, next);
}

function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      next(new ApiError(403, '当前账号没有此操作权限'));
      return;
    }
    next();
  };
}

function assertAuthConfig() {
  const hours = Number(config.auth.sessionHours);
  if (!Number.isFinite(hours) || hours < 1 || hours > 168) {
    throw new Error('SESSION_HOURS必须为1至168之间的数字');
  }
}

module.exports = { publicUser, inquiryUnlimitedFor, createSession, requireAuth, requireRole, assertAuthConfig, requireAssetAuth, setAssetCookie, clearAssetCookie };
