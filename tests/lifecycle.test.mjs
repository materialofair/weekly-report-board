import assert from 'node:assert/strict'
import test from 'node:test'
import { dataset, editDataset, validationMessage } from '../src/drafts.ts'
import { createReport, moveReport, removeReport, recoverReport, freeDate } from '../src/lifecycle.ts'
import { parseReports } from '../src/model.ts'

function setup(t) {
  const values = new Map()
  globalThis.location = { pathname: '/board/' }
  globalThis.localStorage = {
    getItem: key => values.get(key) ?? null, setItem: (key, val) => values.set(key, val), removeItem: key => values.delete(key),
  }
  t.after(() => { delete globalThis.location; delete globalThis.localStorage })
  const [published] = parseReports({
    title: '原稿', date: '2026-12-31', sample: true, highlight: [{ title: '进展', text: '仅示例' }],
    lowlight: [], needhelp: [], annualPerformance: './images/yield.svg',
  })
  return { values, published, reload: () => dataset([published]) }
}
const fields = { title: '本机周报', date: '2027-01-04', department: '演示部', author: '王' }

test('空白周报跨年新建、修改、同周调整日期、换周、复制与刷新；禁止挤占已有周或移动原稿', t => {
  const { published, reload } = setup(t)
  assert.equal(freeDate(reload().rows, '2027-01-01'), '2027-01-08')
  assert.throws(() => createReport(reload(), { ...fields, date: '2027-01-03' }), /该周已有/)
  const { data, report } = createReport(reload(), fields)
  assert.ok(validationMessage(report))
  assert.equal(report.sample, false)
  assert.deepEqual(report.highlight, [])
  assert.deepEqual(reload().rows, [report, published])
  assert.throws(() => moveReport(data, published, '2027-01-18'))
  assert.throws(() => moveReport(data, report, '2027-01-03'), /该周已有/)
  const next = editDataset(data, report, { ...report, annualPerformance: {content:[{type:'text',text:'累计进度'}]} }, false)
  const sameWeek = moveReport(next, next.rows[0], '2027-01-10')
  const moved = moveReport(sameWeek.data, sameWeek.report, '2027-01-11')
  assert.equal(moved.report.id, report.id)
  assert.equal(validationMessage(moved.report), '')
  const copy = createReport(moved.data, fields, published)
  assert.notEqual(copy.report.id, published.id)
  assert.equal(copy.report.sample, true)
  assert.deepEqual(copy.report.highlight, published.highlight)
  assert.deepEqual(reload().rows.map(row => row.date), ['2027-01-11', '2027-01-04', '2026-12-31'])
  assert.equal(reload().rows[2], published)
})

test('整期删除可逆；原稿保护，恢复时新占用的周不被覆盖；导入预览完全隔离', t => {
  const { published, reload } = setup(t)
  assert.throws(() => removeReport(reload(), published), /原稿/)
  const preview = dataset([published], '导入.json')
  assert.throws(() => createReport(preview, fields))
  const { data, report } = createReport(reload(), fields)
  removeReport(data, report)
  assert.deepEqual(reload().rows, [published])
  assert.equal(dataset([published], '导入.json').bin.length, 0)
  const newer = createReport(reload(), { ...fields, title:'另一份周报' })
  assert.throws(() => recoverReport(newer.data, newer.data.bin[0]), /该周已有/)
  const recovered = recoverReport(newer.data, newer.data.bin[0], '2027-01-18')
  assert.equal(recovered.report.id, report.id)
  assert.equal(reload().bin.length, 0)
  assert.deepEqual(reload().rows.map(row => row.title), ['本机周报', '另一份周报', '原稿'])
  const edited = editDataset(reload(), published, { ...published, title: '本地编辑' }, false)
  removeReport(edited, edited.rows.at(-1))
  const fresh = reload()
  assert.equal(fresh.rows.at(-1), published)
  recoverReport(fresh, fresh.bin[0])
  assert.equal(reload().rows.at(-1).title, '本地编辑')
  assert.equal(reload().bin.length, 0)
})

test('损坏、配额耗尽、多标签页竞争或新增原稿撞周时，不覆盖已有本机数据', t => {
  const { values, published, reload } = setup(t)
  const stale = reload()
  const { data, report } = createReport(reload(), fields)
  const [key, saved] = [...values.entries()][0]
  assert.throws(() => createReport(stale, { ...fields, date:'2027-01-11' }), /变化/)
  const replaced = dataset([published, { ...published, id: 'new', date: fields.date }])
  assert.equal(replaced.bin.length, 1)
  assert.equal(replaced.rows.length, 2)
  values.set(key, '{')
  assert.throws(() => createReport(reload(), fields))
  assert.equal(values.get(key), '{')
  values.set(key, saved)
  globalThis.localStorage.setItem = () => { throw new Error('quota') }
  assert.throws(() => removeReport(data, report))
  const failed = editDataset(data, report, { ...report, title: '未写入' }, false)
  assert.ok(failed.warnings.has(report.id))
  assert.equal(failed.rows[0].title, '未写入')
  assert.equal(values.get(key), saved)
})
