import { defaultInventoryWorkshop } from './inventory-scope.mjs'

export const usesTextPartLocation = workshopCode => workshopCode === 'qu_making'
export const showWarehouseLocation = user => !usesTextPartLocation(defaultInventoryWorkshop(user))

export function textPartLocation(part) {
  return String(part?.locationNote ?? '').trim()
}

export function showPartPrice(part) {
  if (part.price == null || String(part.price).trim() === '') return false
  const price = Number(part.price)
  return Number.isFinite(price) && (!usesTextPartLocation(part.workshopCode) || price > 0 || (price === 0 && Number(part.priceIsExplicit) === 1))
}
