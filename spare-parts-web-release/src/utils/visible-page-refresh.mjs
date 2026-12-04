import { onActivated, onBeforeUnmount, onDeactivated, onMounted } from 'vue'

export function useVisiblePageRefresh(refresh, { enabled = true, canRefresh = () => true, intervalMs = 15000 } = {}) {
  if (!enabled) return

  let active = false
  let updating = false
  let lastStarted = 0
  let timer
  const visible = () => active && document.visibilityState === 'visible'

  async function update() {
    if (!visible() || updating || !canRefresh() || Date.now() - lastStarted < 1000) return
    updating = true
    lastStarted = Date.now()
    try {
      await refresh()
    } catch {
      // A background read leaves the page's last successful data in place.
    } finally {
      updating = false
    }
  }

  function schedule() {
    clearTimeout(timer)
    if (visible() && intervalMs > 0) {
      timer = setTimeout(() => {
        void update()
        schedule()
      }, intervalMs)
    }
  }

  function resume() {
    schedule()
    void update()
  }

  function start() {
    if (active) return
    active = true
    lastStarted = Date.now()
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('focus', resume)
    schedule()
  }

  function stop() {
    if (!active) return
    active = false
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', resume)
    window.removeEventListener('focus', resume)
  }

  onMounted(start)
  onActivated(start)
  onDeactivated(stop)
  onBeforeUnmount(stop)
}
