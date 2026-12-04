import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const source = readFileSync(new URL('../src/views/ProfessionalInspection.vue', import.meta.url), 'utf8')
const script = source.match(/<script setup>([\s\S]*?)<\/script>/)[1].replace(/^import .+$/gm, '')
const currentWeek = { from: '2026-11-23', to: '2026-11-29' }

function subject(app) {
  const calls = []
  const context = {
    isAppSurface: () => app,
    useAppPullRefresh() {},
    useRouter: () => ({}),
    getToken: () => 'fixture',
    isInstalledRecordApp: () => app,
    maintenanceDay: () => ({ from: '2026-11-28', to: '2026-11-28' }),
    week: () => currentWeek,
    ref: value => ({ value }),
    reactive: value => value,
    computed: fn => ({ get value() { return fn() } }),
    crypto: { randomUUID: () => 'fixture-request' },
    AbortController,
    api: { list: async params => { calls.push(params); return { items: [], groups: [], total: 0 } } },
    onBeforeRouteLeave() {}, onMounted() {}, onBeforeUnmount() {}
  }
  runInNewContext(script + `\nthis.state = { query, mine, filterDraft, filtersOpen, filtersActive, filterError,
    desktopFilterTrigger, openFilters, setDesktopFilterVisibility, onDesktopFilterEscape, applyFilters, resetFilters }`, context)
  return { ...context.state, calls }
}

test('desktop filter drafts stay separate from toolbar search and require apply', () => {
  const page = subject(false)
  page.query.q = '传感器'
  assert.equal(page.filtersActive.value, false)
  page.setDesktopFilterVisibility(true)
  page.filterDraft.mine = true
  page.filterDraft.from = '2026-11-27'
  page.setDesktopFilterVisibility(false)
  page.setDesktopFilterVisibility(true)
  assert.equal(page.filterDraft.mine, false)
  assert.equal(page.filterDraft.from, currentWeek.from)
  assert.equal(page.calls.length, 0)

  let focused = 0, prevented = false
  page.desktopFilterTrigger.value = { focus() { focused++ } }
  page.onDesktopFilterEscape({ preventDefault() { prevented = true }, stopPropagation() {} })
  assert.equal(page.filtersOpen.value, false)
  assert.equal(focused, 1)
  assert.equal(prevented, true)

  page.setDesktopFilterVisibility(true)
  Object.assign(page.filterDraft, { mine: true, from: '2026-12-05', to: '2026-12-01', q: '无关草稿' })
  page.applyFilters()
  assert.match(page.filterError.value, /有效/)
  assert.equal(page.filtersOpen.value, true)
  assert.equal(page.calls.length, 0)
  page.filterDraft.from = '2026-12-01'
  page.applyFilters()
  assert.equal(page.filtersActive.value, true)
  assert.equal(page.filtersOpen.value, false)
  assert.equal(page.calls.at(-1).mine, 'true')
  assert.equal(page.calls.at(-1).q, '传感器')
  assert.equal(page.calls.at(-1).from, '2026-12-01')

  page.setDesktopFilterVisibility(true)
  page.resetFilters()
  assert.equal(page.calls.length, 1)
  page.applyFilters()
  assert.equal(page.calls.at(-1).mine, 'false')
  assert.equal(page.calls.at(-1).q, '传感器')
  assert.equal(page.calls.at(-1).from, currentWeek.from)
  assert.equal(page.filtersActive.value, false)
})

test('App drawer continues to apply and reset its own keyword', () => {
  const page = subject(true)
  page.openFilters()
  page.filterDraft.q = ' 风机 '
  page.applyFilters()
  assert.equal(page.query.q, '风机')
  assert.equal(page.calls.at(-1).mine, 'true')
  assert.equal(page.filtersActive.value, true)
  assert.equal(page.filtersOpen.value, false)
  page.openFilters()
  page.resetFilters()
  page.applyFilters()
  assert.equal(page.query.q, '')
  assert.equal(page.filtersActive.value, false)
})
