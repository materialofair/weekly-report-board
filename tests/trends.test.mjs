import assert from 'node:assert/strict'
import test from 'node:test'
import { addDays } from '../src/model.ts'
import { numberText, seriesFor } from '../src/trends.ts'

const first = '2026-11-02'
const last = '2026-12-07'
const volume = { name: '出货量', unit: '万颗', target: 1200, direction: 'higher', aggregate: 'sum' }
const cost = { name: '单位加工成本', unit: '元/颗', target: 0.82, direction: 'lower' }
const rate = { name: '一次通过率', unit: '%', target: 99.2, direction: 'higher' }
const row = (date, ...metrics) => ({ date, department: '测试部', metrics })
const weeks = [1175, 1192, 1216, 1168, 1200, 1248].map((actual, i) => row(addDays(first, i * 7 + 6),
  { ...volume, actual },
  { ...rate, actual: [99.14, 99.21, 99.23, 99.12, 99.18, 99.32][i] },
  { ...cost, actual: [0.85, 0.83, 0.82, 0.85, 0.84, 0.86][i] },
)).reverse()

test('六周出货按当周计划合计，保留原文索引，输入倒序不变', () => {
  const [ship, yieldRate, price] = seriesFor(weeks, first, last)
  assert.equal(ship.count, 6)
  assert.equal(ship.total, 7199)
  assert.equal(ship.totalTarget, 7200)
  assert.equal(ship.missed, 3)
  assert.equal(ship.streak, 0)
  assert.equal(ship.points[5].report, weeks[0])
  assert.equal(ship.points[5].metric, weeks[0].metrics[0])
  assert.equal(weeks[0].date, '2026-12-13')
  assert.match(ship.summary, /7,199 万颗.*7,200 万颗.*少 1 万颗/)
  assert.equal(yieldRate.total, undefined)
  assert.equal(price.total, undefined)
  assert.equal(price.missed, 5)
  assert.equal(price.streak, 3)
  assert.match(price.summary, /连续 3 周未达标/)
})

test('截取三周使用百分点而非增长百分比，缺报与缺数均中断连续未达标', () => {
  const start = '2026-11-23'
  const [, yieldRate] = seriesFor(weeks, start, last)
  assert.match(yieldRate.summary, /99\.12%.*99\.32%.*0\.20? 个百分点/)
  for (const middle of [[], [row('2026-12-06')]]) {
    const [ship, , price] = seriesFor([weeks[0], ...middle, weeks[2]], start, last)
    assert.equal(ship.total, 2416)
    assert.equal(ship.totalTarget, 2400)
    assert.equal(price.count, 2)
    assert.equal(price.points[1].report, middle[0])
    assert.equal(price.points[1].metric, undefined)
    assert.equal(price.streak, 1)
    assert.match(ship.summary, /3 周.*2 周/)
  }
  assert.equal(seriesFor(weeks.slice(1), start, last)[2].streak, 0)
})

test('跨年日历周按相应目标比较，不把零值、无目标或无方向当缺报或达标', () => {
  const a = { ...volume, actual: 0, target: 0 }
  const b = { ...volume, actual: 2, target: 3 }
  const compare = (x, y) => seriesFor([row('2021-01-03', x), row('2021-01-04', y)], '2020-12-28', '2021-01-04')[0]
  const ship = compare(a, b)
  assert.deepEqual(ship.points.map(p => p.week), ['2020-12-28', '2021-01-04'])
  assert.equal(ship.totalTarget, 3)
  assert.equal(ship.missed, 1)
  assert.equal(ship.streak, 1)
  const partial = compare(b, { ...a, target: undefined })
  assert.equal(partial.totalTarget, undefined)
  assert.equal(partial.streak, 0)
  assert.equal(partial.missed, 1)
  const neutral = compare({ ...a, direction: undefined }, { ...b, direction: undefined })
  assert.equal(neutral.missed, 0)
  assert.doesNotMatch(neutral.summary, /达标/)
})

test('不合并跨部门、不同名称、单位、方向或汇总方式的数据，纯文本无虚构指标', () => {
  for (const variant of [{ name: '库存' }, { unit: '颗' }, { direction: 'lower' }, { aggregate: undefined }]) {
    const split = seriesFor([row(first, { ...volume, actual: 0 }), row(last, { ...volume, ...variant, actual: 99 })], first, last)
    assert.deepEqual(split.map(series => series.count), [1, 1])
  }
  const split = seriesFor([weeks[0], { ...weeks[1], department: '另一部门' }], first, last)
  assert.ok(split.every(s => s.count === 1 && s.points.filter(p => p.report).length === 1))
  assert.deepEqual(seriesFor([{ date: first, annualProgress: { actual: 3000, target: 10000 } }], first, last), [])
  assert.deepEqual(seriesFor([], first, last), [])
})

test('显示金额和小数时保留千位分隔，避免负零与浮点尾差', () => {
  assert.equal(numberText(12345.827), '12,345.827')
  assert.equal(numberText(0.86 - 0.82), '0.04')
  assert.equal(numberText(-0), '0')
  const [s] = seriesFor([row(first, { ...volume, actual: 0.1 }), row(last, { ...volume, actual: 0.2 })], first, last)
  assert.equal(s.total, 0.3)
})

test('单周结果直接显示达标情况，整段连续未达标不重复报告相同的周数', () => {
  const [ship, , price] = seriesFor(weeks, last, last)
  assert.match(ship.summary, /达标。$/)
  assert.doesNotMatch(ship.summary, /未达标/)
  assert.match(price.summary, /未达标。$/)
  assert.doesNotMatch(price.summary, /连续/)
  const costs = seriesFor(weeks, '2026-11-23', last)[2]
  assert.match(costs.summary, /连续 3 周未达标/)
  assert.equal(costs.summary.match(/未达标/g).length, 1)
})
