import { useRef, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, ImagePlus, ListTree, Plus, Trash2, Type } from 'lucide-react'
import { imagePath, maxChildDepth, type Block, type Entry } from './model'
import { RichEditor } from './RichEditor'
import { Modal, Picture } from './Media'

type ImageBlock = Extract<Block, { type: 'image' }>
type Change<T> = (next: T) => void

function ImageForm({ initial, save, close }: { initial?: ImageBlock, save: Change<ImageBlock>, close: () => void }) {
  const [url, setUrl] = useState(initial?.url || '')
  const [caption, setCaption] = useState(initial?.caption || '')
  const [error, setError] = useState('')
  const title = initial ? '编辑图片' : '添加图片'
  return <Modal label={title} close={close} className="image-form">
    <h2>{title}</h2>
    <form onSubmit={e => {
      e.preventDefault()
      try {
        save({ type: 'image', url: imagePath(url, '图片'), caption: caption.trim() })
        close()
      } catch (error) { setError((error as Error).message) }
    }}>
      <label>图片地址<input value={url} placeholder="./images/example.png" required onChange={e => setUrl(e.target.value)} /></label>
      <p>相对路径从看板目录解析。使用 HTTP(S) 地址时，浏览器会访问图片服务器。</p>
      <label>图注（可选）<input value={caption} onChange={e => setCaption(e.target.value)} /></label>
      {error && <p role="alert">{error}</p>}
      <button className="primary" type="submit">确认</button>
    </form>
  </Modal>
}

// Keep the editor, selection and undo history with their item across reorders.
// Local React keys are never written into the JSON.
function Ordered<T>({ items, change, label, children }: {
  items: T[], change: Change<T[]>, label: string,
  children: (item: T, index: number, update: Change<T>, tools: ReactNode) => ReactNode
}) {
  const keys = useRef<number[]>([])
  const next = useRef(0)
  function move(from: number, to: number) {
    const values = items.slice()
    values.splice(to, 0, ...values.splice(from, 1))
    keys.current.splice(to, 0, ...keys.current.splice(from, 1))
    change(values)
  }
  function remove(index: number) {
    if (!window.confirm('删除此' + label + '及其内容？')) return
    keys.current.splice(index, 1)
    change(items.filter((_, i) => i !== index))
  }
  return items.map((item, index) => {
    const tools = <div className="order-tools">
      <button title={'上移' + label} aria-label={'上移' + label} disabled={index === 0} onClick={() => move(index, index - 1)}><ArrowUp /></button>
      <button title={'下移' + label} aria-label={'下移' + label} disabled={index === items.length - 1} onClick={() => move(index, index + 1)}><ArrowDown /></button>
      <button title={'删除' + label} aria-label={'删除' + label} onClick={() => remove(index)}><Trash2 /></button>
    </div>
    keys.current[index] ??= ++next.current
    return <div className={'ordered ' + (label === '段落' ? 'ordered-block' : 'ordered-entry')} key={keys.current[index]}>
      {children(item, index, value => change(items.map((old, i) => i === index ? value : old)), tools)}
    </div>
  })
}

export function EditBlocks({ content, change, extra }: {
  content: Block[], change: Change<Block[]>, extra?: ReactNode
}) {
  const [picture, setPicture] = useState<number>()
  const current = picture === undefined ? undefined : content[picture]
  const container = useRef<HTMLDivElement>(null)
  function appendText() {
    change([...content, { type: 'markdown', text: '' }])
    requestAnimationFrame(() => container.current?.querySelectorAll<HTMLElement>('[contenteditable]')?.item(
      container.current.querySelectorAll('[contenteditable]').length - 1)?.focus())
  }
  return <div className="block-list" ref={container}>
    <Ordered items={content} change={change} label="段落">{(block, i, update, tools) => <>
      {block.type === 'image'
        ? <button className="edit-picture" onClick={() => setPicture(i)}>
          <Picture src={block.url} alt={block.caption || '配图'} />
          <span>{block.caption || '配图'} · 编辑图片</span>
        </button>
        : <RichEditor block={block} change={update} />}
      {tools}
    </>}</Ordered>
    <div className="add-tools">
      <button onClick={appendText}><Type />添加文字</button>
      <button onClick={() => setPicture(content.length)}><ImagePlus />添加图片</button>
      {extra}
    </div>
    {picture !== undefined && <ImageForm initial={current?.type === 'image' ? current : undefined}
      save={image => change(picture === content.length ? [...content, image] : content.map((old, i) => picture === i ? image : old))}
      close={() => setPicture(undefined)} />}
  </div>
}

function appendEntry(entries: Entry[], change: Change<Entry[]>, anchor: string) {
  change([...entries, { title: '', content: [{ type: 'markdown', text: '' }] }])
  requestAnimationFrame(() => document.getElementById(anchor + '-' + (entries.length + 1))?.querySelector('input')?.focus())
}

export function EditEntries({ entries, anchor, change, number = '', depth = 0 }: {
  entries: Entry[], anchor: string, change: Change<Entry[]>, number?: string, depth?: number
}) {
  return <>
    <Ordered items={entries} change={change} label={depth ? '子标题' : '事项'}>{(entry, i, update, tools) => {
      const path = number + (i + 1)
      const id = anchor + '-' + (i + 1)
      const children = entry.children || []
      const setChildren = (children: Entry[]) => update({ ...entry, children: children.length ? children : undefined })
      return <div className={depth ? 'subentry' : 'item'} id={id}>
        <div className="edit-title"><span>{depth ? path : path.padStart(2, '0')}</span>
          <input aria-label={(depth ? '子标题 ' : '事项标题 ') + path} value={entry.title} required
            placeholder={depth ? '填写子标题' : '填写事项标题'} onChange={e => update({ ...entry, title: e.target.value })} />
          {tools}
        </div>
        <EditBlocks content={entry.content} change={content => update({ ...entry, content })}
          extra={depth < maxChildDepth && <button onClick={() => appendEntry(children, setChildren, id)}><ListTree />添加子标题</button>} />
        <EditEntries entries={children} anchor={id} number={path + '.'} depth={depth + 1} change={setChildren} />
      </div>
    }}</Ordered>
    {depth === 0 && <button className="add-item" onClick={() => appendEntry(entries, change, anchor)}><Plus />添加事项</button>}
  </>
}
