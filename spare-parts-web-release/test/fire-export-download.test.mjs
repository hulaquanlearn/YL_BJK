import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

const source = readFileSync(new URL('../src/api-fire-inspection.js', import.meta.url), 'utf8')
  .replace(/^import .+$/gm, '')
  .replace('export const fireApi', 'const fireApi')
const xlsx = new Blob(['fixture workbook'], {
  type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
})

function fixture() {
  let now = 0, request
  const timers = new Map()
  const client = {
    interceptors: { request: { use() {} }, response: { use() {} } },
    get(url, options) {
      assert.equal(url, '/records/export')
      return new Promise((resolve, reject) => {
        request = { options, resolve }
        const cancel = () => reject(new Error('cancelled by adapter'))
        if (options.signal.aborted) cancel()
        else options.signal.addEventListener('abort', cancel, { once: true })
      })
    }
  }
  const api = runInNewContext(source + '\nfireApi', {
    axios: { create: () => client },
    AbortController,
    setTimeout(callback, delay) {
      const id = Symbol('test clock timer')
      timers.set(id, { callback, at: now + delay })
      return id
    },
    clearTimeout(id) { timers.delete(id) }
  })
  return {
    api, timers,
    get request() { return request },
    advance(delta) {
      now += delta
      for (const [id, timer] of [...timers]) if (timer.at <= now) {
        timers.delete(id)
        timer.callback()
      }
    }
  }
}

test('Fire Excel download stays active beyond the former absolute timeout while bytes arrive', async () => {
  const f = fixture(), progress = []
  const workbook = f.api.export({ cycleId: 4 }, { onDownloadProgress: event => progress.push(event.loaded) })
  assert.equal(f.request.options.timeout, 0)
  assert.equal(f.request.options.responseType, 'blob')
  assert.equal(f.request.options.params.cycleId, 4)
  for (const loaded of [20, 40, 80]) {
    f.advance(110000)
    f.request.options.onDownloadProgress({ loaded })
  }
  assert.equal(f.request.options.signal.aborted, false)
  f.request.resolve(xlsx)
  assert.equal(await workbook, xlsx)
  f.request.options.onDownloadProgress({ loaded: 100 })
  assert.deepEqual(progress, [20, 40, 80])
  assert.equal(f.timers.size, 0)
})

test('Fire Excel reports an idle transfer after two minutes without increasing byte counts', async () => {
  const f = fixture()
  const rejected = assert.rejects(f.api.export({}), /两分钟没有进展/)
  f.advance(110000)
  f.request.options.onDownloadProgress({ loaded: 25 })
  f.advance(119999)
  f.request.options.onDownloadProgress({ loaded: 25 })
  assert.equal(f.request.options.signal.aborted, false)
  f.advance(1)
  await rejected
  assert.equal(f.request.options.signal.aborted, true)
  assert.equal(f.timers.size, 0)
})

test('Fire Excel keeps user cancellation immediate, including an already-aborted signal', async () => {
  const f = fixture(), caller = new AbortController()
  const rejected = assert.rejects(f.api.export({}, { signal: caller.signal }), /cancelled by adapter/)
  caller.abort()
  assert.equal(f.request.options.signal.aborted, true)
  await rejected
  await assert.rejects(f.api.export({}, { signal: caller.signal }), /cancelled by adapter/)
  assert.equal(f.timers.size, 0)
})
