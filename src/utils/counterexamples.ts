// 只演算自编示例。输入和两种算法成对定义，不执行编辑器里的代码。
export interface Sample {
  input: string
  actual: string
  expected: string
  trace: string[]
}

export interface Challenge {
  kind: 'order' | 'zero' | 'maximum' | 'total'
  title: string
  task: string
  choices: Sample[]
  clue: string
  question: string
  answer: string
  hint: string
  explanation: string
}

export function baseSeven(n: number, mistake: 'order' | 'zero'): Sample {
  const sign = n < 0 ? '-' : ''
  let x = Math.abs(n)
  let digits = x === 0 && mistake === 'order' ? '0' : ''
  const trace: string[] = []
  if (!x) trace.push(mistake === 'zero' ? 'x 为 0，跳过循环，结果仍为空串。' : '输入为 0，直接写入 0。')
  while (x > 0) {
    const digit = String(x % 7)
    digits = mistake === 'order' ? digits + digit : digit + digits
    trace.push(x + ' ÷ 7 余 ' + digit + '，当前数字串为 ' + digits)
    x = Math.floor(x / 7)
  }
  if (sign) trace.push('补上负号，得到 ' + sign + digits)
  return { input: String(n), actual: sign + digits, expected: n.toString(7), trace }
}

function maximum(values: number[]): Sample {
  const trace = ['best 从 0 开始']
  const best = values.reduce((best, x) => {
    const next = Math.max(best, x)
    trace.push('比较 ' + best + ' 和 ' + x + '，best = ' + next)
    return next
  }, 0)
  return {
    input: JSON.stringify(values),
    actual: String(best), trace,
    expected: String(Math.max(...values)),
  }
}

function total(values: number[]): Sample {
  const trace: string[] = []
  let sum = 0
  for (let i = 0; i < values.length - 1; i++) {
    sum += values[i]!
    trace.push('i = ' + i + '，加入 ' + values[i] + '，总和为 ' + sum)
  }
  trace.push('i = ' + (values.length - 1) + '，退出循环，未加入 ' + values[values.length - 1])
  return {
    input: JSON.stringify(values),
    actual: String(sum), trace,
    expected: String(values.reduce((s, x) => s + x, 0)),
  }
}

export function tryInput(kind: Challenge['kind'], raw: string): Sample | string {
  const parts = raw.trim().replace(/，/g, ',').split(',').map(x => x.trim())
  if (parts.length > 8 || parts.some(x => !/^-?\d{1,6}$/.test(x))) return '请输入一到八个整数，每个最多六位，用逗号隔开。'
  const values = parts.map(Number)
  if (kind === 'maximum') return maximum(values)
  if (kind === 'total') return total(values)
  if (values.length !== 1) return '进制转换每次只输入一个整数。'
  if (kind === 'zero' && values[0]! < 0) return '这道题只接受非负整数。'
  return baseSeven(values[0]!, kind)
}

export const challenges: Challenge[] = [
  {
    kind: 'order', title: '七进制 · 数位顺序',
    task: '把十进制整数转成七进制。程序对绝对值反复除以 7，把余数依次写在右边，最后补上负号。',
    choices: [-8, -9, 6].map(n => baseSeven(n, 'order')),
    clue: '只有一位，或倒过来读也一样，就看不出顺序问题。再试一次。',
    question: '十进制的 14，正确的七进制写法是什么？',
    answer: (14).toString(7),
    hint: '先算 14 除以 7 的余数。它在个位，应该写在最右边。再试一次。',
    explanation: '14 ÷ 7 得 2 余 0，2 ÷ 7 得 0 余 2。先得到的 0 在右，后得到的 2 在左，所以是 20。',
  },
  {
    kind: 'zero', title: '七进制 · 零值',
    task: '把非负整数转成七进制。结果从空字符串开始，只有 x > 0 时才取余、前插数字，再将 x 整除 7。',
    choices: [7, 1, 0].map(n => baseSeven(n, 'zero')),
    clue: '这次循环至少执行了一次。哪个输入会让它一次都不执行？',
    question: '换成二进制，输入仍为 0。若用 do…while 先取余写一位，再判断是否继续，输出什么？',
    answer: '0',
    hint: '循环体至少执行一次。想想第一次除以 2 的余数。',
    explanation: '0 除以 2 余 0。先写入字符 0 再退出，就不会留下空字符串。',
  },
  {
    kind: 'maximum', title: '数组 · 找最大值',
    task: '求非空整数数组的最大值。程序让 best 从 0 开始，遇到比 best 大的元素才更新。',
    choices: [[-4, -2], [-3, 0], [1, -2]].map(maximum),
    clue: '只要有一个数不小于 0，初始值就不会使结果偏大。再选一组。',
    question: '把 best 改成首元素。输入 [-7, -3, -5]，最终输出什么？',
    answer: maximum([-7, -3, -5]).expected,
    hint: '从第一个数开始比较。负数越靠近 0 越大，别漏了负号。',
    explanation: '从 -7 开始，遇到 -3 时更新，-5 更小。最后留下 -3。',
  },
  {
    kind: 'total', title: '循环 · 最后一项',
    task: '求长度为 n 的数组之和。程序从 i = 0 开始，每次累加一项，循环条件写成了 i < n - 1。',
    choices: [[3, 0], [0, 4], [-2, 0]].map(total),
    clue: '程序漏了最后一项。漏掉的数如果是 0，总和还会变吗？',
    question: '把条件改为 i < n。输入 [5, 1, -4]，最终输出什么？',
    answer: total([5, 1, -4]).expected,
    hint: '列出长度为 3 时能取到的下标，再把对应的数逐项相加。',
    explanation: '依次访问下标 0、1、2，累加结果从 5 变成 6，最后减去 4 得到 2。',
  },
]

export function practicePrompt(challenge: Challenge, sample: Sample) {
  return [
    '我完成了 CodeWise 的独立反例练习《' + challenge.title + '》。',
    challenge.task,
    '我选的输入是 ' + sample.input + '，示例程序输出 ' + JSON.stringify(sample.actual)
      + '，正确输出 ' + JSON.stringify(sample.expected) + '。',
    '演算记录：' + sample.trace.join(' → '),
    '变式题：' + challenge.question + ' 我的答案是 ' + challenge.answer + '，已通过练习核对。',
    '请先问我为什么这个反例能暴露错误，等我回答。答错只给提示。答对再换一道能区分两种做法的新题，先让我预测。',
  ].join('\n')
}
