// A vertical, single-finger gesture only claims scrolling when the page starts at the top.
export function createPullRefresh({ refresh, change = () => {}, blocked = () => false, scrollTop = () => globalThis.scrollY || 0, threshold = 56 } = {}) {
  let origin = null, distance = 0, refreshing = false, disposed = false
  const publish = () => { if (!disposed) change({ distance, refreshing, ready: distance >= threshold }) }
  function cancel() { origin = null; distance = 0; publish() }
  function start(event) {
    if (disposed || refreshing) return
    cancel()
    if (blocked() || scrollTop() > 1 || event.touches.length !== 1) return
    const point = event.touches[0]
    origin = { x: point.clientX, y: point.clientY }
  }
  function move(event) {
    if (!origin || refreshing || disposed) return
    if (blocked() || scrollTop() > 1 || event.touches.length !== 1) return cancel()
    const point = event.touches[0], dy = point.clientY - origin.y, dx = Math.abs(point.clientX - origin.x)
    if ((dx > 10 && dx > Math.abs(dy)) || dy < -6) return cancel()
    if (dy <= 8 || dy <= dx) { distance = 0; publish(); return }
    // Do not trigger an application refresh if the browser has already claimed the gesture.
    if (!event.cancelable) return cancel()
    event.preventDefault()
    distance = Math.min(88, (dy - 8) * 0.45)
    publish()
  }
  async function end() {
    if (!origin || disposed || refreshing) return
    const ready = distance >= threshold && !blocked() && scrollTop() <= 1
    origin = null
    if (!ready) return cancel()
    refreshing = true; distance = 44; publish()
    try { await refresh() } finally { refreshing = false; distance = 0; publish() }
  }
  function dispose() { disposed = true; origin = null }
  return { start, move, end, cancel, dispose }
}
