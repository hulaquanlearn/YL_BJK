import { computed, nextTick, onBeforeUnmount, onDeactivated, reactive, ref } from 'vue'
import { askIntelligentInquiry } from '../api'
import { getToken, getUser } from '../auth'
import { isAppSurface } from '../app/surface.mjs'
import { canReadFeature } from './feature-access.mjs'

const modes = [
  { value: 'auto', label: '自动识别' },
  { value: 'inventory', label: '查备件库存' },
  { value: 'knowledge', label: '找设备资料' },
  { value: 'maintenance', label: '问设备故障' }
]
const resultLabels = { inventory: '备件库存', knowledge: '知识资料', maintenance: '设备故障', clarify: '需要确认' }
const workshopNames = { raw_grain: '原粮车间', qu_making: '制曲车间', brewing: '酿酒车间' }
export function useInquiry(compact = false) {
  const question = ref('')
  const mode = ref('auto')
  const turns = ref([])
  const lastTurn = computed(() => turns.value[turns.value.length - 1])
  const busy = ref(false)
  const history = ref(null)
  const composerInput = ref(null)
  const desktop = !isAppSurface()
  const account = getUser()
  const canQueryKnowledge = canReadFeature(account, '/knowledge')
  const visibleModes = canQueryKnowledge ? modes : modes.slice(0, 2)
  const workshop = account?.workshopCode || account?.staffWorkshopCode || account?.role
  const examples = {
    raw_grain: { code: '502000359', model: 'LC1N0610M5N', symptom: '刮板机运行时异响' },
    qu_making: { code: '502000304', model: 'CJX2/CJX2s-3210', symptom: '潜伏式AGV走不动' },
    brewing: { code: '502000575', model: 'LC1N1810M5N', symptom: '输送机启动时跳闸' }
  }
  const example = examples[workshop] || examples.qu_making
  const shortcuts = [
    { question: `物料编码 ${example.code} 的交流接触器还剩多少库存？`, label: `${example.code} 库存`, title: '查备件库存', icon: 'Box', mode: 'inventory' },
    { question: `${example.model} 存放在哪个库位？`, label: `${example.model} 库位`, title: '定位存放库位', icon: 'Location', mode: 'inventory' },
    canQueryKnowledge
      ? { question: `${example.symptom}，怎么排查？`, label: example.symptom, title: '排查设备故障', icon: 'Tools', mode: 'maintenance' }
      : { question: '低库存备件清单', label: '低库存', title: '关注低库存', icon: 'List', mode: 'inventory' }
  ]
  const visibleShortcuts = computed(() => mode.value === 'auto'
    ? shortcuts : shortcuts.filter(shortcut => shortcut.mode === mode.value))
  const inputHint = canQueryKnowledge ? '输入物料编码、设备名称或故障现象' : '输入物料编码、备件名称或存放位置'
  const quota = ref(account?.role === 'admin' || account?.inquiryUnlimited === true ? { unlimited: true } : null)
  const quotaLabel = computed(() => {
    if (quota.value?.unlimited) return '智能问询不限次数'
    if (Number.isInteger(quota.value?.remaining) && Number.isInteger(quota.value?.limit)) {
      return `今日剩余 ${quota.value.remaining} / ${quota.value.limit} 次`
    }
    return '每日 3 次，北京时间零点重置'
  })
  const placeholder = computed(() => {
    const result = lastTurn.value?.result
    if (result?.kind === 'clarify' && result.context) {
      return result.options?.length ? '选择上方选项，或直接输入' : '在这里补充信息'
    }
    return turns.value.length ? '继续追问，或输入新问题' : inputHint
  })
  let context
  let activeRequest
  let nextId = 0

  function setMode(value) {
    if (!busy.value && mode.value !== value && modes.some(choice => choice.value === value)) {
      mode.value = value
      context = undefined
    }
  }

  function fillQuestion(text, nextMode) {
    if (busy.value) return
    if (nextMode) setMode(nextMode)
    question.value = text
    void nextTick(() => composerInput.value?.focus())
  }

  function sourceLink(value) {
    if (typeof value !== 'string' || !/^\/(?:inventory|knowledge)\?[^?#\\\s]+$/.test(value)) return undefined
    const [path, search] = value.split('?')
    if (!canReadFeature(getUser(), path)) return undefined
    const key = path === '/inventory' ? 'inventoryId' : 'entryId'
    const params = new URLSearchParams(search)
    const ids = params.getAll(key)
    if (ids.length !== 1 || !/^[1-9]\d*$/.test(ids[0])) return undefined
    const query = { [key]: ids[0] }
    const workshopCode = params.get('workshopCode')
    const library = params.get('library')
    if (path === '/inventory' && Object.prototype.hasOwnProperty.call(workshopNames, workshopCode)) {
      query.scope = '1'
      query.workshopCode = workshopCode
    }
    if (path === '/knowledge' && ['equipment', 'maintenance', 'parts'].includes(library)) query.library = library
    return { path, query }
  }

  function displayItem(item) {
    const link = sourceLink(item.url)
    if (link?.path !== '/inventory') return { ...item, link }
    const stockDetail = [
      ['规格型号', item.spec || '未登记'], ['品牌', item.brand], ['备件类别', item.partType],
      ['用途', item.excerpt], ['备注', item.remark]
    ].filter(([, value]) => value)
    return { ...item, stockDetail, ...(compact ? {link} : {}) }
  }

  function showLatest() {
    void nextTick(() => {
      const list = history.value
      const turn = list?.lastElementChild
      if (turn) list.scrollTop += turn.getBoundingClientRect().top - list.getBoundingClientRect().top
    })
  }

  function ask() {
    const text = question.value.trim()
    if (!text || busy.value) return
    question.value = ''
    const lookup = compact && !['alarm','model','device','part'].includes(context?.missing) &&
      /^(?=[a-z0-9._/-]*\d)[a-z0-9._/-]{3,}(?:\s*(?:在哪(?:里|儿)?|还有多少|有多少|还剩多少|还有几个|放在哪|放哪了))?[？?]?$/i.test(text)
    return submit({ question: text, mode: lookup ? 'inventory' : mode.value, ...(context && !lookup ? { context } : {}) })
  }

  function applyOption(turn, option) {
    if (busy.value || lastTurn.value !== turn || !modes.some(choice => choice.value === option.mode)) return
    if (option.reply && turn.result.context) {
      return submit({ question: option.label, mode: option.mode, reply: true, context: turn.result.context })
    }
    if (option.symptom && turn.result.context?.awaitingSymptom) {
      return submit({ question: option.label, mode: 'maintenance', context: turn.result.context })
    }
    return submit({
      question: turn.payload.question,
      mode: option.mode,
      ...(turn.payload.context ? { context: turn.payload.context } : {}),
      ...(option.workshopCode ? { workshopCode: option.workshopCode } : {}),
      ...(option.area ? { area: option.area } : {}),
      ...(option.confirmWorkshop === true ? { confirmWorkshop: true } : {})
    }, undefined, option.label)
  }

  function retry(turn) {
    if (!turn.retryable) return
    setMode(turn.payload.mode)
    return submit(turn.payload, turn)
  }

  async function submit(payload, previous, displayQuestion = payload.question) {
    const token = getToken()
    if (busy.value || !token) return
    const turn = previous || reactive({ id: ++nextId, payload, displayQuestion, result: null, error: '', pending: true, retryable: true })
    turn.error = ''
    turn.pending = true
    const controller = new AbortController()
    activeRequest = { controller, turn }
    busy.value = true
    if (!previous) turns.value = [...turns.value, turn].slice(-20)
    const current = () => activeRequest?.controller === controller && getToken() === token
    showLatest()
    try {
      const { data } = await askIntelligentInquiry({ ...payload, guided: true }, { signal: controller.signal })
      if (!current()) return
      if (typeof data?.answer !== 'string' || !data.answer.trim()) throw new Error('问询服务未返回结果，请重试')
      const items = Array.isArray(data.items) ? data.items : []
      const references = items.length > 0 && (data.ai?.source === 'evidence' ||
        (data.degraded && ['knowledge', 'maintenance'].includes(data.kind)))
      turn.result = { ...data, references, items: items.map(displayItem) }
      if (data.quota) quota.value = data.quota
      if (data.kind !== 'message') context = data.context
    } catch (error) {
      if (!current()) return
      const exhausted = error.response?.status === 429 && error.response.data?.details?.quota
      if (exhausted) {
        quota.value = exhausted
        turn.retryable = false
      }
      turn.error = error.response?.data?.msg || (exhausted ? '今日智能问询次数已用完，请明天再试。'
        : error.code === 'ERR_NETWORK' ? '网络连接中断，请重试' : error.message || '问询暂时不可用，请重试')
    } finally {
      if (current()) {
        activeRequest = undefined
        busy.value = false
        turn.pending = false
        showLatest()
      }
    }
  }

  function cancelQuestion() {
    if (!activeRequest) return
    const { controller, turn } = activeRequest
    activeRequest = undefined
    controller.abort()
    busy.value = false
    turn.pending = false
    turn.error = '已停止等待，可重试。'
  }

  function newConversation() {
    cancelQuestion()
    turns.value = []
    question.value = ''
    mode.value = 'auto'
    context = undefined
  }

  onDeactivated(cancelQuestion)
  onBeforeUnmount(cancelQuestion)
  return { ask, question, turns, mode, setMode, applyOption, retry, newConversation, busy, quotaLabel, visibleShortcuts, fillQuestion, placeholder, visibleModes, quota, history, composerInput, desktop, canQueryKnowledge, lastTurn, cancelQuestion, showLatest, account, workshopNames, resultLabels }
}
