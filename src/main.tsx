import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BookOpen, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, CloudOff, Download, FileJson, FileSearch, FolderClock, LayoutDashboard, PencilLine, Search, Upload, X } from 'lucide-react'
import { localDay, parseReports, searchReports, weekNumber, weekStart, type Report } from './model'
import { dataset, editDataset, validationMessage, type Dataset } from './drafts'
import { assetUrl } from './assets'
import { full, issue, keyOf, period, selection } from './weekly'
import { Archive, Board } from './Board'
import { SidebarProvider } from './SidebarPanel'
import { Lightbox, type Preview } from './Media'
import { ImportDialog } from './Dialogs'
import { ExportDialog, Paper } from './Paper'
import './style.css'
import './editor.css'

type Popup = 'import' | 'export' | Preview | null

function Heading({ report, reports, today, edit }: {
  report: Report, reports: Report[], today: string, edit?: (report: Report) => void
}) {
  const index = reports.indexOf(report)
  const current = weekStart(report.date) === weekStart(today)
  return <div className="heading">
    <svg className="wave" viewBox="0 0 1200 142" preserveAspectRatio="none" aria-hidden="true">
      {Array.from({ length: 38 }, (_, i) => <path key={i} d={`M120 ${185+i*2} C515 ${188-i*3}, 568 ${-102+i*6}, 848 ${103+i*2.3} S1125 ${37-i*2}, 1260 ${-25-i*3}`}/>)}
    </svg>
    <div className="report-info">
      <div className="heading-title"><h1>{edit
        ? <input aria-label="周报标题" required value={report.title} onChange={e => edit({ ...report, title: e.target.value })} />
        : report.title}</h1>{report.sample && <span className="sample">示例数据</span>}</div>
      <div className="meta">
        <span>呈报 <b>董事长</b></span>
        {edit ? <>
          <label>部门<input aria-label="部门" value={report.department} onChange={e => edit({ ...report, department: e.target.value })} /></label>
          <label>汇报人<input aria-label="汇报人" value={report.author} onChange={e => edit({ ...report, author: e.target.value })} /></label>
        </> : <>
          {report.department && !report.title.includes(report.department) && <span>部门 <b>{report.department}</b></span>}
          {report.author && <span>汇报人 <b>{report.author}</b></span>}
        </>}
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
  const [editing, setEditing] = useState(false)
  const [query, setQuery] = useState('')
  const search = useRef<HTMLInputElement>(null)
  const source = file || data
  const reports = source?.rows || []
  const archive = hash === '#history'
  const report = archive ? undefined : selection(hash, reports, today)
  const original = source?.originals.find(row => row.id === report?.id)
  const modified = original !== report
  const warning = report && source?.warnings.get(report.id)
  const invalid = report && modified ? validationMessage(report) : ''
  function update(next?: Report) {
    if (!source || !original) return
    const apply = file ? setFile : setData
    apply(editDataset(source, original, next, !!file))
  }
  const edit = editing ? update : undefined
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
        if (!controller.signal.aborted) setData(dataset(parseReports(value)))
      })
      .catch(err => {
        if (!controller.signal.aborted) setError(err instanceof SyntaxError ? 'reports.json 格式有误，请检查文件。' : err.message)
      })
    return () => controller.abort()
  }, [retry, today])

  useEffect(() => {
    const update = () => setToday(localDay())
    const timer = window.setInterval(update, 30_000)
    const change = () => { setHash(location.hash); setEditing(false); close() }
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
    document.title = report ? report.title + ' · ' + report.date : archive ? '历史周报' : '经营周报'
    window.scrollTo(0, 0)
    if (archive) search.current?.focus({ preventScroll: true })
  }, [hash, report?.id, archive, source?.originals])

  function load(name: string, rows: Report[]) {
    setEditing(false)
    setFile(dataset(rows, name))
    setQuery('')
    close()
    location.hash = '#board'
  }

  return <SidebarProvider showAll={() => setQuery('')}>
    <div className="app">
      <header className="topbar">
        <div className="wrap header-inner">
          <a className="brand" href="#board"><img src={assetUrl('./mark.svg')} alt="" />周报中心</a>
          <nav aria-label="主导航">
            <a className={!archive ? 'active' : ''} href="#board"><LayoutDashboard />周报看板</a>
            <a className={archive ? 'active' : ''} href="#history" onClick={() => setQuery('')}><FolderClock />历史周报</a>
            {report && <div className="mode-switch" role="group" aria-label="周报模式">
              <button aria-pressed={!editing} onClick={() => setEditing(false)}><BookOpen />阅读</button>
              <button aria-pressed={editing} onClick={() => setEditing(true)}><PencilLine />编辑</button>
            </div>}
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
          <button onClick={() => { setFile(undefined); setEditing(false); setQuery(''); location.hash = '#board' }}>退出预览</button>
        </div>}
        {!file && error ? <div className="surface empty" role="alert">
          <CloudOff /><h2>周报加载失败</h2><p>{error}</p><button className="primary" onClick={() => setRetry(retry + 1)}>重新加载</button>
        </div> : !source ? <div className="loading" aria-label="正在加载周报" /> : archive ? <>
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
          <Heading {...{ report, reports, today, edit }} />
          {(editing || modified || warning) && <div className="draft-bar">
            <span role="status">{warning || (file ? '临时编辑，刷新或退出前请下载本期 JSON。' :
              modified ? '本机草稿 · 仅保存在此浏览器，未上传' : '修改将自动保存在此浏览器，不会上传或覆盖原稿。')}</span>
            {modified && <button onClick={() => {
              if (window.confirm('确认丢弃此期的修改并恢复原稿？')) { setEditing(false); update() }
            }}>恢复原稿</button>}
            {invalid && <span role="alert">{invalid}</span>}
          </div>}
          <Board key={report.id + report.date + source.name} {...{ report, reports, edit }} preview={setPopup} />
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
  </SidebarProvider>
}

createRoot(document.getElementById('root')!).render(<App />)
