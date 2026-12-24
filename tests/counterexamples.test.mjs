import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'

const source = readFileSync(new URL('../src/utils/counterexamples.ts', import.meta.url), 'utf8')
const lab = { exports: {} }
vm.runInNewContext(ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText, lab)
const { challenges, baseSeven, practicePrompt } = lab.exports

test('自编反例支持中文逗号、单元素和零，演算与提问一致', () => {
  for (const [kind, raw, actual, expected] of [
    ['maximum', '-9， -7', '0', '-7'], ['maximum', '0,-1', '0', '0'],
    ['total', '8', '0', '8'], ['total', '-1,0', '-1', '-1'],
    ['zero', '0', '', '0'], ['order', '49', '001', '100'],
  ]) {
    const result = lab.exports.tryInput(kind, raw)
    assert.equal(result.actual, actual)
    assert.equal(result.expected, expected)
    assert.ok(result.trace.length > 0)
    if (actual !== expected) {
      const prompt = practicePrompt(challenges.find(c => c.kind === kind), result)
      assert.ok(prompt.includes(result.trace.join(' → ')))
    }
  }
  for (const raw of ['', '-1', '2,3', '1e5', '0x10', '1.5']) {
    assert.equal(typeof lab.exports.tryInput('zero', raw), 'string')
  }
  for (const raw of ['1,,2', '1,', '1000000', '1,2,3,4,5,6,7,8,9']) {
    assert.equal(typeof lab.exports.tryInput('maximum', raw), 'string')
  }
})

test('每题有且仅有一个反例，示例输出与正确输出可区分，变式答案可独立核算', () => {
  const cases = [
    ['-9', '-21', '-12', '20'],
    ['0', '', '0', '0'],
    ['[-4,-2]', '0', '-2', '-3'],
    ['[0,4]', '0', '4', '2'],
  ]
  assert.equal(challenges.length, cases.length)
  challenges.forEach((challenge, i) => {
    const distinct = challenge.choices.filter(x => x.actual !== x.expected)
    assert.equal(distinct.length, 1)
    const [sample] = distinct
    assert.deepEqual([sample.input, sample.actual, sample.expected, challenge.answer], cases[i])
    const prompt = practicePrompt(challenge, sample)
    assert.ok(prompt.includes(JSON.stringify(sample.actual)))
    assert.ok(prompt.includes(JSON.stringify(sample.expected)))
    assert.ok(prompt.includes(challenge.question))
  })
})

test('七进制范围内，漏零只影响零，颠倒数位在回文数上无法暴露', () => {
  for (let n = -1000; n <= 1000; n++) {
    const zero = baseSeven(n, 'zero')
    const order = baseSeven(n, 'order')
    assert.equal(Number.parseInt(order.expected, 7), n)
    assert.equal(zero.actual, n === 0 ? '' : order.expected)
    const reversed = [...order.expected.replace('-', '')].reverse().join('')
    assert.equal(order.actual, (n < 0 ? '-' : '') + reversed)
  }
})
