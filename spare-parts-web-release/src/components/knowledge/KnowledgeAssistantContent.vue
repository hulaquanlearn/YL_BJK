<template>
  <section class="assistant-panel" :class="{'has-turns':turns.length}">
    <div v-if="context" class="assistant-context">
      <div class="assistant-current-file"><el-icon aria-hidden="true"><Document /></el-icon>{{ context.title }}</div>
      <p v-if="context.cause" class="assistant-cause">{{ context.cause }}</p>
    </div>
    <div v-else-if="mode==='maintenance'" class="maintenance-ai-type" role="group" aria-label="维修类型">
      <button type="button" :aria-pressed="maintenanceType==='agv'" :disabled="loading" @click="$emit('select-type','agv')">AGV</button>
      <button type="button" :aria-pressed="maintenanceType==='electrical'" :disabled="loading" @click="$emit('select-type','electrical')">工作站</button>
    </div>
    <div v-if="turns.length" ref="conversation" class="assistant-conversation" role="region" aria-label="问答内容" tabindex="0">
      <article v-for="turn in turns" :key="turn.id" class="assistant-turn">
        <p class="assistant-user">{{ turn.question }}</p>
        <p v-if="turn.pending" class="assistant-status" role="status">正在查找资料…</p>
        <p v-if="turn.error" role="alert" class="assistant-status assistant-error">{{ turn.error }}，可重试。</p>
        <div v-if="turn.answer" class="assistant-answer">
          <MaintenanceAiAnswer v-if="mode==='maintenance'||context?.cause" :text="turn.answer" />
          <div v-else class="md-content" v-html="renderMarkdown(turn.answer)"></div>
          <section v-if="turn.evidence.length" class="assistant-evidence" aria-label="参考资料">
            <h3>参考资料</h3>
            <button v-for="item in turn.evidence" :key="item.sourceType+'-'+item.sourceId" type="button" @click="$emit('open-evidence',item)">
              <span>{{ item.title }}<small v-if="mode!=='maintenance'&&!context?.cause&&item.excerpt">{{ item.excerpt }}</small></span>
              <el-icon aria-hidden="true"><ArrowRight /></el-icon>
            </button>
          </section>
        </div>
      </article>
    </div>
    <form class="assistant-query" @submit.prevent="$emit('ask')">
      <el-input v-model="question" type="textarea" :autosize="{minRows:2,maxRows:4}" resize="none" maxlength="1000" aria-label="设备故障问题"
        :placeholder="context?.cause?'补充现场现象（选填）':turns.length?'输入要问的问题':context?'输入关于这份资料的问题':'输入故障现象、报警码或资料名称'" @keyup.ctrl.enter="$emit('ask')" />
      <div class="assistant-send-row">
        <el-button type="primary" native-type="submit" :loading="loading" :disabled="(!question.trim()&&(!context?.cause||turns.length>0))||(mode==='maintenance'&&!maintenanceType)">{{ turns.length?'发送':context?.cause?'核对':'提问' }}</el-button>
      </div>
    </form>
  </section>
</template>

<script setup>
import { onMounted, ref, watch } from 'vue'
import MaintenanceAiAnswer from '../maintenance/MaintenanceAiAnswer.vue'

const props = defineProps({ context:Object, mode:String, maintenanceType:String, turns:{type:Array,required:true}, loading:Boolean, renderMarkdown:{type:Function,required:true} })
defineEmits(['ask', 'select-type', 'open-evidence'])
const question = defineModel('question', { type:String, required:true })
const conversation = ref(null)
function scrollToLatest() {
  const panel = conversation.value
  const latest = panel?.lastElementChild
  if (latest) panel.scrollTop += latest.getBoundingClientRect().top - panel.getBoundingClientRect().top
}
onMounted(scrollToLatest)
watch(() => props.turns.at(-1)?.id, scrollToLatest, { flush:'post' })
</script>
