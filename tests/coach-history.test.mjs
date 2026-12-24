import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'

const source = readFileSync(new URL('../src/utils/coachHistory.ts', import.meta.url), 'utf8')
const history = { exports: {} }
vm.runInNewContext(ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText, history)
const { historyKey, makeFollowup, readThreads, recordEntry } = history.exports

test('复盘跨页面恢复后保持题目归属，追问只带上选中记录', () => {
  let threads = recordEntry([], 'a', '15', 'question', '《最大值》为什么结果是 0？')
  threads = recordEntry(threads, 'b', '16', 'question', '七进制的余数')
  threads = recordEntry(readThreads(JSON.stringify(threads)), 'a', '', 'excerpt', '检查初始值')
  const [selected, other] = threads
  assert.equal(selected.topic, '15')
  assert.equal(selected.title, '最大值')
  assert.equal(other.entries.length, 1)
  const message = makeFollowup(selected, '全负数呢？')
  assert.match(message, /最大值.*检查初始值.*全负数呢/s)
  assert.doesNotMatch(message, /七进制/)
})

test('访客和账号的存储键独立，坏记录不影响其余会话', () => {
  assert.equal(new Set(['', 'guest', '1', '2'].map(historyKey)).size, 4)
  assert.equal(readThreads('{').length, 0)
  const [valid] = recordEntry([], 'a', '', 'question', '有效记录')
  const mixed = [null, {}, { ...valid, entries: [null] }, valid]
  assert.equal(readThreads(JSON.stringify(mixed)).length, 1)
})

test('最多保留最近 30 份，继续追问会更新顺序', () => {
  let threads = []
  for (let i = 0; i < 30; i++) threads = recordEntry(threads, String(i), '', 'question', '题目' + i)
  threads = recordEntry(threads, '0', '', 'question', '追问')
  threads = recordEntry(threads, '30', '', 'question', '新题')
  assert.equal(threads.length, 30)
  assert.equal(threads[1].entries.length, 2)
  assert.equal(threads.some(t => t.id === '1'), false)
})
