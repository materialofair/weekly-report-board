import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import test from 'node:test'
import { annualBlocks, parseReports } from '../src/model.ts'

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const sections = ['highlight', 'lowlight', 'needhelp']

function entryBlocks(entry) {
  return [...entry.content, ...(entry.children || []).flatMap(entryBlocks)]
}

function verifySamples(data) {
  const reports = parseReports(data)
  assert.ok(reports.length > 0)
  for (const report of reports) {
    assert.equal(report.sample, true, report.date + ' 必须标明示例')
    const images = sections.flatMap(key => report[key])
      .flatMap(entryBlocks)
      .concat(annualBlocks(report))
      .filter(block => block.type === 'image')
      .map(block => block.url)
    for (const path of images) {
      assert.match(path, /^\.\/images\/[\w.-]+\.(svg|webp|png|jpe?g|gif|avif)$/i)
      const file = statSync(new URL('../public/' + path, import.meta.url))
      assert.ok(file.isFile() && file.size > 0, path)
    }
  }
  return reports
}

test('单期样稿包含三个多条目栏目，覆盖图文交错与连续图片', () => {
  const reports = verifySamples(JSON.parse(read('examples/weekly-report.json')))
  assert.equal(reports.length, 1)
  const [report] = reports
  for (const key of sections) assert.ok(report[key].length >= 2, key)
  assert.ok(report.needhelp.some(item => item.children?.some(child => child.children?.length)))
  assert.deepEqual(annualBlocks(report).map(block => block.type), ['markdown', 'image', 'text'])
  const orders = sections.flatMap(key => report[key])
    .map(entry => entry.content.map(block => block.type).join(' '))
  assert.ok(orders.some(order => order.includes('text image text')))
  assert.ok(orders.some(order => order.includes('image image')))
})

test('历史样稿中的各期均可导入，正文和年度绩效图均可离线读取', () => {
  const reports = verifySamples(JSON.parse(read('public/reports.json')))
  assert.ok(reports.length > 1)
})

test('下载模板和 README 的 JSON 都是可直接导入的单期示例', () => {
  const blocks = [...read('README.md').matchAll(/```json\n([\s\S]*?)\n```/g)]
  assert.ok(blocks.length > 0)
  for (const json of [read('部门周报模板.json'), ...blocks.map(match => match[1])]) {
    assert.equal(verifySamples(JSON.parse(json)).length, 1)
  }
})
