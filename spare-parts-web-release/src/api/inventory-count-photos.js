import { office } from './office'

export function uploadInventoryCountPhoto(inventoryId, photo) {
  const body = new FormData()
  body.append('inventoryId', inventoryId)
  body.append('photo', photo)
  return office.post('/inventory-count-photos', body, { timeout: 90000, validationRequest: true })
}

export function getInventoryCountPhoto(orderId, inventoryId, signal) {
  return office.get(`/inventory-orders/${orderId}/photos/${inventoryId}`,
    { responseType: 'blob', signal, validationRequest: true })
}
