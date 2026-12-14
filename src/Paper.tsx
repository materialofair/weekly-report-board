import { useLayoutEffect, useState } from 'react'
import { ArrowRight, FileJson, FileText, Printer } from 'lucide-react'
import { validationMessage } from './drafts'
import { inkClass } from './ColorPicker'
import { downloadReportJSON } from './saveReport'
import { Modal } from './Media'
import { EntryBody, sections } from './Board'
import { annualBlocks, type Report } from './model'
import { full, issue, period } from './weekly'
import paperStyle from './paper.css?inline'

export function Paper({ report: r }: { report: Report }) {
  return <>
    <style>{paperStyle}</style>
    <article className="paper" aria-label="本期报送件">
      <header><b>呈报董事长{r.sample && '　·　示例数据，非正式报送'}</b><span>{issue(r.date)}</span></header>
      <h1 className={inkClass(r.titleColor)}>{r.title}</h1>
      <div className="details">
        {r.department && <span>部门　{r.department}</span>}
        {r.author && <span>汇报人　{r.author}</span>}
        <span>报告周期　{period(r.date)}</span>
        <span>报送　{full(r.date)}</span>
      </div>
      {sections.map(({ name, label, key }) => <section key={key} className={'paper-' + key}>
        <h2 className={inkClass(r.sectionColors?.[key])}>{name}　<small>{label}</small></h2>
        {r[key].map((entry, i) => <div className="paper-entry" key={i}>
          <h3 className={inkClass(entry.titleColor)}>{i + 1}.　{entry.title}</h3>
          <EntryBody entry={entry} number={String(i + 1)} />
        </div>)}
        {!r[key].length && <p>本周无此类事项</p>}
      </section>)}
      <section className="paper-annual"><h2 className={inkClass(r.sectionColors?.annual)}>年度绩效完成情况</h2>
        <EntryBody entry={{ title: '年度绩效完成情况', content: annualBlocks(r) }} />
      </section>
    </article>
  </>
}

async function embed(img: HTMLImageElement, signal: AbortSignal) {
  if (img.src.startsWith('data:image/')) return
  const response = await fetch(img.src, { referrerPolicy: 'no-referrer', signal })
  if (!response.ok) throw new Error()
  const blob = await response.blob()
  if (!blob.type.startsWith('image/')) throw new Error()
  img.src = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}

// Copy only the current report. Dashboard code, search data and other weeks stay out.
async function saveStandalone(report: Report, article: HTMLElement, signal: AbortSignal) {
  const doc = document.implementation.createHTMLDocument(report.title)
  doc.documentElement.lang = 'zh-CN'
  doc.head.insertAdjacentHTML('afterbegin', '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:">')
  const style = doc.createElement('style')
  style.textContent = paperStyle
  doc.head.append(style)
  await Promise.all(Array.from(article.querySelectorAll('img'), img => embed(img, signal)))
  signal.throwIfAborted()
  doc.body.className = 'standalone'
  doc.body.append(article)
  const url = URL.createObjectURL(new Blob(['<!doctype html>', doc.documentElement.outerHTML], { type: 'text/html;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = report.title + '-' + report.date + (report.sample ? '-示例' : '') + '.html'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

export function ExportDialog({ report, close, downloadRequested }: { report: Report, close: () => void, downloadRequested: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [controller] = useState(() => new AbortController())
  useLayoutEffect(() => () => controller.abort(), [controller])
  const invalid = validationMessage(report)
  if (invalid) return <Modal label="导出本期周报" close={close} className="export-dialog">
    <h2>周报内容不完整</h2><p role="alert" className="error">{invalid}</p>
    <button onClick={close}>返回周报</button>
  </Modal>
  function downloadJSON() {
    try {
      downloadReportJSON(report)
      downloadRequested()
      close()
    } catch { setError('无法下载本期 JSON，请检查浏览器的下载权限。') }
  }
  async function prepare(print: boolean) {
    const original = document.querySelector<HTMLElement>('article.paper')!
    const snapshot = original.cloneNode(true) as HTMLElement
    const { signal } = controller
    setBusy(true)
    setError('')
    try {
      const images = original.querySelectorAll<HTMLImageElement>('img')
      await Promise.all(Array.from(images, image => image.decode()))
      signal.throwIfAborted()
      if (print) {
        await document.fonts.ready
        if (signal.aborted || !original.isConnected) return
        window.print()
      } else await saveStandalone(report, snapshot, signal)
      close()
    } catch {
      setError(print ? '附件未能完整加载。请检查图片地址，修复后再打印。' : '无法内嵌所有图片。请检查地址与跨域权限，或使用打印功能。')
    } finally { setBusy(false) }
  }
  return <Modal label="导出本期周报" close={close} className="export-dialog">
    <h2>导出本期周报</h2>
    <p>{report.title}　·　{issue(report.date)}</p>
    <p>仅包含本期三栏内容和年度绩效。{report.sample && '本期为示例，导出件保留示例标识。'}</p>
    <button disabled={busy} onClick={() => prepare(true)}><Printer />
      <span><b>打印 / 保存为 PDF</b><small>选择 A4 纵向，在打印窗口中关闭页眉和页脚。</small></span><ArrowRight /></button>
    <button disabled={busy} onClick={() => prepare(false)}><FileText />
      <span><b>下载本期 HTML</b><small>内嵌附件，收件人可离线阅读。</small></span><ArrowRight /></button>
    <button disabled={busy} onClick={downloadJSON}><FileJson />
      <span><b>下载本期 JSON</b><small>可重新导入编辑；图片只保存地址，不包含图片文件。</small></span><ArrowRight /></button>
    {error && <p role="alert" className="error">{error}</p>}
    {busy && <p role="status">正在准备正文与附件…</p>}
  </Modal>
}
