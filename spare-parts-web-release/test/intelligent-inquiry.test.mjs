import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import { isReactive, reactive, computed, ref } from 'vue'
import { canReadFeature, engineeringHomePath, preferredEngineeringPath } from '../src/utils/feature-access.mjs'
import { isBusinessWrite } from '../src/utils/write-permission.mjs'

const source = fs.readFileSync(new URL('../src/views/IntelligentInquiry.vue', import.meta.url), 'utf8')
const script = source.match(/<script setup>([\s\S]*?)<\/script>/)[1].replace(/^import .+$/gm, '')
const plain = value => JSON.parse(JSON.stringify(value))

function inquiry(reply, user = { role: 'admin' }, appSurface = false) {
  let token = 'session-one'
  let deactivate
  const payloads = []
  const context = vm.createContext({
    ref, computed, reactive, canReadFeature, AbortController, URLSearchParams,
    isAppSurface: () => appSurface,
    getUser: () => user,
    getToken: () => token,
    nextTick: async callback => callback(),
    onBeforeUnmount() {},
    onDeactivated: callback => { deactivate = callback },
    askIntelligentInquiry: async (payload, options) => {
      payloads.push(plain(payload))
      return { data: await reply(payload, options) }
    }
  })
  vm.runInContext(script + '\nglobalThis.inquiry = { ask, question, turns, mode, setMode, applyOption, retry, newConversation, busy, quotaLabel, shortcuts, fillQuestion, placeholder, visibleModes }', context)
  return { ...context.inquiry, payloads, deactivate, switchAccount: () => { token = 'session-two' } }
}

test('sends the new subject as the question and passes only the API context for automatic follow-ups', async () => {
  const assistant = inquiry(payload => payload.question.includes('AGV')
    ? { kind: 'knowledge', answer: 'AGV 资料', context: { opaque: 'AGV' } }
    : { kind: 'clarify', answer: '未找到与刮板机直接相关的资料，请补充型号。' })
  assistant.question.value = 'AGV 说明书'
  await assistant.ask()
  assert.deepEqual(assistant.payloads[0], { question: 'AGV 说明书', mode: 'auto' })
  assistant.question.value = '刮板机说明书'
  await assistant.ask()
  assert.deepEqual(assistant.payloads[1], { question: '刮板机说明书', mode: 'auto', context: { opaque: 'AGV' } })
  assert.equal(assistant.turns.value[1].result.answer, '未找到与刮板机直接相关的资料，请补充型号。')
  assert.equal(assistant.turns.value[1].result.items.length, 0)

  assistant.question.value = '找 AGV 故障资料'
  await assistant.ask()
  assistant.setMode('inventory')
  assistant.question.value = '刮板机备件还有多少？'
  await assistant.ask()
  assert.deepEqual(assistant.payloads[3], { question: '刮板机备件还有多少？', mode: 'inventory' })
  assert.equal(assistant.turns.value.length, 4)
  assistant.newConversation()
  assert.equal(assistant.turns.value.length, 0)
})

test('quick prompts fill the editor without sending and a follow-up uses the prior result after a greeting', async () => {
  const stockContext = { kind: 'inventory', subject: '轴承', workshopCode: 'qu_making' }
  const assistant = inquiry(payload => payload.question === '你好'
    ? { kind: 'message', answer: '你好' }
    : { kind: 'inventory', answer: '库存结果', context: stockContext })
  const shortcut = assistant.shortcuts[0]
  assistant.setMode('knowledge')
  assistant.fillQuestion(shortcut, 'auto')
  assert.equal(assistant.mode.value, 'auto')
  assert.equal(assistant.question.value, '交流接触器还有多少库存')
  assert.equal(assistant.payloads.length, 0)
  assert.equal(assistant.placeholder.value, '输入物料编码、设备名称或故障现象')
  assistant.question.value = '制曲车间轴承库存'
  await assistant.ask()
  assistant.question.value = '你好'
  await assistant.ask()
  assert.equal(assistant.placeholder.value, '继续追问，或输入新问题')
  assistant.fillQuestion('在哪个库位？')
  await assistant.ask()
  assert.deepEqual(assistant.payloads[2], { question: '在哪个库位？', mode: 'auto', context: stockContext })
  const worker = inquiry(() => ({}), { role: 'viewer', staffWorkshopCode: 'raw_grain', staffPosition: 'employee' })
  assert.deepEqual(plain(worker.visibleModes.map(choice => choice.value)), ['auto', 'inventory'])
  assert.equal(worker.placeholder.value, '输入物料编码、备件名称或存放位置')
  assert.equal(worker.shortcuts.some(item => item.includes('电路图')), false)
})

test('App and desktop show relevant example questions for each workshop', () => {
  const common = ['交流接触器还有多少库存', '有哪些轴承库存不足']
  const drawing = '翻曲车电路图在哪'
  const location = '行程开关的库位在哪'
  for (const [account, expected] of [
    [{ role: 'admin' }, [...common, drawing]],
    [{ role: 'raw_grain' }, [...common, location]],
    [{ role: 'viewer', staffWorkshopCode: 'qu_making' }, [...common, drawing]],
    [{ role: 'brewing' }, [...common, location]]
  ]) {
    const web = inquiry(() => ({}), account)
    const app = inquiry(() => ({}), account, true)
    assert.equal(app.placeholder.value, web.placeholder.value)
    assert.deepEqual(plain(app.shortcuts), expected)
    assert.deepEqual(plain(app.shortcuts), plain(web.shortcuts))
  }
  const worker = inquiry(() => ({}), { role: 'viewer', staffWorkshopCode: 'raw_grain', staffPosition: 'employee' }, true)
  assert.equal(worker.placeholder.value, '输入物料编码、备件名称或存放位置')
  assert.deepEqual(plain(worker.visibleModes.map(choice => choice.value)), ['auto', 'inventory'])
  assert.deepEqual(plain(worker.shortcuts), [...common, location])
})

test('clarification resubmits the selected workshop and area with the original question', async () => {
  const option = { label: '原粮五粮货区', mode: 'inventory', workshopCode: 'raw_grain', area: '五粮货区' }
  const assistant = inquiry(payload => payload.area ? { kind: 'inventory', answer: '五粮货区库存' } : { kind: 'clarify', answer: '选择货区', options: [option] })
  assistant.question.value = '一号货架有什么备件'
  await assistant.ask()
  const turn = assistant.turns.value[0]
  assert.equal(isReactive(turn), true)
  await assistant.applyOption(turn, option)
  assert.deepEqual(assistant.payloads[1], { question: '一号货架有什么备件', mode: 'inventory', workshopCode: 'raw_grain', area: '五粮货区' })
  assert.equal(assistant.turns.value[1].result.answer, '五粮货区库存')
})

test('an explicit workshop choice sends its confirmation with the original question', async () => {
  const option = { label: '制曲车间', mode: 'inventory', workshopCode: 'qu_making', confirmWorkshop: true }
  const assistant = inquiry(payload => payload.confirmWorkshop ? { kind: 'inventory', answer: '制曲车间库存' } : { kind: 'clarify', answer: '请选择车间', options: [option] })
  assistant.setMode('inventory')
  assistant.question.value = '原粮车间和制曲车间的库存'
  await assistant.ask()
  await assistant.applyOption(assistant.turns.value[0], option)
  assert.deepEqual(assistant.payloads[1], { question: '原粮车间和制曲车间的库存', mode: 'inventory', workshopCode: 'qu_making', confirmWorkshop: true })
})

test('only authorized stock and knowledge details become local links', async () => {
  const items = [
    { url: '/inventory?inventoryId=8&workshopCode=qu_making&redirect=//other.test', title: '备件', quantity: 0, workshopCode: 'qu_making' },
    { url: '/knowledge?entryId=9&library=maintenance', title: '故障资料', workshopCode: 'raw_grain' },
    { url: 'https://other.test/knowledge?entryId=9', title: '外部' },
    { url: '//other.test/inventory?inventoryId=9', title: '外部' },
    { url: '/account?tab=users', title: '账号' },
    { url: '/inventory?inventoryId=9&inventoryId=8', title: '错误记录' }
  ]
  const admin = inquiry(() => ({ kind: 'inventory', answer: '结果', items }))
  admin.question.value = '502000268 库存'
  await admin.ask()
  const result = admin.turns.value[0].result.items
  assert.equal(result[0].quantity, 0)
  assert.deepEqual(plain(result.slice(0, 2).map(item => item.workshopCode)), ['qu_making', 'raw_grain'])
  assert.match(source, /{{ \[workshopNames\[item.workshopCode\], item.code, item.spec\]/)
  assert.doesNotMatch(source, /默认车间/)
  assert.deepEqual(plain(result[0].link), { path: '/inventory', query: { inventoryId: '8', scope: '1', workshopCode: 'qu_making' } })
  assert.deepEqual(plain(result[1].link), { path: '/knowledge', query: { entryId: '9', library: 'maintenance' } })
  assert.equal(result.slice(2).some(item => item.link), false)
  const employee = inquiry(() => ({ kind: 'knowledge', answer: '结果', items: [items[1]] }), { role: 'viewer', staffWorkshopCode: 'raw_grain', staffPosition: 'employee' })
  employee.question.value = '刮板机手册'
  await employee.ask()
  assert.equal(employee.turns.value[0].result.items[0].link, undefined)
})

test('cancels one in-flight request when leaving and never applies a prior-session reply', async () => {
  let finish, signal
  const assistant = inquiry((_payload, options) => {
    signal = options.signal
    return new Promise(resolve => { finish = resolve })
  })
  assistant.question.value = '待处理问题'
  const pending = assistant.ask()
  assistant.question.value = '重复点击的问题'
  await assistant.ask()
  assert.equal(assistant.payloads.length, 1)
  assistant.deactivate()
  assert.equal(signal.aborted, true)
  assert.equal(assistant.busy.value, false)
  finish({ kind: 'knowledge', answer: '已离开时迟来的回答' })
  await pending
  assert.equal(assistant.turns.value[0].result, null)

  const retried = assistant.retry(assistant.turns.value[0])
  assistant.switchAccount()
  finish({ kind: 'knowledge', answer: '前一位用户的回答' })
  await retried
  assert.equal(assistant.turns.value[0].result, null)
})

test('shows actual quota and offers no retry after daily allowance is exhausted', async () => {
  const quota = { date: '2026-12-02', unlimited: false, limit: 3, used: 2, remaining: 1 }
  let asked = 0
  const assistant = inquiry(() => {
    if (++asked === 1) return { kind: 'inventory', answer: '库存记录', quota }
    const response = { status: 429, data: { details: { quota: { ...quota, used: 3, remaining: 0 } } } }
    throw Object.assign(new Error('quota'), { response })
  }, { role: 'qu_making' })
  assert.equal(assistant.quotaLabel.value, '每日 3 次，北京时间零点重置')
  assistant.question.value = '查轴承库存'
  await assistant.ask()
  assert.equal(assistant.quotaLabel.value, '今日剩余 1 / 3 次')
  assistant.question.value = '查其他库存'
  await assistant.ask()
  assert.equal(assistant.quotaLabel.value, '今日剩余 0 / 3 次')
  const rejected = assistant.turns.value[1]
  assert.match(rejected.error, /次数已用完/)
  assert.equal(rejected.retryable, false)
  await assistant.retry(rejected)
  assert.equal(assistant.payloads.length, 2)
  assert.equal(inquiry(() => {}).quotaLabel.value, '智能问询不限次数')
  assert.equal(inquiry(() => {}, { role: 'viewer', inquiryUnlimited: true }).quotaLabel.value, '智能问询不限次数')
})

test('intelligent work center preserves permitted default pages and treats inquiry as read-only', () => {
  const employee = { role: 'viewer', staffWorkshopCode: 'raw_grain', staffPosition: 'employee' }
  assert.equal(canReadFeature(null, '/intelligent-inquiry'), false)
  assert.equal(canReadFeature(employee, '/knowledge'), false)
  assert.equal(preferredEngineeringPath(employee), '/intelligent-inquiry')
  assert.equal(engineeringHomePath({ role: 'qu_making' }), '/knowledge')
  assert.equal(preferredEngineeringPath({ role: 'qu_making' }), '/robot-program')
  assert.equal(preferredEngineeringPath({ role: 'raw_grain' }), '/knowledge')
  assert.equal(isBusinessWrite('POST', '/ai/inquiry'), false)
  assert.equal(isBusinessWrite('PATCH', '/ai/inquiry'), true)
})
