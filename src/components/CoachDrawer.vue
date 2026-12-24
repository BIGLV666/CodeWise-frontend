<script setup lang="ts">
import ChaoxingCoach from './ChaoxingCoach.vue'

const visible = defineModel<boolean>({ required: true })
defineProps<{ getPrompt?: () => string }>()
</script>

<template>
  <el-drawer v-model="visible" title="学习教练" :with-header="false" append-to-body destroy-on-close
    size="min(100%, 500px)" style="--el-drawer-padding-primary: 0">
    <ChaoxingCoach :get-prompt="getPrompt" @close="visible = false" />
  </el-drawer>
</template>
