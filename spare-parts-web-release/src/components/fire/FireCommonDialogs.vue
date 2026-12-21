<template>
    <el-dialog v-model="qrVisible" :title="qrAsset?'一物一码 · 器材标签':'消防点位位置码'" class="fire-dialog" width="min(420px,94vw)" align-center><div class="fire-qr"><img v-if="qrData" :src="qrData" alt="消防二维码" /><strong>{{ qrAsset ? assetTitle(qrAsset) : qrPoint?.name }}</strong><span>{{ qrPoint?.areaName }} · {{ qrPoint ? location(qrPoint) || qrPoint.name : '' }}</span><p v-if="!qrAsset">点位码仅用于位置，器材请贴独立标签。</p></div><template #footer><el-button @click="copyQrLink">复制链接</el-button><el-button type="primary" @click="downloadQr">下载二维码</el-button></template></el-dialog>

</template>

<script setup>
import { inject, toRefs } from 'vue'

const {qrVisible,qrData,qrPoint,qrAsset,assetTitle,location,copyQrLink,downloadQr}=toRefs(inject('fireInspection'))
</script>
