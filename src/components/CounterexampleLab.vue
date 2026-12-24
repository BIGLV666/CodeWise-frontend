<script setup lang="ts">
import { computed, ref } from 'vue'
import { challenges, practicePrompt, tryInput, type Sample } from '@/utils/counterexamples'

defineEmits<{ discuss: [prompt: string] }>()
const index = ref(0)
const current = computed(() => challenges[index.value]!)
const picked = ref<Sample>()
const found = computed(() => !!picked.value && picked.value.actual !== picked.value.expected)
const prediction = ref('')
const verdict = ref<'idle' | 'retry' | 'pass'>('idle')
const completed = ref(new Set<number>())
const custom = ref('')
const error = ref('')
const isArray = computed(() => ['maximum', 'total'].includes(current.value.kind))

function run(sample: Sample | string) {
  error.value = typeof sample === 'string' ? sample : ''
  picked.value = typeof sample === 'string' ? undefined : sample
}

function reset() {
  custom.value = ''
  error.value = ''
  picked.value = undefined
  prediction.value = ''
  verdict.value = 'idle'
}

function check() {
  if (!prediction.value.trim()) return
  // 按输出文本核对，避免把 02 和 2 当作同一答案。
  if (prediction.value.trim() !== current.value.answer) {
    verdict.value = 'retry'
    return
  }
  verdict.value = 'pass'
  completed.value.add(index.value)
}

function next() {
  do {
    index.value = (index.value + 1) % challenges.length
  } while (completed.value.size < challenges.length && completed.value.has(index.value))
  reset()
}
</script>

<template>
  <section class="lab" aria-label="反例挑战">
    <div class="progress">
      <span>独立练习 · 仅演算示例</span>
      <span>本轮完成 {{ completed.size }} / {{ challenges.length }}</span>
    </div>
    <select v-model="index" aria-label="选择练习" @change="reset">
      <option v-for="(item, i) in challenges" :key="item.title" :value="i">
        {{ item.title }}{{ completed.has(i) ? ' ✓' : '' }}
      </option>
    </select>
    <p>{{ current.task }}</p>
    <h3>哪个输入能让程序出错？</h3>
    <div class="choices">
      <button v-for="item in current.choices" :key="item.input" type="button"
        :aria-pressed="picked?.input === item.input" :disabled="found" @click="custom = ''; run(item)">
        {{ item.input }}
      </button>
    </div>
    <form v-if="!found" @submit.prevent="run(tryInput(current.kind, custom))">
      <input v-model="custom" aria-label="自编输入" maxlength="80" autocomplete="off"
        :placeholder="isArray ? '自己试一组，逗号分隔' : '自己输入一个整数'" @input="run('')" />
      <button class="primary" :disabled="!custom.trim()">演算</button>
    </form>
    <div aria-live="polite">
      <p v-if="error" class="hint">{{ error }}</p>
      <template v-if="picked">
        <p class="sample">本次输入 {{ picked.input }}</p>
        <div class="outputs">
          <span>示例输出<b>{{ picked.actual || '空字符串' }}</b></span>
          <strong>{{ found ? '≠' : '=' }}</strong>
          <span>正确输出<b>{{ picked.expected }}</b></span>
        </div>
        <details>
          <summary>逐步看程序怎么算的</summary>
          <ol><li v-for="(step, i) in picked.trace" :key="i">{{ step }}</li></ol>
        </details>
        <button v-if="found" class="retry" @click="reset">换个输入再试</button>
        <p v-if="!found" class="hint">{{ current.clue }}</p>
        <template v-else>
          <h3>找到反例了。换一题试试。</h3>
          <p>{{ current.question }}</p>
          <form v-if="verdict !== 'pass'" @submit.prevent="check">
            <input v-model="prediction" aria-label="预测输出" placeholder="输入你的答案"
              autocomplete="off" @input="verdict = 'idle'" />
            <button class="primary" :disabled="!prediction.trim()">核对</button>
          </form>
          <p v-if="verdict === 'retry'" class="hint">{{ current.hint }}</p>
          <template v-if="verdict === 'pass'">
            <p class="success"><strong>答对了！</strong>{{ current.explanation }}</p>
            <div class="actions">
              <button class="primary" @click="$emit('discuss', practicePrompt(current, picked))">带着结果提问</button>
              <button @click="next">{{ completed.size === challenges.length ? '再练一题' : '下一题' }}</button>
            </div>
          </template>
        </template>
      </template>
    </div>
  </section>
</template>

<style scoped>
.lab { padding: 20px 22px 32px; font-size: 14px; line-height: 1.65; color: var(--cw-text-1); }
.progress, .outputs, .choices, form, .actions { display: flex; align-items: center; gap: 8px; }
.progress { justify-content: space-between; flex-wrap: wrap; color: var(--cw-text-3); font-size: 12px; }
select, input, button { font: inherit; color: inherit; border-radius: 13px; background: white;
  min-height: 42px; padding: 7px 12px; box-sizing: border-box; border: 1px solid var(--cw-border); }
select { width: 100%; margin: 12px 0 4px; font-size: 18px; font-weight: 600; }
select, button:enabled { cursor: pointer; }
h3 { font-size: 16px; margin: 18px 0 10px; }
p { margin: 10px 0 14px; }
.choices button, .outputs span, input, .actions button { flex: 1; min-width: 0; }
.choices button, b { font-family: var(--cw-font-mono); font-weight: 600; }
.choices button { padding: 6px 2px; }
button:enabled:hover, button[aria-pressed="true"] { color: var(--cw-brand); border-color: currentColor; }
.outputs { margin-top: 16px; background: var(--cw-bg-page); border-radius: 16px; text-align: center; padding: 12px 4px;
  font-size: 13px; color: var(--cw-text-3); }
b { display: block; font-size: 18px; color: var(--cw-text-1); }
.outputs strong { font-size: 22px; color: var(--cw-brand); }
.primary, .primary:enabled:hover { color: white; background: var(--cw-brand); border-color: transparent; }
.primary:disabled { opacity: .55; }
.hint, .success { border-radius: 12px; padding: 12px; background: #fff6e7; color: #83460c; }
.success { color: #176043; background: #edf9f1; }
.sample, .outputs b { overflow-wrap: anywhere; }
details, .choices + form { margin-top: 12px; }
summary, .retry { color: var(--cw-brand); cursor: pointer; }
.retry { padding: 0; border: none; }
ol { padding-left: 22px; }
</style>
