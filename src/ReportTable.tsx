import { memo } from 'react'
import { Formatted } from './Formatted'
import type { TableBlock, TableCell } from './table'

export type Position = { row: number, column: number }
type PickCell = (position: Position) => void
export const coordinates = ({ row, column }: Position) => '第 ' + (row + 1) + ' 行第 ' + (column + 1) + ' 列'

// Only the edit view supplies a picker. Reading, print and standalone HTML
// receive a semantic table with no buttons, handlers or editable content.
const Cell = memo(function Cell({ value, row, column, heading, selected, select, focusable }: Position & {
  value: TableCell, heading: boolean, selected: boolean, focusable: boolean, select?: PickCell
}) {
  const Tag = heading ? 'th' : 'td'
  return <Tag scope={heading ? 'col' : undefined} className={selected ? 'selected' : undefined}>
    {value.type === 'markdown' ? <Formatted text={value.text} /> : value.text}
    {select && <button type="button" className="cell-picker" aria-pressed={selected}
      aria-label={coordinates({ row, column })} tabIndex={focusable ? 0 : -1}
      onClick={() => select({ row, column })} />}
  </Tag>
})

export function ReportTable({ table, active, select }: {
  table: TableBlock, active?: Position, select?: PickCell
}) {
  function renderRow(cells: TableCell[], row: number) {
    return <tr key={row}>{cells.map((value, column) => <Cell key={column} {...{ value, row, column, select }}
      focusable={active ? row === active.row && column === active.column : !row && !column}
      heading={table.header && !row} selected={!!select && row === active?.row && column === active.column} />)}</tr>
  }
  const width = table.rows[0].length
  return <div className="report-table-wrap">
    <table className="report-table" style={{ minWidth: width * 106 }} aria-label={!table.caption || select ? table.caption || '数据表格' : undefined}>
      {!select && table.caption && <caption>{table.caption}</caption>}
      {table.header && <thead>{renderRow(table.rows[0], 0)}</thead>}
      <tbody>{table.rows.map((cells, row) => (!table.header || row > 0) && renderRow(cells, row))}</tbody>
    </table>
  </div>
}
