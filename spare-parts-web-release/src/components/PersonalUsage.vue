<template>
  <section class="personal-usage" aria-label="平台账户用量" :aria-busy="loading">
    <p v-if="error" class="usage-feedback" role="alert">{{ error }} <el-button v-if="!appMode" text @click="load">重试</el-button></p>
    <p v-else-if="loading && !data" class="usage-feedback" role="status">正在读取平台账户…</p>

    <div class="usage-summary-grid">
      <article class="usage-summary-card">
        <header class="usage-card-heading">
          <img src="/provider-logos/deepseek.ico" alt="" />
          <h3>DeepSeek</h3>
          <span class="usage-badge" :data-tone="tone(data?.deepseek)">{{ status(data?.deepseek) }}</span>
        </header>
        <template v-if="data?.deepseek?.status === 'ok'">
          <div v-for="balance in data.deepseek.balances" :key="balance.currency" class="usage-principal">
            <span>账户可用余额 · {{ balance.currency }}</span>
            <strong>{{ amount(balance.total, balance.currency) }}</strong>
            <small>充值 {{ balance.toppedUp ?? '未提供' }} · 赠送 {{ balance.granted ?? '未提供' }}</small>
          </div>
          <p v-if="!data.deepseek.available" class="usage-note" role="status">平台返回账户当前不可调用。</p>
        </template>
        <p v-else-if="data" class="usage-note">{{ data.deepseek?.message || '余额尚未接入' }}</p>
        <dl v-if="data?.rawGrainBjk?.status === 'ok'" class="usage-lines usage-account-balance">
          <div v-for="balance in data.rawGrainBjk.balances" :key="balance.currency">
            <dt>{{ data.rawGrainBjk.accountLabel || '原粮 bjk' }}余额</dt>
            <dd>{{ amount(balance.total, balance.currency) }}</dd>
          </div>
        </dl>
        <p v-else-if="data?.rawGrainBjk?.status === 'unavailable'" class="usage-note">{{ data.rawGrainBjk.message }}</p>
        <section v-if="deepseekKeys.length" class="usage-api-keys" aria-label="DeepSeek API 密钥">
          <div class="usage-api-keys-heading">
            <h4>API 密钥</h4>
            <small>{{ data.deepseek.keysCheckedAt ? '控制台同步于 ' + time(data.deepseek.keysCheckedAt) : '控制台快照' }}</small>
          </div>
          <ul>
            <li v-for="(key, index) in deepseekKeys" :key="index">
              <span>{{ key.label }}</span>
              <small v-if="key.lastUsedAt">最近使用 {{ key.lastUsedAt }}</small>
            </li>
          </ul>
        </section>
        <footer class="usage-card-footer">
          <span>{{ updated(data?.deepseek?.checkedAt) }}</span>
          <a href="https://platform.deepseek.com/usage" target="_blank" rel="noopener noreferrer">按 Key 查看用量 ↗</a>
        </footer>
      </article>

      <article class="usage-summary-card">
        <header class="usage-card-heading">
          <img src="/provider-logos/glm.png" alt="" />
          <h3>智谱 GLM</h3>
          <span class="usage-badge" :data-tone="tone(data?.glm)">{{ status(data?.glm) }}</span>
        </header>
        <template v-if="data?.glm?.status === 'ok'">
          <div class="usage-principal"><span>可用余额 · CNY</span><strong>{{ amount(data.glm.balance) }}</strong></div>
          <dl class="usage-lines">
            <div v-if="data.glm.todaySpent != null"><dt>今日消费</dt><dd>{{ amount(data.glm.todaySpent) }}</dd></div>
            <div><dt>累计消费</dt><dd>{{ amount(data.glm.totalSpent) }}</dd></div>
          </dl>
        </template>
        <p v-else-if="data" class="usage-note">{{ data.glm?.message || '余额尚未接入' }}</p>
        <footer class="usage-card-footer">
          <span>{{ updated(data?.glm?.checkedAt) }}</span>
          <a href="https://open.bigmodel.cn/finance/overview" target="_blank" rel="noopener noreferrer">财务总览 ↗</a>
        </footer>
      </article>

      <article class="usage-summary-card">
        <header class="usage-card-heading">
          <img src="/provider-logos/openai.svg" alt="" />
          <h3>Codex 账户</h3>
          <span class="usage-badge" :data-tone="codexSnapshotStale ? 'warning' : tone(data?.codex)">
            {{ codexSnapshotStale ? '快照超过 36 小时' : status(data?.codex) }}
          </span>
        </header>
        <template v-if="['ok', 'snapshot'].includes(data?.codex?.status)">
          <div v-for="(quota, index) in data.codex.windows" :key="index" class="usage-quota">
            <div><span>{{ windowLabel(quota) }}</span><strong>{{ percent(quota.usedPercent) }}</strong></div>
            <el-progress v-if="Number.isFinite(quota.usedPercent)" :percentage="clamp(quota.usedPercent)" :show-text="false" :stroke-width="5" color="#286859" />
            <small>{{ quota.resetsAt ? '重置 ' + time(quota.resetsAt * 1000) : '重置时间未提供' }}</small>
          </div>
          <dl class="usage-lines">
            <div><dt>平台累计 Token</dt><dd>{{ count(data.codex.summary?.lifetimeTokens) }}</dd></div>
          </dl>
          <p v-if="data.codex.status === 'snapshot'" class="usage-note">
            {{ codexSnapshotStale ? '请检查本机同步。' : '每日 09:00 由本机同步，电脑需开机。' }}
          </p>
        </template>
        <p v-else-if="data" class="usage-note">{{ data.codex?.message || '账户额度暂不可用' }}</p>
        <footer class="usage-card-footer"><span>{{ updated(data?.codex?.checkedAt) }}</span></footer>
      </article>

      <OpenaiPlatformUsage ref="openaiUsage" :app-mode="appMode" />
    </div>

    <ProviderApplications v-if="data" :inventory="data.applications" />
  </section>
</template>

<script setup>
import { computed, ref, onMounted, onBeforeUnmount } from 'vue'
import {useAppPullRefresh} from '../app/pull-refresh.mjs'
import { getPersonalUsage } from '../api'
import { getToken, getUser } from '../auth'
import OpenaiPlatformUsage from './OpenaiPlatformUsage.vue'
import ProviderApplications from './ProviderApplications.vue'

const props=defineProps({appMode:Boolean})
const data = ref(null), loading = ref(false), error = ref(''), openaiUsage=ref(null)
const identity = () => JSON.stringify([getToken(), getUser()?.id ?? getUser()?._id, getUser()?.role])
let alive = true, sequence = 0, currentIdentity = identity()
const timeFormat = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  hourCycle: 'h23'
})
const time = value => {
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? timeFormat.format(date) : '尚未采集'
}
const updated = value => value ? '更新于 ' + time(value) : '尚未采集'
const deepseekKeys = computed(() => Array.isArray(data.value?.deepseek?.keys)
  ? data.value.deepseek.keys.filter(key => typeof key?.label === 'string' && key.label.trim())
  : [])
const status = value => ({
  ok: '平台数据', snapshot: '同步快照', unconfigured: '未接入', unavailable: '暂不可用'
})[value?.status] || '未取得'
const tone = value => ({ ok: 'good', snapshot: 'snapshot', unavailable: 'warning' })[value?.status] || 'muted'
const count = value => Number.isFinite(value) ? value.toLocaleString('zh-CN') : '未提供'
const amount = (value, currency = 'CNY') => value == null ? '未提供' : (currency === 'CNY' ? '¥' : '$') + value
const percent = value => Number.isFinite(value) ? value + '% 已用' : '用量未知'
const clamp = value => Math.max(0, Math.min(100, value))
const windowLabel = value => ({
  10080: '每周额度', 300: '5 小时额度'
})[value.windowDurationMins] || (value.windowDurationMins ? value.windowDurationMins + ' 分钟额度' : '账户额度')
const codexSnapshotStale = computed(() => {
  if (data.value?.codex?.status !== 'snapshot') return false
  const checked = Date.parse(data.value.codex.checkedAt)
  return !Number.isFinite(checked) || Date.now() - checked > 36 * 3600000
})

async function load() {
  if (loading.value || !alive) return
  const id = ++sequence, owner = identity()
  loading.value = true
  error.value = ''
  try {
    const next = (await getPersonalUsage()).data
    if (alive && id === sequence && owner === identity()) data.value = next
  } catch {
    if (alive && id === sequence && owner === identity()) error.value = props.appMode?'平台账户读取失败，请下拉重试。':'平台账户读取失败，请稍后重试。'
  } finally {
    if (alive && id === sequence) loading.value = false
  }
}
function sessionChanged() {
  const owner = identity()
  if (owner === currentIdentity) return
  currentIdentity = owner
  sequence++
  data.value = null
  loading.value = false
  error.value = ''
  if (getUser()?.role === 'admin') load()
}
if(props.appMode)useAppPullRefresh(async()=>{await Promise.all([load(),openaiUsage.value?.load()])},{blocked:()=>loading.value})
onMounted(() => {
  window.addEventListener('auth-changed', sessionChanged)
  load()
})
onBeforeUnmount(() => {
  window.removeEventListener('auth-changed', sessionChanged)
  alive = false
  sequence++
})
</script>

<style scoped>
.personal-usage{display:grid;gap:16px;min-width:0;color:#25394f}
.usage-feedback{margin:0;color:#52657b;font-size:13px}
.usage-feedback[role=alert]{color:#a32b38}
.usage-summary-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));align-items:stretch;gap:14px;min-width:0}
:deep(.usage-summary-card){display:flex;flex-direction:column;gap:12px;min-width:0;padding:16px;border:1px solid #dfe7ef;border-radius:12px;background:#fff}
:deep(.usage-card-heading){display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}
:deep(.usage-card-heading img){width:23px;height:23px;object-fit:contain;flex:none}
:deep(.usage-card-heading h3){margin:0;font-size:15px;line-height:1.4;color:#20354a}
:deep(.usage-badge){margin-left:auto;max-width:100%;padding:3px 7px;border-radius:5px;background:#edf1f6;color:#53667a;font-size:11px;line-height:1.35}
:deep(.usage-badge[data-tone=good]){background:#e5f2ed;color:#21614c}
:deep(.usage-badge[data-tone=snapshot]){background:#e9f0f9;color:#315c85}
:deep(.usage-badge[data-tone=warning]){background:#fff1dc;color:#845112}
:deep(.usage-principal){display:grid;gap:4px;min-width:0}
:deep(.usage-principal span),:deep(.usage-principal small){color:#54687d;font-size:12px;line-height:1.5}
:deep(.usage-principal strong){color:#173b50;font-size:clamp(21px,2.1vw,27px);font-weight:650;line-height:1.25;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
:deep(.usage-lines){display:grid;gap:7px;margin:0;font-size:12px}
:deep(.usage-lines>div),.usage-quota>div:first-child{display:flex;align-items:baseline;justify-content:space-between;gap:6px 10px;min-width:0}
:deep(.usage-lines dt),.usage-quota span{color:#53677c}
:deep(.usage-lines dd){margin:0;text-align:right;min-width:0;font-weight:600;color:#244a61;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.usage-account-balance{padding-top:9px;border-top:1px solid #e9eef4}
.usage-api-keys{min-width:0;padding-top:9px;border-top:1px solid #e9eef4}
.usage-api-keys-heading,.usage-api-keys li{display:flex;align-items:baseline;justify-content:space-between;flex-wrap:wrap;gap:3px 8px}
.usage-api-keys-heading h4{margin:0;color:#20354a;font-size:12px;font-weight:650}
.usage-api-keys small{color:#5f7285;font-size:11px;line-height:1.45}
.usage-api-keys ul{display:grid;gap:6px;margin:8px 0 0;padding:0;list-style:none}
.usage-api-keys li{color:#244a61;font-size:12px;line-height:1.45;overflow-wrap:anywhere}
.usage-quota{display:grid;gap:6px;font-size:12px}
.usage-quota small{font-size:11px;color:#5e7185}
:deep(.usage-note){margin:0;font-size:12px;line-height:1.55;color:#586d81;overflow-wrap:anywhere}
:deep(.usage-card-footer){display:flex;flex-wrap:wrap;justify-content:space-between;gap:6px 12px;margin-top:auto;padding-top:10px;border-top:1px solid #e9eef4;color:#5f7285;font-size:11px;line-height:1.45}
:deep(.usage-card-footer a){color:#315da2;text-decoration:none}
:deep(.usage-card-footer a:hover),:deep(.usage-card-footer a:focus-visible){text-decoration:underline}
@media(max-width:1120px){.usage-summary-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:590px){.usage-summary-grid{grid-template-columns:minmax(0,1fr);gap:10px}}
</style>
