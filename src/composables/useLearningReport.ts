import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import questionApi from '@/api/questionApi'
import reviewApi, { type ReviewPlan } from '@/api/reviewApi'
import { useUserStore } from '@/stores/User'
import { buildReport, key, readAttempts, tagsOf, type Attempt, type QuestionInfo } from '@/utils/learningReport'

export function useLearningReport() {
  const user = useUserStore()
  const attempts = shallowRef<Attempt[]>([])
  const info = ref(new Map<string, QuestionInfo>())
  const attemptedTags = new Set<string>()
  const report = computed(() => buildReport(attempts.value, info.value))
  const plans = shallowRef(new Map<string, ReviewPlan>())
  const plansState = ref<'loading' | 'ready' | 'failed'>('loading')
  const loading = ref(false)
  const tagging = ref(false)
  const error = ref('')
  const cursor = ref('')
  const adding = ref('')
  const notice = ref('')
  const missing = computed(() => report.value.questions.filter(q => !info.value.has(q.id)))
  let version = 0

  async function loadTags() {
    if (tagging.value) return
    const run = version
    tagging.value = true
    const queue = [...missing.value].sort((a, b) =>
      Number(attemptedTags.has(a.id)) - Number(attemptedTags.has(b.id))).slice(0, 12)
    // Limit in-flight requests to two. Missing tags never block the submission history.
    async function worker() {
      while (run === version && queue.length) {
        const q = queue.shift()!
        attemptedTags.add(q.id)
        try {
          const { data } = await questionApi.getQuestionById(q.id, true)
          if (run !== version || !data || key(data.questionId) !== q.id) continue
          info.value.set(q.id, { title: typeof data.title === 'string' ? data.title : '', tags: tagsOf(data.tags) })
        } catch { /* 可单独重试题目标签 */ }
      }
    }
    await Promise.all([worker(), worker()])
    if (run === version) tagging.value = false
  }

  async function history(more = false) {
    if (loading.value || (more && !cursor.value)) return
    const run = version
    const owner = key(user.getUserId)
    loading.value = true
    error.value = ''
    try {
      const { data } = await questionApi.getUserSubmitRecords({
        pageSize: 30, lastId: more ? cursor.value : undefined,
      })
      if (run !== version) return
      const rows = readAttempts(data?.records, owner)
      const next = key(data.nextCursor)
      if (data.hasNext && (!next || next === cursor.value)) throw new Error('Invalid cursor')
      attempts.value = more ? [...report.value.attempts, ...rows] : rows
      cursor.value = data.hasNext ? next : ''
      void loadTags()
    } catch {
      if (run === version) error.value = more ? '更早的提交加载失败，已保留当前报告。' : '暂时无法读取提交记录，请重试。'
    } finally {
      if (run === version) loading.value = false
    }
  }

  async function loadPlans() {
    const run = version
    const owner = key(user.getUserId)
    plansState.value = 'loading'
    try {
      const { data } = await reviewApi.getAllReviewPlans()
      if (run !== version) return
      if (!Array.isArray(data)) throw new Error('Invalid plans')
      const byQuestion = new Map<string, ReviewPlan>()
      for (const plan of data) {
        if (!key(plan?.questionId) || (plan.userId != null && key(plan.userId) !== owner)) continue
        byQuestion.set(key(plan.questionId), plan)
      }
      plans.value = byQuestion
      plansState.value = 'ready'
    } catch {
      if (run === version) plansState.value = 'failed'
    }
  }

  async function add(id: string) {
    if (adding.value || plansState.value !== 'ready' || plans.value.has(id)
      || !report.value.questions.some(q => q.id === id)) return
    const run = version
    adding.value = id
    notice.value = ''
    let saved = false
    try {
      await reviewApi.addQuestionToReview(id)
      saved = true
    } catch { /* 请求超时也可能已保存，需要重新读取。 */ }
    if (run !== version) return
    await loadPlans()
    if (run !== version) return
    adding.value = ''
    const title = report.value.questions.find(q => q.id === id)?.title ?? id
    if (plansState.value === 'ready' && plans.value.has(id)) {
      notice.value = '《' + title + '》已在复习计划中。'
    } else {
      notice.value = (saved ? '已收到保存回执，' : '') + '暂时无法确认《' + title + '》的复习安排，请刷新核对。'
      plansState.value = 'failed'
    }
  }

  function reload() {
    version++
    attempts.value = []
    info.value.clear()
    attemptedTags.clear()
    plans.value = new Map()
    cursor.value = error.value = adding.value = notice.value = ''
    loading.value = tagging.value = false
    if (!key(user.getUserId)) { error.value = '请重新登录后查看个人报告。'; return }
    void history()
    void loadPlans()
  }
  watch(() => user.getUserId, reload, { immediate: true })
  onBeforeUnmount(() => { version++ })
  return { report, plans, plansState, loading, tagging, error, cursor, adding, notice, missing,
    reload, history, loadTags, loadPlans, add }
}
