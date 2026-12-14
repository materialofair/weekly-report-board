// Keys belong to the mounted editor, not to the report or its exported JSON.
export type Row<T> = { key: number, value: T }
export type Operation<T> =
  | { type: 'insert', index: number, key: number, value: T }
  | { type: 'copy', index: number, key: number }
  | { type: 'move', index: number, to: number }
  | { type: 'remove', index: number }

export type RowChange<T> = { before: Row<T>[], after: Row<T>[], operation: Operation<T> }

export function changeRows<T>(before: Row<T>[], operation: Operation<T>): RowChange<T> {
  const { index } = operation
  const last = before.length - 1
  if (index < 0 || index > (operation.type === 'insert' ? before.length : last)) throw new RangeError('无效的编辑位置')
  const after = before.slice()
  switch (operation.type) {
    case 'insert':
      after.splice(index, 0, { key: operation.key, value: operation.value })
      break
    case 'copy':
      after.splice(index + 1, 0, { key: operation.key, value: structuredClone(before[index].value) })
      break
    case 'move':
      if (operation.to < 0 || operation.to > last) throw new RangeError('无效的移动位置')
      after.splice(operation.to, 0, ...after.splice(index, 1))
      break
    case 'remove':
      after.splice(index, 1)
      break
  }
  return { before, after, operation }
}

// Restore only membership/order. Never replace a surviving row with a stale
// snapshot, or remove a newly inserted row once the user has edited it.
export function undoRows<T>({ before, after, operation }: RowChange<T>, current: Row<T>[]): Row<T>[] | undefined {
  if (current.length !== after.length || current.some((row, i) => row.key !== after[i].key)) return
  if (operation.type === 'insert' || operation.type === 'copy') {
    const i = operation.type === 'insert' ? operation.index : operation.index + 1
    if (current[i].value !== after[i].value) return
  }
  const updated = new Map(current.map(row => [row.key, row]))
  return before.map(row => updated.get(row.key) ?? row)
}
