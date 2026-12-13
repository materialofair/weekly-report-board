import { addDays, weekNumber, weekStart, type Report, type SectionKey, type Entry } from './model.ts'
import { numberText as num, seriesFor, type Series } from './trends.ts'
import type { AiAnswer, AiRequest } from './aiProtocol.ts'

export const labels = { highlight: 'Highlight', lowlight: 'Lowlight', needhelp: 'Need Help' }
export const states = { resolved: '已解决', progress: '跟进中', pending: '已提出', unknown: '待核实' }
export type Evidence = {
  id: string
  label: string
  text: string
  report?: Report
  entry?: Entry
  section?: SectionKey
  series?: Series
}
export type Event = Evidence & { report: Report, entry: Entry, section: SectionKey }
export type Draft = { answer: AiAnswer, question: string, reviewed: boolean, example?: boolean }
export type Analysis = ReturnType<typeof analyze>

export function cohorts(rows: Report[]) {
  const groups = new Map<string, Report[]>()
  for (const row of rows) {
    const key = JSON.stringify([row.department, row.sample])
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(row)
  }
  return [...groups.values()]
}

function timeline(events: Event[], latest: Report) {
  const groups = new Map<string, Event[]>()
  for (const event of events) {
    const name = event.entry.topic || event.entry.title
    if (!groups.has(name)) groups.set(name, [])
    groups.get(name)!.push(event)
  }
  return Array.from(groups, ([name, history]) => {
    const last = history[history.length - 1]
    const flags = new Set(history.filter(e => e.report === last.report).map(e => e.entry.status))
    // A later silence doesn't establish an outcome. Conflicting same-week states need review.
    const flag = flags.size === 1 ? last.entry.status : undefined
    const state = flag === 'resolved' ? states.resolved : last.report === latest && flag ? states[flag] : states.unknown
    const recurring = new Set(history.filter(e => e.section === 'lowlight').map(e => e.report.date)).size >= 2
    return { name, events: history, state, recurring, last }
  }).filter(t => t.recurring || t.events.some(e => e.report !== latest && e.section === 'needhelp') ||
    t.events.some(e => e.section === 'lowlight' && e.report !== t.last.report))
    .sort((a,b) => Number(b.recurring) - Number(a.recurring) || b.last.report.date.localeCompare(a.last.report.date))
}

export function analyze(reports: Report[], start: string, end: string) {
  const rows = reports.filter(r => weekStart(r.date) >= start && weekStart(r.date) <= end)
    .sort((a,b) => a.date.localeCompare(b.date))
  const latest = rows[rows.length - 1]
  const calendar = new Set(rows.map(r => weekStart(r.date)))
  const missing: string[] = []
  for (let d = start; d <= end; d = addDays(d, 7)) {
    if (!calendar.has(d)) missing.push(d)
  }
  const series = seriesFor(rows, start, end)
  const scope = [latest?.department || '未列部门', start + ' 至 ' + addDays(end, 6),
    '共 ' + rows.length + ' 期', latest?.sample ? '示例数据' : '',
    missing.length ? '缺报周（周一）' + missing.join('、') : '无缺报'].filter(Boolean).join(' · ')
  const sources: Evidence[] = [{ id:'S1', label:'分析范围', text:scope }]
  const nextId = () => 'S' + (sources.length + 1)
  for (const s of series) {
    const values = s.points.flatMap(({report,metric}) => {
      if (!metric || !report) return []
      const sign = metric.direction === 'higher' ? '≥' : metric.direction === 'lower' ? '≤' : ''
      return [report.date + ' 实际 ' + num(metric.actual) + metric.unit +
        (metric.target === undefined ? '' : '，目标 ' + sign + num(metric.target) + metric.unit)]
    })
    sources.push({ id:nextId(), label:s.name, text:s.summary + '\n' + values.join('\n'), series:s })
  }
  const events: Event[] = []
  for (const report of rows) {
    const annual = report.annualProgress
    if (annual) {
      const rate = num(Math.round(annual.actual / annual.target * 10000) / 100)
      sources.push({ id:nextId(), label:report.date + ' 年度绩效', report,
        text:report.date + ' 年度' + annual.name + ' ' + num(annual.actual) + annual.unit +
          '，年度目标 ' + num(annual.target) + annual.unit + '，完成率 ' + rate + '%' })
    }
    for (const section of Object.keys(labels) as SectionKey[]) {
      report[section].forEach((entry,i) => {
        const label = report.date + ' · ' + labels[section] + ' ' + (i + 1)
        const text = [label, entry.title, entry.topic, entry.status && states[entry.status], entry.due && '期限 ' + entry.due,
          ...entry.content.map(b => b.type === 'text' ? b.text : b.caption && '图注 ' + b.caption)].filter(Boolean).join('\n')
        const event = { id:nextId(), label, text, entry, section, report }
        events.push(event)
        sources.push(event)
      })
    }
  }
  const tracks = timeline(events, latest)
  const decisions = events.filter(e => e.section === 'needhelp' && e.report === latest && e.entry.status !== 'resolved')
    .sort((a,b) => (a.entry.due || '9999').localeCompare(b.entry.due || '9999'))
  return { start, end, rows, latest, missing, series, events, sources, scope, tracks, decisions }
}

export function headline(a: Analysis) {
  const qty = a.series.find(s => s.count === s.points.length && s.total !== undefined && s.totalTarget !== undefined)
  const risk = a.series.find(s => s !== qty && s.streak >= 2)
  const lines: string[] = []
  if (qty) {
    const gap = qty.total! - qty.totalTarget!
    const direction = qty.points[0].metric?.direction
    const comparison = direction === 'lower' ? (gap > 0 ? '超出上限' : '低于上限')
      : gap > 0 ? '高于目标' : direction === 'higher' ? '距目标还差' : '低于目标'
    lines.push(qty.name + (gap === 0 ? '与目标持平' : comparison + ' ' + num(Math.abs(gap)) + ' ' + qty.unit))
  }
  if (risk) lines.push(risk.name + '连续 ' + risk.streak + ' 周未达标')
  const recurring = a.tracks.filter(t => t.recurring).length
  if (!lines.length && recurring) lines.push(recurring + ' 个问题在多周出现')
  if (!lines.length) lines.push(a.latest.title + ' · 经营回顾')
  if (lines.length === 1 && a.decisions.length) lines.push('最近一期有 ' + a.decisions.length + ' 项协调请求')
  return lines.join('，')
}

export function searchEvidence(a: Analysis, term: string) {
  const key = term.trim().toLowerCase()
  return key ? a.events.filter(e => e.text.toLowerCase().includes(key)).reverse() : []
}

export function buildRequest(a: Analysis, question: string): AiRequest {
  const redact = (s: string) => s.replace(/https?:\/\/[^\s，。；、]+/gi, '〔链接已省略〕')
  return { question:redact(question.trim()), sources:a.sources.map(({id,text}) => ({id,text:redact(text)})) }
}

export function exportBrief(a: Analysis, draft?: Draft) {
  const lines = [headline(a), a.scope, '', '指标趋势', ...a.series.map(s => s.summary)]
  if (!a.series.length) lines.push('所选周报未提供结构化指标。')
  lines.push('', '最近一期协调请求 · ' + a.latest.date,
    ...a.decisions.map(e => (e.entry.due || '未注明期限') + '　' + e.entry.title))
  if (!a.decisions.length) lines.push('本期无待跟进的协调请求。')
  lines.push('', '跨周事项', ...a.tracks.map(t => t.name + ' · ' + t.state + ' · 最近记录 ' + t.last.report.date))
  if (!a.tracks.length) lines.push('未发现可关联记录。')
  if (draft) {
    const refs = new Set<string>()
    lines.push('', (draft.example ? '预生成示例' : 'AI 分析') + (draft.reviewed ? ' · 已人工核对' : ' · 待复核'), draft.question)
    draft.answer.items.forEach(item => {
      item.refs.forEach(id => refs.add(id))
      lines.push(item.text + ' [' + item.refs.join(', ') + ']')
    })
    lines.push('', '引用依据', ...a.sources.filter(s => refs.has(s.id)).map(s => '[' + s.id + '] ' + s.text))
  }
  return lines.join('\n')
}

export const weekLabel = (day: string) => '第 ' + weekNumber(day) + ' 周'
