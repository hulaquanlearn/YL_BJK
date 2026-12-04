const express = require('express');
const multer = require('multer');
const { ApiError, asyncHandler } = require('../utils');
const { MAX_CARD_BYTES, recognizeInventoryCard } = require('../inventory-card-recognition');
const { inventoryOrderSubmitScope } = require('../workshop-scope');

const router = express.Router();
const cardUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_CARD_BYTES, files: 1, fields: 1, fieldSize: 80 }
}).single('photo');
const recognizing = new Set();

router.post('/inventory-card-recognitions', (req, res, next) => {
  cardUpload(req, res, (error) => error
    ? next(new ApiError(400, '请拍摄一张 8 MB 以内的账务卡照片'))
    : next());
}, asyncHandler(async (req, res) => {
  const workshopCode = inventoryOrderSubmitScope(req.user, req.body?.workshopCode);
  if (!workshopCode) throw new ApiError(400, '请选择盘点车间');
  const account = String(req.user.id);
  if (recognizing.has(account) || recognizing.size >= 6) {
    throw new ApiError(429, '正在处理账务卡，请稍后重试');
  }
  recognizing.add(account);
  try {
    const config = require('../fire-recognition').configuration();
    const data = await recognizeInventoryCard(req.file, { config });
    res.set('Cache-Control', 'no-store').json({ success: true, data });
  } finally {
    recognizing.delete(account);
  }
}));

module.exports = router;
