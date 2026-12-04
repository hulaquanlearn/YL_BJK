// PDF.js' legacy build still needs these APIs in the main-thread worker.
// Each capability is independent: WebViews may have structuredClone but lack
// Promise.withResolvers. The dedicated worker has its own polyfills.
let ready
export function ensurePdfCompatibility() {
  if (typeof globalThis.structuredClone === 'function' && typeof Promise.withResolvers === 'function') return Promise.resolve()
  if (!ready) ready = Promise.all([
    typeof globalThis.structuredClone === 'function' ? null : import('core-js/actual/structured-clone.js'),
    typeof Promise.withResolvers === 'function' ? null : import('core-js/actual/promise/with-resolvers.js')
  ]).then(() => {
    if (typeof globalThis.structuredClone !== 'function' || typeof Promise.withResolvers !== 'function') throw new Error('PDF compatibility unavailable')
  }).catch(error => { ready = undefined; throw error })
  return ready
}
