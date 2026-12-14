import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import Ajv2020 from 'ajv/dist/2020.js'
import { inline, markdown, plain } from '../src/inline.ts'
import { isDay, parseReports, searchReports } from '../src/model.ts'

const inks = ['red', 'orange', 'green', 'blue', 'purple', 'gray']
const fonts = ['sans', 'serif', 'kai', 'mono']
const schema = JSON.parse(readFileSync(new URL('../schema/weekly-report.schema.json', import.meta.url), 'utf8'))
const validate = new Ajv2020({ strict: true, strictRequired: false }).addFormat('date', isDay).compile(schema)
const base = {
  title: '示例', date: '2026-12-13', sample: true, highlight: [], lowlight: [], needhelp: [],
  annualPerformance: { text: '按期完成' },
}

test('字体、字号、字色和底色可叠加；嵌套、相邻替换、字面标记和行内代码均可往返', () => {
  for (const color of inks) for (const font of fonts) for (const size of ['small', 'large']) {
    const source = '[color=' + color + ']甲**[font=' + font + '][size=' + size + ']==[green]乙==[/size][/font]**丙[/color]'
    const runs = inline(source)
    assert.deepEqual(runs, [
      { text: '甲', marks: ['color-' + color] },
      { text: '乙', marks: ['color-' + color, 'strong', 'font-' + font, 'size-' + size, 'green'] },
      { text: '丙', marks: ['color-' + color] },
    ])
    const others = [
      { text: '同色名', marks: ['blue', 'color-blue'] },
      { text: '**字面量**[font=sans][/font]', marks: ['strike', 'color-red', 'font-mono', 'code'] },
      { text: '[color=red]字面量[/color]', marks: [] },
    ]
    assert.deepEqual(inline(markdown([...runs, ...others])), [...runs, ...others])
  }
})

test('不支持的样式、未成对或转义的样式及代码按字面显示', () => {
  for (const value of ['[font=inherit]文字[/font]', '[size=500]大[/size]', '[color=black;display:none]隐藏[/color]',
    '[color=red]未闭合', '没有开始[/font]', '[font=serif]第一行\n第二行[/font]', '[size=large][/size]']) {
    assert.equal(plain(value), value)
  }
  assert.equal(plain('\\[color=red]字面量[/color]'), '[color=red]字面量[/color]')
  assert.deepEqual(inline('`[color=red]字面量[/color]`'), [{ text: '[color=red]字面量[/color]', marks: ['code'] }])
})

test('标题仍为纯文本，周报、栏目和三级子项标题颜色分别保存；搜索仅匹配可见内容', () => {
  const markdown = { type: 'markdown', text: '工作[color=red][font=serif]进度[/font][/color]正常' }
  const title = '[color=blue]正文[/color]'
  const entry = { title, titleColor: 'blue', content: [markdown] }
  const child = item => ({ title: '上级', titleColor: 'red', content: [], children: [item] })
  const sectionColors = { highlight: 'green', lowlight: 'red', needhelp: 'orange', annual: 'purple' }
  for (const titleColor of inks) {
    const source = { ...base, titleColor, sectionColors, highlight: [child(child(child(entry)))] }
    assert.ok(validate(source))
    const rows = parseReports(source)
    assert.deepEqual(rows[0].highlight, source.highlight)
    assert.equal(rows[0].titleColor, titleColor)
    assert.deepEqual(rows[0].sectionColors, sectionColors)
    assert.deepEqual(parseReports(JSON.parse(JSON.stringify(rows)), { draft: true }), rows)
    assert.deepEqual(searchReports(rows, '工作进度正常'), rows)
    assert.deepEqual(searchReports(rows, 'serif'), [])
  }
  const [legacy] = parseReports(base)
  assert.ok(!('titleColor' in legacy) && !('sectionColors' in legacy))
})

test('协议、导入和草稿恢复拒绝自定义颜色、CSS、无效栏目名或非文本标题颜色', () => {
  const bad = [null, {}, ['red'], 'constructor', 'red; background:url(x)', '#ff0000', 'blue extra']
  for (const patch of [
    ...bad.map(titleColor => ({ titleColor })),
    ...bad.map(titleColor => ({ needhelp: [{ title: '标题', children: [{ title: '子项', titleColor, text: '内容' }] }] })),
    ...bad.map(annual => ({ sectionColors: { annual } })),
    ...[false, 'red', [], { unknown: 'red' }, JSON.parse('{"__proto__":"red"}')].map(sectionColors => ({ sectionColors })),
  ]) {
    const value = { ...base, ...patch }
    assert.equal(validate(value), false, JSON.stringify(patch))
    for (const draft of [false, true]) assert.throws(() => parseReports(value, { draft }), /titleColor|sectionColors/)
  }
})
