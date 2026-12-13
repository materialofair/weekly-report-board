import { useState } from 'react'
import { ArrowUpRight, FileText } from 'lucide-react'
import { weekLabel, type Analysis, type Evidence } from './insights'
import { numberText as num, type Series } from './trends'

type Props = { analysis: Analysis, open: (sources: Evidence[], title: string) => void }

export function MetricChart({ analysis, open }: Props) {
  const [index, setIndex] = useState(0)
  const { series } = analysis
  if (!series.length) return <section className="insight-card surface">
    <h2>指标趋势</h2>
    <p>本期范围没有结构化指标。可继续分析原文、查看协调请求或向 AI 提问。需要图表时，请在周报中补充 metrics 字段。</p>
  </section>
  return <section className="insight-card surface">
    <div className="insight-line">
      <h2>指标趋势</h2>
      <div className="mode-picker" aria-label="选择指标">{series.map((s,i) =>
        <button key={i} aria-pressed={index === i} onClick={() => setIndex(i)}>{s.name}
          {series.filter(x => x.name === s.name).length > 1 && ' · ' + s.unit + ' / ' + (i+1)}
        </button>)}</div>
    </div>
    <Chart key={index} {...{analysis,open}} series={series[index]} />
  </section>
}

function Chart({ series, analysis, open }: Props & {series: Series}) {
  const { points, name, unit } = series
  const [selected, setSelected] = useState(() => points.findLastIndex(p => p.metric))
  const { report, metric } = points[selected]
  const pointer = metric?.source
  const source = pointer && report ? analysis.events.find(e => e.report === report && e.entry === report[pointer.section][pointer.item-1]) :
    analysis.sources.find(e => e.series === series)
  const values = points.flatMap(p => p.metric ? [p.metric.actual,p.metric.target ?? p.metric.actual] : [])
  const lo = Math.min(...values), hi = Math.max(...values)
  const y = (v: number) => lo === hi ? 88 : 156 - (v - lo) / (hi - lo) * 122
  const data = points.map((p,i) => ({x: (i+.5)*100, value:p.metric?.actual, target:p.metric?.target}))
  const targets = [...new Set(data.flatMap(p => p.target === undefined ? [] : [p.target]))]
  const direction = metric?.direction === 'lower' ? '≤' : metric?.direction === 'higher' ? '≥' : ''
  const constant = targets.length === 1 && data.every(p => p.target !== undefined)
  const cell = Math.max(45, ...values.map(v => num(v).length * 8 + 10))
  return <div className="insight-chart">
    <div className="chart-main">
      <div className="insight-line chart-caption">
        <span>当周值（{unit}）</span>
        {!!targets.length && <span className="target-label">目标 {constant ? direction + ' ' + num(targets[0]) : '按周显示'}</span>}
      </div>
      <div className="chart-scroll" ref={node => {
        if (node && selected === points.findLastIndex(p => p.metric)) node.scrollLeft = node.scrollWidth
      }}>
        <div className="plot" style={{minWidth:points.length * cell}}>
          <svg viewBox={'0 0 ' + (100 * points.length) + ' 184'} preserveAspectRatio="none" aria-hidden="true">
            <defs><linearGradient id="under-line" x1="0" x2="0" y1="0" y2="1">
              <stop stopColor="#2563eb" stopOpacity=".18"/><stop offset="1" stopColor="#2563eb" stopOpacity=".01"/>
            </linearGradient></defs>
            {[34,95,156].map(v => <line key={v} x1="0" y1={v} x2="100%" y2={v} stroke="#e7ecf4"/>)}
            {data.map(({x,target},i) => target !== undefined &&
              <line key={i} x1={x-50} x2={x+50} y1={y(target)} y2={y(target)} stroke="#c28a30" strokeDasharray="5 5"/>)}
            {data.map(({x,value},i) => {
              const prev = data[i-1]
              if (value === undefined || prev?.value === undefined) return null
              const path = 'M' + prev.x + ',' + y(prev.value) + ' L' + x + ',' + y(value)
              return <g key={i}>
                <path d={path + 'V184H' + prev.x + 'Z'} fill="url(#under-line)"/>
                <path d={path} stroke="#2055bb" strokeWidth="2.8" vectorEffect="non-scaling-stroke"/>
              </g>
            })}
          </svg>
          {points.map(({week,metric,report},i) => <button key={week} type="button" disabled={!metric}
            aria-pressed={selected === i} title={week} onClick={() => setSelected(i)}>
            {metric ? <span style={{top:y(metric.actual)}}><b>{num(metric.actual)}</b></span> :
              <small>{report ? '缺指标' : '缺报'}</small>}
            <em>{weekLabel(week)}</em>
          </button>)}
        </div>
      </div>
      <p className="metric-summary">{series.summary}</p>
    </div>
    {report && metric && <div className="metric-proof" aria-live="polite">
      <div><FileText size={16}/> {weekLabel(report.date)} · {report.date}</div>
      <h3>{source?.entry?.title || name}</h3>
      <p>{source?.entry?.content.find(b => b.type === 'text')?.text ||
        '当周实际 ' + num(metric.actual) + ' ' + unit + (metric.target == null ? '' : '，目标 ' + direction + num(metric.target) + ' ' + unit)}</p>
      {source && <button className="inline-action" onClick={() => open([source], name + ' · 数据依据')}>
        {source.entry ? '查看原文与配图' : '查看各周数据'}<ArrowUpRight size={15}/></button>}
    </div>}
  </div>
}
