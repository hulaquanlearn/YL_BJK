<template>
  <section class="panel app-access" aria-label="功能受限">
    <h2 v-if="nativeAndroid">功能受限</h2>
    <p>{{ hint }}</p>
    <router-link class="el-button el-button--primary" to="/portal">返回工作台</router-link>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { isAppSurface } from './surface.mjs'
import { mobileAccessHint } from '../utils/mobile-workspace.mjs'

const route = useRoute()
const nativeAndroid = /DigitalWorkbenchAndroid\//.test(navigator.userAgent)
const hint = computed(() => {
  const feature = typeof route.query.feature === 'string' ? route.query.feature : ''
  const reason = mobileAccessHint(feature, { appSurface: isAppSurface() })
  return reason === '请在网页端使用。' ? reason : reason + '请联系管理员。'
})
</script>

<style scoped>
.app-access { max-width: 480px; margin: 16px auto; padding: 20px; color: #34455a; }
.app-access h2 { margin: 0 0 8px; font-size: 17px; }
.app-access p { margin: 0 0 16px; line-height: 1.6; }
.app-access .el-button { min-height: 44px; text-decoration: none; }
</style>
