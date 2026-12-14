import { useState, type ReactNode } from 'react'
import { ImagePlus, ListTree, Plus, Table2, Type } from 'lucide-react'
import { imagePath, maxChildDepth, type Block, type Entry } from './model'
import { TableEditor } from './TableEditor'
import { blankTable } from './table'
import { RichEditor } from './RichEditor'
import { useOrdered } from './ContentActions'
import { Modal, Picture } from './Media'
import { ColorPicker, inkClass } from './ColorPicker'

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

const newText = (): Block => ({ type: 'markdown', text: '' })
const newEntry = (): Entry => ({ title: '', content: [newText()] })

export function EditBlocks({ content, change, extra }: {
  content: Block[], change: Change<Block[]>, extra?: ReactNode
}) {
  const [picture, setPicture] = useState<{ index: number, initial?: ImageBlock, origin: HTMLButtonElement | null }>()
  const addPicture = (index: number, origin: HTMLButtonElement | null) => setPicture({ index, origin })
  function closePicture() {
    setPicture(undefined)
    requestAnimationFrame(() => picture?.origin?.focus({ preventScroll: true }))
  }
  const list = useOrdered(content, change, '段落', newText, addPicture, blankTable)
  return <div className="block-list">
    {list.render((block, i, update, tools) => <>
      {block.type === 'image'
        ? <button className="edit-picture" onClick={e => setPicture({ index: i, initial: block, origin: e.currentTarget })}>
          <Picture src={block.url} alt={block.caption || '配图'} />
          <span>{block.caption || '配图'} · 编辑图片</span>
        </button>
        : block.type === 'table' ? <TableEditor table={block} change={update} />
        : <RichEditor block={block} change={update} />}
      {tools}
    </>)}
    <div className="add-tools">
      <button {...list.append}><Type />添加文字</button>
      <button onClick={e => addPicture(content.length, e.currentTarget)}><ImagePlus />添加图片</button>
      <button onClick={() => list.insert(content.length, blankTable())}><Table2 />添加表格</button>
      {extra}
    </div>
    {picture && <ImageForm initial={picture.initial} close={closePicture} save={image => {
      if (picture.initial) {
        list.update(picture.index, image)
        closePicture()
      } else {
        list.insert(picture.index, image)
        setPicture(undefined)
      }
    }} />}
  </div>
}

function EntryFields({ entry, update, tools, id, path, depth }: {
  entry: Entry, update: Change<Entry>, tools: ReactNode, id: string, path: string, depth: number
}) {
  const label = (depth ? '子标题 ' : '事项标题 ') + path
  const setChildren = (children: Entry[]) => update({ ...entry, children: children.length ? children : undefined })
  const children = useOrdered(entry.children || [], setChildren, '子标题', newEntry)
  return <div className={depth ? 'subentry' : 'item'} id={id}>
    <div className="edit-title"><span>{depth ? path : path.padStart(2, '0')}</span>
      <input className={inkClass(entry.titleColor)} aria-label={label} value={entry.title} required
        placeholder={depth ? '填写子标题' : '填写事项标题'} onChange={e => update({ ...entry, title: e.target.value })}
        onKeyDown={e => {
          if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
          const body = e.currentTarget.closest('.edit-title')?.nextElementSibling
          body?.querySelector<HTMLElement>('[contenteditable], textarea, .edit-picture, .table-settings input, .add-tools button')?.focus()
        }} />
      <ColorPicker label={label + ' 颜色'} value={entry.titleColor} change={titleColor => update({ ...entry, titleColor })} />
      {tools}
    </div>
    <EditBlocks content={entry.content} change={content => update({ ...entry, content })}
      extra={depth < maxChildDepth && <button {...children.append}><ListTree />添加子标题</button>} />
    {children.render((child, i, update, tools) =>
      <EntryFields entry={child} id={id + '-' + (i + 1)} path={path + '.' + (i + 1)} depth={depth + 1} {...{ update, tools }} />)}
  </div>
}

export function EditEntries({ entries, anchor, change }: {
  entries: Entry[], anchor: string, change: Change<Entry[]>
}) {
  const list = useOrdered(entries, change, '事项', newEntry)
  return <>
    {list.render((entry, i, update, tools) =>
      <EntryFields id={anchor + '-' + (i + 1)} path={String(i + 1)} depth={0} {...{ entry, update, tools }} />)}
    <button className="add-item" {...list.append}><Plus />添加事项</button>
  </>
}
