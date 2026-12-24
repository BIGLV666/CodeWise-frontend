<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { Aim, Clock, Close, CollectionTag, Delete, MagicStick, Notebook, Plus, Reading, TopRight } from '@element-plus/icons-vue'
import { coachUrl } from '@/utils/studyCoach'
import type { SubmissionReview } from '@/types/QuestionDetail'
import LegalNotice from '@/components/legal/LegalNotice.vue'
import CounterexampleLab from './CounterexampleLab.vue'
import { useUserStore } from '@/stores/User'
import { historyKey, makeFollowup, readThreads, recordEntry, type CoachThread, type EntryKind } from '@/utils/coachHistory'

const AgentView = defineAsyncComponent(() => import('@/views/AgentView.vue'))
const props = defineProps<{ getPrompt?: () => string, review?: SubmissionReview, fullPage?: boolean, topic?: string }>()
defineEmits<{ close: [] }>()

const prompt = () => {
  const r = props.review
  if (r) return [
    '查错因。我正在用 ' + r.language + ' 做《' + r.title + '》。CodeWise 判题结果为 ' + r.status + '。',
    '请先根据已有信息问我一个定位问题，缺少证据就请我补充，不要猜测隐藏用例。',
    '答错只给提示，等我重答。答对再出一道变式题，选能区分错误思路与正确思路的输入，让我先预测结果。',
    '验收前请用原来的反例逐步核对修正思路。总结要和演算结果一致，原题是否通过以重新提交的判定为准。',
    '我自测的输入、预期和实际表现：',
  ].join('\n')
  return props.getPrompt?.() ?? (props.fullPage ? '' : '我想练习循环边界。请给我一道短题，先让我判断输出，再根据我的回答给提示。')
}
const user = useUserStore()
const owner = computed(() => user.isLoggedIn && user.getUserId ? String(user.getUserId) : '')
const storage = () => owner.value ? localStorage : sessionStorage
const threads = ref<CoachThread[]>([])
const visibleThreads = computed(() => threads.value.filter(t => !props.topic || t.topic === props.topic))
const selected = ref('')
const current = computed(() => visibleThreads.value.find(t => t.id === selected.value))
const section = ref<'ask' | 'practice' | 'agent'>('ask')
const agentDraft = ref('')
function reviewInAgent() {
  if (!owner.value || !draft.value.trim()) return
  if (message.value.length > 2000) {
    status.value = '站内提问最多 2000 字，请精简草稿或只粘贴关键代码。'
    return
  }
  if (agentDraft.value && agentDraft.value !== message.value &&
      !window.confirm('要用新草稿另开会话吗？已发送的对话可在 Agent 中查看。')) return
  agentDraft.value = message.value
  section.value = 'agent'
}
const historyOpen = ref(false)
const status = ref('')
const mode = ref<EntryKind>('question')
const exercise = ref('')
const discussing = ref(false)
const drafts = ref(new Map<string, string>())
const draftKey = computed(() => current.value ? current.value.id + ':' + mode.value
  : discussing.value ? 'exercise:' + exercise.value : 'start')
const draft = computed({
  get: () => drafts.value.get(draftKey.value) ?? '',
  set: value => { drafts.value.set(draftKey.value, value); status.value = '' },
})
const editor = ref<HTMLTextAreaElement>()
const panel = ref<HTMLElement>()
const includeCode = ref(false)
const includeContext = ref(false)
const context = computed(() => !current.value && !discussing.value && (props.review || props.getPrompt))
const message = computed(() => {
  const text = includeContext.value ? makeFollowup(current.value, draft.value) : draft.value
  return context.value && includeCode.value && props.review ? text + '\n\n本次提交的代码：\n' + props.review.code : text
})

function load() {
  try {
    threads.value = readThreads(storage().getItem(historyKey(owner.value)))
  } catch {
    threads.value = []
    status.value = '无法读取本地记录。'
  }
}
function sync(event: StorageEvent) {
  if (event.key === null || event.key === historyKey(owner.value)) load()
}
onMounted(() => window.addEventListener('storage', sync))
onUnmounted(() => window.removeEventListener('storage', sync))

function showSection(target: 'ask' | 'practice') {
  section.value = target
  historyOpen.value = false
  status.value = ''
  panel.value?.scrollTo(0, 0)
}
defineExpose({ showSection })

function open(id = '', fromExercise = false) {
  selected.value = id
  discussing.value = fromExercise
  mode.value = 'question'
  includeCode.value = false
  includeContext.value = false
  showSection('ask')
  if (id) void nextTick(() => editor.value?.scrollIntoView({ block: 'nearest' }))
}
function reset() {
  open()
  drafts.value.clear()
  agentDraft.value = ''
  exercise.value = ''
  draft.value = prompt()
  load()
}
watch([owner, () => props.topic], reset, { immediate: true })

function discuss(text: string) {
  exercise.value = text
  open('', true)
  if (!drafts.value.has(draftKey.value)) draft.value = text
}
function fill(text: string) {
  draft.value = [draft.value.trim(), text].filter(Boolean).join('\n')
  editor.value?.focus()
}
function reuse(text: string) {
  mode.value = 'question'
  includeContext.value = false
  fill(text)
}
function start() {
  if (!current.value && !discussing.value && draft.value !== prompt()) {
    if (!window.confirm('要放弃当前未保存的草稿并重新提问吗？')) return
    draft.value = prompt()
  }
  open()
}
function persist(next: CoachThread[]) {
  try {
    storage().setItem(historyKey(owner.value), JSON.stringify(next))
    threads.value = next
    return true
  } catch {
    status.value = '保存失败，请检查浏览器的可用空间或存储权限。'
    return false
  }
}
function save() {
  if (!draft.value.trim()) return
  const id = current.value?.id || crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
  const next = recordEntry(threads.value, id, props.topic ?? '', mode.value, draft.value)
  if (!persist(next)) return
  drafts.value.delete(draftKey.value)
  if (!current.value && !discussing.value) draft.value = prompt()
  open(id)
  status.value = '已存入本地复盘。'
}
function remove(id: string) {
  if (!window.confirm('删除这份本地复盘和其中的所有摘录？')) return
  if (!persist(threads.value.filter(t => t.id !== id))) return
  drafts.value.delete(id + ':question')
  drafts.value.delete(id + ':excerpt')
  if (selected.value === id) open()
}
async function copyAndOpen() {
  try {
    await navigator.clipboard.writeText(message.value)
  } catch {
    status.value = '复制失败，请手动复制下方内容，再打开超星。'
    return
  }
  status.value = '已复制，请在超星对话框粘贴。新问题建议开启新对话。'
  window.open(coachUrl, '_blank', 'noopener,noreferrer')
}
</script>

<template>
  <section class="coach-panel cw-studio" aria-label="学习教练">
    <AgentView v-if="owner && agentDraft" v-show="section === 'agent'" :key="agentDraft" embedded
      :initial-draft="agentDraft" @back="showSection('ask')" />
    <div v-show="section !== 'agent'" class="workspace" :class="{ browsing: historyOpen }">
      <aside>
        <div class="row"><strong>{{ topic ? '本题复盘' : '我的复盘' }}</strong>
          <button class="compact icon" aria-label="收起记录" @click="historyOpen = false"><Close /></button>
        </div>
        <button class="new" @click="start"><Plus /> 新建提问</button>
        <div class="records">
          <div v-for="item in visibleThreads" :key="item.id" class="record" :class="{ active: current?.id === item.id }">
            <button @click="open(item.id)">
              <b>{{ item.title }}</b>
              <small>{{ new Date(item.updated).toLocaleDateString() }} · {{ item.entries.length }} 条</small>
            </button>
            <button class="icon delete" :aria-label="'删除复盘 ' + item.title" @click="remove(item.id)"><Delete /></button>
          </div>
          <div v-if="!visibleThreads.length" class="empty">
            <Notebook />
            <b>还没有复盘记录</b>
            <span>保存问题后，可以在这里<br>接着追问或整理回复。</span>
          </div>
        </div>
        <small>{{ owner ? '仅保存在本机浏览器' : '访客记录仅在当前标签页保留' }} · 最近 30 份</small>
      </aside>
      <div class="stage">
        <header class="row">
          <button class="compact icon" aria-label="查看复盘记录" @click="historyOpen = true"><Clock /></button>
          <strong>学习教练</strong>
          <nav aria-label="教练功能">
            <button :aria-pressed="section === 'ask'" @click="showSection('ask')">提问复盘</button>
            <button :aria-pressed="section === 'practice'" @click="showSection('practice')">反例挑战</button>
          </nav>
          <button v-if="!fullPage" class="icon" aria-label="关闭教练" @click="$emit('close')"><Close /></button>
        </header>
        <div ref="panel" class="scroll">
          <div v-show="section === 'practice'" class="practice">
            <CounterexampleLab :key="owner" @discuss="discuss" />
          </div>
          <div v-show="section === 'ask'" class="body">
            <div v-if="current" class="transcript">
              <div class="row">
                <h2>{{ current.title }}</h2>
                <button class="link compact" @click="open()">新建提问</button>
              </div>
              <RouterLink v-if="fullPage && current.topic" :to="{path:'/questiondetailview',query:{questionId:current.topic}}">回到原题 ↗</RouterLink>
              <article v-for="(entry, i) in current.entries" :key="i" :class="entry.kind">
                <div class="row">
                  <small>{{ entry.kind === 'question' ? '我的提问' : '手动摘录' }}</small>
                  <button v-if="entry.kind === 'question'" class="link" @click="reuse(entry.text)">复用提问</button>
                </div>
                <p>{{ entry.text }}</p>
              </article>
              <div class="modes">
                <button :aria-pressed="mode === 'question'" @click="mode = 'question'; status = ''">继续追问</button>
                <button :aria-pressed="mode === 'excerpt'" @click="mode = 'excerpt'; status = ''">摘录回复</button>
              </div>
            </div>
            <div v-else class="intro">
              <div class="orb" aria-hidden="true">
                <svg viewBox="0 0 100 100" fill="none">
                  <ellipse v-for="n in 30" :key="n" cx="50" cy="50" rx="44" ry="27"
                    :transform="'rotate(' + n * 6 + ' 50 50)'" :stroke="'hsl(' + (185 + n * 3) + ' 95% 60%)'" stroke-width="1.15" />
                  <path d="m42 43-8 7 8 7m16-14 8 7-8 7M53 39l-6 22" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
              </div>
              <h2>{{ discussing ? '复盘这道反例' : review ? '复盘这次提交' : context ? '梳理一下思路' : '哪一步卡住了？' }}</h2>
              <p v-if="review && !discussing">{{ review.title }} · #{{ review.id }} · {{ review.language }} · {{ review.status }}</p>
              <p v-else>{{ owner ? '和 CodeWise 对话，或用一个反例验证你的想法。' : '先试试反例挑战，登录后可用 CodeWise 复盘。' }}</p>
              <div v-if="!context && !discussing" class="starters">
                <button @click="fill('帮我定位错误，先给提示，让我自己改。\n输入：\n我预期的输出：\n实际输出：')"><Aim />找错因<small>对比预期和输出</small></button>
                <button @click="fill('请带我逐步跟踪变量的值。每一步先让我预测，再核对。\n相关代码：')"><Reading />读代码<small>跟着变量走一遍</small></button>
                <button @click="showSection('practice')"><MagicStick />练反例<small>找出出错的输入</small></button>
              </div>
            </div>
            <div class="composer">
              <textarea ref="editor" v-model="draft" :rows="context || discussing && !current ? 8 : 4"
                :aria-label="mode === 'excerpt' ? '回复摘录' : '提问草稿'"
                :placeholder="mode === 'excerpt' ? '把想记住的超星回复粘贴到这里…' : current ? '接下来想追问什么？' : '写下你的问题，或贴一段代码…'" />
              <div class="options">
                <label v-if="current && mode === 'question'"><input v-model="includeContext" type="checkbox" @change="status = ''">附上这份复盘</label>
                <label v-else-if="context && review"><input v-model="includeCode" type="checkbox" @change="status = ''">附上提交代码</label>
                <button v-if="context" class="link" @click="draft = prompt()">重新生成草稿</button>
                <button v-if="discussing && !current" class="link" @click="open()">返回原提问</button>
                <button v-else-if="exercise && !current" class="link" @click="open('', true)">继续反例草稿</button>
              </div>
              <div v-if="mode === 'question' && message !== draft" class="preview">
                <small>提问预览</small><pre>{{ message }}</pre>
              </div>
              <div class="actions">
                <button :class="mode === 'excerpt' ? 'primary' : 'save'" :disabled="!draft.trim()" @click="save">
                  <CollectionTag />{{ mode === 'excerpt' ? '保存摘录' : '保存提问' }}
                </button>
                <button v-if="mode === 'question'" :class="owner ? 'save' : 'primary'" :disabled="!draft.trim()" @click="copyAndOpen">
                  复制并打开超星 <TopRight />
                </button>
                <button v-if="owner && mode === 'question'" class="primary" :disabled="!draft.trim()" @click="reviewInAgent">
                  {{ agentDraft && agentDraft === message ? '继续站内对话' : '问 CodeWise' }}
                </button>
              </div>
            </div>
            <p v-if="status" role="status">{{ status }}</p>
            <textarea v-if="status.startsWith('复制失败')" readonly aria-label="手动复制" :value="message" @focus="($event.target as HTMLTextAreaElement).select()" />
            <footer>
              <LegalNotice class="composer-notice" doc="privacy"
                :text="topic ? '草稿会读取题目信息和选中的代码。请先核对再发送给模型。' : owner ? '保存提问只存本机。站内发送后，所选模型会收到提问内容。' : '访客复盘仅存当前标签页，超星对话需手动粘贴。'" />
              <a :href="coachUrl" target="_blank" rel="noopener noreferrer">直接打开超星 ↗</a>
            </footer>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped src="./coach.css"></style>
