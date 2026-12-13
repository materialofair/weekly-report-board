import { useEffect, useState } from 'react'
import { ArrowUpRight, BookOpen, CalendarDays, ChartNoAxesCombined, ChevronRight, CircleCheck, Download, History, MessageSquareText, Search, Sparkles, X } from 'lucide-react'
import { type Report, addDays, weekStart } from './model'
import { keyOf, period } from './weekly'
import { EntryBody } from './Board'
import { Modal, Picture, type Preview } from './Media'
import { analyze, buildRequest, cohorts, exportBrief, headline, searchEvidence, states, weekLabel, type Analysis, type Draft, type Evidence } from './insights'
import { numberText as num } from './trends'
import { MetricChart } from './MetricChart'
import { AiDialog } from './AiDialog'
import { sampleBrief } from './sampleBrief'

type Props = { reports: Report[], imported: boolean, preview: (p: Preview) => void }
type Proof = { sources: Evidence[], title: string }
type Open = (sources: Evidence[], title: string) => void

export function Insights({reports, ...props}: Props) {
  const [index,setIndex] = useState(0)
  // The parent keys this whole view by dataset revision, including same-name reimports.
  const [groups] = useState(() => cohorts(reports))
  if (!reports.length) return <div className="surface empty"><h2>暂无可分析的周报</h2><p>请先导入一份或多份周报。</p></div>
  return <div className="insights">
    {groups.length > 1 && <label className="cohort">分析对象
      <select value={index} onChange={e => setIndex(Number(e.target.value))}>
        {groups.map(([r],i) => <option key={i} value={i}>{r.department || '未列部门'} · {r.sample ? '示例' : '非示例'}</option>)}
      </select></label>}
    <PeriodView key={index} {...props} reports={groups[index]}/>
  </div>
}

function PeriodView({reports, ...props}: Props) {
  const [weeks, setWeeks] = useState(6)
  const [from,setFrom] = useState(weekStart(reports[reports.length-1].date))
  const [to,setTo] = useState(weekStart(reports[0].date))
  const end = weeks ? weekStart(reports[0].date) : to
  const start = weeks ? addDays(end, -7*(weeks-1)) : from
  const valid = start <= end && addDays(start,364) >= end
  const options = reports.map(row => <option key={row.date} value={weekStart(row.date)}>{period(row.date)}</option>)
  const group = reports[0]
  return <>
    <div className="period-controls insight-line">
      <div><h1>AI 趋势分析</h1><span>{group.department || '部门周报'}</span>{group.sample && <small>示例数据</small>}</div>
      <div className="mode-picker">{[4,6,12,0].map(n =>
        <button key={n} aria-pressed={weeks === n} onClick={() => setWeeks(n)}>{n ? '近 ' + n + ' 周' : '自定义'}</button>)}</div>
    </div>
    {!weeks && <div className="custom-period">
      <label>起始周<select value={from} onChange={e => setFrom(e.target.value)}>{options}</select></label>
      <label>结束周<select value={to} onChange={e => setTo(e.target.value)}>{options}</select></label>
    </div>}
    {!valid ? <div role="alert" className="surface empty">起始周不能晚于结束周，分析跨度最多 53 周。</div> :
      <Result key={start+end} {...{ reports,start,end }} {...props} />}
  </>
}

function download(a: Analysis, draft?: Draft) {
  const url = URL.createObjectURL(new Blob(['\uFEFF' + exportBrief(a,draft)], { type:'text/plain;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = '趋势简报-' + a.start + '-' + a.latest.date + (a.latest.sample ? '-示例' : '') + '.txt'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url),10000)
}

function Result({reports,start,end,imported,preview}: Props & {start:string, end:string}) {
  const [a] = useState(() => analyze(reports,start,end))
  const [proof,setProof] = useState<Proof>()
  const [mode,setMode] = useState<'summary'|'question'>()
  const [draft,setDraft] = useState<Draft>()
  const [term,setTerm] = useState('')
  const open: Open = (sources,title) => setProof({sources,title})
  const { latest, missing, rows, series } = a
  const annual = latest.annualProgress
  const search = searchEvidence(a,term)
  const detail = series.find(s => s.total === undefined && s.streak < 2) ?? series[0]
  const annualImage = () => preview({report:{title:'年度绩效完成情况',images:[latest.annualPerformance],captions:[latest.date + ' · 年度绩效完成情况']},start:0})

  // A prepared example is scoped to the exact built-in dataset. Imported data never gets it.
  useEffect(() => {
    let active = true
    if (!imported && latest.sample && rows.length === 6) {
      sampleBrief(buildRequest(a,'')).then(answer => {
        if (active && answer) setDraft(previous => previous ?? { question:'', answer, example:true, reviewed:false })
      }).catch(() => { /* The calculated report remains available without Web Crypto. */ })
    }
    return () => { active = false }
  }, [a, imported, latest, rows.length])

  return <>
    <section className="overview">
      <div className="intro-text">
        <div className="range-label"><CalendarDays size={15}/>{a.start.replaceAll('-','.')} – {addDays(a.end,6).replaceAll('-','.')}　·　收录 {rows.length} 期
          {missing.length > 0 && <button onClick={() => open([a.sources[0]],'分析范围')}>缺报 {missing.length} 周</button>}
        </div>
        <h2>{headline(a)}</h2>
        <p>{detail ? detail.summary : '可按事项回看原文，核对进展和本期需要的支持。'}</p>
        <div className="overview-buttons">
          <button onClick={() => setMode('summary')}><Sparkles/>生成 AI 简报</button>
          <button onClick={() => setMode('question')}><MessageSquareText/>向历史周报提问</button>
          <button onClick={() => download(a,draft)}><Download/>导出简报</button>
        </div>
      </div>
      <div className="annual-progress">
        <span>年度{annual?.name || '绩效完成情况'}</span>
        {annual ? <>
          <strong>{num(Math.round(annual.actual / annual.target * 10000)/100)}<small>%</small></strong>
          <progress value={Math.max(0,annual.actual)} max={annual.target}/>
          <span>{num(annual.actual)} / {num(annual.target)} {annual.unit}</span>
        </> : <ChartNoAxesCombined size={40}/>}
        <button onClick={annualImage}>{weekLabel(latest.date)} · 查看绩效原图<ArrowUpRight size={15}/></button>
      </div>
    </section>

    {draft && <section className="insight-card surface ai-copy">
      <div className="insight-line">
        <h2><Sparkles size={20}/>{draft.example ? 'AI 简报示例' : draft.question ? 'AI 回答' : 'AI 经营简报'}
          <small>{draft.example ? '预先生成' : draft.reviewed ? '已人工核对' : '待复核'}</small></h2>
        <button aria-label="移除当前简报" className="icon-button" onClick={() => setDraft(undefined)}><X size={17}/></button>
      </div>
      {draft.question && <h3>{draft.question}</h3>}
      <div className="answer-items">{draft.answer.items.map(({text,refs},i) =>
        <div key={i}><p>{text}</p><button className="inline-action" onClick={() => open(a.sources.filter(s => refs.includes(s.id)),'判断依据')}>
          {refs.length} 条依据 <ChevronRight size={14}/></button></div>)}</div>
      {!draft.example && <label className="review"><input type="checkbox" checked={draft.reviewed}
        onChange={e => setDraft({...draft,reviewed:e.target.checked})}/>我已核对数字、引用和判断</label>}
    </section>}

    <MetricChart analysis={a} open={open}/>
    <div className="tracking-grid">
      <section className="insight-card surface">
        <div className="insight-line"><h2><CircleCheck/>需协调支持</h2><small>最近一期 · {latest.date}</small></div>
        {a.decisions.map(item => <button className="tracking-row" key={item.id} onClick={() => open([item],'协调请求')}>
          <span className="status-tag">{item.entry.due ? item.entry.due + ' 前' : '未注明期限'}</span>
          <b>{item.entry.title}</b><ChevronRight size={17}/>
        </button>)}
        {!a.decisions.length && <p>最近一期没有待跟进的协调请求。</p>}
      </section>
      <Timeline a={a} open={open}/>
    </div>
    <section className="insight-card surface">
      <div className="insight-line"><h2><BookOpen/>查询原文</h2>
        <label className="query"><Search size={16}/><input aria-label="在分析范围内搜索原文" value={term}
          onChange={e => setTerm(e.target.value)} placeholder="输入主题、关键词或日期" /></label>
      </div>
      {term.trim() && (search.length ? search.map(e => <button className="tracking-row" key={e.id} onClick={() => open([e],'周报原文')}>
        <small>{e.label}</small><b>{e.entry.title}</b><ChevronRight size={17}/></button>) : <p>所选范围没有匹配记录。</p>)}
    </section>
    <p className="analysis-note">图表取自周报指标，跨周事项按主题或相同标题关联。缺报不计为零。切换范围或离开本页会清除临时简报，请先导出。</p>
    {mode && <AiDialog mode={mode} analysis={a} close={() => setMode(undefined)}
      accept={result => { setDraft(result); setMode(undefined) }}/>}
    {proof && <Modal className="evidence-dialog" label={proof.title} close={() => setProof(undefined)}>
      <h2>{proof.title}</h2>
      {proof.sources.map(s => <article key={s.id}>
        <div className="insight-line"><b>{s.id}　{s.label}</b>{s.report && <a href={keyOf(s.report)} target="_blank" rel="noopener noreferrer"
          hidden={imported}>查看整期 <ArrowUpRight size={13}/></a>}</div>
        {s.entry ? <>
          <h3>{s.entry.title}</h3>
          {(s.entry.topic || s.entry.status || s.entry.due) && <small>
            {[s.entry.topic && '主题 ' + s.entry.topic, s.entry.status && '状态 ' + states[s.entry.status],
              s.entry.due && '期限 ' + s.entry.due].filter(Boolean).join(' · ')}
          </small>}
          <EntryBody entry={s.entry}/>
        </> : <>
          <p>{s.text}</p>{s.report && <Picture src={s.report.annualPerformance} alt="年度绩效原图"/>}</>}
      </article>)}
    </Modal>}
  </>
}

function Timeline({a,open}: {a: Analysis, open: Open}) {
  const [filter,setFilter] = useState('全部')
  const [more,setMore] = useState(false)
  const items = a.tracks.filter(t => filter === '全部' || (filter === '重复问题' ? t.recurring : t.state === filter))
  return <section className="insight-card surface">
    <div className="insight-line"><h2><History/>跨周跟踪</h2>
      <select aria-label="筛选跨周事项" value={filter} onChange={e => {setFilter(e.target.value); setMore(false)}}>
        {['全部','重复问题','待核实','跟进中','已解决','已提出'].map(f => <option key={f}>{f}</option>)}
      </select>
    </div>
    {items.slice(0,more ? undefined : 4).map(t =>
      <button key={t.name} className="tracking-row" onClick={() => open(t.events,t.name)}>
        <span className="status-tag" data-state={t.state}>{t.state}</span><b>{t.name}</b>
        <small>{t.recurring && '重复 · '}{t.events.length} 条</small><ChevronRight size={17}/>
      </button>)}
    {!items.length && <p>所选范围没有此类跨周记录。</p>}
    {items.length > 4 && <button className="inline-action show-more" onClick={() => setMore(!more)}>
      {more ? '收起' : '查看全部 ' + items.length + ' 项'}</button>}
  </section>
}
