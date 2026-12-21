<template>
  <article class="working-content">
    <section class="working-summary">
      <div class="working-title">
        <strong>{{ order.equipment }}</strong>
        <span v-if="order.priority==='urgent'" class="working-urgent">紧急</span>
      </div>
      <p class="working-location"><el-icon><Location/></el-icon>{{ order.workshopName }} · {{ order.location }}</p>
      <p class="working-description">{{ order.description }}</p>
      <div v-if="images.length" class="working-images">
        <el-image v-for="(url,i) in images" :key="url" :src="url" alt="报修现场照片"
          :preview-src-list="images" :initial-index="i" preview-teleported fit="cover"/>
      </div>
      <div class="working-meta"><span>报修人&nbsp; {{ order.creator_name }}</span><time>{{ created }}</time></div>
    </section>
    <section>
      <h3>
        <el-icon><User/></el-icon>接单情况
        <button v-if="unaccepted.length" type="button" :aria-expanded="showReceipts"
          @click="showReceipts=!showReceipts">通知回执<el-icon><ArrowDown v-if="showReceipts"/><ArrowRight v-else/></el-icon></button>
      </h3>
      <div v-if="showReceipts && unaccepted.length" class="working-receipts">
        <p v-for="t in unaccepted" :key="t.recipient">{{ t.person }}　{{ delivery(t.channel,t.delivery) }}{{ t.backup_channel?' · 备用'+delivery(t.backup_channel,t.backup):'' }}{{ t.mini?' · '+delivery('mini',t.mini):'' }}</p>
      </div>
      <div v-for="t in order.targets" :key="t.recipient" class="working-person">
        <span>{{ t.person }}{{ t.mine?'（我）':'' }}</span>
        <span v-if="t.accepted_at" class="working-taken">{{ workTime(t.accepted_at) }} 已接单</span>
        <span v-else class="working-await">待接单</span>
      </div>
    </section>
    <section v-if="editable" class="working-resolution">
      <h3><el-icon><Tickets/></el-icon>维修处理</h3>
      <label>故障原因<span>（选填）</span>
        <textarea v-model="cause" :disabled="busy" maxlength="2000" rows="2" placeholder="填写排查出的故障原因"/>
      </label>
      <label>处理结果
        <textarea v-model="note" :disabled="busy" maxlength="2000" rows="3" required placeholder="填写维修措施和处理结果"/>
      </label>
    </section>
  </article>
</template>
<script setup>
import {ref} from 'vue'
defineProps({
  order:Object, images:Array, created:String, unaccepted:Array, workTime:Function,
  delivery:Function, editable:Boolean, busy:Boolean
})
const cause=defineModel('cause',{type:String,required:true})
const note=defineModel('note',{type:String,required:true})
const showReceipts=ref(false)
</script>
<style src="./app-working.css"></style>
