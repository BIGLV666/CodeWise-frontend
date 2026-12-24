<template>
  <aside class="coach" aria-labelledby="coach-title">
    <div>
      <h3 id="coach-title">从这次错误开始复盘</h3>
      <p>题目、语言和判题状态已就绪。可以选择附上提交时的代码。</p>
    </div>
    <el-button v-if="useChaoxingCoach" round type="primary" @click="$emit('open-coach')">复盘这次提交</el-button>
    <a v-else class="coach-link" :href="coachUrl" target="_blank" rel="noopener noreferrer">
      在新标签页打开超星学习教练
    </a>
    <details>
      <summary>查看提问模板</summary>
      <pre>{{ questionTemplate }}</pre>
      <el-button size="small" @click="$emit('copy-template', questionTemplate)">复制模板</el-button>
    </details>
  </aside>
</template>

<script setup lang="ts">
import { coachUrl, useChaoxingCoach } from '@/utils/studyCoach'

defineEmits<{ 'open-coach': [], 'copy-template': [text: string] }>()

const questionTemplate = `请帮我查错因，先问我一个判断问题。
语言和相关代码：
我预计会发生什么：
用自编输入观察到的结果：`
</script>

<style scoped>
.coach {
  display: grid;
  justify-items: start;
  gap: 10px;
  margin-bottom: 14px;
  padding: 14px;
  border: 1px solid var(--cw-border);
  border-radius: 10px;
  background: var(--cw-bg-page);
  color: var(--cw-text-1);
}

.coach h3 {
  margin: 0;
  font-size: 15px;
}

.coach p {
  margin: 4px 0 0;
  color: var(--cw-text-2);
}

.coach-link {
  color: var(--el-color-primary);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.coach summary {
  cursor: pointer;
}

.coach pre {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
