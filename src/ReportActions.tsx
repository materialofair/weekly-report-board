import { useState, type FormEvent } from 'react'
import { ArchiveRestore, CalendarDays, Copy, Plus, Trash2 } from 'lucide-react'
import { addDays, isDay, type Report } from './model'
import { full, issue, period } from './weekly'
import { Modal } from './Media'
import { isLocal, type Dataset, type Removed } from './drafts'
import { createReport, freeDate, moveReport, occupied, recoverReport, removeReport, restorableOriginal } from './lifecycle'

type Done = (data: Dataset, report?: Report, editing?: boolean) => void
type FormMode = 'create' | 'copy' | 'date' | 'restore'
type Action = FormMode | 'remove' | 'bin'
type DialogProps = { data: Dataset, done: Done, close: () => void }
type FormProps = DialogProps & {
  mode: FormMode, today: string, current?: Report, removed?: Removed, editing: boolean
}

const labels = {
  create: ['新建周报', '创建并编辑'], copy: ['复制到另一周', '复制并编辑'],
  date: ['调整日期', '保存日期'], restore: ['选择恢复日期', '恢复到该周'],
}

function ReportForm({ mode, current, removed, today, data, done, close, editing }: FormProps) {
  const [heading, submit] = labels[mode]
  const base = mode === 'create' ? undefined : removed?.report ?? current
  const start = mode === 'copy' ? addDays(base!.date, 7) : base?.date || today
  const withDetails = mode === 'create' || mode === 'copy'
  const initial = withDetails ? freeDate(data.rows, start) : start
  const [date, setDate] = useState(initial)
  const [title, setTitle] = useState(base?.title || '部门周报')
  const [department, setDepartment] = useState(base?.department || '')
  const [author, setAuthor] = useState(base?.author || '')
  const [error, setError] = useState('')
  const conflict = isDay(date) && occupied(data.rows, date, mode === 'date' ? current?.id : undefined)
  const next = conflict && freeDate(data.rows, date)

  function save(event: FormEvent) {
    event.preventDefault()
    try {
      const result = mode === 'restore' ? recoverReport(data, removed!, date)
        : mode === 'date' ? moveReport(data, current!, date)
        : createReport(data, { title, date, department, author }, base)
      done(result.data, result.report, withDetails || (mode === 'date' && editing))
    } catch (error) { setError((error as Error).message) }
  }

  return <Modal label={heading} close={close} className="week-dialog">
    <h2>{heading}</h2>
    {mode === 'copy' && <p>沿用 {full(base!.date)} 的全部图文{base?.sample ? '和示例标记' : ''}，原周报不变。请核对本期数据和图片。</p>}
    {mode === 'date' && <p>移动「{base!.title || '未命名周报'}」，正文不变。每周只能有一期周报。</p>}
    {mode === 'restore' && <p>原周次已被占用，选择另一周恢复「{base!.title || '未命名周报'}」，不会覆盖已有内容。</p>}
    <form onSubmit={save}>
      {withDetails && <label>周报标题<input value={title} name="title" required onChange={e => setTitle(e.target.value)} /></label>}
      <label>报送日期<input type="date" name="date" min="0001-01-01" max="9998-12-31" required value={date}
        onChange={e => { setDate(e.target.value); setError('') }} /></label>
      {isDay(date) && <div className="date-summary">
        <strong>{issue(date)}</strong><span>{period(date)}</span>
      </div>}
      {conflict ? <div className="week-conflict" role="alert">
        该周已有「{conflict.title || '未命名周报'}」（{full(conflict.date)} 报送），请另选一周。
        <div>
          {next && <button type="button" onClick={() => setDate(next)}>下一空闲周</button>}
          <button type="button" onClick={() => done(data, conflict)}>查看已有周报</button>
        </div>
      </div> : withDetails && start !== initial && initial === date && <p>目标周已有周报，已选下一空闲周。</p>}
      {withDetails && <div className="week-byline">
        <label>部门<input value={department} name="department" placeholder="选填" onChange={e => setDepartment(e.target.value)} /></label>
        <label>汇报人<input value={author} name="author" placeholder="选填" onChange={e => setAuthor(e.target.value)} /></label>
      </div>}
      {withDetails && <p>仅保存在此浏览器，不上传。请用「导出周报」备份本期 JSON。</p>}
      {error && <p role="alert">{error}</p>}
      <div className="week-buttons">
        <button type="button" className="outline" onClick={close}>取消</button>
        <button className="primary" type="submit" disabled={!!conflict || !isDay(date) || !title.trim()}>{submit}</button>
      </div>
    </form>
  </Modal>
}

function Recovery({ data, done, close, choose }: DialogProps & { choose: (item: Removed) => void }) {
  const [error, setError] = useState('')
  function restore(item: Removed) {
    if (!restorableOriginal(data, item) && occupied(data.rows, item.report.date)) return choose(item)
    try {
      const saved = recoverReport(data, item)
      done(saved.data, saved.report)
    } catch (error) { setError((error as Error).message) }
  }
  return <Modal label="最近删除" close={close} className="week-dialog">
    <h2>最近删除</h2>
    <p>{data.bin.length ? '恢复时不会覆盖已有周报。清除浏览器数据会同时清除这里的备份。' : '暂无已删除的本机周报或草稿。'}</p>
    {error && <p role="alert">{error}</p>}
    {data.bin.map((item, i) => <div className="removed-week" key={i}>
      <div><b>{item.report.title || '未命名周报'}</b>
        <span>{full(item.report.date)} · {item.kind === 'draft' ? '编辑草稿' : item.kind === 'conflict' ? '原稿占用，待调整' : '本机周报'}</span>
      </div>
      <button className="outline" onClick={() => restore(item)}><ArchiveRestore />恢复</button>
    </div>)}
  </Modal>
}

function Remove({ data, report, done, close }: DialogProps & { report: Report }) {
  const [error, setError] = useState('')
  return <Modal label="删除周报" close={close} className="week-dialog">
    <h2>删除周报</h2>
    <p>将 {full(report.date)} 的「{report.title || '未命名周报'}」和本期全部图文移至「最近删除」？可以随时在此浏览器恢复。</p>
    {error && <p role="alert">{error}</p>}
    <div className="week-buttons">
      <button type="button" className="outline" onClick={close}>取消</button>
      <button type="button" className="primary remove-week" onClick={() => {
        try { done(removeReport(data, report)) }
        catch (error) { setError((error as Error).message) }
      }}>移至最近删除</button>
    </div>
  </Modal>
}

export function ReportActions({ data, current, editing, today, done }: {
  data: Dataset, current?: Report, editing: boolean, today: string, done: Done
}) {
  const [action, setAction] = useState<Action>()
  const [removed, setRemoved] = useState<Removed>()
  const close = () => { setAction(undefined); setRemoved(undefined) }
  const complete: Done = (...args) => { close(); done(...args) }
  const local = current && isLocal(data, current)
  const blocked = !!data.storageError
  const pending = data.bin.filter(row => row.kind === 'conflict').length
  return <>
    <div className="report-actions" role="group" aria-label="管理周报">
      <button className="new-week" disabled={blocked} onClick={() => setAction('create')}><Plus />新建周报</button>
      {current && <button disabled={blocked} onClick={() => setAction('copy')}><Copy />复制到另一周</button>}
      {local && <>
        <button className="adjust-week" disabled={blocked} onClick={() => setAction('date')}><CalendarDays />调整日期</button>
        <button disabled={blocked} className="delete-week" onClick={() => setAction('remove')}><Trash2 />删除周报</button>
      </>}
      <button className="recently-removed" aria-label="最近删除" disabled={blocked} onClick={() => setAction('bin')}>
        <ArchiveRestore />最近删除{data.bin.length > 0 && <span>{data.bin.length}</span>}
      </button>
    </div>
    {data.storageError && <p role="alert" className="week-warning">{data.storageError}</p>}
    {pending > 0 && <p role="status" className="week-warning">有 {pending} 份本机周报与新原稿冲突，请从「最近删除」选择其他周恢复。</p>}
    {action === 'bin' ? <Recovery data={data} done={complete} close={close} choose={item => { setRemoved(item); setAction('restore') }} />
      : action === 'remove' ? current && <Remove report={current} data={data} done={complete} close={close} />
      : action && <ReportForm mode={action} {...{ current, removed, today, data, editing, close }} done={complete} />}
  </>
}
