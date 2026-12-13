import assert from 'node:assert/strict'
import test from 'node:test'
import { addDays, isDay, localDay, parseReports, searchReports, weekNumber, weekStart } from '../src/model.ts'

const basic = {
  date: '2024-02-29', title: '部门周报', highlight: [], lowlight: [], needhelp: [],
  annualPerformance: 'images/年度绩效.png',
}
const text = { type: 'text', text: '完成首批测试。\n按期交付。' }
const image = { type: 'image', url: 'images/车间.webp', caption: '现场全景' }
const full = {
  ...basic, id: 'ops-09', sample: true, department: '运营部', author: '张钦',
  highlight: [{ title: '新线试产', content: [text, image, text] }, { title: '合影', content: [image] }],
  lowlight: [{ title: 'MES 故障', content: [{ type: 'text', text: '周三停机六分钟' }] }],
  needhelp: [{ title: '采购', content: [{ type: 'text', text: '申请增补配件' }] }],
}

test('依据本地日确定今天，日期运算覆盖闰日与夏令时', () => {
  for (const hour of [0, 23]) assert.equal(localDay(new Date(2024, 1, 29, hour, 59)), '2024-02-29')
  assert.equal(isDay('2024-02-29'), true)
  assert.equal(addDays('2024-02-28', 1), '2024-02-29')
  assert.equal(addDays('2024-03-01', -2), '2024-02-28')
  assert.equal(addDays('2024-03-10', 1), '2024-03-11')
})

test('周一开始，按 ISO 周序号处理跨年与第 53 周', () => {
  assert.equal(weekStart('2023-12-31'), '2023-12-25')
  assert.equal(weekStart('2024-01-01'), '2024-01-01')
  assert.equal(weekNumber('2023-12-31'), 52)
  assert.equal(weekNumber('2024-01-01'), 1)
  assert.equal(weekNumber('2021-01-03'), 53)
  assert.equal(weekNumber('2024-12-30'), 1)
  assert.equal(weekNumber('2026-12-13'), 50)
})

test('完整报告和极简报告支持对象、数组、reports 包装，缺省不虚构作者', () => {
  assert.deepEqual(parseReports({ reports: [] }), [])
  const expected = [{ ...basic, id: basic.date, department: '', author: '', sample: false }]
  for (const source of [basic, [basic], { reports: [basic] }, expected]) {
    assert.deepEqual(parseReports(source), expected)
  }
  assert.deepEqual(parseReports(full), [full])
})

test('日期固定，示例标识或旧配置不移动日期，按周逆序且不改变输入', () => {
  const rows = [full, { ...basic, date: '2026-12-13' }, { ...basic, date: '2024-03-04' }]
  const result = parseReports({ demoAnchor: '2020-01-01', reports: rows })
  assert.deepEqual(result.map(r => r.date), ['2026-12-13', '2024-03-04', '2024-02-29'])
  assert.equal(rows[0], full)
})

test('同一 ISO 周只能有一期报告，周日与周一可相邻，ID 必须唯一', () => {
  const pair = ['2023-12-31', '2024-01-01'].map(date => ({ ...basic, date }))
  assert.equal(parseReports(pair).length, 2)
  const same = ['2024-12-30', '2025-01-05'].map(date => ({ ...basic, date }))
  assert.throws(() => parseReports(same), /同一周/)
  assert.throws(() => parseReports([full, { ...basic, id: ' ops-09 ', date: '2024-03-04' }]), /id/)
})

test('拒绝非法结构、异常日期、坏 ID 和非法标记，允许完整 emoji', () => {
  for (const data of [null, 'bad', {}, { reports: false }, [null], [[]]]) {
    assert.throws(() => parseReports(data), /[\u4e00-\u9fff]/)
  }
  for (const bad of [{ id: ' ' }, { id: '\ud800' }, { id: '\udfff' }, { title: null }, { title: [] }, { title: ' ' },
    { sample: 'true' }, { author: {} }, { department: null }, { annualPerformance: null }]) {
    assert.throws(() => parseReports({ ...basic, ...bad }), /第 1/)
  }
  for (const date of ['2023-02-29', '2024-02-30', '2024-2-9', '2024-13-01', '0000-01-01', '9999-12-31']) {
    assert.equal(isDay(date), false)
    assert.throws(() => parseReports({ ...basic, date }), /date/)
  }
  assert.equal(parseReports({ ...basic, id: '建设🚧' })[0].id, '建设🚧')
})

test('按原顺序保留图文，支持普通文本及仅图、仅文、先文后图的简写', () => {
  const highlight = [
    { title: '交错', content: [image, text.text, { type: 'image', url: '/ok.png' }] },
    { title: '仅文', text: text.text },
    { title: '仅图', images: [image.url] },
    { title: '图文', text: text.text, images: ['a.png', 'b.png'] },
  ]
  const [row] = parseReports({ ...basic, highlight })
  const picture = url => ({ type: 'image', url, caption: '' })
  assert.deepEqual(row.highlight, [
    { title: '交错', content: [image, text, picture('/ok.png')] },
    { title: '仅文', content: [text] },
    { title: '仅图', content: [picture(image.url)] },
    { title: '图文', content: [text, picture('a.png'), picture('b.png')] },
  ])
})

test('三个栏目和年度绩效图都必填，拒绝无标题条目、空内容、坏类型与两种格式混填', () => {
  assert.throws(() => parseReports({ ...basic, annualPerformance: undefined }), /annualPerformance/)
  for (const section of ['highlight', 'lowlight', 'needhelp']) {
    const badEntries = [{}, { content: [] }, { content: null }, { content: [' '] },
      { content: [null] }, { content: ['内容'], images: ['pic.jpg'] }, { images: [] }, { images: '图' },
      { content: [{ type: 'video', url: '/test' }] }, { content: [{ ...image, caption: 1 }] },
      { content: [{ type: 'text' }] }, { content: [{ type: 'image' }] }]
    for (const input of [undefined, null, {}, [null], ...badEntries.map(e => [{ title: '标题', ...e }]), [{ text: '无标题' }]]) {
      assert.throws(() => parseReports({ ...basic, [section]: input }), new RegExp(section))
    }
  }
})

test('年度绩效图和正文插图仅允许站内路径与 HTTP(S) 图片地址', () => {
  const images = ['images/封面.webp', '/图.png', './photo.jpg', 'https://example.com/x?v=2', 'http://localhost/x']
  const [row] = parseReports({ ...basic, highlight: [{ title: '测试', images }] })
  assert.deepEqual(row.highlight[0].content.map(block => block.url), images)
  for (const url of [null, 123, '', '  ', 'file:///a', 'jAvaScript:run()', 'java\nscript:run()', 'data:image/gif;base64,test',
    'blob:x', '//example.com/photo.png', '/\\evil.com', 'https://', 'http:bad', 'https://bad url.com/path']) {
    assert.throws(() => parseReports({ ...basic, annualPerformance: url }), /annualPerformance/)
    assert.throws(() => parseReports({ ...basic, needhelp: [{ title: '图', images: [url] }] }), /needhelp/)
    assert.throws(() => parseReports({ ...basic, lowlight: [{ title: '图', content: [{ ...image, url }] }] }), /lowlight/)
  }
})

test('检索日期、作者、部门、条目标题、正文和图片说明，忽略大小写与首尾空格', () => {
  const rows = parseReports(full)
  for (const q of ['周报', '  mes ', '张钦', '运营', '2024-02', '全景', '试产', '合影', '六分钟', '采购', '配件', '交付', '   ']) {
    assert.deepEqual(searchReports(rows, q), rows)
  }
  assert.deepEqual(searchReports(rows, '未出现关键词'), [])
})
