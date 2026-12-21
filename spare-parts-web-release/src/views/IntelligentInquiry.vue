<template>
  <section class="inquiry" :class="{ 'inquiry-desktop': desktop, 'has-conversation': turns.length }" aria-label="智能问询对话">
    <header v-if="desktop" class="inquiry-welcome">
      <span class="inquiry-assistant-mark" aria-hidden="true"><el-icon><ChatDotRound /></el-icon></span>
      <div>
        <h1>{{ turns.length ? '智能问询' : '你好，有什么可以帮你？' }}</h1>
      </div>
    </header>
    <form class="inquiry-composer" @submit.prevent="ask">
      <div class="inquiry-input">
        <el-input ref="composerInput" v-model="question" type="textarea" :autosize="{ minRows: turns.length ? 1 : 3, maxRows: 5 }" maxlength="500" resize="none"
          aria-label="输入问题" :placeholder="placeholder" :disabled="busy" @keydown.ctrl.enter.prevent="ask" @keydown.meta.enter.prevent="ask" />
        <div class="inquiry-actions">
          <label class="inquiry-mode">
            <select :value="mode" aria-label="查询方式" :disabled="busy" @change="setMode($event.target.value)">
              <option v-for="choice in visibleModes" :key="choice.value" :value="choice.value">{{ choice.label }}</option>
            </select>
            <el-icon aria-hidden="true"><ArrowDown /></el-icon>
          </label>
          <span v-if="desktop" class="inquiry-keyboard-hint">Ctrl / ⌘ + Enter 发送</span>
          <el-button v-if="busy" class="inquiry-submit" @click="cancelQuestion">停止等待</el-button>
          <el-button v-else class="inquiry-submit" type="primary" native-type="submit" :disabled="!question.trim()">
            <el-icon aria-hidden="true"><Search /></el-icon><span>发送</span>
          </el-button>
        </div>
      </div>
      <div v-if="!quota?.unlimited || turns.length" class="inquiry-meta">
        <p v-if="!quota?.unlimited" class="inquiry-quota" role="status">{{ quotaLabel }}</p>
        <button v-if="turns.length" type="button" class="inquiry-reset" @click="newConversation">新对话</button>
      </div>
    </form>
    <div v-if="!turns.length && visibleShortcuts.length" class="inquiry-examples">
      <div v-if="desktop" class="inquiry-examples-heading"><h2>试试这样问</h2><span>选择问题，编辑后发送</span></div>
      <div class="inquiry-suggestions" role="group" aria-label="试试这样问">
        <button v-for="shortcut in visibleShortcuts" :key="shortcut.question" type="button" @click="fillQuestion(shortcut.question, shortcut.mode)">
          <template v-if="desktop">
            <span class="inquiry-suggestion-top"><span class="inquiry-suggestion-icon" aria-hidden="true"><el-icon><component :is="shortcut.icon" /></el-icon></span><strong>{{ shortcut.title }}</strong><el-icon class="inquiry-suggestion-arrow" aria-hidden="true"><TopRight /></el-icon></span>
            <span class="inquiry-suggestion-question">{{ shortcut.question }}</span>
          </template>
          <template v-else>{{ shortcut.label }}</template>
        </button>
      </div>
    </div>
    <p v-if="desktop && !turns.length" class="inquiry-notice"><el-icon aria-hidden="true"><InfoFilled /></el-icon>查询范围以账号权限为准；故障建议请结合现场规程核实。</p>
    <div v-if="turns.length" ref="history" class="inquiry-history" role="log" aria-label="问答记录" aria-relevant="additions text">
      <article v-for="turn in turns" :key="turn.id" class="inquiry-turn">
        <p class="inquiry-question">{{ turn.displayQuestion }}</p>
        <div class="inquiry-reply">
          <p v-if="turn.pending" class="inquiry-status">正在查询…</p>
          <div v-else-if="turn.error" class="inquiry-error" role="alert">
            <p>{{ turn.error }}</p>
            <button v-if="turn === lastTurn && turn.retryable" type="button" class="inquiry-choice" :disabled="busy" @click="retry(turn)">重试</button>
          </div>
          <template v-else-if="turn.result">
            <p v-if="turn.result.kind !== 'clarify' && turn.result.kind !== 'message'" class="inquiry-scope">{{ resultLabels[turn.result.kind] || '查询结果' }}<template v-if="workshopNames[turn.result.workshopCode]"> · {{ workshopNames[turn.result.workshopCode] }}</template></p>
            <p class="inquiry-answer">{{ turn.result.answer }}</p>
            <InquirySources v-if="turn.result.references" :result="turn.result" :workshops="workshopNames" />
            <ul v-else-if="turn.result.items.length" class="inquiry-sources" aria-label="查询结果来源">
              <li v-for="(item, index) in turn.result.items" :key="`${item.url || item.id}-${index}`">
                <component :is="item.stockDetail ? 'details' : 'div'" :class="{ 'inquiry-stock-detail': item.stockDetail }">
                  <component :is="item.stockDetail ? 'summary' : item.link ? 'router-link' : 'div'" :to="item.link" class="inquiry-source">
                    <span>
                      <strong>{{ item.title }}</strong>
                      <span v-if="item.code || workshopNames[item.workshopCode]" class="inquiry-item-detail">{{ [workshopNames[item.workshopCode], item.code].filter(Boolean).join(' · ') }}</span>
                      <span v-if="item.stockDetail" class="inquiry-item-detail">库位：{{ item.location || '未登记' }}</span>
                      <span v-if="!item.stockDetail && item.excerpt" class="inquiry-item-detail">{{ item.excerpt }}</span>
                    </span>
                    <span v-if="item.quantity != null" class="inquiry-stock">{{ item.quantity }} {{ item.unit }}</span>
                    <el-icon v-if="item.stockDetail || item.link" aria-hidden="true"><ArrowRight /></el-icon>
                  </component>
                  <dl v-if="item.stockDetail" class="inquiry-stock-fields">
                    <div v-for="[label, value] in item.stockDetail" :key="label">
                      <dt>{{ label }}</dt><dd>{{ value }}</dd>
                    </div>
                  </dl>
                </component>
              </li>
            </ul>
            <InquiryChoices v-if="turn === lastTurn && turn.result.options?.length" :options="turn.result.options" :busy="busy" @choose="applyOption(turn, $event)" />
          </template>
        </div>
      </article>
    </div>
  </section>
</template>

<script setup>
import InquirySources from '../components/InquirySources.vue'
import InquiryChoices from '../components/InquiryChoices.vue'
import { useInquiry } from '../utils/use-inquiry.mjs'
const { ask, question, turns, mode, setMode, applyOption, retry, newConversation, busy, quotaLabel, visibleShortcuts, fillQuestion, placeholder, visibleModes, quota, history, composerInput, desktop, lastTurn, cancelQuestion, workshopNames, resultLabels } = useInquiry()
</script>

<style scoped>
.inquiry { width: min(100%, 780px); margin: 0 auto; display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
.inquiry-reset { min-height: 40px; margin-left: auto; padding: 4px 9px; border: 0; border-radius: 8px; color: var(--brand-dark); background: transparent; font: inherit; font-size: 14px; cursor: pointer; white-space: nowrap; }
.inquiry-reset:hover { background: var(--brand-soft); }
.inquiry-suggestions { display: flex; gap: 7px; overflow-x: auto; padding: 2px 2px 6px; overscroll-behavior-inline: contain; scrollbar-width: thin; scrollbar-color: #ccd6e2 transparent; }
.inquiry-suggestions button { flex: 0 0 auto; min-height: 38px; padding: 4px 11px; border: 1px solid #bd2438; border-radius: 18px; background: #fff; color: #415469; font: inherit; font-size: 13px; line-height: 1.5; white-space: nowrap; cursor: pointer; }
.inquiry-suggestions button:hover { color: #9d1b2c; background: #fff0f2; }
.inquiry:not(.inquiry-desktop) .inquiry-suggestions { flex-wrap: wrap; overflow: visible; }
.inquiry:not(.inquiry-desktop) .inquiry-suggestions button { min-height: 44px; max-width: 100%; white-space: normal; text-align: left; overflow-wrap: anywhere; }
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
:is(a, summary).inquiry-source:hover { border-color: var(--brand); color: var(--brand-dark); }
.inquiry-stock-detail { border-radius: 8px; background: #fff; }
.inquiry-stock-detail summary { list-style: none; cursor: pointer; }
.inquiry-stock-detail summary::-webkit-details-marker { display: none; }
.inquiry-stock-detail[open] summary { border-radius: 8px 8px 0 0; }
.inquiry-stock-detail[open] .el-icon { transform: rotate(90deg); }
.inquiry-stock-fields { display: grid; gap: 5px; margin: 0; padding: 10px; border: 1px solid #e5eaf0; border-top: 0; border-radius: 0 0 8px 8px; font-size: 13px; overflow-wrap: anywhere; }
.inquiry-stock-fields > div { display: grid; grid-template-columns: 5em minmax(0, 1fr); gap: 8px; }
.inquiry-stock-fields dt { color: #526273; }
.inquiry-stock-fields dd { margin: 0; white-space: pre-wrap; }
.inquiry-source strong, .inquiry-item-detail { display: block; }
.inquiry-item-detail { margin-top: 3px; color: #526273; font-size: 12px; line-height: 1.45; }
.inquiry-stock { color: var(--brand-dark); font-weight: 650; font-variant-numeric: tabular-nums; }
.inquiry-choices { display: flex; flex-wrap: wrap; gap: 7px; padding-top: 10px; }
.inquiry-error .inquiry-choice { margin-top: 6px; }
.inquiry-choice { min-height: 34px; border: 1px solid #dce4eb; border-radius: 8px; padding: 4px 10px; background: #fff; color: #44566b; font: inherit; font-size: 13px; cursor: pointer; }
.inquiry-choice:hover { border-color: var(--brand); color: var(--brand-dark); background: var(--brand-soft); }
.inquiry-choice:disabled { cursor: wait; opacity: .65; }
.inquiry :is(button, select):focus-visible, :is(a, summary).inquiry-source:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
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
/* Web-only presentation keeps the embedded App composer compact. */
.inquiry-desktop { width: min(100%, 1040px); gap: 24px; padding: clamp(20px, 5vh, 64px) 0 32px; }
.inquiry-welcome { display: flex; flex-direction: column; align-items: center; gap: 20px; text-align: center; padding-bottom: 8px; }
.inquiry-assistant-mark { display: grid; place-items: center; width: 64px; height: 64px; border: 1px solid #c5e4e1; border-radius: 21px; background: linear-gradient(145deg, #f5fffd, #dcefeb); color: #087f83; box-shadow: 0 8px 24px #087f8310, inset 0 1px 0 #fff; }
.inquiry-assistant-mark .el-icon { font-size: 31px; }
.inquiry-welcome h1 { margin: 0; color: #203c40; font-size: clamp(25px, 2.5vw, 34px); font-weight: 650; letter-spacing: -.7px; line-height: 1.45; }
.inquiry-desktop .inquiry-input { gap: 18px; padding: 24px; border: 1px solid #cddfdd; border-radius: 22px; background: linear-gradient(180deg, #fff 75%, #fbfdfc); box-shadow: 0 10px 40px #244b4910, 0 2px 8px #244b4905; transition: border-color .2s, box-shadow .2s; }
.inquiry-desktop .inquiry-input:focus-within { border-color: #168d8d; box-shadow: 0 0 0 3px #07858a0c, 0 12px 36px #244b4910; }
.inquiry-desktop .inquiry-input :deep(.el-textarea__inner) { min-height: 104px !important; padding: 0; color: #293f46; font-size: 17px; line-height: 1.8; }
.inquiry-desktop .inquiry-input :deep(.el-textarea__inner::placeholder) { color: #8a989e; }
.inquiry-desktop .inquiry-mode select { min-height: 40px; padding-inline: 13px 34px; border: 1px solid #e6eeed; border-radius: 10px; background: #f0f6f5; color: #426562; }
.inquiry-desktop .inquiry-mode .el-icon { color: #547977; }
.inquiry-keyboard-hint { margin-left: auto; color: #8b969b; font-size: 12px; }
.inquiry-desktop .inquiry-actions .inquiry-submit { min-width: 104px; min-height: 42px; margin-left: 6px; border-radius: 11px; background: #07858a; border-color: #07858a; box-shadow: 0 3px 8px #07858a18; }
.inquiry-desktop .inquiry-actions .inquiry-submit:hover { background: #06767a; border-color: #06767a; }
.inquiry-desktop .inquiry-actions .inquiry-submit.is-disabled { color: #6a8786; border-color: #dbe8e6; background: #eaf2f0; box-shadow: none; }
.inquiry-desktop .inquiry-meta { margin-top: 8px; padding-inline: 4px; }
.inquiry-desktop .inquiry-quota { color: #7b898c; font-size: 12px; }
.inquiry-examples { min-width: 0; }
.inquiry-examples-heading { display: flex; align-items: center; gap: 12px; padding: 0 3px; margin-bottom: 13px; }
.inquiry-examples-heading h2 { margin: 0; color: #48615f; font-size: 14px; font-weight: 600; }
.inquiry-examples-heading > span { margin-left: auto; color: #879392; font-size: 12px; }
.inquiry-desktop .inquiry-suggestions { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; overflow: visible; padding: 0; }
/* Native button content centers vertically; pin both rows to the same top edge even when a question wraps. */
.inquiry-desktop .inquiry-suggestions button { display: flex; flex-direction: column; align-items: stretch; justify-content: flex-start; min-width: 0; min-height: 142px; padding: 20px; border: 1px solid #e0e7e4; border-radius: 16px; color: #526664; background: #ffffffbf; text-align: left; white-space: normal; transition: border-color .2s, box-shadow .2s; }
.inquiry-desktop .inquiry-suggestions button:hover { border-color: #9bcac4; background: #fff; box-shadow: 0 6px 18px #315f5910; transform: none; }
.inquiry-suggestion-top { display: grid; grid-template-columns: 32px minmax(0, 1fr) 16px; align-items: center; gap: 10px; margin-bottom: 13px; }
.inquiry-suggestion-icon { display: grid; place-items: center; width: 32px; height: 32px; border-radius: 9px; color: #1e8a86; background: #eaf5f1; font-size: 18px; }
.inquiry-suggestions button:nth-child(2) .inquiry-suggestion-icon { color: #5a7fa0; background: #eef3f8; }
.inquiry-suggestions button:nth-child(3) .inquiry-suggestion-icon { color: #ab8751; background: #f8f2e7; }
.inquiry-suggestion-top strong { color: #354e4c; font-size: 14px; font-weight: 600; }
.inquiry-suggestion-arrow { margin-left: auto; color: #9baaa5; font-size: 16px; }
.inquiry-suggestion-question { display: block; color: #788582; font-size: 13px; line-height: 1.8; overflow-wrap: anywhere; }
.inquiry-notice { display: flex; justify-content: center; align-items: center; gap: 7px; margin: 2px 0 0; color: #8b9692; font-size: 12px; line-height: 1.7; }
.inquiry-notice .el-icon { flex-shrink: 0; }
.inquiry-desktop.has-conversation { gap: 20px; padding-top: 16px; }
.has-conversation .inquiry-welcome { flex-direction: row; gap: 14px; text-align: left; padding-bottom: 0; }
.has-conversation .inquiry-assistant-mark { width: 46px; height: 46px; border-radius: 15px; }
.has-conversation .inquiry-assistant-mark .el-icon { font-size: 25px; }
.has-conversation .inquiry-welcome h1 { font-size: 21px; letter-spacing: 0; }
.inquiry-desktop .inquiry-reply { width: min(95%, 840px); box-sizing: border-box; padding: 20px; border-color: #e0e9e5; border-radius: 4px 16px 16px; background: #fff; }
.inquiry-desktop .inquiry-question { padding: 12px 18px; border-radius: 16px 16px 4px 16px; background: #e6f1ee; color: #315c58; }
@media (max-width: 760px) {
  .inquiry-desktop { gap: 20px; padding-top: 20px; }
  .inquiry-welcome { gap: 14px; }
  .inquiry-desktop .inquiry-input { padding: 18px; border-radius: 18px; }
  .inquiry-desktop .inquiry-suggestions { grid-template-columns: minmax(0, 1fr); gap: 10px; }
  .inquiry-desktop .inquiry-suggestions button { min-height: auto; padding: 15px 18px; }
  .inquiry-suggestion-top { margin-bottom: 7px; }
  .inquiry-keyboard-hint { display: none; }
  .inquiry-desktop .inquiry-actions .inquiry-submit { margin-left: auto; }
  .inquiry-notice { align-items: flex-start; text-align: left; }
}
@media (prefers-reduced-motion: reduce) {
  .inquiry-desktop .inquiry-input, .inquiry-desktop .inquiry-suggestions button { transition: none; }
}
@media (max-width: 560px) {
  .inquiry-choice { min-height: 36px; }
  .inquiry-question { max-width: 94%; }
  .inquiry-source { grid-template-columns: minmax(0, 1fr) auto; }
  .inquiry-stock + .el-icon { display: none; }
  .inquiry-stock-detail .inquiry-source { grid-template-columns: minmax(0, 1fr) auto auto; }
  .inquiry-stock-detail .el-icon { display: inline-flex; }
}

.inquiry.has-conversation { width: min(100%, 880px); gap: 14px; padding-block: 6px 12px; }
.has-conversation .inquiry-history { grid-row: 2; min-height: 0; max-height: min(65dvh, 680px); gap: 16px; padding: 2px 6px 8px 0; overscroll-behavior: contain; }
.has-conversation .inquiry-composer { grid-row: 3; }
.has-conversation .inquiry-input { padding: 14px 16px; gap: 8px; border-radius: 16px; }
.has-conversation .inquiry-input :deep(.el-textarea__inner) { min-height: 36px !important; font-size: 16px; }
.has-conversation .inquiry-reply { width: fit-content; max-width: 100%; min-width: 0; box-sizing: border-box; padding: 12px 16px; }
.has-conversation .inquiry-turn { grid-template-columns:minmax(0,1fr) }
.has-conversation .inquiry-question { box-sizing:border-box; }
.has-conversation .inquiry-welcome { gap: 10px; }
.has-conversation .inquiry-assistant-mark { width: 36px; height: 36px; border-radius: 12px; }
@media (max-width: 760px) {
  .has-conversation .inquiry-history { max-height: 52dvh; }
  .has-conversation .inquiry-reply { padding: 10px 12px; }
}
</style>
