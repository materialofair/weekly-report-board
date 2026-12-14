import assert from 'node:assert/strict'
import test from 'node:test'
import { annualBlocks, parseReports, searchReports } from '../src/model.ts'
import { inline, plain, markdown } from '../src/inline.ts'

const picture = { type: 'image', url: './images/cost.svg', caption: '年度成本趋势' }
const rich = { type: 'markdown', text: '**目标**完成率 ==[green]99%==' }
const annualPerformance = { content: [rich, picture, '明年安排'] }
const base = { date: '2026-12-13', title: '部门周报', sample: true, highlight: [], lowlight: [], needhelp: [], annualPerformance }
const nested = depth => depth > 0
  ? { title: '上级' + depth, children: [nested(depth - 1)] }
  : { title: '第三级子标题', content: [{ type: 'markdown', text: '现场**复核**结果' }, { ...picture, caption: '核验图' }] }

test('三大栏目支持三级子标题，保留顺序，检索跨格式的可见正文、子标题、图注及绩效', () => {
  for (const key of ['highlight', 'lowlight', 'needhelp']) {
    const reports = parseReports({ ...base, [key]: [nested(3)] })
    assert.deepEqual(parseReports(JSON.parse(JSON.stringify(reports))), reports)
    assert.equal(reports[0].sample, true)
    for (const q of ['第三级子', '现场复核结果', '核验图', '目标完成率', '99%', '年度成本', '明年安排']) {
      assert.deepEqual(searchReports(reports, q), reports)
    }
    assert.deepEqual(searchReports(reports, '不存在'), [])
    for (const bad of [nested(4), { children: '标题' }, { children: [{}] }, { children: [] }]) {
      assert.throws(() => parseReports({ ...base, [key]: [{ title: '标题', ...bad }] }), new RegExp(key))
    }
  }
})

test('年度绩效接受旧图片地址、单独文字与有序图文；路径和内容校验深入每一层', () => {
  const annual = value => annualBlocks(parseReports({ ...base, annualPerformance: value })[0])
  assert.deepEqual(annual('./a.png'), [{ type: 'image', url: './a.png', caption: '' }])
  assert.deepEqual(annual({ text: '完成' }), [{ type: 'text', text: '完成' }])
  assert.deepEqual(annual(annualPerformance), [rich, picture, { type: 'text', text: '明年安排' }])
  for (const value of [{}, { content: [] }, [null], { content: [picture], text: '重复' }]) {
    assert.throws(() => annual(value), /annualPerformance/)
  }
  for (const bad of [{ type: 'markdown', text: ' ' }, { type: 'html', text: '<script>' },
    ...['javascript:evil', 'data:text/html,abc', '//evil.invalid/a.png'].map(url => ({ ...picture, url }))]) {
    assert.throws(() => annual({ content: [bad] }), /annualPerformance/)
    assert.throws(() => parseReports({ ...base, lowlight: [{ title: '问题', children: [{ title: '原因', content: [bad] }] }] }), /children/)
  }
})

test('行内 Markdown 支持组合样式、转义与往返；原始标签和链接不变成 HTML', () => {
  assert.equal(plain('**重点 ++下划线++** 与 _斜体_、*斜体*、~~删除~~、==标记=='), '重点 下划线 与 斜体、斜体、删除、标记')
  assert.equal(plain('**未闭合'), '**未闭合')
  assert.equal(plain('\\*字面量\\*'), '*字面量*')
  const payload = '<img src=x onerror=alert(1)>[点我](javascript:evil)'
  assert.deepEqual(inline(payload), [{ text: payload, marks: [] }])
  const runs = [
    { text: '甲', marks: ['strong', 'underline', 'green'] },
    { text: '颜色', marks: ['blue'] },
    { text: '**字面量** ++ _ \\ [blue]', marks: [] },
    { text: '~~ B++', marks: ['code'] },
  ]
  assert.deepEqual(inline(markdown(runs)), runs)
})

test('本机草稿按原版隔离，不覆盖源数据或临时导入；未完成的段落可恢复但不能导出', async t => {
  const { dataset, editDataset, validationMessage } = await import('../src/drafts.ts')
  const values = new Map()
  globalThis.location = { pathname: '/sample/' }
  globalThis.localStorage = {
    getItem: key => values.get(key), setItem: (key, val) => values.set(key, val), removeItem: key => values.delete(key),
  }
  t.after(() => { delete globalThis.location; delete globalThis.localStorage })
  const rows = parseReports(base)
  const [original] = rows
  const draft = { ...original, title: '草稿', lowlight: [{ title: '', content: [{ type: 'markdown', text: '' }] }] }
  editDataset(dataset(rows, '导入.json'), original, draft, true)
  assert.equal(values.size, 0)
  editDataset(dataset(rows), original, draft, false)
  assert.equal(values.size, 1)
  assert.deepEqual(dataset(rows).rows[0], draft)
  assert.match(validationMessage(draft), /Lowlight/)
  assert.equal(dataset(rows, '预览.json').rows[0], original)
  assert.equal(original.title, base.title)
  assert.equal(dataset([{ ...original, title: '新版本' }]).rows[0].title, '新版本')
  const [key] = values.keys()
  for (const change of [{ sample: false }, { annualPerformance: 'javascript:alert(1)' }]) {
    values.set(key, JSON.stringify({ ...draft, ...change }))
    assert.equal(dataset(rows).rows[0], original)
  }
  editDataset(dataset(rows), original, undefined, false)
  assert.equal(values.size, 0)
  globalThis.localStorage.setItem = () => { throw new Error('No storage') }
  const result = editDataset(dataset(rows), original, draft, false)
  assert.ok(result.warnings.has(original.id))
  assert.deepEqual(result.rows[0], draft)
})
