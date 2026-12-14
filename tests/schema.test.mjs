import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import Ajv2020 from 'ajv/dist/2020.js'
import { isDay, parseReports } from '../src/model.ts'

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8')
const schema = JSON.parse(read('schema/weekly-report.schema.json'))
const validator = new Ajv2020({ strict: true, strictRequired: false })
validator.addFormat('date', isDay)
const validate = validator.compile(schema)
const report = {
  title: '示例', date: '2026-12-13', sample: true, highlight: [], lowlight: [], needhelp: [],
  annualPerformance: './images/performance-W50.svg',
}

function check(input) {
  assert.ok(validate(input), validator.errorsText(validate.errors))
  const rows = parseReports(input)
  assert.ok(validate(rows), validator.errorsText(validate.errors))
  for (const row of rows) assert.ok(validate(row), validator.errorsText(validate.errors))
}

test('Schema 与解析器兼容单期、数组、历史样稿、模板、README 和写作指南的 JSON 示例', () => {
  for (const file of ['examples/weekly-report.json', '部门周报模板.json', 'public/reports.json']) {
    check(JSON.parse(read(file)))
  }
  for (const file of ['agent.md', 'README.md']) {
    for (const example of read(file).matchAll(/```json\r?\n([\s\S]*?)\r?\n```/g)) check(JSON.parse(example[1]))
  }
  for (const value of [report, [report], { reports: [report] }, { reports: [] }, []]) check(value)
})

test('新旧语法可混合使用，文本和 Markdown 语义不同，允许父项只包含子项', () => {
  const rich = { type: 'markdown', text: '**加粗** ++下划线++ ==[green]达标==' }
  const photo = { type: 'image', url: './images/delivery.svg', caption: '对照图' }
  const leaf = { title: '核对', content: ['字面内容', { type: 'text', text: '**原文**' }, rich, photo] }
  const parent = child => ({ title: '下一层', children: [child] })
  for (const annualPerformance of ['https://example.org/图.jpg', { text: '仅文字' },
    { images: ['a.png'] }, { content: [rich, photo] }, ['说明', photo, rich]]) {
    check({ ...report, annualPerformance, highlight: [parent(parent(parent(leaf)))],
      lowlight: [{ title: '仅图片', images: ['a.png'] }], needhelp: [{ title: '简写', text: '说明', images: [] }] })
  }
  const [entry] = parseReports({ ...report, highlight: [leaf] })[0].highlight
  assert.deepEqual(entry.content.map(block => block.type), ['text', 'text', 'markdown', 'image'])
})

test('协议与导入同时拒绝无效节点、空内容、超深子项、混用简写和不安全地址', () => {
  const entry = { title: '检查', text: '实际结果' }
  const child = item => ({ title: '子项', children: [item] })
  for (const patch of [
    { date: '2026-02-29' }, { date: '9999-01-01' }, { sample: 'true' },
    { annualPerformance: [] }, { annualPerformance: { content: ['说明'], images: [] } },
    { highlight: [child(child(child(child(entry))))] },
    { lowlight: [{ title: '无正文', children: [], content: [] }] },
    { needhelp: [{ ...entry, content: ['重复'] }] },
    ...[{ type: 'html', text: '<b>重点</b>' }, { type: 'markdown', text: ' ' }, { type: 'image' },
      ...['javascript:run()', 'DATA:image/png;base64,x', 'file:///a', '//host/x', 'java\nscript:run()', 'https:///x', '/\\evil'].map(url => ({ type: 'image', url }))
    ].map(block => ({ annualPerformance: { content: [block] } })),
  ]) {
    const input = { ...report, ...patch }
    assert.equal(validate(input), false, JSON.stringify(patch))
    assert.throws(() => parseReports(input))
  }
})

test('生成协议不含自定义元数据；旧导入宽容处理。跨期业务限制仍由解析器检查', () => {
  const older = { ...report, demoAnchor: '2026-01-01' }
  assert.equal(validate(older), false)
  assert.doesNotThrow(() => parseReports(older))
  const duplicateWeek = [report, { ...report, date: '2026-12-07' }]
  assert.equal(validate(duplicateWeek), true)
  assert.throws(() => parseReports(duplicateWeek), /同一周/)
})
