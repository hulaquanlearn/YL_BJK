const { randomUUID } = require('node:crypto');
const multer = require('multer');
const sharp = require('sharp');
const { ApiError, asyncHandler } = require('./utils');
const { parseInventoryId } = require('./inventory-guards');
const { inventoryOrderScope, inventoryOrderSubmitScope } = require('./workshop-scope');
const { visibleRecord } = require('./business-record-archive');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 1, fields: 1 }
}).single('photo');

async function ensureSchema(db) {
  await db.query(`CREATE TABLE IF NOT EXISTS inventory_count_photos (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
    inventory_id BIGINT UNSIGNED NOT NULL, owner_id BIGINT UNSIGNED NOT NULL,
    order_id BIGINT UNSIGNED DEFAULT NULL, workshop_code VARCHAR(30) NOT NULL,
    photo MEDIUMBLOB NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY inventory_count_photo_item (order_id,inventory_id),
    KEY inventory_count_photo_drafts (owner_id,order_id,created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`);
}

function photoSelection(input, inventoryIds) {
  if (input === undefined || (Array.isArray(input) && !input.length)) return [];
  if (!Array.isArray(input) || input.length > inventoryIds.length) throw new ApiError(400, '盘点照片范围无效');
  const allowed = new Set(inventoryIds.map(Number));
  const photos = new Set(), items = new Set();
  return input.map(item => {
    const inventoryId = parseInventoryId(item?.inventoryId, '照片库存记录ID');
    const photoId = item?.photoId;
    if (!allowed.has(inventoryId) || items.has(inventoryId) || photos.has(photoId)
      || typeof photoId !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(photoId)) {
      throw new ApiError(400, '照片必须对应本次盘点项目，每项最多一张');
    }
    photos.add(photoId);
    items.add(inventoryId);
    return { inventoryId, photoId };
  });
}

async function bindPhotos(db, entries, orderId, user, workshopCode) {
  if (!entries.length) return;
  for (const { inventoryId, photoId } of [...entries].sort((a, b) => a.inventoryId - b.inventoryId)) {
    const [result] = await db.query(`UPDATE inventory_count_photos SET order_id=? WHERE id=? AND order_id IS NULL
      AND inventory_id=? AND owner_id=? AND workshop_code=?`, [orderId, photoId, inventoryId, user.id, workshopCode]);
    if (result.affectedRows !== 1) throw new ApiError(409, '盘点照片已失效或与备件不一致，请重新拍照或移除照片后提交');
  }
}

function registerPhotoRoutes(router, pool) {
  router.post('/inventory-count-photos', (req, res, next) => upload(req, res, error => {
    if (error || !req.file) return next(new ApiError(400, '请选择8MB以内的照片'));
    next();
  }), asyncHandler(async (req, res) => {
    const id = parseInventoryId(req.body.inventoryId, '库存记录ID');
    const [[inventory]] = await pool.query('SELECT workshop_code FROM inventory WHERE id=? AND COALESCE(active,1)=1', [id]);
    if (!inventory) throw new ApiError(404, '库存记录已不存在');
    const workshopCode = inventoryOrderSubmitScope(req.user, inventory.workshop_code || 'raw_grain');
    let photo;
    try {
      photo = await sharp(req.file.buffer, { limitInputPixels: 30000000 }).rotate()
        .resize({ width: 1440, height: 1440, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer();
    } catch { throw new ApiError(400, '无法读取照片，请重新拍照'); }
    if (photo.length > 2 * 1024 * 1024) throw new ApiError(400, '照片过大，请重新拍照');
    const photoId = randomUUID();
    await pool.query('INSERT INTO inventory_count_photos(id,inventory_id,owner_id,workshop_code,photo) VALUES(?,?,?,?,?)',
      [photoId, id, req.user.id, workshopCode, photo]);
    res.status(201).json({ success: true, data: { photoId } });
  }));
  router.get('/inventory-orders/:id/photos/:inventoryId', asyncHandler(async (req, res) => {
    const id = parseInventoryId(req.params.id, '盘点单ID');
    const inventoryId = parseInventoryId(req.params.inventoryId, '库存记录ID');
    const [[order]] = await pool.query(`SELECT workshop_code FROM inventory_orders WHERE id=? AND ${visibleRecord('inventory_orders','inventory_orders.id')}`, [id]);
    if (!order) throw new ApiError(404, '盘点单不存在');
    inventoryOrderScope(req.user, order.workshop_code || 'raw_grain');
    const [[row]] = await pool.query('SELECT photo FROM inventory_count_photos WHERE order_id=? AND inventory_id=?', [id, inventoryId]);
    if (!row) throw new ApiError(404, '这项盘点没有照片');
    res.set('Cache-Control', 'private, no-store').type('image/jpeg').send(row.photo);
  }));
}

async function photoInventoryIds(db, orderId) {
  const [rows] = await db.query('SELECT inventory_id FROM inventory_count_photos WHERE order_id=? ORDER BY inventory_id', [orderId]);
  return rows.map(row => String(row.inventory_id));
}

module.exports = { ensureSchema, photoSelection, bindPhotos, registerPhotoRoutes, photoInventoryIds };
