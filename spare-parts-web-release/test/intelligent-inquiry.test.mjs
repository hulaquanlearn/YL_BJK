import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import { isReactive, reactive, computed, ref } from 'vue'
import { canReadFeature, engineeringHomePath, preferredEngineeringPath } from '../src/utils/feature-access.mjs'
import { isBusinessWrite } from '../src/utils/write-permission.mjs'

const source = fs.readFileSync(new URL('../src/views/IntelligentInquiry.vue', import.meta.url), 'utf8')
const logic = fs.readFileSync(new URL('../src/utils/use-inquiry.mjs', import.meta.url), 'utf8')
const script = logic.replace(/^import .+$/gm, '').replace('export function useInquiry','function useInquiry')
const plain = value => JSON.parse(JSON.stringify(value))

function inquiry(reply, user = { role: 'admin' }, appSurface = false, compact = false) {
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
      assert.equal(payload.guided, true)
      const { guided, ...request } = payload
      payloads.push(plain(request))
      return { data: await reply(payload, options) }
    }
  })
  vm.runInContext(script + '\nglobalThis.inquiry = useInquiry(' + compact + ')', context)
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
  const shortcut = assistant.visibleShortcuts.value[0]
  assistant.fillQuestion(shortcut.question, shortcut.mode)
  assert.equal(assistant.mode.value, 'inventory')
  assert.equal(assistant.question.value, '物料编码 502000304 的交流接触器还剩多少库存？')
  assert.equal(assistant.payloads.length, 0)
  assert.equal(assistant.placeholder.value, '输入物料编码、设备名称或故障现象')
  assistant.setMode('auto')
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
  assert.ok(worker.visibleShortcuts.value.every(item => item.mode === 'inventory'))
})

test('App and desktop offer workshop-specific equipment symptoms and submit them in fault mode', async () => {
  const examples = (code, model, last) => [
    `物料编码 ${code} 的交流接触器还剩多少库存？`,
    `${model} 存放在哪个库位？`, last
  ]
  const quMaking = examples('502000304', 'CJX2/CJX2s-3210', '潜伏式AGV走不动，怎么排查？')
  const rawGrain = examples('502000359', 'LC1N0610M5N', '刮板机运行时异响，怎么排查？')
  for (const [account, expected] of [
    [{ role: 'admin' }, quMaking],
    [{ role: 'raw_grain' }, rawGrain],
    [{ role: 'viewer', staffWorkshopCode: 'qu_making' }, quMaking],
    [{ role: 'brewing' }, examples('502000575', 'LC1N1810M5N', '输送机启动时跳闸，怎么排查？')]
  ]) {
    const web = inquiry(() => ({}), account)
    const app = inquiry(() => ({}), account, true)
    assert.equal(app.placeholder.value, web.placeholder.value)
    assert.deepEqual(plain(app.visibleShortcuts.value.map(item => item.question)), expected)
    assert.deepEqual(plain(app.visibleShortcuts.value), plain(web.visibleShortcuts.value))
    const fault = web.visibleShortcuts.value.at(-1)
    web.fillQuestion(fault.question, fault.mode)
    assert.equal(web.mode.value, 'maintenance')
    assert.deepEqual(plain(web.visibleShortcuts.value), [plain(fault)])
    assert.equal(web.payloads.length, 0)
    await web.ask()
    assert.deepEqual(web.payloads, [{ question: expected.at(-1), mode: 'maintenance' }])
  }
  const worker = inquiry(() => ({}), { role: 'viewer', staffWorkshopCode: 'raw_grain', staffPosition: 'employee' }, true)
  assert.equal(worker.placeholder.value, '输入物料编码、备件名称或存放位置')
  assert.deepEqual(plain(worker.visibleModes.map(choice => choice.value)), ['auto', 'inventory'])
  assert.deepEqual(plain(worker.visibleShortcuts.value.map(item => item.question)),
    examples('502000359', 'LC1N0610M5N', '低库存备件清单'))
})

test('web question cards expose category icons and keep restricted examples within inventory', () => {
  for (const user of [{ role: 'admin' }, { role: 'raw_grain' }, { role: 'viewer', staffWorkshopCode: 'raw_grain', staffPosition: 'employee' }]) {
    const assistant = inquiry(() => ({}), user)
    assert.equal(assistant.visibleShortcuts.value.length, 3)
    for (const shortcut of assistant.visibleShortcuts.value) {
      assert.ok(shortcut.title)
      assert.ok(['Box', 'Location', 'Tools', 'List'].includes(shortcut.icon))
      assistant.fillQuestion(shortcut.question, shortcut.mode)
      assert.equal(assistant.question.value, shortcut.question)
      assert.equal(assistant.mode.value, shortcut.mode)
      assert.equal(assistant.payloads.length, 0)
    }
  }
  assert.match(source, /v-if="desktop" class="inquiry-welcome"/)
  assert.match(source, /prefers-reduced-motion: reduce/)
})

test('desktop shortcut cards pin content to the top and keep fixed icon and arrow tracks', () => {
  const card = source.match(/\.inquiry-desktop \.inquiry-suggestions button \{([^}]+)\}/)[1]
  assert.match(card, /display: flex/)
  assert.match(card, /flex-direction: column/)
  assert.match(card, /align-items: stretch/)
  assert.match(card, /justify-content: flex-start/)
  assert.match(source, /\.inquiry-suggestion-top \{[^}]*grid-template-columns: 32px minmax\(0, 1fr\) 16px/)
  assert.match(source, /\.inquiry-desktop \.inquiry-suggestions button:hover \{[^}]*transform: none/)
})

test('results have no canned follow-up buttons while typed follow-ups retain context', async () => {
  assert.doesNotMatch(source, /followUps|快捷追问|fillQuestion\(prompt\)/)
  assert.match(source, /turn\.result\.options\?\.length/)
  for (const appSurface of [false, true]) {
    for (const kind of ['inventory', 'knowledge', 'maintenance']) {
      const context = { kind, subject: '交流接触器' }
      const assistant = inquiry(() => ({ kind, answer: '已经回答当前问题', context }), { role: 'admin' }, appSurface)
      assistant.question.value = '交流接触器库存'
      await assistant.ask()
      assistant.question.value = '只看制曲车间'
      await assistant.ask()
      assert.deepEqual(assistant.payloads[1], { question: '只看制曲车间', mode: 'auto', context })
    }
  }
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

test('stock details expand in the inquiry while authorized knowledge sources link to their entries', async () => {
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
  assert.match(source, /{{ \[workshopNames\[item.workshopCode\], item.code\]/)
  assert.doesNotMatch(source, /默认车间/)
  assert.equal(result[0].link, undefined)
  assert.deepEqual(plain(result[0].stockDetail), [['规格型号', '未登记']])
  assert.match(source, /item.stockDetail \? 'summary'/)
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

test('guided symptom shortcuts submit the symptom with the server device context', async () => {
  const context = {kind:'maintenance',subject:'AGV',workshopCode:'qu_making',awaitingSymptom:true}
  const option = {label:'找不到5G',mode:'maintenance',symptom:true}
  const app = inquiry(payload => payload.question==='AGV故障'
    ? {kind:'clarify',answer:'AGV 现在是什么现象？',context,options:[option]}
    : {kind:'maintenance',answer:'检查通信状态。[1]',ai:{source:'evidence'},items:[{title:'AGV通信',excerpt:'### 原始资料'}]})
  app.question.value = 'AGV故障'
  await app.ask()
  await app.applyOption(app.turns.value[0],option)
  assert.deepEqual(app.payloads[1],{question:option.label,mode:'maintenance',context})
  assert.equal(app.turns.value[1].result.references,true)
})

test('both entry points carry the selected fact and show the intent label in chat', async () => {
  for (const compact of [true, false]) {
    const context = {kind:'maintenance',subject:'分料阀',missing:'symptom'}
    const option = {label:'行程不足',mode:'maintenance',reply:true}
    const app = inquiry(() => ({kind:'clarify',answer:'具体是什么现象？',context,options:[option]}), undefined, false, compact)
    app.question.value = '分料阀'
    await app.ask()
    await app.applyOption(app.lastTurn.value, {mode:'maintenance',label:'查故障和维修'})
    assert.equal(app.lastTurn.value.displayQuestion, '查故障和维修')
    assert.equal(app.payloads[1].question, '分料阀')
    await app.applyOption(app.lastTurn.value, option)
    assert.deepEqual(app.payloads[2], {question:option.label,mode:'maintenance',reply:true,context})
  }
})

test('park keeps an alarm or model code in context and resets for a new inventory search', async () => {
  for (const missing of ['device','model','alarm']) {
    const context = {kind:'maintenance',missing}
    const app = inquiry(() => ({kind:'clarify',answer:'请补充',context}), undefined, false, true)
    app.question.value = '报警'
    await app.ask()
    app.question.value = 'E101'
    await app.ask()
    assert.deepEqual(app.payloads[1], {question:'E101',mode:'auto',context})
    app.newConversation()
    app.question.value = '502000123'
    await app.ask()
    assert.deepEqual(app.payloads[2], {question:'502000123',mode:'inventory'})
  }
})
