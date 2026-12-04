import { defaultInventoryWorkshop } from './inventory-scope.mjs'

export const usesTextPartLocation = workshopCode => workshopCode === 'qu_making'
export const showWarehouseLocation = user => !usesTextPartLocation(defaultInventoryWorkshop(user))

export function textPartLocation(part) {
  return String(part?.locationNote ?? '').trim()
}

export function showPartPrice(part) {
  return part.price != null && (!usesTextPartLocation(part.workshopCode) || Number(part.price) > 0)
}
