import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { test } from 'node:test'
import ts from 'typescript'
import { parse } from 'vue/compiler-sfc'
import * as Vue from 'vue'
import { ref, reactive, computed, watch, nextTick, effectScope } from 'vue'

const receiptSource = readFileSync(new URL('../src/composables/useJudgeReceipt.ts', import.meta.url), 'utf8')
const receiptModule = { exports: {}, require: () => Vue, setTimeout: () => 1, clearTimeout() {} }
vm.runInNewContext(ts.transpileModule(receiptSource, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText, receiptModule)

const view = readFileSync(new URL('../src/views/QuestionDetailView.vue', import.meta.url), 'utf8')
const source = parse(view).descriptor.scriptSetup.content.replace(/^import .*$/gm, '')
// 题目详情页的测试数据解析已抽到 utils/judgeResult.ts，这里一并载入同一上下文。
const judgeUtil = readFileSync(new URL('../src/utils/judgeResult.ts', import.meta.url), 'utf8')
  .replace(/^import .*$/gm, '')
  .replace(/^export /gm, '')
const compiledUtil = ts.transpileModule(judgeUtil, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
}).outputText
const compiled = ts.transpileModule(source + `
 globalThis.testView = {
   receipt, clearResult, handleSubmit, handleDebug, setupJudgeSubscriptions, debugTestCases, debugging,
   judgeResult, parsedTestData, submitting, selectedTestCaseIndex,
   loadQuestion, questionData, blockState, isGroupMode, getCurrentQuestionId,
   setEditor(value) { editor = { getValue: () => value, getModel: () => null, layout() {} } },
 }
`, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText

function fixture(t, from, options = {}) {
  const listeners = new Map()
  const destinations = new Map()
  const requests = []
  const notices = []
  const mounted = []
  const store = reactive({ userDto: { userId: 2 }, isAdmin: false })
  const route = {
    name: options.name,
    params: options.params || {},
    query: options.query || { questionId: '7', from },
  }
  const api = {
    submitCode: async (payload) => { requests.push(payload); return { code: 200, data: 11 } },
    debug: async (payload) => { requests.push(payload); return { code: 200, data: '83e2bd89-4c08-4608-a581-a5542ac79e09' } },
    getQuestionById: async () => ({ code: 200, data: { title: 'Test', sampleInput: '1', sampleOutput: '2' } }),
  }
  const groupApi = options.groupApi || { getQuestion: async () => ({ code: 200, data: null }) }
  const context = vm.createContext({
    useJudgeReceipt: receiptModule.exports.useJudgeReceipt, ref, computed, watch, nextTick,
    onMounted: (callback) => mounted.push(callback), onBeforeUnmount: () => {},
    useRoute: () => route, useRouter: () => ({}), useUserStore: () => store,
    // 断点与日志：这个夹具里一律按桌面档处理，日志走 no-op
    useBreakpoint: () => ({
      isNarrowPhone: ref(false),
      isPhone: ref(false),
      isTablet: ref(false),
      isDesktop: ref(true),
      isCompact: ref(false),
    }),
    useMediaQuery: () => ref(false),
    breakpointQuery: () => '(max-width: 1280px)',
    logWarn() {},
    logDebug() {},
    self: {}, EditorWorker: class {},
    localStorage: { getItem: () => '99', setItem() {}, removeItem() {} },
    websocketService: {
      subscribe: (event, destination) => destinations.set(event, destination),
      unsubscribe: (event) => destinations.delete(event),
      on: (event, callback) => { listeners.set(event, callback); return () => listeners.delete(event) },
    },
    questionApi: api, groupApi, aiApi: {}, userApi: {}, reviewApi: {},
    unwrap: (response, fallback) => response?.data ?? response ?? fallback,
    ElMessage: Object.fromEntries(['success', 'error', 'warning', 'info'].map((key) => [key, (text) => notices.push({ key, text })])),
    console: { log() {}, warn() {}, error() {} },
    setInterval: () => 1, clearInterval() {}, setTimeout: () => 1, clearTimeout() {},
    window: { addEventListener() {}, removeEventListener() {} },
  })
  const scope = effectScope()
  scope.run(() => {
    vm.runInContext(compiledUtil, context)
    vm.runInContext(compiled, context)
  })
  t.after(() => scope.stop())
  const state = context.testView
  state.setEditor('print(2)')
  state.debugTestCases.value = [{ input: '1', expectedOutput: '2', result: null, passed: null }]
  state.setupJudgeSubscriptions()
  return { state, listeners, destinations, requests, notices, api, store, route, mounted, scope }
}

for (const [from, scene] of [[undefined, 'NORMAL'], ['/unknown', 'NORMAL'], ['/review', 'REVIEW'], ['/plan', 'PLAN'], [['/review'], 'REVIEW'], ['/home', 'NORMAL']]) {
  test(`submission from ${JSON.stringify(from)} sends required ${scene}`, async (t) => {
    const { state, requests } = fixture(t, from)
    await state.handleSubmit()
    assert.equal(requests[0].submitScene, scene)
    assert.equal(requests[0].questionId, 7)
  })
}

test('小组做题路由复用题目详情页并提交 GROUP 场景', async (t) => {
  const { state, requests } = fixture(t, undefined, {
    name: 'group-question',
    params: { groupId: '12', groupQuestionId: '34' },
    query: {},
    groupApi: {
      getQuestion: async () => ({
        code: 200,
        data: {
          groupQuestionId: '34',
          questionDto: {
            questionId: 7,
            title: '小组题',
            description: '题面',
            sampleInput: '1',
            sampleOutput: '2',
            status: 1,
          },
        },
      }),
    },
  })
  await state.loadQuestion()
  assert.equal(state.questionData.value?.title, '小组题')
  assert.equal(state.isGroupMode.value, true)
  assert.equal(state.getCurrentQuestionId(), '7')
  assert.equal(state.blockState.value, null)
  await state.handleSubmit()
  assert.equal(requests[0].submitScene, 'GROUP')
  assert.equal(requests[0].groupId, '12')
  assert.equal(requests[0].questionId, 7)
})

test('小组非成员在详情页展示引导而不是空白', async (t) => {
  const bizError = new Error('不是小组成员')
  bizError.bizCode = 4041101
  const { state } = fixture(t, undefined, {
    name: 'group-question',
    params: { groupId: '12', groupQuestionId: '34' },
    query: {},
    groupApi: { getQuestion: async () => { throw bizError } },
  })
  await state.loadQuestion()
  assert.match(state.blockState.value?.description || '', /不是该小组成员/)
  assert.equal(state.blockState.value?.actionPath, '/groups/12')
})

test('accepted debug UUID waits for WebSocket and does not populate result', async (t) => {
  const { state, requests, listeners } = fixture(t)
  await state.handleDebug()
  assert.equal(requests[0].userId, '2')
  assert.equal(state.debugging.value, true)
  assert.equal(state.debugTestCases.value[0].result, null)
  listeners.get('debug-judge-result')({ userId: 2, result: [{ submitStatus: 'AC', userOutput: '2', userId: 2 }] })
  assert.equal(state.debugging.value, false)
  assert.equal(state.debugTestCases.value[0].passed, true)
  assert.equal(state.selectedTestCaseIndex.value, 0)
})

test('WebSocket completion before HTTP response stays completed', async (t) => {
  const { state, api, listeners } = fixture(t)
  let accept
  api.debug = () => new Promise((resolve) => { accept = resolve })
  const pending = state.handleDebug()
  listeners.get('debug-judge-result')({ result: [{ submitStatus: 'WA', userOutput: '3' }] })
  accept({ code: 200, data: 'uuid' })
  await pending
  assert.equal(state.debugging.value, false)
  assert.equal(state.debugTestCases.value[0].result.userOutput, '3')
  assert.equal(state.debugTestCases.value[0].passed, false)
})

for (const kind of ['business rejection', 'network rejection']) {
  test(`debug ${kind} clears loading`, async (t) => {
    const { state, api } = fixture(t)
    // 业务码非 200 时，request.ts 的响应拦截器会把信封换成 Error 并 reject
    // （带上 bizCode），页面侧永远走 catch。这里按真实契约抛，而不是返回一个
    // 不会发生的"非 200 但不 reject"的信封。
    api.debug = kind === 'business rejection'
      ? async () => {
          const bizError = new Error('失败')
          bizError.bizCode = 4000207
          throw bizError
        }
      : async () => { throw new Error('offline') }
    await state.handleDebug()
    assert.equal(state.debugging.value, false)
    assert.equal(state.debugTestCases.value[0].result, null)
  })
}

test('repeated clicks do not create overlapping debug or ordinary requests', async (t) => {
  const { state, requests } = fixture(t)
  await state.handleDebug()
  await state.handleDebug()
  await state.handleSubmit()
  await state.handleSubmit()
  assert.equal(requests.length, 2)
})

for (const result of [[], 'uuid', {}, [null], [{}], [{ submitStatus: 'AC', userOutput: 3 }]]) {
  test(`malformed debug payload ${JSON.stringify(result)} leaves waiting state intact`, async (t) => {
    const { state, listeners } = fixture(t)
    await state.handleDebug()
    assert.doesNotThrow(() => listeners.get('debug-judge-result')({ result }))
    assert.equal(state.debugging.value, true)
    assert.equal(state.debugTestCases.value[0].result, null)
  })
}

test('compile error without output is rendered and cannot pass', async (t) => {
  const { state, listeners } = fixture(t)
  await state.handleDebug()
  listeners.get('debug-judge-result')({ result: [{ submitStatus: 'CE', errorMsg: '编译失败' }] })
  assert.equal(state.debugTestCases.value[0].result.errorMsg, '编译失败')
  assert.equal(state.debugTestCases.value[0].passed, false)
  assert.equal(state.debugging.value, false)
})

test('missing expected output does not claim success', async (t) => {
  const { state, listeners } = fixture(t)
  state.debugTestCases.value[0].expectedOutput = ''
  await state.handleDebug()
  listeners.get('debug-judge-result')({ results: [{ submitStatus: 'AC', userOutput: '' }] })
  assert.equal(state.debugTestCases.value[0].passed, null)
})

test('other-user wrapper or record is ignored', async (t) => {
  const { state, listeners } = fixture(t)
  await state.handleDebug()
  listeners.get('debug-judge-result')({ userId: 3, result: [{ submitStatus: 'AC', userOutput: '2' }] })
  listeners.get('debug-judge-result')({ result: [{ userId: 3, submitStatus: 'AC', userOutput: '2' }] })
  listeners.get('judge-result')({ userId: 3, result: { submitStatus: 'AC' } })
  assert.equal(state.debugging.value, true)
  assert.equal(state.judgeResult.value, null)
})

test('ordinary result reads wrapped status and reports failure', async (t) => {
  const { state, listeners, notices } = fixture(t)
  await state.handleSubmit()
  listeners.get('judge-result')({ userId: 2, result: { submissionId: 11, submitStatus: 'CE', error: '编译失败' } })
  assert.equal(state.judgeResult.value.submitStatus, 'CE')
  assert.equal(state.submitting.value, false)
  assert.equal(notices.at(-1).key, 'error')
})

test('通过后保留判题结果且不会重复提交', async (t) => {
  const { state, listeners, requests } = fixture(t)
  await state.handleSubmit()
  listeners.get('judge-result')({ submissionId: 11, submitStatus: 'AC' })
  assert.equal(state.judgeResult.value.submitStatus, 'AC')
  assert.equal(state.receipt.review.value, undefined)
  assert.equal(requests.length, 1)
})

test('ignores unsolicited, malformed, missing, cross-tab, and duplicate receipts', async (t) => {
  const { state, listeners } = fixture(t)
  const push = listeners.get('judge-result')
  push({ submissionId: 11, submitStatus: 'AC' })
  assert.equal(state.judgeResult.value, null)
  await state.handleSubmit()
  for (const bad of [[], {}, {submitStatus: 'AC'}, {submissionId: 10, submitStatus: 'AC'},
    {submissionId: 11, submitStatus: 'PENDING'}, {submissionId: 11, userId: 9, submitStatus: 'AC'},
    {submissionId: 11, questionId: 4, submitStatus: 'WA'}]) push({result: bad})
  assert.equal(state.submitting.value, true)
  assert.equal(state.receipt.review.value, undefined)
  push({ submissionId: '11', submitStatus: 'AC' })
  push({ submissionId: 11, submitStatus: 'WA' })
  assert.equal(state.judgeResult.value.submitStatus, 'AC')
  assert.equal(state.receipt.review.value, undefined)
})

test('early result is bound to the exact submission and original editor snapshot', async (t) => {
  const { state, listeners, api } = fixture(t)
  api.submitCode = async () => ({code:200,data:'9007199254740993'})
  const pending = state.handleSubmit()
  state.setEditor('print(3)')
  const push = listeners.get('judge-result')
  push({result:{ submissionId: '9007199254740992', submitStatus: 'AC' }})
  push({result:{ submissionId: '9007199254740993', submitStatus: 'WA', code:'truncated',
    log: 'private', expectedOutput: '2', actual: '3' }})
  assert.equal(state.receipt.review.value, undefined)
  await pending
  assert.equal(state.receipt.review.value.code, 'print(2)')
  assert.equal(state.receipt.review.value.id, '9007199254740993')
  assert.equal(state.receipt.review.value.status, 'WA')
  assert.equal('log' in state.receipt.review.value, false)
  assert.equal(state.parsedTestData.value.expected, '2')
  assert.equal(state.parsedTestData.value.actual, '3')
})

test('ordinary output preserves empty actual, legacy fields and error fallback', async (t) => {
  const { state, listeners, api } = fixture(t)
  let id = 10
  api.submitCode = async () => ({code:200, data: ++id})
  const send = async fields => {
    await state.handleSubmit()
    listeners.get('judge-result')({ result: { submissionId:id, submitStatus:'WA', ...fields } })
  }
  await send({actual:'',userOutput:'legacy'})
  assert.equal(state.parsedTestData.value.actual, '')
  await send({inputData:'1', userOutput:'3', expectedOutput:'2'})
  assert.equal(state.parsedTestData.value.input, '1')
  assert.equal(state.parsedTestData.value.actual, '3')
  await send({error:'输入: 1 输出: 3 预期: 2'})
  assert.equal(state.parsedTestData.value.input, '1')
  assert.equal(state.parsedTestData.value.expected, '2')
  assert.equal(state.parsedTestData.value.actual, '3')
})

test('lookup requires finished record for same user, question and ID', async (t) => {
  const { state, api } = fixture(t)
  await state.handleSubmit()
  const match = {submitRecordId:11, userId:2, questionId:7, judgeStatus:'success', submitStatus:'TLE'}
  for (const bad of [{userId:3},{questionId:5},{submitRecordId:4},{judgeStatus:'judging'}]) {
    api.getSubmission = async () => ({data:{...match,...bad}})
    await state.receipt.check()
    assert.equal(state.receipt.review.value, undefined)
  }
  api.getSubmission = async id => ({data:{...match,submitRecordId:id}})
  await state.receipt.check()
  assert.equal(state.receipt.review.value.status, 'TLE')
  assert.equal(state.submitting.value, false)
})

test('stale readback cannot replace a WebSocket result or survive logout', async t => {
  const { state, listeners, api, store } = fixture(t)
  await state.handleSubmit()
  api.getSubmission = async () => ({data:{submitRecordId:11,userId:2,questionId:7,judgeStatus:'success',submitStatus:'AC'}})
  const reading = state.receipt.check()
  listeners.get('judge-result')({result:{submissionId:11,submitStatus:'CE'}})
  await reading
  assert.equal(state.receipt.review.value.status, 'CE')
  store.userDto.userId = 5
  await nextTick()
  assert.equal(state.receipt.review.value, undefined)
  assert.equal(state.judgeResult.value, null)
})

test('discarded and unsafe numeric IDs cannot create a review', async t => {
  const { state, api, listeners } = fixture(t)
  const submitting = state.handleSubmit()
  state.clearResult()
  await submitting
  listeners.get('judge-result')({result:{submissionId:11,submitStatus:'CE'}})
  assert.equal(state.judgeResult.value,null)
  api.submitCode = async () => ({code:200,data:Number.MAX_SAFE_INTEGER+1})
  await state.handleSubmit()
  assert.equal(state.receipt.review.value, undefined)
  assert.equal(state.submitting.value,false)
})

test('subscriptions use store ID and rebind on identity change', async (t) => {
  const { mounted, destinations, store, scope } = fixture(t)
  assert.equal(destinations.get('judge-result'), '/queue/judge-result-2')
  await scope.run(() => mounted[0]())
  store.userDto.userId = 5
  await nextTick()
  assert.equal(destinations.get('judge-result'), '/queue/judge-result-5')
  assert.equal(destinations.get('debug-judge-result'), '/queue/debug-judge-result-5')
})
