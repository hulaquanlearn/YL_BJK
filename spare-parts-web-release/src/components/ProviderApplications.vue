<template>
  <section class="provider-applications" aria-labelledby="application-usage-heading">
    <header class="application-table-heading">
      <h3 id="application-usage-heading">应用与模型</h3>
      <span v-if="checkedAt">配置读取于 {{ checkedAt }}</span>
    </header>
    <p v-if="sourceMessage" class="source-warning" role="status">{{ sourceMessage }}</p>
    <p v-if="!groups.length" class="application-empty">未读取到启用的模型配置</p>

    <table v-else aria-labelledby="application-usage-heading">
      <colgroup><col class="app-col" /><col class="model-col" /><col class="purpose-col" /></colgroup>
      <thead>
        <tr><th scope="col">应用</th><th scope="col">模型与接入</th><th scope="col">用途</th></tr>
      </thead>
      <tbody v-for="group in groups" :key="group.app">
        <tr v-for="(item, index) in group.items" :key="item.key" class="application-data">
          <th v-if="index === 0" scope="rowgroup" :rowspan="group.items.length" class="application-name">{{ group.app }}</th>
          <td class="application-model">
            <div class="application-model-line"><span>{{ item.provider }}</span><code>{{ item.model }}</code></div>
            <small>{{ item.route }}</small>
          </td>
          <td class="application-purpose">
            <span>{{ item.purposes.join('、') }}</span>
            <small v-if="item.accountLabel">当前密钥 · {{ item.accountLabel }}</small>
          </td>
        </tr>
      </tbody>
    </table>
  </section>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({ inventory: Object })
const providers = new Map([['deepseek', 'DeepSeek'], ['glm', '智谱 GLM'], ['openai', 'GPT API']])
const sourceLabels = { couple: '情侣配置', workshop: '工坊配置', openclaw: '工坊转发配置' }
const checkedAt = computed(() => {
  const date = new Date(props.inventory?.checkedAt)
  return Number.isFinite(date.getTime()) ? date.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false }) : ''
})
const sourceMessage = computed(() => {
  const missing = (props.inventory?.sources || []).filter(item => item.status !== 'ok')
    .map(item => sourceLabels[item.id]).filter(Boolean)
  if (missing.length) return missing.join('、') + '未读取。'
  return props.inventory?.status === 'unavailable' ? '应用模型配置读取失败。' : ''
})
const groups = computed(() => {
  const configured = new Map()
  for (const row of props.inventory?.rows || []) {
    const provider = providers.get(row.provider)
    if (!provider || !row.enabled || !row.model) continue
    if (!configured.has(row.app)) configured.set(row.app, new Map())
    const models = configured.get(row.app)
    const route = row.route?.startsWith('OpenClaw') ? '经 ' + row.route : row.route || 'API'
    const key = JSON.stringify([row.provider, row.model, route, row.accountMatch, row.accountLabel])
    if (!models.has(key)) {
      models.set(key, { key, provider, model: row.model, route, accountLabel: row.accountLabel, purposes: [] })
    }
    const item = models.get(key)
    if (row.purpose && !item.purposes.includes(row.purpose)) item.purposes.push(row.purpose)
  }
  return [...configured.entries()].map(([app, models]) => ({ app, items: [...models.values()] }))
})
</script>

<style scoped>
.provider-applications{min-width:0;border:1px solid #dfe7ef;border-radius:12px;background:#fff}
.application-table-heading{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px 12px;padding:14px 16px}
.application-table-heading h3{margin:0;color:#20354a;font-size:15px;line-height:1.5}
.application-table-heading>span{color:#5e7286;font-size:12px}
.source-warning,.application-empty{margin:0;padding:0 16px 12px;color:#52697e;font-size:13px;line-height:1.55}
.source-warning{color:#845112}
.provider-applications table{width:100%;table-layout:fixed;border-collapse:collapse;text-align:left;font-size:13px;line-height:1.48}
.app-col{width:17%}.model-col{width:35%}.purpose-col{width:48%}
.provider-applications thead{background:#f1f5f9;color:#4e6278}
.provider-applications th,.provider-applications td{padding:8px 16px;text-align:left;vertical-align:top;overflow-wrap:anywhere}
.provider-applications thead th{font-size:12px;font-weight:600}
.provider-applications tbody+tbody .application-data:first-child>*{border-top:1px solid #dfe7ef}
.application-data+.application-data td{border-top:1px solid #edf1f5}
.application-name{background:#f8fafc;color:#273d54;font-weight:600}
.application-model-line{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 8px;color:#4e6278}
.application-model code{display:inline-block;max-width:100%;padding:2px 5px;border-radius:4px;background:#edf3f8;color:#29526d;font-size:12px;overflow-wrap:anywhere}
.application-data small{display:block;margin-top:3px;color:#586e83;font-size:11px;line-height:1.48}
@media(max-width:660px){
 .provider-applications table,.provider-applications tbody{display:block}
 .provider-applications colgroup{display:none}
 .provider-applications thead{position:absolute;width:1px;height:1px;padding:0;clip-path:inset(50%);overflow:hidden;white-space:nowrap}
 .application-data{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:7px 12px;padding:10px 16px}
 .application-data th,.application-data td{display:block;padding:0}
 .provider-applications .application-name{grid-column:1/-1;margin:-10px -16px 0;padding:8px 16px}
 .provider-applications tbody+tbody .application-data:first-child>td{border-top:none}
 .application-data+.application-data{border-top:1px solid #edf1f5}
 .application-data+.application-data td{border-top:none}
}
</style>
