import { useCallback, useRef, useState, type KeyboardEvent } from 'react'
import { Plus, Trash2, Undo2, X } from 'lucide-react'
import { RichEditor } from './RichEditor'
import { coordinates, ReportTable, type Position } from './ReportTable'
import { changeAxis, editCell, maxColumns, maxRows, undoAxis, type Axis, type AxisChange, type TableBlock } from './table'
import './table-editor.css'

export function TableEditor({ table, change }: { table: TableBlock, change: (table: TableBlock) => void }) {
  const [active, setActive] = useState<Position>()
  const [last, setLast] = useState<AxisChange>()
  const host = useRef<HTMLDivElement>(null)
  const rows = table.rows.length
  const columns = table.rows[0].length
  const restored = last && undoAxis(table, last)

  // One shared editor per active table, not one ProseMirror view per cell.
  const select = useCallback((position: Position) => {
    setActive(position)
    requestAnimationFrame(() => {
      const root = host.current
      const cell = root?.querySelector('.cell-picker[aria-pressed=true]')
      const editor = root?.querySelector<HTMLElement>('.ProseMirror, textarea')
      cell?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      editor?.focus({ preventScroll: true })
      editor?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    })
  }, [])

  function close() {
    const button = host.current?.querySelector<HTMLButtonElement>('.cell-picker[aria-pressed=true]')
    setActive(undefined)
    button?.focus({ preventScroll: true })
  }

  function key(event: KeyboardEvent) {
    if (!active || event.nativeEvent.isComposing) return
    if (event.key === 'Escape') {
      event.preventDefault()
      close()
    }
    if (event.key === 'Tab' && (event.target as Element).matches('.ProseMirror, textarea')) {
      const index = active.row * columns + active.column + (event.shiftKey ? -1 : 1)
      if (index < 0 || index >= rows * columns) return
      event.preventDefault()
      select({ row: Math.floor(index / columns), column: index % columns })
    }
  }

  function resize(axis: Axis, action: 'insert' | 'remove') {
    const row = axis === 'row'
    const at = active?.[axis] ?? (row ? rows : columns) - 1
    const index = action === 'insert' ? at + 1 : at
    const result = changeAxis(table, axis, index, action)
    setLast(result)
    change(result.after)
    const target = Math.min(index, (row ? result.after.rows.length : result.after.rows[0].length) - 1)
    select({ row: active?.row ?? 0, column: active?.column ?? 0, [axis]: target })
  }

  return <div className="table-editor" ref={host}>
    <div className="table-settings">
      <input aria-label="表格标题" placeholder="表格标题（选填）" value={table.caption}
        onChange={event => change({ ...table, caption: event.target.value })} />
      <label><input type="checkbox" checked={table.header}
        onChange={event => change({ ...table, header: event.target.checked })} />首行表头</label>
    </div>
    <div className="table-actions">
      <button disabled={rows >= maxRows} onClick={() => resize('row', 'insert')}><Plus />添加行</button>
      <button disabled={columns >= maxColumns} onClick={() => resize('column', 'insert')}><Plus />添加列</button>
      <button disabled={!active || rows === 1} onClick={() => resize('row', 'remove')}><Trash2 />删除行</button>
      <button disabled={!active || columns === 1} onClick={() => resize('column', 'remove')}><Trash2 />删除列</button>
      <span>{rows} 行 × {columns} 列</span>
    </div>
    <ReportTable table={table} active={active} select={select} />
    {last && restored && <div className="table-revert">
      <span role="status">已{last.action === 'insert' ? '添加' : '删除'}第 {last.index + 1} {last.axis === 'row' ? '行' : '列'}</span>
      <button onClick={() => {
        setLast(undefined)
        setActive(undefined)
        change(restored)
      }}><Undo2 />撤销</button>
    </div>}
    {active ? <div className="table-cell-editor" onKeyDownCapture={key}>
      <div className="active-address">
        <b>{coordinates(active)}</b>
        <span>Tab 换格 · 在当前行下方或列右侧添加</span>
        <button onClick={close} aria-label="结束单元格编辑"><X /></button>
      </div>
      <RichEditor key={rows + ':' + columns + ':' + coordinates(active)} block={table.rows[active.row][active.column]}
        change={cell => change(editCell(table, active.row, active.column, cell))} />
    </div> : <div className="table-tip">点击单元格编辑 · 最多 {maxRows} 行、{maxColumns} 列</div>}
  </div>
}
