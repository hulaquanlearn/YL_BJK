<template>
  <section class="panel qu-warehouse-room" aria-label="制曲车间备件库">
    <header><strong>制曲车间备件库</strong><small>房间与通道尺寸为估算</small></header>
    <ModelPreview model-url="/models/warehouse-layouts/qu-making-room-v1.glb?v=shelf-labels"
      height="clamp(380px, 68dvh, 760px)" :initial-angle="0.62" object-only :show-observation-details="false" />
  </section>
</template>

<script setup>
import ModelPreview from './ModelPreview.vue'
</script>

<style scoped>
.qu-warehouse-room { padding: 14px; min-width: 0; }
.qu-warehouse-room header { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; margin: 0 0 10px; }
.qu-warehouse-room small { color: #52677b; }
</style>
