import { computed, inject, onActivated, onDeactivated, onScopeDispose, provide, ref, shallowReactive, watch } from 'vue'
import { createPullRefresh } from '../utils/pull-refresh.mjs'

const refreshKey = Symbol('app-pull-refresh')

export function provideAppPullRefresh() {
  const entries = shallowReactive([])
  provide(refreshKey, entry => {
    entries.unshift(entry)
    return () => {
      const index = entries.indexOf(entry)
      if (index >= 0) entries.splice(index, 1)
    }
  })
  return computed(() => entries.find(entry => entry.enabled()) || null)
}

export function useAppPullRefresh(refresh, { enabled = () => true, blocked = () => false } = {}) {
  const register = inject(refreshKey, null)
  if (!register) return
  let remove = register({ refresh, enabled, blocked })
  onActivated(() => { remove ??= register({ refresh, enabled, blocked }) })
  function unregister() {
    remove?.()
    remove = null
  }
  onDeactivated(unregister)
  onScopeDispose(unregister)
}

export function appPullTarget(target, boundary) {
  const element = target?.nodeType === 3 ? target.parentElement : target
  if (!element?.closest) return null
  const ignored=element.closest('input,select,textarea,label,canvas,[contenteditable],[role="slider"],[role="menu"],[role="tablist"],[role="dialog"],.el-overlay,.el-loading-mask:not(.el-loading-fade-leave-active),[data-app-pull-ignore]')
  if (ignored && (!boundary || boundary.contains(ignored))) return null
  return element
}

export function appPullScrollTop(target, root, documentObject = globalThis.document) {
  const pageTop = documentObject ? documentObject.scrollingElement?.scrollTop ?? globalThis.scrollY ?? 0 : 0
  if (pageTop > 1) return pageTop
  for (let element = target; element; element = element.parentElement) {
    if (element.scrollTop > 1) return element.scrollTop
    if (element === root) break
  }
  return pageTop
}

export function useAppPullGesture({ root, activeRefresh, enabled, resetKey = () => null, onError = () => {} }) {
  const pull=ref({distance:0,refreshing:false,ready:false})
  let gesture
  function resetPull() {
    gesture?.dispose()
    gesture=null
    pull.value={distance:0,refreshing:false,ready:false}
  }
  function startPull(event) {
    if (pull.value.refreshing) return
    if (event.touches.length!==1) return cancelPull()
    const entry=activeRefresh.value
    const boundary=root.value
    const origin=appPullTarget(event.target,boundary)
    if (!enabled.value || !entry || !origin) return cancelPull()
    gesture?.dispose()
    const dialog=boundary?.closest('.el-overlay-dialog')
    gesture=createPullRefresh({
      refresh:async()=>{
        try { await entry.refresh() }
        catch (error) { if (entry===activeRefresh.value && enabled.value) onError(error) }
      },
      blocked:()=>!enabled.value || entry!==activeRefresh.value || entry.blocked(),
      scrollTop:()=>appPullScrollTop(origin,dialog||boundary,dialog?null:undefined),
      change:state=>{pull.value=state}
    })
    gesture.start(event)
  }
  function movePull(event){gesture?.move(event)}
  function endPull(){void gesture?.end()}
  function cancelPull(){if(!pull.value.refreshing)gesture?.cancel()}
  watch([resetKey,enabled,activeRefresh],resetPull,{flush:'sync'})
  onScopeDispose(()=>gesture?.dispose())
  return {pull,startPull,movePull,endPull,cancelPull}
}
