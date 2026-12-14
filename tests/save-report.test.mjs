import assert from 'node:assert/strict'
import test from 'node:test'
import { parseReports } from '../src/model.ts'
import { dataset, editDataset, draftKey } from '../src/drafts.ts'
import { createReport } from '../src/lifecycle.ts'
import { saveReport, previewChanged } from '../src/saveReport.ts'

const [original] = parseReports({
  title: '演示', date: '2026-12-13', sample: true, highlight: [], lowlight: [], needhelp: [],
  annualPerformance: { text: '年度目标达成' },
})
function storage(t) {
  const values = new Map()
  globalThis.location = { pathname: '/demo/' }
  globalThis.localStorage = {
    getItem: key => values.get(key) ?? null, setItem: (key, val) => values.set(key, val),
  }
  t.after(() => { delete globalThis.location; delete globalThis.localStorage })
  return values
}

test('保存不制造未编辑的原稿副本；未完成的新建周报只作自动草稿，补全后可保存并重载', t => {
  const values = storage(t)
  assert.equal(saveReport(dataset([original]), original).ok, true)
  assert.equal(values.size, 0)
  const { data, report } = createReport(dataset([original]), { ...original, date: '2026-12-20' })
  const incomplete = saveReport(data, report)
  assert.equal(incomplete.ok, false)
  assert.match(incomplete.message, /保存前请补全.*年度绩效/)
  assert.deepEqual(dataset([original]).rows[0], report)
  const complete = { ...report, annualPerformance: original.annualPerformance }
  const saved = saveReport(editDataset(data, report, complete, false), complete)
  assert.equal(saved.ok, true)
  assert.deepEqual(dataset([original]).rows, [complete, original])
})

test('空间不足保留页面改动，手动保存可重试，但不能覆写另一标签页的新版本', t => {
  const values = storage(t)
  const write = localStorage.setItem
  localStorage.setItem = () => { throw new Error('quota') }
  const row = { ...original, title: '本机编辑' }
  const pending = editDataset(dataset([original]), original, row, false)
  const failed = saveReport(pending, row)
  assert.equal(failed.ok, false)
  assert.match(failed.message, /保存失败/)
  assert.equal(failed.data.rows[0], row)
  assert.equal(values.size, 0)
  localStorage.setItem = write
  const saved = saveReport(failed.data, row)
  assert.equal(saved.ok, true)
  assert.equal(saved.data.warnings.size, 0)
  assert.deepEqual(dataset([original]).rows[0], row)
  assert.equal(original.title, '演示')
  const other = JSON.stringify({ ...row, title: '其他页面' })
  values.set(draftKey(original), other)
  const conflict = saveReport(saved.data, row)
  assert.equal(conflict.ok, false)
  assert.match(conflict.message, /其他页面/)
  assert.equal(values.get(draftKey(original)), other)
})

test('导入不访问本机存储，只下载完整的所选一期；发起下载但未确认或再次修改的期次仍需退出提醒', () => {
  const second = { ...original, id: 'older', date: '2026-12-06' }
  const preview = dataset([original, second], '演示.json')
  const files = []
  const download = report => files.push(report)
  const confirmed = new Map()
  assert.equal(previewChanged(preview, confirmed), false)
  const row = { ...original, title: '临时修改' }
  const modified = editDataset(preview, original, row, true)
  assert.equal(previewChanged(modified, confirmed), true)
  assert.equal(saveReport(modified, row, () => { throw new Error() }).ok, false)
  assert.equal(saveReport(modified, row, download).ok, true)
  // A download request can report success even when a browser dialog is cancelled.
  assert.equal(previewChanged(modified, confirmed), true)
  assert.equal(saveReport(modified, row, () => undefined).ok, true)
  assert.equal(previewChanged(modified, confirmed), true)
  confirmed.set(row.id, row)
  assert.equal(previewChanged(modified, confirmed), false)
  const empty = { ...row, title: '' }
  const incomplete = editDataset(modified, original, empty, true)
  assert.equal(saveReport(incomplete, empty, download).ok, false)
  assert.equal(previewChanged(incomplete, confirmed), true)
  assert.equal(previewChanged(editDataset(modified, second, { ...second, title: '往期也有新修改' }, true), confirmed), true)
  assert.deepEqual(files, [row])
})
