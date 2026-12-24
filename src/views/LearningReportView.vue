<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import AppNavBar from '@/components/layout/AppNavBar.vue'
import CoachDrawer from '@/components/CoachDrawer.vue'
import { useLearningReport } from '@/composables/useLearningReport'
import { outcomes, reviewPrompt, type LearningQuestion } from '@/utils/learningReport'
import { navigateTopLevel } from '@/utils/navigation'
import { useUserStore } from '@/stores/User'

const router = useRouter()
const user = useUserStore()
const { report, plans, plansState, loading, tagging, error, cursor, adding, notice, missing,
  reload, history, loadTags, loadPlans, add } = useLearningReport()
const topic = ref('')
const filter = ref<'open' | 'corrected' | 'all'>()
const coach = ref(false)
const prompt = ref('')
const expanded = ref(false)
const scope = computed(() => report.value.questions.filter(q => !topic.value || q.tags.includes(topic.value)))
const tabs = computed(() => [
  { key: 'open', text: '待重练', count: scope.value.filter(q => q.open).length },
  { key: 'corrected', text: '已纠正', count: scope.value.filter(q => q.corrected).length },
  { key: 'all', text: '全部', count: scope.value.length },
] as const)
const active = computed(() => filter.value ?? tabs.value.find(t => t.count)?.key ?? 'all')
const visible = computed(() => scope.value.filter(q => active.value === 'all' || q[active.value]))
const tagged = computed(() => report.value.questions.filter(q => q.tags.length).length)
const focus = computed(() => report.value.questions[0])
const rate = computed(() => Math.round(report.value.accepted * 100 / report.value.judged))
const questions = ref<HTMLElement>()
function reset() {
  topic.value = prompt.value = ''
  expanded.value = coach.value = false
  filter.value = undefined
}
watch(() => user.getUserId, reset)
function selectTopic(name: string) {
  topic.value = topic.value === name ? '' : name
  filter.value = undefined
  if (window.matchMedia('(max-width: 768px)').matches) questions.value?.scrollIntoView()
}
function practice(id: string) {
  router.push({ path: '/questiondetailview', query: { questionId: id, from: '/report' } })
}
function discuss(q: LearningQuestion) {
  prompt.value = reviewPrompt(q)
  coach.value = true
}
function planLabel(id: string) {
  const plan = plans.value.get(id)
  if (!plan) return ''
  if (Number(plan.status) === 2) return '已暂停复习'
  if (Number(plan.status) === 1) return '计划已掌握'
  return plan.nextReviewTime ? '下次复习 ' + plan.nextReviewTime.slice(0, 10) : '已加入复习'
}
</script>

<template>
  <div class="report cw-studio">
    <AppNavBar active="report" />
    <CoachDrawer v-model="coach" :get-prompt="() => prompt" />
    <main>
      <header>
        <div>
          <h1>学习报告</h1>
          <p v-if="report.attempts.length">最近 {{ report.attempts.length }} 次提交 · {{ report.judged }} 次有效判题
            <span v-if="report.excluded"> · 已排除 {{ report.excluded }} 次待判定或异常记录</span>
          </p>
        </div>
        <div class="actions">
          <button :disabled="loading || !!adding" @click="reset(); reload()">刷新</button>
          <button class="primary" @click="navigateTopLevel(router, '/review')">今日复习</button>
        </div>
      </header>

      <p v-if="error" role="alert" class="note">{{ error }}</p>
      <section v-if="!report.judged && !error" class="card blank">
        <p v-if="loading" role="status">正在整理你的提交记录…</p>
        <template v-else>
          <h2>{{ report.excluded ? '暂时没有有效判题结果' : '从第一道题开始' }}</h2>
          <p>完成判题后，就能在这里查看自己的练习记录和错题。</p>
          <button class="primary" @click="navigateTopLevel(router, '/home')">去题库</button>
        </template>
      </section>
      <template v-if="focus">
        <section class="overview card">
          <div class="ring" :style="{ '--value': rate + '%' }">
            <div><strong>{{ rate }}%</strong><span>提交通过率</span></div>
          </div>
          <div class="summary">
            <span>{{ report.accepted }} 次通过，共练习 {{ report.questions.length }} 道题</span>
            <h2>{{ report.open ? '还有 ' + report.open + ' 道题值得再试' : report.questions.length === 1 ? '这道题最近一次已通过' : '这批题最近一次都通过了' }}</h2>
            <p v-if="focus.open">先练《{{ focus.title }}》，这道题有 {{ focus.wrong.length }} 次未通过。{{ outcomes[focus.focus][1] }}</p>
            <p v-else-if="report.corrected">你已经纠正了 {{ report.corrected }} 道错题。试着不看题解，讲一遍《{{ focus.title }}》的思路。</p>
            <p v-else>尝试一道新题，看看熟悉的解法还能用在哪里。</p>
          </div>
          <button v-if="focus.open || focus.corrected" class="primary" @click="practice(focus.id)">
            {{ focus.open ? '开始重练' : '再练一次' }} →
          </button>
          <button v-else class="primary" @click="navigateTopLevel(router, '/home')">去题库 →</button>
        </section>

        <div class="columns">
          <aside class="card">
            <h2>知识薄弱点</h2>
            <p v-if="tagging" role="status">正在读取题目标签…</p>
            <p v-else-if="!tagged">尚无可用的题目标签，暂时无法判断薄弱点。</p>
            <p v-else-if="(report.topics[0]?.evidence ?? 0) < 2">目前没有足够证据判定薄弱点。点选标签可以查看相关题目。</p>
            <p v-else>优先复习多道题仍未通过的知识点。点选标签查看题目。</p>
            <button v-for="item in report.topics.slice(0, expanded ? undefined : 5)" :key="item.name"
              class="topic" :aria-pressed="topic === item.name" @click="selectTopic(item.name)">
              <strong>{{ item.name }}</strong>
              <span v-if="item.evidence >= 2" class="badge">优先复习</span>
              <span class="track"><i :style="{width: item.open / item.total * 100 + '%'}"></i></span>
              <span>{{ item.total }} 题 · {{ item.open }} 待重练 · {{ item.corrected }} 已纠正</span>
            </button>
            <button v-if="report.topics.length > 5" class="link" @click="expanded = !expanded">{{ expanded ? '收起' : '展开所有标签' }}</button>
            <p class="fine">{{ tagged }} / {{ report.questions.length }} 题有标签。至少两道同标签题的最近有效结果为答案错误、运行错误、超时或内存超限，才标为优先复习。</p>
            <button v-if="missing.length && !tagging" class="link" @click="loadTags">继续读取标签（剩 {{ missing.length }} 题）</button>
          </aside>
          <section ref="questions" class="card book">
            <div class="line">
              <h2>错题复习</h2>
              <button v-if="topic" class="link" @click="selectTopic('')">{{ topic }} ×</button>
            </div>
            <p>按每题最近一次有效判题分类。重练是普通练习，按计划复习请进入「今日复习」。</p>
            <div class="tabs">
              <button v-for="tab in tabs" :key="tab.key" :aria-pressed="active === tab.key" @click="filter = tab.key">
                {{ tab.text }} {{ tab.count }}
              </button>
            </div>
            <p v-if="notice" role="status">{{ notice }}</p>
            <p v-if="plansState === 'failed'" role="alert">复习计划暂未确认。
              <button class="link" @click="notice = ''; loadPlans()">重新读取</button>
            </p>
            <p v-if="!visible.length" class="blank">当前分类下没有题目。</p>
            <article v-for="q in visible" :key="q.id">
              <div class="line">
                <h3>{{ q.title }}</h3>
                <span class="badge" :class="{ passed: !q.open }">{{ q.open ? outcomes[q.focus][0] : q.corrected ? '已纠正' : '已通过' }}</span>
              </div>
              <p>{{ q.tags.join(' · ') || '暂无标签' }} · {{ q.history.length }} 次提交 · {{ q.wrong.length }} 次未通过</p>
              <details>
                <summary>判题记录
                  <span v-for="a in q.history.slice(0, 5).reverse()" :key="a.id" :class="{ ok: a.verdict === 'AC' }">{{ a.verdict }}</span>
                </summary>
                <div v-for="a in q.history" :key="a.id" class="record">
                  <span>#{{ a.id }} · {{ a.time.replace('T',' ').slice(0,16) }}</span>
                  <span>{{ a.language }} · {{ a.verdict }}</span>
                </div>
              </details>
              <p v-if="q.wrong.length" class="tip">{{ q.open ? outcomes[q.focus][1] : '之前遇到过「' + outcomes[q.focus][0] + '」。试着解释修改前后有什么不同。' }}</p>
              <div class="actions">
                <button class="primary" @click="practice(q.id)">{{ q.open ? '立即重练' : '再练一次' }}</button>
                <button @click="discuss(q)">问教练</button>
                <span v-if="adding === q.id">核对中…</span>
                <span v-else-if="plansState === 'ready' && plans.has(q.id)">{{ planLabel(q.id) }}</span>
                <button v-else-if="plansState === 'ready'" :disabled="!!adding" @click="add(q.id)">加入复习</button>
              </div>
            </article>
          </section>
        </div>
      </template>
      <footer v-if="cursor">
        <button :disabled="loading || tagging" @click="history(true)">{{ loading ? '正在读取…' : '纳入更早的提交' }}</button>
      </footer>
    </main>
  </div>
</template>

<style scoped>
.report { background: var(--cw-bg-page); height: 100vh; height: 100dvh; overflow: auto; }
main { max-width: 1080px; margin: auto; padding: 42px 28px 70px; overflow-wrap: anywhere; }
header, .line, .overview, .actions, .tabs, .record { display: flex; align-items: center; gap: 12px; }
header, .line, .record { justify-content: space-between; }
header { margin-bottom: 24px; flex-wrap: wrap; }
h1, h2, h3, p { margin: 0; }
h1 { font-size: clamp(30px, 4vw, 42px); letter-spacing: -.045em; }
h2 { font-size: 22px; letter-spacing: -.03em; }
h3 { font-size: 18px; }
p, .record, .actions span, .topic, .summary > span { font-size: 14px; line-height: 1.65; color: var(--cw-text-3); }
p { margin-top: 6px; }
button, summary { cursor: pointer; }
button { background: var(--cw-bg-subtle); color: var(--cw-text-1); font: 500 14px/1.4 var(--cw-font-sans);
  border: none; border-radius: 24px; padding: 10px 17px; }
button:hover { color: var(--cw-brand); }
button:disabled { opacity: .55; cursor: wait; }
.primary { color: white; background: var(--cw-brand); }
.primary:hover { color: white; background: var(--cw-brand-dark); }
.link { background: transparent; color: var(--cw-brand); padding: 6px 0; }
.card { background: white; padding: 26px; border-radius: 24px; box-shadow: var(--cw-shadow-card); min-width: 0; }
.overview { gap: 28px; margin-bottom: 20px; padding: 32px; }
.summary { flex: 1; }
.summary h2 { font-size: clamp(22px, 2.4vw, 29px); margin: 4px 0; }
.ring { display: grid; place-items: center; width: 124px; height: 124px; border-radius: 50%;
  background: conic-gradient(var(--cw-brand) var(--value), var(--cw-brand-soft) 0); }
.ring div { width: 105px; height: 105px; border-radius: 50%; background: white; display: grid; place-content: center;
  text-align: center; font-size: 12px; color: var(--cw-text-3); }
.ring strong { font-size: 30px; letter-spacing: -.03em; color: var(--cw-text-1); }
.columns { display: grid; grid-template-columns: minmax(270px, 1fr) minmax(0, 2fr); gap: 20px; align-items: start; }
.topic { display: grid; grid-template-columns: 1fr auto; align-items: center; width: 100%; gap: 6px; text-align: left;
  background: transparent; border-radius: 14px; padding: 12px; margin: 8px 0; border: 1px solid var(--cw-border); }
.topic:hover, .topic[aria-pressed=true] { background: var(--cw-brand-soft); border-color: var(--cw-brand-border); }
.topic strong { color: var(--cw-text-1); font-size: 16px; }
.topic .track, .topic span:last-child { grid-column: 1 / -1; font-size: 13px; }
.track, .track i { height: 5px; border-radius: 8px; background: var(--cw-bg-subtle); }
.track i { background: var(--cw-brand); display: block; }
.fine { font-size: 12px; margin-top: 16px; }
.tabs { padding: 4px; margin: 18px 0 0; background: var(--cw-bg-subtle); border-radius: 14px; gap: 2px; }
.tabs button { flex: 1; padding: 8px 0; border-radius: 11px; }
.tabs button[aria-pressed=true] { background: white; box-shadow: 0 1px 4px #0001; }
.badge { color: #944608; background: #fff4e8; font-size: 12px; padding: 5px 10px; border-radius: 16px; flex-shrink: 0; }
.passed { color: var(--cw-success); background: #edf9f1; }
article { padding: 24px 0; }
article:last-child { padding-bottom: 0; }
article + article, .record { border-top: 1px solid var(--cw-border); }
details { margin: 12px 0; font-size: 14px; }
summary span { display: inline-block; color: #944608; margin-left: 8px; font-weight: 600; font-size: 13px; }
summary .ok { color: var(--cw-success); }
.record { padding: 6px 0; font-size: 13px; margin-top: 6px; flex-wrap: wrap; gap: 3px; }
.tip, .note { padding: 12px 14px; border-radius: 12px; background: var(--cw-brand-soft); color: var(--cw-text-2); }
.actions { flex-wrap: wrap; gap: 8px; }
article .actions, footer, .blank button { margin-top: 18px; }
.blank, footer { text-align: center; }
@media (max-width: 768px) {
  main { padding: 24px 14px 48px; }
  .columns { grid-template-columns: minmax(0, 1fr); gap: 14px; }
  .card { padding: 18px; border-radius: 18px; }
  .overview { flex-wrap: wrap; gap: 14px; margin-bottom: 14px; }
  .overview button { width: 100%; }
  .ring { width: 90px; height: 90px; }
  .ring div { width: 76px; height: 76px; font-size: 10px; }
  .ring strong { font-size: 24px; }
  .summary h2 { font-size: 18px; }
  p, .summary > span { font-size: 13px; }
  button { padding: 10px 13px; min-height: 40px; }
}
</style>
