import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BookOpen, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, CloudOff, Download, FileJson, FileSearch, FolderClock, LayoutDashboard, PencilLine, Search, Upload, X } from 'lucide-react'
import { localDay, parseReports, searchReports, weekNumber, weekStart, type Report } from './model'
import { dataset, editDataset, validationMessage, type Dataset } from './drafts'
import { ReportActions } from './ReportActions'
import { SaveButton } from './SaveButton'
import { previewChanged } from './saveReport'
import { removeReport } from './lifecycle'
import { assetUrl } from './assets'
import { full, issue, keyOf, period, selection } from './weekly'
import { Archive, Board } from './Board'
import { ColorPicker, inkClass } from './ColorPicker'
import { SidebarProvider } from './SidebarPanel'
import { Lightbox, type Preview } from './Media'
import { ImportDialog } from './Dialogs'
import { ExportDialog, Paper } from './Paper'
import './style.css'
import './editor.css'
import './lifecycle.css'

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
      <div className="heading-title"><h1 className={inkClass(report.titleColor)}>{edit
        ? <input aria-label="周报标题" required value={report.title} onChange={e => edit({ ...report, title: e.target.value })} />
        : report.title}</h1>
        {edit && <ColorPicker label="周报标题颜色" value={report.titleColor} change={titleColor => edit({ ...report, titleColor })} />}
        {report.sample && <span className="sample">示例数据</span>}
      </div>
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
  const [requestedDownloads, setRequestedDownloads] = useState(new Map<string, Report>())
  const [confirmedDownloads, setConfirmedDownloads] = useState(new Map<string, Report>())
  const unsavedPreview = previewChanged(file, confirmedDownloads)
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
  const local = !!report && !original
  const modified = !!original && original !== report
  const warning = report && source?.warnings.get(report.id)
  const invalid = report && (modified || local) ? validationMessage(report) : ''
  const downloadPending = !!file && !!report && modified && requestedDownloads.get(report.id) === report && confirmedDownloads.get(report.id) !== report
  const previewStatus = report && confirmedDownloads.get(report.id) === report ? '已确认本期 JSON 已保存，原文件未改动。' :
    downloadPending ? '已发起下载。请检查文件确实已保存，再确认；如果取消了，可重新下载。' :
    editing ? '临时编辑，点击「保存」下载本期 JSON，不会覆盖原文件。' : '临时修改未保存，离开前请导出本期 JSON。'
  function update(next?: Report) {
    if (!source || !report) return
    if (file) return setFile(editDataset(file, original!, next, true))
    if (next) return setData(editDataset(source, original ?? report, next, false))
    try { setData(removeReport(source, report)) }
    catch (error) { window.alert((error as Error).message) }
  }
  function openWeek(next: Dataset, row?: Report, edit = false) {
    const target = row ? keyOf(row) : '#board'
    // Navigate and select the requested mode together. A later hashchange
    // would reset a freshly created week to reading mode.
    if (location.hash !== target) history.pushState(null, '', target)
    setData(next)
    setHash(target)
    setEditing(edit)
    setQuery('')
    window.scrollTo(0, 0)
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
        if (controller.signal.aborted) return
        const loaded = dataset(parseReports(value))
        setData(old => old?.warnings.size ? old : loaded)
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

  // If quota denial or a concurrent write prevented saving, protect the
  // in-memory text until the user has a chance to export it.
  useEffect(() => {
    if (!unsavedPreview && !data?.rows.some(row => data.warnings.has(row.id) && !data.originals.includes(row))) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = true }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [data, unsavedPreview])

  function downloadRequested() {
    if (file && report) setRequestedDownloads(previous => new Map(previous).set(report.id, report))
  }

  function canLeavePreview() {
    return !unsavedPreview || window.confirm('有导入周报的修改还没确认已下载保存。离开将清除预览中的修改，仍要继续吗？')
  }

  function load(name: string, rows: Report[]) {
    if (!canLeavePreview()) return close()
    setRequestedDownloads(new Map())
    setConfirmedDownloads(new Map())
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
            <button className="outline" aria-label="导入 JSON" title="导入 JSON" onClick={() => setPopup('import')}><Upload /><span>导入</span><span className="json-label"> JSON</span></button>
            {report && <button className={editing ? 'outline' : 'primary'} aria-label="导出周报" title="导出周报"
              onClick={() => setPopup('export')}><Download /><span>导出周报</span></button>}
            {editing && report && source && <SaveButton data={source} report={report} commit={setData} downloadRequested={downloadRequested} />}
          </div>
        </div>
      </header>
      <main className="wrap">
        {data && !file && <ReportActions key={hash + ':' + report?.id} data={data}
          current={report} today={today} editing={editing} done={openWeek} />}
        {file && <div className="file-bar"><FileJson size={17} /><span>正在预览 {file.name} · 共 {reports.length} 期 · 刷新后恢复原数据</span>
          <button onClick={() => {
            if (!canLeavePreview()) return
            setRequestedDownloads(new Map())
            setConfirmedDownloads(new Map())
            setFile(undefined); setEditing(false); setQuery(''); location.hash = '#board'
          }}>退出预览</button>
        </div>}
        {!file && error && !data ? <div className="surface empty" role="alert">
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
          {results.length ? <Archive reports={results} today={today} originals={source.originals} /> :
            <div className="surface empty"><FileSearch /><h2>{query ? '没有匹配的周报' : '暂无周报'}</h2>
              {query && <button className="outline" onClick={() => setQuery('')}>清除搜索</button>}</div>}
        </> : report ? <>
          <Heading {...{ report, reports, today, edit }} />
          {(editing || modified || local || warning) && <div className="draft-bar">
            <span role="status">{warning || (file ? previewStatus :
              local ? '本机周报 · 已自动保存在此浏览器，未上传' :
              modified ? '本机草稿 · 仅保存在此浏览器，未上传' : '修改将自动保存在此浏览器，不会上传或覆盖原稿。')}</span>
            {downloadPending && <button onClick={() => setConfirmedDownloads(previous => new Map(previous).set(report.id, report))}>确认文件已保存</button>}
            {modified && <button onClick={() => {
              if (window.confirm(file ? '确认丢弃临时修改并恢复原稿？' : '恢复原稿？本机编辑草稿将移至「最近删除」，可随时恢复。')) { setEditing(false); update() }
            }}>恢复原稿</button>}
            {invalid && <span role="alert">{invalid}</span>}
          </div>}
          <Board key={report.id + report.date + source.name} {...{ report, reports, edit }} preview={setPopup} />
        </> : <div className="surface empty">
          <FileSearch /><h2>{hash === '#today' ? full(today) + ' 暂无报送记录' : hash === '#current' ? '本周暂无周报' : '未找到周报'}</h2>
          <p>{file ? '可选择其他已导入的周报或退出预览。' : '点击上方「新建周报」从空白开始，也可以导入 JSON。'}</p>
          {!!reports.length && <a className="primary" href="#board">查看最新周报</a>}
          <a className="outline" href="#history">历史周报</a>
        </div>}
      </main>
    </div>
    {report && <Paper key={report.date} report={report} />}
    {popup === 'import' && <ImportDialog {...{ close, load, today }} />}
    {popup === 'export' && report && <ExportDialog key={'export-' + report.date} report={report} close={close} downloadRequested={downloadRequested} />}
    {popup && typeof popup === 'object' && <Lightbox preview={popup} close={close} />}
  </SidebarProvider>
}

createRoot(document.getElementById('root')!).render(<App />)
