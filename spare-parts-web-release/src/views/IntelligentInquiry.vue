<template>
  <section class="inquiry" :class="{ 'inquiry-desktop': desktop }" aria-label="智能问询对话">
    <div v-if="turns.length" class="inquiry-history" role="log" aria-label="问答记录" aria-relevant="additions text">
      <article v-for="turn in turns" :key="turn.id" class="inquiry-turn">
        <p class="inquiry-question">{{ turn.payload.question }}</p>
        <div class="inquiry-reply">
          <p v-if="turn.pending" class="inquiry-status">正在查询…</p>
          <div v-else-if="turn.error" class="inquiry-error" role="alert">
            <p>{{ turn.error }}</p>
            <button v-if="turn === lastTurn && turn.retryable" type="button" class="inquiry-choice" :disabled="busy" @click="retry(turn)">重试</button>
          </div>
          <template v-else-if="turn.result">
            <p class="inquiry-scope">{{ resultLabels[turn.result.kind] || '查询结果' }}<template v-if="workshopNames[turn.result.workshopCode]"> · {{ workshopNames[turn.result.workshopCode] }}</template></p>
            <p class="inquiry-answer">{{ turn.result.answer }}</p>
            <ul v-if="turn.result.items?.length" class="inquiry-sources" aria-label="查询结果来源">
              <li v-for="(item, index) in turn.result.items" :key="`${item.url || item.id}-${index}`">
                <component :is="item.link ? 'router-link' : 'div'" :to="item.link" class="inquiry-source">
                  <div>
                    <strong>{{ item.title }}</strong>
                    <span v-if="item.code || item.spec || workshopNames[item.workshopCode]" class="inquiry-item-detail">{{ [workshopNames[item.workshopCode], item.code, item.spec].filter(Boolean).join(' · ') }}</span>
                    <span v-if="item.location" class="inquiry-item-detail">库位：{{ item.location }}</span>
                    <span v-if="item.excerpt" class="inquiry-item-detail">{{ item.excerpt }}</span>
                  </div>
                  <span v-if="item.quantity != null" class="inquiry-stock">{{ item.quantity }} {{ item.unit }}</span>
                  <el-icon v-if="item.link" aria-hidden="true"><ArrowRight /></el-icon>
                </component>
              </li>
            </ul>
            <div v-if="turn === lastTurn && turn.result.options?.length" class="inquiry-choices">
              <button v-for="option in turn.result.options" :key="`${option.mode}-${option.workshopCode}-${option.area}-${option.label}`" type="button"
                class="inquiry-choice" :disabled="busy" @click="applyOption(turn, option)">{{ option.label }}</button>
            </div>
            <div v-else-if="turn === lastTurn && turn.result.context?.subject && turn.result.items.length && followUps[turn.result.kind]" class="inquiry-choices" role="group" aria-label="快捷追问">
              <button v-for="prompt in followUps[turn.result.kind]" :key="prompt" type="button"
                class="inquiry-choice" :disabled="busy" @click="fillQuestion(prompt)">{{ prompt }}</button>
            </div>
          </template>
        </div>
      </article>
      <div ref="latest" aria-hidden="true"></div>
    </div>
    <form class="inquiry-composer" @submit.prevent="ask">
      <div class="inquiry-input">
        <el-input ref="composerInput" v-model="question" type="textarea" :autosize="{ minRows: 3, maxRows: 5 }" maxlength="500" resize="none"
          aria-label="输入问题" :placeholder="placeholder" :disabled="busy" @keydown.ctrl.enter.prevent="ask" @keydown.meta.enter.prevent="ask" />
        <div class="inquiry-actions">
          <label class="inquiry-mode">
            <select :value="mode" aria-label="查询方式" :disabled="busy" @change="setMode($event.target.value)">
              <option v-for="choice in visibleModes" :key="choice.value" :value="choice.value">{{ choice.label }}</option>
            </select>
            <el-icon aria-hidden="true"><ArrowDown /></el-icon>
          </label>
          <el-button v-if="busy" class="inquiry-submit" @click="cancelQuestion">停止等待</el-button>
          <el-button v-else class="inquiry-submit" type="primary" native-type="submit" :disabled="!question.trim()">
            <el-icon aria-hidden="true"><Search /></el-icon><span>查询</span>
          </el-button>
        </div>
      </div>
      <div v-if="!quota?.unlimited || turns.length" class="inquiry-meta">
        <p v-if="!quota?.unlimited" class="inquiry-quota" role="status">{{ quotaLabel }}</p>
        <button v-if="turns.length" type="button" class="inquiry-reset" @click="newConversation">新对话</button>
      </div>
    </form>
    <div v-if="!turns.length" class="inquiry-suggestions" role="group" aria-label="试试这样问">
      <button v-for="prompt in shortcuts" :key="prompt" type="button" @click="fillQuestion(prompt, 'auto')">{{ prompt }}？</button>
    </div>
  </section>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onDeactivated, reactive, ref } from 'vue'
import { askIntelligentInquiry } from '../api'
import { getToken, getUser } from '../auth'
import { isAppSurface } from '../app/surface.mjs'
import { canReadFeature } from '../utils/feature-access.mjs'

const modes = [
  { value: 'auto', label: '自动识别' },
  { value: 'inventory', label: '查备件库存' },
  { value: 'knowledge', label: '找设备资料' },
  { value: 'maintenance', label: '问设备故障' }
]
const followUps = {
  inventory: ['还有多少库存？', '在哪个库位？'],
  knowledge: ['有图纸吗？', '还有哪些资料？'],
  maintenance: ['下一步该怎么检查？']
}
const resultLabels = { inventory: '备件库存', knowledge: '知识资料', maintenance: '设备故障', clarify: '需要确认' }
const workshopNames = { raw_grain: '原粮车间', qu_making: '制曲车间', brewing: '酿酒车间' }
const question = ref('')
const mode = ref('auto')
const turns = ref([])
const lastTurn = computed(() => turns.value[turns.value.length - 1])
const busy = ref(false)
const latest = ref(null)
const composerInput = ref(null)
const desktop = !isAppSurface()
const account = getUser()
const canQueryKnowledge = canReadFeature(account, '/knowledge')
const visibleModes = canQueryKnowledge ? modes : modes.slice(0, 2)
const workshop = account?.workshopCode || account?.staffWorkshopCode || account?.role
const showTilterDrawing = canQueryKnowledge && (account?.role === 'admin' || workshop === 'qu_making')
const shortcuts = [
  '交流接触器还有多少库存',
  '有哪些轴承库存不足',
  showTilterDrawing ? '翻曲车电路图在哪' : '行程开关的库位在哪'
]
const inputHint = canQueryKnowledge ? '输入物料编码、设备名称或故障现象' : '输入物料编码、备件名称或存放位置'
const quota = ref(account?.role === 'admin' || account?.inquiryUnlimited === true ? { unlimited: true } : null)
const quotaLabel = computed(() => {
  if (quota.value?.unlimited) return '智能问询不限次数'
  if (Number.isInteger(quota.value?.remaining) && Number.isInteger(quota.value?.limit)) {
    return `今日剩余 ${quota.value.remaining} / ${quota.value.limit} 次`
  }
  return '每日 3 次，北京时间零点重置'
})
const placeholder = computed(() => turns.value.length ? '继续追问，或输入新问题' : inputHint)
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

function showLatest() {
  void nextTick(() => latest.value?.scrollIntoView({ block: 'nearest' }))
}

function ask() {
  const text = question.value.trim()
  if (!text || busy.value) return
  question.value = ''
  return submit({ question: text, mode: mode.value, ...(context ? { context } : {}) })
}

function applyOption(turn, option) {
  if (busy.value || lastTurn.value !== turn || !modes.some(choice => choice.value === option.mode)) return
  setMode(option.mode)
  return submit({
    question: turn.payload.question,
    mode: option.mode,
    ...(turn.payload.context ? { context: turn.payload.context } : {}),
    ...(option.workshopCode ? { workshopCode: option.workshopCode } : {}),
    ...(option.area ? { area: option.area } : {}),
    ...(option.confirmWorkshop === true ? { confirmWorkshop: true } : {})
  })
}

function retry(turn) {
  if (!turn.retryable) return
  setMode(turn.payload.mode)
  return submit(turn.payload, turn)
}

async function submit(payload, previous) {
  const token = getToken()
  if (busy.value || !token) return
  const turn = previous || reactive({ id: ++nextId, payload, result: null, error: '', pending: true, retryable: true })
  turn.error = ''
  turn.pending = true
  const controller = new AbortController()
  activeRequest = { controller, turn }
  busy.value = true
  if (!previous) turns.value = [...turns.value, turn].slice(-20)
  const current = () => activeRequest?.controller === controller && getToken() === token
  showLatest()
  try {
    const { data } = await askIntelligentInquiry(payload, { signal: controller.signal })
    if (!current()) return
    if (typeof data?.answer !== 'string' || !data.answer.trim()) throw new Error('问询服务未返回结果，请重试')
    const items = Array.isArray(data.items) ? data.items : []
    turn.result = { ...data, items: items.map(item => ({ ...item, link: sourceLink(item.url) })) }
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
</script>

<style scoped>
.inquiry { width: min(100%, 780px); margin: 0 auto; display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
.inquiry-reset { min-height: 40px; margin-left: auto; padding: 4px 9px; border: 0; border-radius: 8px; color: var(--brand-dark); background: transparent; font: inherit; font-size: 14px; cursor: pointer; white-space: nowrap; }
.inquiry-reset:hover { background: var(--brand-soft); }
.inquiry-suggestions { display: flex; gap: 7px; overflow-x: auto; padding: 2px 2px 6px; overscroll-behavior-inline: contain; scrollbar-width: thin; scrollbar-color: #ccd6e2 transparent; }
.inquiry-suggestions button { flex: 0 0 auto; min-height: 38px; padding: 4px 11px; border: 1px solid #bd2438; border-radius: 18px; background: #fff; color: #415469; font: inherit; font-size: 13px; line-height: 1.5; white-space: nowrap; cursor: pointer; }
.inquiry-suggestions button:hover { color: #9d1b2c; background: #fff0f2; }
.inquiry-history { display: grid; gap: 20px; max-height: min(520px, 53dvh); overflow: auto; padding: 0 2px 3px; }
.inquiry-turn { display: grid; justify-items: start; gap: 8px; min-width: 0; }
.inquiry-question { justify-self: end; max-width: 86%; margin: 0; padding: 9px 13px; border-radius: 12px 12px 3px 12px; background: var(--brand-soft); color: var(--brand-dark); white-space: pre-wrap; overflow-wrap: anywhere; }
.inquiry-reply { width: min(100%, 640px); border: 1px solid #e5eaf0; padding: 13px; border-radius: 3px 12px 12px; background: #f7f9fc; }
.inquiry-reply p { margin: 0; line-height: 1.65; overflow-wrap: anywhere; }
.inquiry-reply .inquiry-scope { margin-bottom: 5px; color: #526273; font-size: 12px; font-weight: 650; }
.inquiry-answer { white-space: pre-wrap; }
.inquiry-error { color: #9f252d; }
.inquiry-status { color: #526273; }
.inquiry-sources { display: grid; gap: 7px; list-style: none; padding: 0; margin: 11px 0 0; }
.inquiry-source { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; gap: 8px; min-height: 42px; padding: 8px 10px; border: 1px solid #e5eaf0; border-radius: 8px; color: inherit; background: #fff; text-decoration: none; overflow-wrap: anywhere; }
a.inquiry-source:hover { border-color: var(--brand); color: var(--brand-dark); }
.inquiry-source strong, .inquiry-item-detail { display: block; }
.inquiry-item-detail { margin-top: 3px; color: #526273; font-size: 12px; line-height: 1.45; }
.inquiry-stock { color: var(--brand-dark); font-weight: 650; font-variant-numeric: tabular-nums; }
.inquiry-choices { display: flex; flex-wrap: wrap; gap: 7px; padding-top: 10px; }
.inquiry-error .inquiry-choice { margin-top: 6px; }
.inquiry-choice { min-height: 34px; border: 1px solid #dce4eb; border-radius: 8px; padding: 4px 10px; background: #fff; color: #44566b; font: inherit; font-size: 13px; cursor: pointer; }
.inquiry-choice:hover { border-color: var(--brand); color: var(--brand-dark); background: var(--brand-soft); }
.inquiry-choice:disabled { cursor: wait; opacity: .65; }
.inquiry :is(button, select):focus-visible, a.inquiry-source:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
.inquiry-suggestions button:focus-visible { outline-offset: -3px; }
.inquiry-input { display: grid; gap: 4px; padding: 10px 12px 11px; border: 1px solid #dbe2eb; border-radius: 16px; background: #fff; box-shadow: 0 3px 12px #20364d08; }
.inquiry-input:focus-within { border-color: var(--brand); }
.inquiry-input :deep(.el-textarea__inner) { padding: 4px 4px 0; border-radius: 4px; background: transparent; box-shadow: none; font-size: 16px; line-height: 1.55; }
.inquiry-input :deep(.el-textarea__inner::placeholder) { color: #637487; }
.inquiry-actions { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 6px 10px; }
.inquiry-mode { position: relative; display: inline-grid; }
.inquiry-mode select { appearance: none; min-height: 44px; padding: 4px 30px 4px 10px; border: 0; border-radius: 9px; color: #415469; background: #f1f4f7; font: inherit; font-size: 14px; cursor: pointer; }
.inquiry-mode .el-icon { position: absolute; top: 50%; right: 10px; color: #415469; transform: translateY(-50%); pointer-events: none; }
.inquiry-actions .inquiry-submit { min-height: 44px; margin-left: auto; padding-inline: 15px; border-radius: 9px; font-size: 14px; }
.inquiry-submit .el-icon { margin-right: 5px; }
.inquiry-actions .inquiry-submit.is-disabled { color: #5b6979; border-color: #e4e9ef; background: #eef1f5; }
.inquiry-meta { display: flex; align-items: center; gap: 6px 10px; flex-wrap: wrap; margin: 3px 0 -5px; padding-inline: 3px; }
.inquiry-quota { margin: 7px 0; color: #526273; font-size: 13px; }
@media (min-width: 761px) {
  .inquiry-desktop { width: min(100%, 960px); }
  .inquiry-desktop .inquiry-reply { width: min(95%, 840px); }
  .inquiry-desktop .inquiry-input { padding: 14px 16px; }
}
@media (max-width: 560px) {
  .inquiry-choice { min-height: 36px; }
  .inquiry-question { max-width: 94%; }
  .inquiry-source { grid-template-columns: minmax(0, 1fr) auto; }
  .inquiry-stock + .el-icon { display: none; }
}
</style>
