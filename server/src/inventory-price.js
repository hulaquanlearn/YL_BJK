'use strict';

const { parseNonNegativeQuantity } = require('./inventory-guards');

// Existing Qu zeros were placeholders. A new explicit zero is a recorded price.
// An explicit NULL marks one inventory row unmaintained without falling back.
const PRICE_SQL = `CASE
   WHEN i.price_is_explicit=1 THEN i.price_override
   WHEN i.workshop_code='qu_making' THEN NULLIF(COALESCE(i.price_override,p.price),0)
   ELSE COALESCE(i.price_override,p.price)
 END`;

function parseInventoryPrice(value) {
  return value == null || value === '' ? null : parseNonNegativeQuantity(value, '不含税单价');
}

module.exports = { PRICE_SQL, parseInventoryPrice };
