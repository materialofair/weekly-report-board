import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import Ajv2020 from 'ajv/dist/2020.js'
import { annualBlocks, isDay, parseReports, searchReports } from '../src/model.ts'
import { blankTable, changeAxis, editCell, undoAxis } from '../src/table.ts'

const schema = JSON.parse(readFileSync(new URL('../schema/weekly-report.schema.json', import.meta.url)))
const validate = new Ajv2020({ strictRequired: false }).addFormat('date', isDay).compile(schema)
const rich = { type: 'markdown', text: '合计**已核对** ==[blue]98%==' }
const table = { type: 'table', caption: '稳定性比较', rows: [['项目', '状态'], ['001', rich], ['', { type: 'text', text: '**未审**' }]] }
const base = { date: '2026-12-13', title: '示例', sample: true, highlight: [], lowlight: [], needhelp: [], annualPerformance: './images/yield.svg' }
const report = block => ({ ...base, annualPerformance: { content: [block] } })

test('所有栏目、三级子项和年度绩效支持有序表格；单元格、表题可检索，旧文本保持字面语义', () => {
  const nested = depth => depth ? { title: '子项', children: [nested(depth - 1)] }
    : { title: '进展', content: ['说明', table, { type: 'image', url: './images/yield.svg' }] }
  for (const input of [report(table), ...['highlight', 'lowlight', 'needhelp'].map(key => ({ ...base, [key]: [nested(3)] }))]) {
    const parsed = parseReports(input)
    assert.ok(validate(input), JSON.stringify(validate.errors))
    assert.ok(validate(parsed), JSON.stringify(validate.errors))
    assert.deepEqual(parseReports(JSON.parse(JSON.stringify(parsed))), parsed)
    for (const query of ['稳定性比较', '合计已核对', '98%', '001', '**未审**']) {
      assert.deepEqual(searchReports(parsed, query), parsed)
    }
    assert.deepEqual(searchReports(parsed, '==[blue]'), [])
  }
  const [value] = annualBlocks(parseReports(report(table))[0])
  assert.equal(value.header, true)
  assert.deepEqual(value.rows[1][0], { type: 'text', text: '001' })
  assert.equal(annualBlocks(parseReports(report({ ...table, header: false }))[0])[0].header, false)
})

test('解析器、草稿和 Schema 都限制表格矩阵、类型与尺寸。仅草稿可留全空表', () => {
  for (const patch of [
    { header: 'false' }, { caption: 42 }, ...[
      [], [[]], [['A'], ['B', 'C']], ['A'], null, [['A', 2]], [[null]], [[false]], [[table]],
      [[{ type: 'image', url: 'x.png' }]], [[{ type: 'html', text: 'x' }]], [[{ type: 'markdown', text: [] }]],
      Array(101).fill(['a']), [Array(13).fill('a')],
    ].map(rows => ({ rows })),
  ]) {
    const input = report({ ...table, ...patch })
    assert.equal(validate(input), false)
    for (const draft of [true, false]) assert.throws(() => parseReports(input, { draft }), /annualPerformance.*表格/)
  }
  const blank = report(blankTable())
  assert.equal(validate(blank), false)
  assert.throws(() => parseReports(blank), /表格/)
  assert.doesNotThrow(() => parseReports(blank, { draft: true }))
  const max = report({ ...table, rows: Array(100).fill(Array(12).fill('有效')) })
  assert.ok(validate(max))
  assert.doesNotThrow(() => parseReports(max))
})

test('增删行列和局部撤销，保留其他单元格刚编辑的富文本，防止移除已填写的新单元格', () => {
  const [initial] = annualBlocks(parseReports(report(table))[0])
  for (const axis of ['row', 'column']) {
    const deletion = changeAxis(initial, axis, 1, 'remove')
    const updated = editCell(deletion.after, 0, 0, rich)
    assert.deepEqual(undoAxis(updated, deletion), editCell(initial, 0, 0, rich))
    const insertion = changeAxis(initial, axis, 1, 'insert')
    assert.deepEqual(undoAxis(insertion.after, insertion), initial)
    assert.equal(undoAxis(editCell(insertion.after, 1, 1, rich), insertion), undefined)
    assert.throws(() => changeAxis({ ...initial, rows: [[rich]] }, axis, 0, 'remove'))
    assert.throws(() => changeAxis(initial, axis, -1, 'insert'))
  }
})
