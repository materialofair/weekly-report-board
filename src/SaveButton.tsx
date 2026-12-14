import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, CircleAlert, Save, X } from 'lucide-react'
import { saveReport } from './saveReport'
import type { Dataset } from './drafts'
import type { Report } from './model'

type Notice = { report: Report, ok: boolean, message: string }

export function SaveButton({ data, report, commit, downloadRequested }: {
  data: Dataset, report: Report, commit: (next: Dataset) => void, downloadRequested: () => void
}) {
  const button = useRef<HTMLButtonElement>(null)
  const [notice, setNotice] = useState<Notice>()
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 's' || event.shiftKey || event.altKey) return
      event.preventDefault()
      if (!event.repeat && !event.isComposing && !document.querySelector('dialog[open]')) button.current?.click()
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(undefined), notice.ok ? 4000 : 10000)
    return () => clearTimeout(timer)
  }, [notice])
  function save() {
    const result = saveReport(data, report)
    if (result.data !== data) commit(result.data)
    if (data.imported && result.ok) downloadRequested()
    setNotice({ report, ok: result.ok, message: result.message })
  }

  return <>
    <button ref={button} className="primary save-report" aria-keyshortcuts="Control+s Meta+s"
      title={(data.imported ? '下载本期 JSON' : '保存到本机') + ' (⌘ / Ctrl S)'}
      onMouseDown={e => e.preventDefault()} onClick={save}><Save />保存</button>
    {notice?.report === report && <div className="save-notice" role={notice.ok ? 'status' : 'alert'}>
      {notice.ok ? <CheckCircle2 size={18} /> : <CircleAlert size={18} />}
      <span>{notice.message}</span>
      <button aria-label="关闭保存提示" onClick={() => setNotice(undefined)}><X size={16} /></button>
    </div>}
  </>
}
