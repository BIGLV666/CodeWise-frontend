export const outcomes = {
  AC: ['通过', '不看原代码，先说清思路，再选一个边界输入验证。'],
  WA: ['答案错误', '找一个最小的反例，对照预期输出和程序输出。'],
  RE: ['运行错误', '用最小输入复现错误，检查下标、空值和除数。'],
  CE: ['编译错误', '从编译器的第一条报错开始，核对函数签名和类型。'],
  TLE: ['运行超时', '按最大输入规模估算循环次数，找出重复计算。'],
  MLE: ['内存超限', '估算最大输入下的空间开销，找出可复用的存储。'],
  PE: ['格式错误', '逐字符对照输出，检查分隔符、空格和换行。'],
  OLE: ['输出超限', '检查循环终止条件和多余的调试输出。'],
} as const

type Verdict = keyof typeof outcomes
export type Attempt = {
  id: string
  question: string
  title: string
  language: string
  time: string
  verdict: Verdict | null
}
export type QuestionInfo = { title: string; tags: string[] }
export type Topic = { name: string; total: number; open: number; corrected: number; evidence: number }

export function key(value: unknown): string {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value > 0 ? String(value) : ''
  return typeof value === 'string' && /^[1-9]\d*$/.test(value) ? value : ''
}

const clean = (v: unknown) => typeof v === 'string' ? v.trim() : ''
export function tagsOf(value: unknown) {
  let items: unknown = value
  if (typeof value === 'string') {
    try { items = JSON.parse(value) } catch { items = value.split(/[,，、;；]/) }
  }
  return [...new Set((Array.isArray(items) ? items : [items]).map(clean).filter(Boolean))]
}

// The records endpoint also returns source code. Retain only the fields used in the report.
export function readAttempts(rows: unknown, owner: string): Attempt[] {
  if (!Array.isArray(rows) || !key(owner)) throw new Error('Invalid history')
  const attempts: Attempt[] = []
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue
    const user = row.userId ?? row.user_id
    if (user != null && key(user) !== owner) continue
    const id = key(row.submitRecordId ?? row.submit_record_id)
    const question = key(row.questionId ?? row.question_id)
    if (!id || !question) continue
    const status = clean(row.submitStatus ?? row.submit_status).toUpperCase()
    const judged = clean(row.judgeStatus ?? row.judge_status).toLowerCase()
    const verdict = Object.hasOwn(outcomes, status) && (!judged || judged === 'success')
      ? status as Verdict : null
    attempts.push({
      id, question, verdict, title: clean(row.questionTitle ?? row.question_title),
      language: clean(row.language), time: clean(row.submitTime ?? row.submit_time ?? row.createTime ?? row.create_time),
    })
  }
  if (rows.length && !attempts.length) throw new Error('No usable records')
  return attempts
}

export function buildReport(rows: Attempt[], info: Map<string, QuestionInfo>) {
  // Cursor order follows descending submission IDs. Avoid converting 64-bit IDs to numbers.
  const attempts = [...new Map(rows.map(row => [row.id, row])).values()]
    .sort((a, b) => b.id.length - a.id.length || b.id.localeCompare(a.id))
  const groups = new Map<string, Attempt[]>()
  let accepted = 0
  let excluded = 0
  for (const row of attempts) {
    if (!row.verdict) { excluded++; continue }
    if (row.verdict === 'AC') accepted++
    const group = groups.get(row.question)
    if (group) group.push(row)
    else groups.set(row.question, [row])
  }
  const topics = new Map<string, Topic>()
  const questions = Array.from(groups, ([id, history]) => {
    const latest = history[0]!
    const wrong = history.filter(a => a.verdict !== 'AC')
    const open = latest.verdict !== 'AC'
    const corrected = !open && wrong.length > 0
    const tags = info.get(id)?.tags ?? []
    for (const name of tags) {
      const topic = topics.get(name) ?? { name, total: 0, open: 0, corrected: 0, evidence: 0 }
      topic.total++
      if (open) topic.open++
      if (corrected) topic.corrected++
      if (open && ['WA', 'RE', 'TLE', 'MLE'].includes(latest.verdict!)) topic.evidence++
      topics.set(name, topic)
    }
    return {
      id, tags, title: info.get(id)?.title || latest.title || '题目 ' + id,
      history, latest, wrong, open, corrected,
      focus: wrong[0]?.verdict ?? 'AC' as Verdict,
    }
  })
  // Stable ordering keeps the most recent question first when counts tie.
  questions.sort((a, b) => Number(b.open) - Number(a.open) || b.wrong.length - a.wrong.length)
  return {
    attempts, questions, accepted, excluded, judged: attempts.length - excluded,
    open: questions.filter(q => q.open).length,
    corrected: questions.filter(q => q.corrected).length,
    topics: [...topics.values()].sort((a, b) => b.evidence - a.evidence || b.open - a.open || b.corrected - a.corrected),
  }
}

export type LearningQuestion = ReturnType<typeof buildReport>['questions'][number]

export function reviewPrompt(q: LearningQuestion) {
  return [
    '我在 CodeWise 练习《' + q.title + '》。' + (q.tags.length ? '题目标签为' + q.tags.join('、') + '。' : ''),
    '最近的判题记录（从早到晚）为 ' + q.history.slice(0, 6).reverse()
      .map(a => [a.language, a.verdict].filter(Boolean).join(' ')).join(' → ') + '。',
    q.corrected ? '我后来已通过，想确认是否真的理解。' : '请帮我复盘。仅凭判题状态不能确定错误原因。',
    '请先问我一个问题，必要时让我补充代码或用例。答错只给提示，等我重答。答对再给一道能区分两种思路的变式题。',
  ].join('\n')
}
