import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { parseReports } from '../src/model.ts'

const report = {
  date: '2026-12-13', title: '周报', highlight: [{ title: '交付', text: '本周交付 100 件。' }],
  lowlight: [], needhelp: [], annualPerformance: './images/performance-W50.svg',
}
const metric = { name: '出货量', actual: 100, unit: '件' }
const annual = { ...metric, target: 1200 }

test('保留可选指标、原文位置与事项状态，不为旧 JSON 添加假定值', () => {
  const [legacy] = parseReports(report)
  assert(!('metrics' in legacy || 'annualProgress' in legacy || 'status' in legacy.highlight[0]))
  const weekly = { ...metric, target: 120, aggregate: 'sum', direction: 'higher', source: { section: 'highlight', item: 1 } }
  const issue = { title: '协调提货', text: '请确认时间', topic: ' 提货 ', status: 'unknown', due: '2026-12-14' }
  const [parsed] = parseReports({ ...report, metrics: [weekly], annualProgress: annual, needhelp: [issue] })
  assert.deepEqual(parsed.metrics, [weekly])
  assert.deepEqual(parsed.annualProgress, annual)
  assert.deepEqual(parsed.needhelp[0], { title: issue.title, topic: '提货', status: issue.status, due: issue.due,
    content: [{ type: 'text', text: issue.text }] })
  assert.deepEqual(parseReports({ ...report, metrics: [metric] })[0].metrics, [metric])
})

test('拒绝重复指标、非数值、错误口径和失效的原文位置', () => {
  for (const metrics of [null, {}, [null], [metric, { ...metric, name: ' 出货量 ' }]]) {
    assert.throws(() => parseReports({ ...report, metrics }), /metrics/)
  }
  for (const bad of [{ actual: '1' }, { actual: Infinity }, { target: NaN }, { name: ' ' }, { unit: null },
    { direction: 'up' }, { aggregate: 'mean' }]) {
    assert.throws(() => parseReports({ ...report, metrics: [{ ...metric, ...bad }] }), new RegExp(Object.keys(bad)[0]))
  }
  for (const source of [null, {}, { section: 'toString', item: 1 }, { section: 'lowlight', item: 1 },
    ...[0, -1, 0.5, '1', 2].map(item => ({ section: 'highlight', item }))]) {
    assert.throws(() => parseReports({ ...report, metrics: [{ ...metric, source }] }), /source/)
  }
  for (const annualProgress of [null, metric, { ...annual, actual: NaN }, { ...annual, target: 0 }]) {
    assert.throws(() => parseReports({ ...report, annualProgress }), /annualProgress/)
  }
  for (const bad of [{ topic: ' ' }, { status: 'approved' }, { due: '2026-02-29' }]) {
    assert.throws(() => parseReports({ ...report, highlight: [{ ...report.highlight[0], ...bad }] }),
      new RegExp(Object.keys(bad)[0]))
  }
})

test('六期样稿 18 个指标可追溯到原文，年度累计值与单周值分开', () => {
  const load = path => parseReports(JSON.parse(readFileSync(new URL('../' + path, import.meta.url), 'utf8')))
  const reports = load('public/reports.json').reverse()
  const [sample] = load('examples/weekly-report.json')
  assert.deepEqual(sample.metrics, reports.at(-1).metrics)
  assert.deepEqual(sample.annualProgress, reports.at(-1).annualProgress)
  for (const r of [...reports, sample]) {
    assert.equal(r.metrics.length, 3)
    for (const { actual, source } of r.metrics) {
      const entry = r[source.section][source.item - 1]
      const text = [entry.title, ...entry.content.map(block => block.text)].join(' ')
      assert.ok(text.includes(actual.toLocaleString('en-US')), r.date + ' ' + entry.title)
    }
  }
  assert.deepEqual(reports.map(r => r.annualProgress.actual), [53300, 54492, 55708, 56876, 58076, 59324])
  assert.equal(reports.reduce((sum, r) => sum + r.metrics[0].actual, 0), 7199)
  assert.equal(reports[3].needhelp[0].topic, reports[4].highlight[0].topic)
  assert.equal(reports[4].highlight[0].status, 'resolved')
  assert.deepEqual(sample.needhelp.map(e => [e.status, e.due]), [['pending', '2026-12-15'], ['pending', '2026-12-14']])
})
