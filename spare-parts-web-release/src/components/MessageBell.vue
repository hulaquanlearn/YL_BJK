<template>
  <router-link class="message-bell" to="/messages" :aria-label="count?'消息中心，'+count+' 条未读':'消息中心'" title="消息中心">
    <el-icon><Bell /></el-icon><span>消息中心</span>
    <b v-if="count">{{count>99?'99+':count}}</b>
  </router-link>
</template>
<script setup>
import {ref,onMounted,onBeforeUnmount} from 'vue'
const count=ref(0)
function sync(){count.value=window.__workbenchInbox?.unread||0}
onMounted(()=>{sync();window.addEventListener('workbench-message-summary',sync)})
onBeforeUnmount(()=>window.removeEventListener('workbench-message-summary',sync))
</script>
<style scoped>
.message-bell{position:relative;display:inline-flex;justify-content:center;align-items:center;gap:6px;min-width:40px;min-height:40px;color:#394659;white-space:nowrap;text-decoration:none;font-size:14px;font-weight:600;flex:none}
.message-bell:hover{color:var(--brand,#aa263d)}
.message-bell .el-icon{font-size:21px}
.message-bell b{background:#ba203d;color:#fff;box-shadow:0 0 0 2px #fff;border-radius:14px;min-width:18px;line-height:18px;text-align:center;font:700 11px/18px system-ui;padding:0 4px;box-sizing:border-box}
.mobile-header-actions .message-bell span,.mr-app-nav .message-bell span{display:none}
.mr-app-nav .message-bell{color:inherit}
.mobile-header-actions .message-bell b,.mr-app-nav .message-bell b{position:absolute;right:-2px;top:1px}
@media(max-width:1120px){.message-bell span{display:none}.message-bell b{position:absolute;right:-2px;top:1px}}
@media(max-width:390px){:global(body.workbench-mobile .mobile-app-header){gap:6px;padding-inline:9px}:global(body.workbench-mobile .mobile-header-actions){gap:3px}}
</style>
