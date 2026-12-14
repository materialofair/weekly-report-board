import assert from 'node:assert/strict'
import test from 'node:test'
import { changeRows, undoRows } from '../src/contentList.ts'
import { parseReports } from '../src/model.ts'

const picture = { type: 'image', url: './images/a.png', caption: '交付趋势' }
const text = { type: 'markdown', text: '**已完成**' }
const rows = [text, picture].map((value, key) => ({ key, value }))
const keys = list => list.map(row => row.key)

test('在列表开头、中间和末尾插入，保留原顺序和稳定标识；修改新增内容后不能误撤销', () => {
  for (const index of [0, 1, 2]) {
    const value = { type: 'markdown', text: '' }
    const action = changeRows(rows, { type: 'insert', index, key: 2, value })
    assert.equal(action.after[index].value, value)
    assert.deepEqual(keys(action.after.filter(row => row.value !== value)), [0, 1])
    assert.deepEqual(undoRows(action, action.after), rows)
    const edited = action.after.with(index, { key: 2, value: text })
    assert.equal(undoRows(action, edited), undefined)
  }
  assert.deepEqual(keys(rows), [0, 1])
})

test('移动、删除的逆操作只恢复原顺序和被删除行，不回滚其他行的新修改', () => {
  const next = { key: 1, value: { ...picture, caption: '更新后的图注' } }
  for (const action of [{ type: 'move', index: 0, to: 1 }, { type: 'remove', index: 0 }]) {
    const change = changeRows(rows, action)
    assert.equal(change.after[0].key, 1)
    assert.deepEqual(undoRows(change, change.after.with(0, next)), [rows[0], next])
    assert.equal(undoRows(change, []), undefined)
    assert.equal(undoRows(change, change.after.with(0, rows[0])), undefined)
  }
  const only = changeRows([rows[0]], { type: 'remove', index: 0 })
  assert.deepEqual(undoRows(only, []), [rows[0]])
  for (const bad of [{ type: 'move', index: 0, to: -1 }, { type: 'move', index: 1, to: 2 },
    { type: 'remove', index: -1 }, { type: 'copy', index: 2, key: 3 }]) {
    assert.throws(() => changeRows(rows, bad), RangeError)
  }
})

test('复制三级子树和图片时保留格式和地址，副本不共享可变内容，导出无编辑标识', () => {
  let item = { title: '明细', content: [text, picture] }
  for (let i = 0; i < 3; i++) item = { title: '小节' + i, content: [], children: [item] }
  const change = changeRows([{ key: 1, value: item }], { type: 'copy', index: 0, key: 2 })
  const entries = change.after.map(row => row.value)
  assert.deepEqual(entries, [item, item])
  entries[1].children[0].children[0].children[0].content[1].caption = '副本'
  assert.equal(picture.caption, '交付趋势')
  const report = { title: '样稿', date: '2026-12-13', sample: true, highlight: entries, lowlight: [], needhelp: [], annualPerformance: { content: [picture] } }
  assert.deepEqual(parseReports(JSON.parse(JSON.stringify(report)))[0].highlight, entries)
})
