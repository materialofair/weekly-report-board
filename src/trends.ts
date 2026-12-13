import { addDays, weekStart, type Metric, type Report } from './model.ts'

export type Point = { week: string, report?: Report, metric?: Metric }
export type Series = {
  name: string
  unit: string
  points: Point[]
  summary: string
  count: number
  missed: number
  streak: number
  total?: number
  totalTarget?: number
}

const decimal = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 8 })

export function numberText(value: number) {
  return decimal.format(value === 0 ? 0 : value)
}

function sum(values: number[]) {
  return Number(values.reduce((a, b) => a + b, 0).toPrecision(15))
}

function summarize(points: Point[]): Series {
  const values = points.flatMap(p => p.metric ? [p.metric] : [])
  const { name, unit, aggregate } = values[0]
  const count = values.length
  const rate = unit === '%' || unit === '％'
  const quantity = (n: number) => numberText(n) + (rate ? '' : ' ') + unit
  let judged = 0, missed = 0, streak = 0
  for (const { metric } of points) {
    if (!metric?.direction || metric.target === undefined) {
      streak = 0
      continue
    }
    judged++
    const miss = metric.direction === 'higher' ? metric.actual < metric.target : metric.actual > metric.target
    if (miss) missed++
    streak = miss ? streak + 1 : 0
  }

  const result: Series = { name, unit, points, count, missed, streak, summary: '' }
  let text = count === points.length ? '' : `选定 ${points.length} 周中有 ${count} 周记录了该指标。`
  if (aggregate === 'sum') {
    result.total = sum(values.map(m => m.actual))
    text += `${name}${count > 1 ? '合计' : '为'} ${quantity(result.total)}`
    const targets = values.flatMap(m => m.target === undefined ? [] : [m.target])
    if (targets.length === count) {
      result.totalTarget = sum(targets)
      const gap = result.total - result.totalTarget
      text += `，目标 ${quantity(result.totalTarget)}`
      text += gap === 0 ? '，与目标持平' : `，${gap < 0 ? '少' : '多'} ${quantity(Math.abs(gap))}`
    }
  } else {
    const first = values[0].actual
    const last = values[count - 1].actual
    const change = last - first
    text += count === 1 ? `${name}为 ${quantity(first)}` : `${name}从 ${quantity(first)} 变为 ${quantity(last)}`
    if (change !== 0) {
      const delta = rate ? numberText(Math.abs(change)) + ' 个百分点' : quantity(Math.abs(change))
      text += `，${change > 0 ? '上升' : '下降'} ${delta}`
    }
  }
  if (judged === 1 && count === 1) text += missed ? '，未达标' : '，达标'
  else if (streak === points.length) text += `。连续 ${streak} 周未达标`
  else if (judged) {
    text += missed ? `。${judged} 周中有 ${missed} 周未达标` : `。${judged} 周均达标`
    if (streak >= 2) text += `，期末连续 ${streak} 周未达标`
  }
  result.summary = text + '。'
  return result
}

// Calendar slots distinguish a missing report from an omitted measure or a real zero.
export function seriesFor(rows: Report[], start: string, end: string): Series[] {
  const weeks: string[] = []
  for (let day = start; day <= end; day = addDays(day, 7)) {
    if (weeks.length === 53) return []
    weeks.push(day)
  }
  const reports = new Map(rows.map(row => [weekStart(row.date), row]))
  const groups = new Map<string, Point[]>()
  for (const [index, week] of weeks.entries()) {
    const report = reports.get(week)
    if (!report?.metrics) continue
    for (const metric of report.metrics) {
      const key = JSON.stringify([report.department, metric.name, metric.unit, metric.direction, metric.aggregate])
      if (!groups.has(key)) {
        groups.set(key, weeks.map(week => {
          const row = reports.get(week)
          return row?.department === report.department ? { week, report: row } : { week }
        }))
      }
      groups.get(key)![index].metric = metric
    }
  }
  return Array.from(groups.values(), summarize)
}
