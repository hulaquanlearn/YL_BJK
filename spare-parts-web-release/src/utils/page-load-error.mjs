export function isPageAssetError(error) {
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Loading chunk .* failed/i.test(String(error?.message || error || ''))
}

// A pending import can outlive the previous navigation. Keep the current page
// intact and let the user decide whether it is safe to reload.
export function watchSlowNavigation(router, notify, delay = 10000) {
  let pending, timer, notice
  function finish(to) {
    if (pending !== to) return
    clearTimeout(timer)
    notice?.close()
    notice = pending = undefined
  }
  router.beforeEach(to => {
    finish(pending)
    pending = to
    timer = setTimeout(() => {
      if (pending === to) notice = notify()
    }, delay)
  })
  router.afterEach(to => finish(to))
  router.onError((_error, to) => finish(to))
}
