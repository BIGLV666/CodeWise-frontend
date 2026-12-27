import { ref, shallowRef } from 'vue'
import type { JudgeResultDTO, SubmissionRecord, SubmissionReview } from '@/types/QuestionDetail'

type Attempt = {
  userId: string
  questionId: string
  language: string
  title: string
  code: string
}

const recordId = (value: unknown) => {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return String(value)
  return typeof value === 'string' && /^[1-9]\d*$/.test(value) ? value : ''
}

const verdicts = new Set(['WA', 'TLE', 'RE', 'CE', 'OLE', 'MLE', 'PE'])

export function useJudgeReceipt(
  readRecord: (id: string) => Promise<SubmissionRecord>,
  current: (attempt: Attempt) => boolean,
  finish: (result: JudgeResultDTO) => void,
) {
  const review = shallowRef<SubmissionReview>()
  const delayed = ref(false)
  const checking = ref(false)
  let active: Attempt | undefined
  let id = ''
  let timer: ReturnType<typeof setTimeout> | undefined
  const early = new Map<string, JudgeResultDTO>()

  function reset() {
    clearTimeout(timer)
    active = undefined
    id = ''
    early.clear()
    delayed.value = false
    checking.value = false
    review.value = undefined
  }

  function start(attempt: Attempt) {
    reset()
    active = attempt
  }

  function receive(message: any) {
    const attempt = active
    if (!attempt || !current(attempt)) return
    const result = message?.result ?? message
    if (!result || typeof result !== 'object' || Array.isArray(result)) return
    for (const source of [message, result]) {
      if (source.userId != null && String(source.userId) !== attempt.userId) return
      if (source.questionId != null && String(source.questionId) !== attempt.questionId) return
    }
    const key = recordId(result.submissionId)
    const status = result.submitStatus
    if (!key || typeof status !== 'string' || !status || status === 'PENDING') return
    if (!id) {
      // 极快的判题可能早于 HTTP 响应。只短暂保存最近几条带编号的回执。
      if (early.size >= 8) early.delete(early.keys().next().value!)
      early.set(key, result)
      return
    }
    if (key !== id) return
    reset()
    if (verdicts.has(status)) {
      const { title, language, code } = attempt
      review.value = { id: key, title, language, code, status }
    }
    finish(result)
  }

  // WebSocket 未到时，按当前用户的提交编号向题目服务回查，限制自动请求次数。
  async function check(retries = 0) {
    const attempt = active
    if (!attempt || !id || checking.value || !current(attempt)) return
    checking.value = true
    try {
      const record = await readRecord(id)
      if (active !== attempt || !current(attempt)) return
      if (record && recordId(record.submitRecordId) === id &&
        String(record.questionId) === attempt.questionId && String(record.userId) === attempt.userId &&
        record.judgeStatus === 'success') {
        receive({ submissionId: id, submitStatus: record.submitStatus, language: attempt.language,
          timeUsed: record.timeUsed, memoryUsed: record.memoryUsed })
      }
    } catch {
      // 回查不可用时仍接收 WebSocket，不把网络错误解释为判题结果。
    } finally {
      if (active === attempt) {
        checking.value = false
        if (retries > 0) timer = setTimeout(() => void check(retries - 1), 5000)
        else delayed.value = true
      }
    }
  }

  function bind(attempt: Attempt, returnedId: unknown) {
    if (attempt !== active || !current(attempt)) return
    id = recordId(returnedId)
    if (!id) throw new Error('无有效提交编号')
    const result = early.get(id)
    early.clear()
    if (result) receive(result)
    else timer = setTimeout(() => void check(2), 4000)
  }

  return { start, bind, receive, reset, review, delayed, checking, check, owns: (a: Attempt) => a === active && current(a) }
}
