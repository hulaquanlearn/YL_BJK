const { ApiError } = require('./utils');

const MOVEMENT_VOID_JOINS = `LEFT JOIN stock_movement_voids original_void ON original_void.movement_id = sm.id
    LEFT JOIN stock_movement_voids reversal_void ON reversal_void.reversal_id = sm.id`;
const MOVEMENT_VOID_FIELDS = `CAST(original_void.reversal_id AS CHAR) AS reversal_id,
    CAST(reversal_void.movement_id AS CHAR) AS reverses_id,
    COALESCE(original_void.voided_at, reversal_void.voided_at) AS voided_at,
    CAST(COALESCE(original_void.voided_by, reversal_void.voided_by) AS CHAR) AS voided_by,
    COALESCE(original_void.reason, reversal_void.reason) AS void_reason`;
const ACTIVE_MOVEMENT = 'original_void.movement_id IS NULL AND reversal_void.reversal_id IS NULL';

function parseMovementReason(value) {
  const reason = String(value || '').trim();
  if (!reason) throw new ApiError(400, '请填写出入库原因');
  if (reason.length > 200) throw new ApiError(400, '出入库原因不能超过200个字符');
  return reason;
}

function toMovement(row) {
  return {
    id: String(row.id),
    type: row.movement_type,
    quantity: Number(row.quantity) || 0,
    beforeQuantity: Number(row.before_quantity) || 0,
    afterQuantity: Number(row.after_quantity) || 0,
    reason: row.reason || '',
    reasonCode: row.reason_code || '',
    department: row.department || '',
    recipient: row.recipient || '',
    equipmentId: row.equipment_id == null ? null : String(row.equipment_id),
    equipmentName: row.equipment_name || '',
    maintenanceOrderId: row.maintenance_order_id == null ? null : String(row.maintenance_order_id),
    maintenanceOrderNo: row.maintenance_order_no || '',
    batchNo: row.batch_no || '',
    operatorName: row.operator_name || '系统',
    relatedOrderNo: row.related_order_no || '',
    voidState: row.reversal_id ? 'voided' : row.reverses_id ? 'reversal' : 'active',
    reversalId: row.reversal_id == null ? null : String(row.reversal_id),
    reversesId: row.reverses_id == null ? null : String(row.reverses_id),
    voidedAt: row.voided_at || null,
    voidedBy: row.voided_by == null ? null : String(row.voided_by),
    voidReason: row.void_reason || '',
    createdAt: row.created_at
  };
}

function toMovementDetail(row) {
  return {
    ...toMovement(row),
    inventoryId: String(row.inventory_id),
    materialCode: row.material_code || '',
    materialDesc: row.material_desc || '',
    spec: row.spec || '',
    unit: row.unit || '',
    workshopCode: row.workshop_code || '',
    warehouseAreaName: row.warehouse_area_name || row.warehouse || '',
    locationCode: row.location_code || '',
    locationNote: row.location_note || '',
    shelf: row.shelf,
    position: row.direction,
    layer: row.layer,
    location: row.slot
  };
}

module.exports = { parseMovementReason, toMovement, toMovementDetail, MOVEMENT_VOID_JOINS, MOVEMENT_VOID_FIELDS, ACTIVE_MOVEMENT };
