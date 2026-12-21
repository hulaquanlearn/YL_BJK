const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path');
const crypto = require('crypto');
const config = require('./config');
const { pool, checkDatabase, ensureSchema } = require('./db');
const { startFireRecordArchive } = require('./fire-record-archive');
const partsRouter = require('./routes/parts');
const inventoryRouter = require('./routes/inventory');
const aiRouter = require('./routes/ai');
const authRouter = require('./routes/auth');
const usersRouter = require('./routes/users');
const warehouseLayoutRouter = require('./routes/warehouse-layout');
const operationsRouter = require('./routes/operations');
const knowledgeRouter = require('./routes/knowledge');
const { requireAuth, requireAssetAuth, assertAuthConfig } = require('./auth');
const { privateResponse, createAccessLimits } = require('./data-protection');
const { enforceReadOnly } = require('./workshop-scope');
const { partAssetReadScope } = require('./part-asset-permissions');
const featurePermissions = require('./feature-permissions');

assertAuthConfig();

const app = express();
app.set('trust proxy', 'loopback');
app.use(helmet());
app.use(cors({ origin: false }));
app.use(privateResponse);
const accessLimits = createAccessLimits();
app.use(accessLimits.ip);
app.use(express.json({ limit: '1mb' }));
app.use(express.text({ type: 'text/plain', limit: '8kb' }));
// All uploaded and bundled model/reference assets require a live session.
// No business directory is publicly mapped, including the packaged reference photos.
app.use('/uploads', requireAssetAuth, accessLimits.asset);
const privateStatic = { index:false, dotfiles:'deny', cacheControl:false, etag:false, lastModified:false };
const checkPartAsset = partAssetReadScope(pool);
app.use('/uploads/part-images', checkPartAsset, express.static(config.parts.uploadDir, privateStatic));
app.use('/uploads/part-models', checkPartAsset, express.static(config.parts.modelDir, privateStatic));
const modelRoots = process.env.MODEL_ASSETS_DIR ? [path.resolve(process.env.MODEL_ASSETS_DIR)]
  : [path.resolve(__dirname, '../../web/dist'), path.resolve(__dirname, '../../spare-parts-web-release/public')];
app.use('/models', requireAssetAuth, accessLimits.asset, partAssetReadScope(pool, { bundled: true }),
  require('./model-transfer').compressedModelTransfer(modelRoots),
  ...modelRoots.map(root => express.static(path.join(root, 'models'), privateStatic)));

app.get('/api/health', async (_req, res) => {
  try {
    await checkDatabase();
    res.json({ success: true, service: 'spare-parts-api', database: 'connected' });
  } catch (error) {
    res.status(503).json({ success: false, service: 'spare-parts-api', database: 'unavailable' });
  }
});

app.use('/api/auth', authRouter);
app.use('/api/auth/avatar',requireAuth,accessLimits.account,require('./avatar').router(pool));
require('./repair-alerts').mount(app,pool,accessLimits);
app.use('/api', requireAuth);
app.use('/api', featurePermissions.enforceFeaturePermissions);
app.use('/api', require('./ai-channels').router());
app.use('/api', require('./ai-channels').middleware());
app.use('/api', require('./ai-call-audit').auditMiddleware());
// Fire inspection has its own area grants. Keep it outside inventory-only
// employee/read-only gates; the router rechecks every request's fire grants.
app.use('/api/fire-inspection', accessLimits.account, accessLimits.hourly,
  (req, res, next) => /\/export$/.test(req.path) ? accessLimits.download(req, res, next) : next(),
  require('./routes/fire-inspection').createRouter(pool));
app.use('/api/messages', accessLimits.account, accessLimits.hourly, require('./routes/messages').createRouter(pool));
// Independent technician policy; inventory write grants remain unchanged.
app.use('/api/repair-orders', accessLimits.account, accessLimits.hourly, require('./routes/repair-orders').createRouter(pool));
app.use('/api/maintenance-records', accessLimits.account, accessLimits.hourly,
  (req,res,next)=>(req.path==='/export'||/^\/standards\/\d+\/export\/?$/i.test(req.path))?accessLimits.download(req,res,next):next(),
  require('./routes/maintenance-records').createRouter());
app.use('/api/professional-inspection', accessLimits.account, accessLimits.hourly,
  (req,res,next)=>req.path==='/export'?accessLimits.download(req,res,next):next(),
  require('./routes/professional-inspection').createRouter());
app.use('/api', require('./raw-staff-access').enforceRawEmployeeAccess);
app.use('/api', accessLimits.account, accessLimits.hourly);
app.use('/api', (req, res, next) => {
  // PDF.js requests independent pieces, not a new download for each page.
  // Auth, feature/workshop permissions, IP/account minute/hour limits remain.
  const previewRange = req.method === 'GET' && /^\/knowledge\/\d+\/preview$/.test(req.path)
    && /^bytes=\d*-\d*$/.test(req.headers.range || '');
  return !previewRange && /\/(download|preview|import-template|export)$/.test(req.path)
    ? accessLimits.download(req, res, next) : next();
});
app.use('/api/data-management', require('./routes/data-management').createRouter());
app.use('/api/robot-program', require('./routes/robot-program').createRouter());
app.use('/api/personal-usage', require('./routes/personal-usage').createRouter());
app.use('/api/control-passwords', require('./routes/control-passwords').createRouter());
app.use('/api/tool-ledger', require('./routes/tool-ledger').createRouter(pool));
app.use('/api', enforceReadOnly);
app.use('/api/users/feature-permissions', require('./routes/feature-permissions').createRouter(pool));
app.use('/api/users', usersRouter);
app.use('/api', partsRouter);
app.use('/api', inventoryRouter);
app.use('/api', require('./routes/inventory-card'));
app.use('/api', warehouseLayoutRouter);
app.use('/api', operationsRouter);
app.use('/api', knowledgeRouter);
app.use('/api', aiRouter);
app.use('/api', require('./routes/inquiry').createRouter());

app.use((_req, res) => {
  res.status(404).json({ success: false, msg: '接口不存在' });
});

app.use((error, _req, res, _next) => {
  const operationalStatus = Number(error.status);
  const status = operationalStatus || 500;
  const errorId = status >= 500 ? crypto.randomUUID() : undefined;
  if (status >= 500) console.error(`[${errorId}]`, error);
  res.status(status).json({
    success: false,
    msg: operationalStatus ? error.message : `服务器内部错误（错误编号：${errorId}）`,
    errorId,
    // 行号、字段、原因和建议属于可安全返回的业务校验信息；内部异常细节不对外暴露。
    details: operationalStatus ? error.details : (config.env === 'development' ? error.details : undefined)
  });
});

async function start() {
  // Do not report the PM2 process as healthy when the database or an
  // incremental schema repair failed. Finish all required checks first.
  await checkDatabase();
  console.log('MySQL connected');
  await ensureSchema();
  await featurePermissions.ensureSchema(pool);
  await require('./tool-ledger').ensureSchema(pool);
  await require('./fire-month-recycle').ensureSchema(pool);
  await require('./inventory-count-photos').ensureSchema(pool);
  await require('./repair-orders').ensureSchema(pool);
  await require('./messages').ensureSchema(pool);
  await require('./avatar').ensureSchema(pool);
  console.log('Schema check complete');
  const fireRecordArchive = startFireRecordArchive(pool);
  // Retention may delete a full month of photos. Do not block unrelated requests.
  const server = app.listen(config.port, '127.0.0.1', () => {
    console.log(`Spare parts API listening on 127.0.0.1:${config.port}`);
  });
  server.once('close', require('./repair-push').start(pool));
  server.once('close', fireRecordArchive.stop);
  return server;
}

if (require.main === module) {
  start().catch(error => {
    console.error('Startup failed:', error);
    process.exitCode = 1;
  });
}

module.exports = app;
module.exports.start = start;
