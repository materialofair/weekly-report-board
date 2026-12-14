import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, ChevronDown, Copy, ImagePlus, Plus, Table2, Trash2, Undo2, X } from 'lucide-react'
import { Modal } from './Media'
import { changeRows, undoRows, type Operation, type Row, type RowChange } from './contentList'
import type { Block, Entry } from './model'

type Label = '段落' | '事项' | '子标题'
type Actions = {
  label: Label, item: Block | Entry, index: number, size: number,
  insert: (index: number) => void, insertImage?: (index: number, origin: HTMLButtonElement | null) => void,
  insertTable?: (index: number) => void,
  move: (index: number) => void, duplicate: () => void, remove: () => void
}

function RowActions({ label, item, index, size, insert, insertImage, insertTable, move, duplicate, remove }: Actions) {
  const [dialog, setDialog] = useState<'options' | 'confirm'>()
  const trigger = useRef<HTMLButtonElement>(null)
  const name = label + '操作'
  const title = 'title' in item ? item.title : 'text' in item ? item.text : item.caption || (item.type === 'table' ? '表格' : '配图')
  const nested = 'children' in item && !!item.children?.length
  function close() {
    setDialog(undefined)
    requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }))
  }
  function run(action: () => void) {
    setDialog(undefined)
    action()
  }
  const moves = <>
    <button title={'上移' + label} aria-label={'上移' + label} disabled={index === 0}
      onClick={() => run(() => move(index - 1))}><ArrowUp /><span>上移</span></button>
    <button title={'下移' + label} aria-label={'下移' + label} disabled={index === size - 1}
      onClick={() => run(() => move(index + 1))}><ArrowDown /><span>下移</span></button>
  </>
  return <div className="order-tools">
    {moves}
    <button className="row-trigger" ref={trigger} aria-label={name} aria-haspopup="dialog"
      title={'插入、复制或删除' + label} onClick={() => setDialog('options')}><span>{label}</span>操作<ChevronDown /></button>
    {dialog && <Modal label={dialog === 'confirm' ? '删除' + label : name} className="row-menu" close={close}>
      <h2>{dialog === 'confirm' ? '删除此' + label + '？' : name}</h2>
      <p className="row-summary">第 {index + 1} {label === '段落' ? '段' : '项'} · {title || '尚未填写'}</p>
      {dialog === 'confirm' ? <>
        <p>{nested ? '所有下级子标题和内容也会一起删除。' : '其中的文字、图片和表格将一并删除。'}</p>
        <div className="row-options">
          <button autoFocus onClick={close}>取消</button>
          <button className="danger" onClick={() => run(remove)}>确认删除</button>
        </div>
      </> : <>
        <div className="row-options">
          {[index, index + 1].map(at => <button key={at} onClick={() => run(() => insert(at))}>
            <Plus />{at === index ? '上方' : '下方'}插入{insertImage ? '文字' : label}
          </button>)}
          {insertImage && [index, index + 1].map(at => <button key={'image' + at} onClick={() => run(() => insertImage(at, trigger.current))}>
            <ImagePlus />{at === index ? '上方' : '下方'}插入图片
          </button>)}
          {insertTable && [index, index + 1].map(at => <button key={'table' + at} onClick={() => run(() => insertTable(at))}>
            <Table2 />{at === index ? '上方' : '下方'}插入表格
          </button>)}
          <div className="compact-moves">{moves}</div>
          <button onClick={() => run(duplicate)}><Copy />复制{label}</button>
          <button className="danger" onClick={() => label === '段落' ? run(remove) : setDialog('confirm')}><Trash2 />删除{label}</button>
        </div>
        {nested && <p className="row-hint">插入的是同级{label}。复制或删除将包含全部下级内容。</p>}
      </>}
    </Modal>}
  </div>
}

// Only the last structural edit is undoable. Text undo/redo stays with
// ProseMirror. Unmounting the editor discards all temporary row snapshots.
const History = createContext<[string, (id: string) => void] | null>(null)
export function ContentHistory({ children }: { children: ReactNode }) {
  const current = useState('')
  return <History value={current}>{children}</History>
}

function focusRow(id: string, control = false) {
  requestAnimationFrame(() => {
    const row = document.getElementById(id)
    const target = row?.querySelector<HTMLElement>(control ? '.row-trigger' : 'input, textarea, [contenteditable], .edit-picture')
    if (!target) return
    target.focus({ preventScroll: true })
    target.scrollIntoView({ block: 'nearest' })
  })
}

const verbs = { insert: '已插入', copy: '已复制', move: '已移动', remove: '已删除' }
export function useOrdered<T extends Entry | Block>(items: T[], change: (values: T[]) => void,
  label: Label, blank: () => T, insertImage?: Actions['insertImage'], newTable?: () => T) {
  const id = useId()
  const [owner, setOwner] = useContext(History)!
  const [last, setLast] = useState<RowChange<T>>()
  const [keys, setKeys] = useState(() => items.map((_, index) => index))
  const counter = useRef(items.length)
  const rows = items.map((value, index) => ({ value, key: keys[index] }))
  const restored = owner === id && last ? undoRows(last, rows) : undefined
  useEffect(() => {
    if (last && !restored) setLast(undefined)
  }, [last, restored])

  function apply(next: Row<T>[]) {
    setKeys(next.map(row => row.key))
    change(next.map(row => row.value))
  }
  function perform(operation: Operation<T>) {
    const result = changeRows(rows, operation)
    setLast(result)
    setOwner(id)
    apply(result.after)
    switch (operation.type) {
      case 'copy':
      case 'insert': focusRow(id + '-' + operation.key); break
      case 'move': focusRow(id + '-' + rows[operation.index].key, true); break
      case 'remove':
        requestAnimationFrame(() => document.getElementById(id + '-undo')?.focus({ preventScroll: true }))
    }
  }
  function insert(index: number, value = blank()) {
    perform({ type: 'insert', index, key: ++counter.current, value })
  }
  function update(index: number, value: T) {
    change(items.map((item, i) => i === index ? value : item))
  }
  function render(children: (item: T, index: number, update: (next: T) => void, tools: ReactNode) => ReactNode) {
    return <>
      {rows.map(({ value, key }, index) => <div id={id + '-' + key} key={key}
        className={'ordered ' + (label === '段落' ? 'ordered-block' : 'ordered-entry')}>
        {children(value, index, next => update(index, next), <RowActions {...{ label, index, insert, insertImage }}
          item={value} size={rows.length} insertTable={newTable && (at => insert(at, newTable()))}
          move={to => perform({ type: 'move', index, to })}
          duplicate={() => perform({ type: 'copy', index, key: ++counter.current })}
          remove={() => perform({ type: 'remove', index })} />)}
      </div>)}
      {last && restored && <div className="content-undo">
        <span role="status">{verbs[last.operation.type]}{label}</span>
        <button id={id + '-undo'} onClick={() => {
          apply(restored)
          setLast(undefined)
          const target = restored[last.operation.index] ?? restored.at(-1)
          if (target) focusRow(id + '-' + target.key, last.operation.type !== 'remove')
          else document.getElementById(id + '-append')?.focus()
        }}><Undo2 />撤销</button>
        <button aria-label="关闭撤销提示" onClick={() => setLast(undefined)}><X /></button>
      </div>}
    </>
  }
  return { render, update, insert, append: { id: id + '-append', onClick: () => insert(items.length) } }
}
