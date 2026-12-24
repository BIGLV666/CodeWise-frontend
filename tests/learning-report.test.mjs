import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { setImmediate as flush } from 'node:timers/promises'
import vm from 'node:vm'
import ts from 'typescript'
import * as Vue from 'vue'
import { parse } from 'vue/compiler-sfc'

function load(path, imports = {}) {
  const source = readFileSync(new URL('../src/' + path + '.ts', import.meta.url), 'utf8')
  const context = { exports: {}, require: name => imports[name] }
  vm.runInNewContext(ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText, context)
  return context.exports
}

const lib = load('utils/learningReport')
const record = (submitRecordId, questionId, submitStatus, userId = 7) => ({
  submitRecordId, questionId, submitStatus, userId, language: 'java', submitContent: 'private',
})

test('按提交编号合并，去重、排除异常和其他用户，复盘不带源码', () => {
  const rows = lib.readAttempts([
    record('9007199254740993', 2, 'AC'), record('9007199254740992', 2, 'WA'),
    record(1, 2, 'AC'), record(1, 2, 'AC'), record(2, 3, 'WA', 8),
    record(3, 4, 'PENDING'), record(4, 4, 'SYSTEM_ERROR'),
    { ...record(5, 4, 'WA'), judgeStatus: 'failed' },
  ], '7')
  const result = lib.buildReport(rows, new Map())
  assert.deepEqual([result.judged, result.accepted, result.excluded, result.corrected, result.open], [3, 2, 3, 1, 0])
  const text = lib.reviewPrompt(result.questions[0])
  assert.match(text, /java AC → java WA → java AC/)
  assert.doesNotMatch(text + JSON.stringify(result), /private/)
})

test('重复错题仅计一次，编译错误和已纠正题不扩大知识点薄弱程度', () => {
  const info = new Map(['1', '2', '3', '4'].map(id => [id, { tags: lib.tagsOf('["数组","数组"]') }]))
  const rows = [record(1,1,'WA'), record(2,1,'WA'), record(3,2,'CE'), record(4,3,'WA'), record(5,3,'AC')]
  const report = () => lib.buildReport(lib.readAttempts(rows, '7'), info)
  assert.equal(report().topics[0].evidence, 1)
  rows.push(record(6,4,'TLE'))
  assert.equal(report().topics[0].evidence, 2)
  rows.push(record(7,1,'AC'))
  assert.equal(report().topics[0].evidence, 1)
  rows.push(record(8,1,'RE'))
  assert.equal(report().topics[0].evidence, 2)
  assert.equal(report().corrected, 1)
  assert.equal(report().topics[0].total, 4)
})

function mount(t, question = {}, review = {}) {
  const store = Vue.reactive({ getUserId: '7' })
  const scope = Vue.effectScope()
  const { useLearningReport } = load('composables/useLearningReport', {
    vue: { ...Vue, onBeforeUnmount: Vue.onScopeDispose },
    '@/api/questionApi': {
      getUserSubmitRecords: async () => ({ data: { records: [record(2,1,'WA')] } }),
      getQuestionById: async questionId => ({ data: { questionId, tags: '数组，循环' } }),
      ...question,
    },
    '@/api/reviewApi': { getAllReviewPlans: async () => ({ data: [] }), ...review },
    '@/stores/User': { useUserStore: () => store },
    '@/utils/learningReport': lib,
  })
  t.after(() => scope.stop())
  return { store, state: scope.run(useLearningReport) }
}

test('切换账户后丢弃旧请求，标签失败不影响错题记录', async t => {
  let done
  const slow = new Promise(resolve => { done = resolve })
  let calls = 0
  const { state, store } = mount(t, {
    getUserSubmitRecords: () => ++calls === 1 ? slow : Promise.resolve({ data: { records: [record(4,3,'WA',8)] } }),
    getQuestionById: async () => { throw Error('timeout') },
  })
  store.getUserId = '8'
  await flush()
  done({ data: { records: [record(2,1,'AC')] } })
  await flush()
  assert.equal(state.report.value.questions[0].id, '3')
  assert.equal(state.report.value.open, 1)
  assert.equal(state.missing.value.length, 1)
})

test('请求更早记录失败时保留已加载数据，重试后更新纠正状态', async t => {
  let fail = true
  const { state } = mount(t, {
    getUserSubmitRecords: async ({ lastId }) => {
      if (!lastId) return { data: { records: [record(3,1,'AC')], nextCursor: 3, hasNext: true } }
      assert.equal(lastId, '3')
      if (fail) throw Error('timeout')
      return { data: { records: [record(2,1,'WA')] } }
    },
  })
  await flush()
  await state.history(true)
  assert.ok(state.error.value)
  assert.equal(state.report.value.judged, 1)
  fail = false
  await state.history(true)
  assert.equal(state.report.value.corrected, 1)
  assert.equal(state.cursor.value, '')
})

test('加入计划防止重复点击，读回本人对应题目才确认', async t => {
  let writes = 0
  const { state } = mount(t, {}, {
    addQuestionToReview: async () => { writes++ },
    getAllReviewPlans: async () => ({ data: writes ? [{ questionId: 1, userId: 7 }] : [] }),
  })
  await flush()
  await Promise.all([state.add('1'), state.add('1')])
  await state.add('1')
  assert.equal(writes, 1)
  assert.match(state.notice.value, /已在复习计划/)
})

test('只有写入回执或其他用户的计划时不宣称保存成功', async t => {
  const { state } = mount(t, {}, {
    addQuestionToReview: async () => ({}),
    getAllReviewPlans: async () => ({ data: [{ questionId: 1, userId: 8 }] }),
  })
  await flush()
  await state.add('1')
  assert.equal(state.plansState.value, 'failed')
  assert.match(state.notice.value, /无法确认/)
  assert.equal(state.plans.value.size, 0)
})

function reviewPage(api) {
  const source = readFileSync(new URL('../src/views/ReviewView.vue', import.meta.url), 'utf8')
  const script = parse(source).descriptor.scriptSetup.content
  const visits = []
  const imports = {
    vue: { ...Vue, onMounted() {}, onActivated() {} },
    'vue-router': { useRouter: () => ({ push: route => visits.push(route) }) },
    '@/api/reviewApi': api,
    '@/composables/useBreakpoint': { useBreakpoint: () => ({ isPhone: Vue.ref(false) }) },
    '@/composables/useMobileNav': { useMobileNav: () => ({}) },
    '@/utils/learningReport': lib,
  }
  const context = { exports: {}, require: name => imports[name] ?? {} }
  vm.runInNewContext(ts.transpileModule(script + `
    export { loadReviewPage, todayHeading, progressLabel, configReady, startReview }
  `, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText, context)
  return { ...context.exports, visits }
}

test('没到期题目、加载异常、实际已完成是不同状态', async () => {
  let data = { questions: [] }
  const page = reviewPage({ getTodayReview: async () => ({ data }), getReviewConfig: async () => ({ data: {} }) })
  await page.loadReviewPage()
  assert.match(page.todayHeading.value, /暂无/)
  assert.equal(page.progressLabel.value, '—')
  data = null
  await page.loadReviewPage()
  assert.match(page.todayHeading.value, /不可用/)
  assert.equal(page.progressLabel.value, '—')
  data = { questions: [], reviewRecord: { completedReviewQuestionIds: [1], pendingReviewQuestionIds: [] } }
  await page.loadReviewPage()
  assert.equal(page.progressLabel.value, '100%')
})

test('配置服务异常仍可按今日队列复习，不影响正常判题场景', async () => {
  const page = reviewPage({
    getReviewConfig: async () => { throw Error('timeout') },
    getTodayReview: async () => ({ data: { questions: [{ questionId: 3, title: '测试' }],
      reviewRecord: { completedReviewQuestionIds: [1], pendingReviewQuestionIds: [3] } } }),
  })
  await page.loadReviewPage()
  assert.equal(page.configReady.value, false)
  assert.equal(page.progressLabel.value, '50%')
  page.startReview()
  assert.equal(page.visits[0].query.questionId, '3')
  assert.equal(page.visits[0].query.from, '/review')
})
