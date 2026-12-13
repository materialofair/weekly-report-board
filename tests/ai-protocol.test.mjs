import assert from 'node:assert/strict'
import test from 'node:test'
import { makePrompt, validateAnswer } from '../src/aiProtocol.ts'

const input = {
  question: '',
  sources: [
    { id: 'S1', text: '2026-12-13 第 50 周' },
    { id: 'S2', text: '本周出货 1,248 万颗，一次通过率 99.20%。' },
    { id: 'S3', text: '利润变化 -3.5%。' },
  ],
}
const reply = (text, refs = ['S2']) => ({ items: [{ text, refs }] })

test('摘要和问答保留来源、限定材料范围并要求逐条引用', () => {
  const summary = makePrompt(input)
  const question = makePrompt({ ...input, question: '出货趋势如何？' })
  assert.match(summary, /经营简报/)
  assert.match(summary, /refs/)
  assert.match(summary, /S3/)
  assert.match(summary, /待核实/)
  assert.match(question, /出货趋势如何/)
  assert.notEqual(summary, question)
})

test('允许数字分组和末尾小数零的等价写法，日期可独立引用', () => {
  for (const item of [
    reply('出货 1248 万颗，一次通过率 99.2%。'),
    reply('12 月 13 日出货 1,248 万颗。', ['S1', 'S2']),
    reply('利润变化 -3.5%。', ['S3']),
  ]) assert.deepEqual(validateAnswer(item, input), item)
})

test('拒绝无依据的数字、未知来源、空白或超长回答', () => {
  for (const invalid of [null, {}, { items: [] }, { items: [null] }, reply(' '), reply('文'.repeat(2000)),
    reply('结论', []), reply('结论', ['S2', 'S6']), reply('结论', [2]), reply('结论', 'S2')]) {
    assert.throws(() => validateAnswer(invalid, input), /引用|格式/)
  }
  for (const invalid of [reply('出货 1248', ['S1']), reply('出货 248'), reply('出货 1,249 万颗'),
    reply('出货 １２４９ 万颗'), reply('达成 1248%'), reply('利润变化 3.5%', ['S3'])]) {
    assert.throws(() => validateAnswer(invalid, input), /数字/)
  }
})
