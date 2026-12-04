<template>
  <section class="usage-summary-card gpt-usage-card" aria-label="GPT 平台用量" :aria-busy="loading">
    <header class="usage-card-heading">
      <img src="/provider-logos/openai.svg" alt="" />
      <h3>GPT API</h3>
      <span class="usage-badge" :data-tone="statusTone">{{ statusLabel }}</span>
    </header>
    <p v-if="error" class="usage-note gpt-warning" role="alert">{{ error }} <el-button v-if="!appMode" text @click="load">重试</el-button></p>
    <template v-if="data">
      <template v-if="hasMetrics">
        <div class="usage-principal">
          <span>累计 Token</span>
          <strong>{{ number(data.totals?.totalTokens) }}</strong>
        </div>
        <dl class="usage-lines">
          <div><dt>调用次数</dt><dd>{{ number(data.totals?.modelCalls) }}</dd></div>
          <div><dt>输入 / 输出</dt><dd>{{ number(data.totals?.inputTokens) }} / {{ number(data.totals?.outputTokens) }}</dd></div>
          <div><dt>缓存命中</dt><dd>{{ number(data.totals?.cachedTokens) }}</dd></div>
          <div><dt>平台费用 · USD</dt><dd>{{ data.costPending ? '待出账' : data.costUsd == null ? '未取得' : '$' + money(data.costUsd) }}</dd></div>
        </dl>
      </template>
      <div v-if="hasMetrics && data.from && data.to" class="gpt-date">{{ data.from }} 至 {{ data.to }} · {{ data.timeZone || 'UTC' }}</div>
      <details v-if="hasMetrics && (data.scope || data.message)" class="gpt-source">
        <summary>统计口径</summary>
        <p v-if="data.scope" class="usage-note">{{ data.scope }}</p>
        <p v-if="data.message" class="usage-note">{{ data.message }}</p>
      </details>
      <p v-else-if="data.message && !hasMetrics" class="usage-note">{{ data.message }}</p>
    </template>
    <footer class="usage-card-footer gpt-footer">
      <span>{{ updated }}</span>
      <a href="https://platform.openai.com/usage" target="_blank" rel="noopener noreferrer">平台用量 ↗</a>
    </footer>
  </section>
</template>

<script setup>
import { computed, ref, onMounted, onBeforeUnmount } from 'vue'
import { getOpenaiPlatformUsage } from '../api'
import { getToken, getUser } from '../auth'
defineProps({appMode:Boolean})

const data = ref(null), loading = ref(false), error = ref('')
const identity = () => JSON.stringify([getToken(), getUser()?.id ?? getUser()?._id, getUser()?.role])
let request = 0, disposed = false, currentIdentity = identity()
const number = n => Number.isSafeInteger(n) ? n.toLocaleString('zh-CN') : '未取得'
const money = value => String(value).replace(/(\.\d*?[1-9])0+$|\.0+$/, '$1')
const snapshot = computed(() => typeof data.value?.stale === 'boolean')
const hasMetrics = computed(() => Boolean(data.value?.totals || data.value?.costUsd != null || data.value?.costPending))
const statusTone = computed(() => {
  if (data.value?.stale || data.value?.status === 'unavailable') return 'warning'
  if (snapshot.value) return 'snapshot'
  return ['ok', 'partial'].includes(data.value?.status) ? 'good' : 'muted'
})
const statusLabel = computed(() => {
  if (data.value?.stale) return '快照超过 36 小时'
  if (snapshot.value) return '同步快照'
  return ({ ok: '平台数据', partial: '部分数据', unavailable: '暂不可用', unconfigured: '未接入' })[data.value?.status] || '未取得'
})
const updated = computed(() => {
  const date = new Date(data.value?.checkedAt)
  return Number.isFinite(date.getTime())
    ? '采集于 ' + date.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false, year: 'numeric',
      month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
    : '尚未采集'
})

async function load() {
  if (loading.value || disposed) return
  const id = ++request, owner = identity()
  loading.value = true
  error.value = ''
  try {
    const next = (await getOpenaiPlatformUsage()).data
    if (id === request && !disposed && owner === identity()) data.value = next
  } catch {
    if (id === request && !disposed && owner === identity()) error.value = '平台统计暂时读取失败，已有结果仅供历史参考。'
  } finally {
    if (id === request && !disposed) loading.value = false
  }
}
defineExpose({load})
function sessionChanged() {
  const owner = identity()
  if (owner === currentIdentity) return
  currentIdentity = owner
  request++
  data.value = null
  loading.value = false
  error.value = ''
  if (getUser()?.role === 'admin') load()
}
onMounted(() => {
  window.addEventListener('auth-changed', sessionChanged)
  load()
})
onBeforeUnmount(() => {
  window.removeEventListener('auth-changed', sessionChanged)
  disposed = true
  request++
})
</script>

<style scoped>
.gpt-usage-card .gpt-warning{color:#a32b38}
.gpt-date{color:#52687d;font-size:11px;line-height:1.5}
.gpt-source{color:#52687d;font-size:11px}
.gpt-source>summary{color:#315da2;cursor:pointer}
.gpt-source p{margin-top:5px}
.gpt-footer{align-items:center}
.gpt-footer>.el-button{flex-shrink:0;height:auto;min-height:26px;margin:0;padding:3px 0;font-size:11px}
@media(max-width:590px){.gpt-footer>.el-button{min-height:44px}}
</style>
