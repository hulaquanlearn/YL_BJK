import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { runInNewContext } from 'node:vm'

const source = readFileSync(new URL('../src/utils/visible-page-refresh.mjs', import.meta.url), 'utf8')
  .replace(/^import .*\n/, '').replace('export function', 'function')

test('visible-page reads pause while hidden or editing and coalesce visibility and focus', async () => {
  let now = 1000
  let canRefresh = true
  let reads = 0
  let finishRead
  let nextTimer = 0
  const timers = new Map()
  const hooks = {}
  const document = new EventTarget()
  const window = new EventTarget()
  document.visibilityState = 'visible'
  const useVisiblePageRefresh = runInNewContext(`${source}\nuseVisiblePageRefresh`, {
    document, window, Date: { now: () => now },
    onMounted: fn => { hooks.mount = fn }, onActivated: fn => { hooks.activate = fn },
    onDeactivated: fn => { hooks.deactivate = fn }, onBeforeUnmount: fn => { hooks.unmount = fn },
    setTimeout: (fn, delay) => { const id = ++nextTimer; timers.set(id, { fn, delay }); return id },
    clearTimeout: id => timers.delete(id)
  })

  const read = () => { reads++; return new Promise(resolve => { finishRead = resolve }) }
  const fireTimer = () => {
    const [id, { fn, delay }] = timers.entries().next().value
    timers.delete(id)
    now += delay
    fn()
  }
  const visible = value => {
    document.visibilityState = value ? 'visible' : 'hidden'
    document.dispatchEvent(new Event('visibilitychange'))
  }

  useVisiblePageRefresh(read, { canRefresh: () => canRefresh })
  hooks.mount()
  hooks.activate()
  assert.equal(timers.size, 1)
  assert.equal(reads, 0)

  canRefresh = false
  fireTimer()
  assert.equal(reads, 0)
  visible(false)
  assert.equal(timers.size, 0)
  window.dispatchEvent(new Event('focus'))
  assert.equal(reads, 0)

  canRefresh = true
  visible(true)
  window.dispatchEvent(new Event('focus'))
  assert.equal(reads, 1)
  fireTimer()
  assert.equal(reads, 1, 'do not overlap with the ongoing read')
  finishRead()
  await setImmediate()
  fireTimer()
  assert.equal(reads, 2)

  hooks.deactivate()
  hooks.unmount()
  assert.equal(timers.size, 0)
  finishRead()
  now += 2000
  window.dispatchEvent(new Event('focus'))
  assert.equal(reads, 2)
})
