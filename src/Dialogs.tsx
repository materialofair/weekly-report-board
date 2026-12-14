import { useRef, useState } from 'react'
import { CircleAlert, Download, FileJson, Upload } from 'lucide-react'
import { Modal } from './Media'
import { parseReports, type Report } from './model'
import { Formatted } from './Formatted'
import schema from '../schema/weekly-report.schema.json?raw'
import template from '../部门周报模板.json'

const richExample = { type: 'markdown', text: '**已复核** · ++口径不变++ · ==[green]达标==' }
const jsonDownload = (text: string) => 'data:application/json;charset=utf-8,' + encodeURIComponent(text)

type Close = { close: () => void }

export function ImportDialog({ close, today, load }: Close & { today: string, load: (name: string, rows: Report[]) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  const [reading, setReading] = useState(false)
  const [dragging, setDragging] = useState(false)
  const request = useRef(0)

  async function read(file?: File) {
    if (!file || reading) return
    const id = ++request.current
    setReading(true)
    setError('')
    try {
      const raw = await file.text()
      const records = parseReports(JSON.parse(raw.replace(/^\uFEFF/, '')))
      if (id === request.current) load(file.name, records)
    } catch (err) {
      setError(err instanceof SyntaxError ? 'JSON 格式有误，请检查引号、逗号和括号。' :
        err instanceof Error ? err.message : '文件读取失败，请重新选择。')
    } finally {
      setReading(false)
      if (input.current) input.current.value = ''
    }
  }

  const example = JSON.stringify({ ...template, date: today }, null, 2)
  return <Modal label="导入 JSON" close={() => { ++request.current; close() }} className="import-dialog">
    <h2>导入部门周报</h2>
    <p>每周一份报告，可同时导入多周。文件仅在本页预览，刷新后恢复原数据。外部图片会从指定地址加载。</p>
    <input hidden ref={input} type="file" accept=".json,application/json" onChange={event => read(event.target.files?.[0])} />
    <button className={'dropzone' + (dragging ? ' dragging' : '')} onClick={() => input.current?.click()} disabled={reading}
      onDragOver={event => { event.preventDefault(); setDragging(true) }} onDragLeave={() => setDragging(false)}
      onDrop={event => { event.preventDefault(); setDragging(false); read(event.dataTransfer.files[0]) }}>
      <Upload /><strong>{reading ? '正在读取…' : '选择 JSON 文件'}</strong><span>或将文件拖到这里</span>
    </button>
    {error && <div role="alert" className="error"><CircleAlert size={17} />{error}</div>}
    <div className="template">
      <strong><FileJson size={18} />数据格式</strong>
      <div>
        <a download="weekly-report.schema.json" href={jsonDownload(schema)}><Download size={16} />JSON Schema</a>
        <a download="周报模板.json" href={jsonDownload(example)}><Download size={16} />下载模板</a>
      </div>
    </div>
    <div className="import-format">
      <p>在 content 数组中，使用 markdown 段落导入富文本。普通字符串和 text 段落保持原样。</p>
      <code>{JSON.stringify(richExample)}</code>
      <Formatted text={richExample.text} />
    </div>
    <details className="template-preview"><summary>查看完整模板</summary><pre>{example}</pre></details>
    <p>每条事项下可再分三级 children，年度绩效也可混排图文和表格。表格用 table，rows 中各行列数须相同。没有事项的栏目保留 []。替换示例图文并核实后，再将 sample 改为 false。</p>
  </Modal>
}
