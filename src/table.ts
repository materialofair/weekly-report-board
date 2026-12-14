export type TableCell = { type: 'text' | 'markdown', text: string }
export type TableBlock = { type: 'table', header: boolean, caption: string, rows: TableCell[][] }

export const maxRows = 100
export const maxColumns = 12

function empty(): TableCell { return { type: 'text', text: '' } }

export function blankTable(): TableBlock {
  return {
    type: 'table', header: true, caption: '',
    rows: Array.from({ length: 3 }, () => Array.from({ length: 3 }, empty)),
  }
}

export function parseTable(raw: Record<string, unknown>, path: string, draft: boolean): TableBlock {
  const { header = true, caption = '', rows } = raw
  const label = path + ' 表格'
  if (typeof header !== 'boolean') throw new Error(label + ' header 需要布尔值')
  if (typeof caption !== 'string') throw new Error(label + ' caption 需要纯文本')
  if (!Array.isArray(rows) || !rows.length || rows.length > maxRows) {
    throw new Error(label + ' rows 需要 1 至 ' + maxRows + ' 行（含表头）')
  }
  const width = Array.isArray(rows[0]) ? rows[0].length : 0
  if (!width || width > maxColumns) throw new Error(label + ' 需要 1 至 ' + maxColumns + ' 列')
  const cells = rows.map((row, r) => {
    const at = label + ' 第 ' + (r + 1) + ' 行'
    if (!Array.isArray(row) || row.length !== width) throw new Error(at + ' 需要与第一行相同的 ' + width + ' 列')
    return row.map((cell, c): TableCell => {
      // Even empty/literal cells round-trip with their whitespace and leading zeroes.
      if (typeof cell === 'string') return { type: 'text', text: cell }
      if (cell && (cell.type === 'text' || cell.type === 'markdown') && typeof cell.text === 'string') {
        return { type: cell.type, text: cell.text }
      }
      throw new Error(at + ' 第 ' + (c + 1) + ' 列只支持字符串、text 或 markdown 节点')
    })
  })
  if (!draft && !cells.some(row => row.some(cell => cell.text.trim()))) {
    throw new Error(label + ' 至少填写一个单元格')
  }
  return { type: 'table', header, caption: caption.trim(), rows: cells }
}

export function editCell(table: TableBlock, row: number, column: number, cell: TableCell): TableBlock {
  const rows = table.rows.slice()
  rows[row] = rows[row].slice()
  rows[row][column] = cell
  return { ...table, rows }
}

export type Axis = 'row' | 'column'
type Action = 'insert' | 'remove'
export type AxisChange = { axis: Axis, action: Action, index: number, after: TableBlock, cells: TableCell[] }

// Keep the affected strip only; undo must not replace other, newly edited cells.
export function changeAxis(table: TableBlock, axis: Axis, index: number, action: Action, values?: TableCell[]): AxisChange {
  const rows = table.rows.slice()
  const isRow = axis === 'row'
  const length = isRow ? rows.length : rows[0].length
  const cross = isRow ? rows[0].length : rows.length
  const insert = action === 'insert'
  if (index < 0 || index > (insert ? length : length - 1) || !Number.isInteger(index) ||
      (insert ? length >= (isRow ? maxRows : maxColumns) : length <= 1)) {
    throw new RangeError('无效的表格行列操作')
  }
  const cells = insert ? values ?? Array.from({ length: cross }, empty)
    : isRow ? rows[index] : rows.map(row => row[index])
  if (isRow) {
    if (insert) rows.splice(index, 0, cells)
    else rows.splice(index, 1)
  } else {
    rows.forEach((row, r) => {
      rows[r] = row.slice()
      if (insert) rows[r].splice(index, 0, cells[r])
      else rows[r].splice(index, 1)
    })
  }
  return { axis, action, index, after: { ...table, rows }, cells }
}

export function undoAxis(table: TableBlock, { axis, action, index, cells }: AxisChange) {
  if (action === 'insert') {
    const changed = cells.some((cell, i) => (axis === 'row' ? table.rows[index][i] : table.rows[i][index]) !== cell)
    if (changed) return
  }
  return changeAxis(table, axis, index, action === 'insert' ? 'remove' : 'insert', cells).after
}
