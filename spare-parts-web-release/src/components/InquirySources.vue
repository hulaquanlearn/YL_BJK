<template>
  <details class="answer-sources" :open="result.degraded || undefined">
    <summary>{{ result.ai ? '参考资料' : '相关资料' }} · {{ groups.length }} 份</summary>
    <div v-for="group in groups" :key="group.key" class="answer-document">
      <span v-if="result.ai" class="answer-numbers">{{ group.numbers.join(' ') }}</span>
      <div class="answer-title">
        <span>{{ group.item.title }}</span>
        <div class="answer-workshop">{{ workshops[group.item.workshopCode] }}</div>
      </div>
      <router-link v-if="group.link" :to="group.link" class="answer-open" :aria-label="'查看原文，'+group.item.title">原文 ↗</router-link>
    </div>
  </details>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps(['result', 'workshops', 'linkFor'])
// The same document may support several claims. Keep all citation numbers.
const groups = computed(() => {
  const byDocument = new Map()
  props.result.items.forEach((item, index) => {
    const key = item.url || item.id || 'row-' + index
    if (!byDocument.has(key)) {
      const link = props.linkFor ? props.linkFor(item) : item.link
      byDocument.set(key, { key, item, link, numbers: [] })
    }
    byDocument.get(key).numbers.push('[' + (index + 1) + ']')
  })
  return [...byDocument.values()]
})
</script>

<style scoped>
.answer-sources{margin-top:10px;font-size:13px;line-height:1.55;color:var(--portal-ink,#283b4b)}
.answer-sources summary{cursor:pointer;color:var(--teal,#08756f);width:fit-content;padding:5px 0;font-weight:600}
.answer-document{display:flex;align-items:center;gap:9px;padding:9px 0;border-top:1px solid var(--portal-line,#dce6e6)}
.answer-numbers,.answer-workshop{font-size:12px;color:var(--portal-muted,#546979)}
.answer-title{min-width:0;flex:1;overflow-wrap:anywhere}
.answer-open{color:var(--teal,#08756f);text-decoration:none;white-space:nowrap;padding:6px 0}
.answer-sources a:hover{text-decoration:underline}
</style>
