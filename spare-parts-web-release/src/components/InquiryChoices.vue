<template>
  <div class="dialogue-choices" role="group" aria-label="选择回答，也可以直接输入">
    <button v-for="(option,index) in options" :key="index" type="button" :disabled="busy" @click="emit('choose',option)">{{ option.label }}</button>
  </div>
</template>
<script setup>
defineProps(['options','busy'])
const emit = defineEmits(['choose'])
</script>
<style scoped>
.dialogue-choices{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 3px}
.dialogue-choices button{display:inline-flex;align-items:center;min-height:36px;max-width:100%;border:1px solid #b6dcd4;border-radius:10px;padding:7px 13px;color:#05665f;background:#f1faf7;font:inherit;font-size:14px;line-height:1.45;text-align:left;white-space:normal;overflow-wrap:anywhere;cursor:pointer}
.dialogue-choices button:hover,.dialogue-choices button:focus-visible{background:#d8f3eb;border-color:#20897b;color:#08584c}
.dialogue-choices button:disabled{opacity:.58;cursor:default}
@media(max-width:640px){.dialogue-choices button{min-height:40px;padding:8px 11px}}
</style>
