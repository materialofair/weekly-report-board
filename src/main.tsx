import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, CloudOff, Download, FileJson, FileSearch, FolderClock, LayoutDashboard, Search, Sparkles, Upload, X } from 'lucide-react'
import { localDay, parseReports, searchReports, weekNumber, weekStart, type Report } from './model'
import { assetUrl } from './assets'
import { full, issue, keyOf, period, selection } from './weekly'
import { Archive, Board } from './Board'
import { Lightbox, type Preview } from './Media'
import { ImportDialog } from './Dialogs'
import { ExportDialog, Paper } from './Paper'
import { Insights } from './InsightsPage'
import './style.css'
import './insights.css'

type Dataset = { rows: Report[], name: string, version: number }
type Popup = 'import' | 'export' | Preview | null

function Heading({ report, reports, today }: { report: Report, reports: Report[], today: string }) {
  const index = reports.indexOf(report)
  const current = weekStart(report.date) === weekStart(today)
  return <div className="heading">
    <svg className="wave" viewBox="0 0 1200 142" preserveAspectRatio="none" aria-hidden="true">
      {Array.from({ length: 38 }, (_, i) => <path key={i} d={`M120 ${185+i*2} C515 ${188-i*3}, 568 ${-102+i*6}, 848 ${103+i*2.3} S1125 ${37-i*2}, 1260 ${-25-i*3}`}/>)}
    </svg>
    <div className="report-info">
      <div className="heading-title"><h1>{report.title}</h1>{report.sample && <span className="sample">示例数据</span>}</div>
      <div className="meta">
        <span>呈报 <b>董事长</b></span>
        {report.department && !report.title.includes(report.department) && <span>部门 <b>{report.department}</b></span>}
        {report.author && <span>汇报人 <b>{report.author}</b></span>}
        <span>报送日期 <b>{full(report.date)}</b></span>
      </div>
    </div>
    <div className="period-switch">
      <div className="picker">
        {reports[index + 1] ? <a href={keyOf(reports[index + 1])} aria-label="上一期"><ChevronLeft /></a> : <button disabled aria-label="上一期"><ChevronLeft /></button>}
        <label>
          <CalendarDays size={17} />{issue(report.date)}<ChevronDown size={14} />
          <select value={keyOf(report)} aria-label="选择报告周" onChange={event => { location.hash = event.target.value }}>
            {reports.map(row => <option key={row.id} value={keyOf(row)}>{issue(row.date)}　{period(row.date)}</option>)}
          </select>
        </label>
        {reports[index - 1] ? <a href={keyOf(reports[index - 1])} aria-label="下一期"><ChevronRight /></a> : <button disabled aria-label="下一期"><ChevronRight /></button>}
      </div>
      {current ? <a className="return" href="#today">今日</a> : <a className="return" href="#current">回本周</a>}
      <span className="period-text">{period(report.date)}</span>
    </div>
  </div>
}

function App() {
  const [today, setToday] = useState(() => localDay())
  const [hash, setHash] = useState(location.hash)
  const [data, setData] = useState<Dataset>()
  const [file, setFile] = useState<Dataset>()
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [popup, setPopup] = useState<Popup>(null)
  const [query, setQuery] = useState('')
  const search = useRef<HTMLInputElement>(null)
  const revision = useRef(0)
  const source = file || data
  const reports = source?.rows || []
  const archive = hash === '#history'
  const insights = hash === '#insights'
  const report = archive || insights ? undefined : selection(hash, reports, today)
  const week = /^第?\s*(\d{1,2})\s*周$/.exec(query.trim())
  const results = week ? reports.filter(row => weekNumber(row.date) === Number(week[1])) : searchReports(reports, query)
  const close = () => setPopup(null)

  useEffect(() => {
    const controller = new AbortController()
    setError('')
    fetch(assetUrl('./reports.json'), { cache: 'no-store', signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error('无法读取 reports.json（' + response.status + '）')
        return response.json()
      })
      .then(value => {
        if (!controller.signal.aborted) setData({ rows: parseReports(value), name: 'reports.json', version: ++revision.current })
      })
      .catch(err => {
        if (!controller.signal.aborted) setError(err instanceof SyntaxError ? 'reports.json 格式有误，请检查文件。' : err.message)
      })
    return () => controller.abort()
  }, [retry, today])

  useEffect(() => {
    const update = () => setToday(localDay())
    const timer = window.setInterval(update, 30_000)
    const change = () => { setHash(location.hash); close() }
    const shortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) {
        event.preventDefault()
        location.hash = '#history'
        search.current?.focus()
      }
    }
    window.addEventListener('focus', update)
    window.addEventListener('hashchange', change)
    window.addEventListener('keydown', shortcut)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', update)
      window.removeEventListener('hashchange', change)
      window.removeEventListener('keydown', shortcut)
    }
  }, [])

  useEffect(() => {
    document.title = report ? report.title + ' · ' + report.date : archive ? '历史周报' : insights ? 'AI 趋势分析' : '经营周报'
    window.scrollTo(0, 0)
    if (archive) search.current?.focus({ preventScroll: true })
  }, [hash, report, archive, insights, source])

  function load(name: string, rows: Report[]) {
    setFile({ name, rows, version: ++revision.current })
    setQuery('')
    close()
    if (!insights) location.hash = '#board'
  }

  return <>
    <div className="app">
      <header className="topbar">
        <div className="wrap header-inner">
          <a className="brand" href="#board"><img src={assetUrl('./mark.svg')} alt="" />周报中心</a>
          <nav aria-label="主导航">
            <a className={!archive && !insights ? 'active' : ''} href="#board"><LayoutDashboard />周报看板</a>
            <a className={archive ? 'active' : ''} href="#history" onClick={() => setQuery('')}><FolderClock />历史周报</a>
            <a className={insights ? 'active' : ''} href="#insights"><Sparkles />AI 趋势分析</a>
          </nav>
          <div className="actions">
            <button className="search-link" aria-label="搜索周报" title="搜索全部周报 (⌘ / Ctrl K)" onClick={() => { location.hash = '#history'; search.current?.focus() }}><Search /></button>
            <button className="outline" aria-label="导入 JSON" onClick={() => setPopup('import')}><Upload />导入<span> JSON</span></button>
            {report && <button className="primary" onClick={() => setPopup('export')}><Download />导出周报</button>}
          </div>
        </div>
      </header>
      <main className="wrap">
        {file && <div className="file-bar"><FileJson size={17} /><span>正在预览 {file.name} · 共 {reports.length} 期 · 刷新后恢复原数据</span>
          <button onClick={() => { setFile(undefined); setQuery(''); if (!insights) location.hash = '#board' }}>退出预览</button>
        </div>}
        {!file && error ? <div className="surface empty" role="alert">
          <CloudOff /><h2>周报加载失败</h2><p>{error}</p><button className="primary" onClick={() => setRetry(retry + 1)}>重新加载</button>
        </div> : !source ? <div className="loading" aria-label="正在加载周报" /> : insights ?
          <Insights key={source.version} reports={reports} imported={!!file} preview={setPopup} /> : archive ? <>
          <div className="history-heading">
            <div><h1>历史周报</h1><span>共 {reports.length} 期</span></div>
            <label className="query"><Search size={18} />
              <input ref={search} value={query} onChange={event => setQuery(event.target.value)} aria-label="搜索历史周报"
                onKeyDown={event => {
                  if (event.key === 'Enter' && !event.nativeEvent.isComposing && results[0]) location.hash = keyOf(results[0])
                  if (event.key === 'Escape') setQuery('')
                }} placeholder="搜索周次、标题或正文" />
              {query && <button aria-label="清除搜索" onClick={() => setQuery('')}><X size={17} /></button>}
            </label>
          </div>
          {results.length ? <Archive reports={results} today={today} /> :
            <div className="surface empty"><FileSearch /><h2>{query ? '没有匹配的周报' : '暂无周报'}</h2>
              {query && <button className="outline" onClick={() => setQuery('')}>清除搜索</button>}</div>}
        </> : report ? <>
          <Heading {...{ report, reports, today }} />
          <Board key={report.id + report.date + source.name} {...{ report, reports }} preview={setPopup} />
        </> : <div className="surface empty">
          <FileSearch /><h2>{hash === '#today' ? full(today) + ' 暂无报送记录' : hash === '#current' ? '本周暂无周报' : '未找到周报'}</h2>
          <p>{reports.length ? '可以查看其他已收录的周报。' : '请导入包含周报的 JSON 文件。'}</p>
          {!!reports.length && <a className="primary" href="#board">查看最新周报</a>}
          <a className="outline" href="#history">历史周报</a>
        </div>}
      </main>
    </div>
    {report && <Paper key={report.date} report={report} />}
    {popup === 'import' && <ImportDialog {...{ close, load, today }} />}
    {popup === 'export' && report && <ExportDialog key={report.date} report={report} close={close} />}
    {popup && typeof popup === 'object' && <Lightbox preview={popup} close={close} />}
  </>
}

createRoot(document.getElementById('root')!).render(<App />)
