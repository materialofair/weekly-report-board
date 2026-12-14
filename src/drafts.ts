import { parseReports, weekStart, type Report } from './model.ts'

export type Removed = { report: Report, kind: 'local' | 'draft' | 'conflict', sourceKey?: string }
export type Dataset = {
  name: string
  rows: Report[]
  originals: Report[]
  warnings: Map<string, string>
  imported: boolean
  bin: Removed[]
  // Last successfully read or written values, for stale-tab conflict checks.
  revision?: string | null
  drafts: Map<string, string | null>
  unreadable: Set<string>
  storageError?: string
}

export function draftKey(original: Report) {
  const json = JSON.stringify(original)
  let hash = 2166136261
  for (let i = 0; i < json.length; i++) hash = Math.imul(hash ^ json.charCodeAt(i), 16777619)
  return 'weekly-report:v1:' + JSON.stringify([location.pathname, original.id, original.date, hash])
}

const localKey = () => 'weekly-report:workspace:v2:' + location.pathname
export const latestFirst = (a: Report, b: Report) => b.date.localeCompare(a.date)
export const isLocal = (data: Dataset, row: Report) => !data.originals.some(source => source.id === row.id)

function single(value: unknown) {
  const rows = parseReports(value, { draft: true })
  if (rows.length !== 1) throw new Error()
  return rows[0]
}

function removed(item: Removed) {
  if (!['draft', 'local', 'conflict'].includes(item.kind)) throw new Error()
  if (item.kind === 'draft' && typeof item.sourceKey !== 'string') throw new Error()
  return { kind: item.kind, report: single(item.report), sourceKey: item.sourceKey }
}

export function dataset(originals: Report[], importedName?: string): Dataset {
  const data: Dataset = {
    rows: originals, originals, warnings: new Map(), drafts: new Map(), unreadable: new Set(), bin: [],
    name: importedName ?? 'reports.json', imported: importedName !== undefined,
  }
  if (data.imported) return data
  data.rows = originals.map(original => {
    try {
      const saved = localStorage.getItem(draftKey(original)) ?? null
      data.drafts.set(original.id, saved)
      if (saved === null) return original
      const row = single(JSON.parse(saved))
      if (row.id !== original.id || row.date !== original.date || row.sample !== original.sample) throw new Error()
      return row
    } catch {
      data.unreadable.add(original.id)
      data.warnings.set(original.id, '无法读取本机草稿，当前显示原稿。')
      return original
    }
  })

  try {
    const revision = localStorage.getItem(localKey()) ?? null
    if (revision !== null) {
      const value = JSON.parse(revision)
      if (!Array.isArray(value.active) || !Array.isArray(value.bin)) throw new Error()
      const active = parseReports(value.active, { draft: true })
      const bin: Removed[] = value.bin.map(removed)
      const ids = new Set(originals.map(row => row.id))
      const weeks = new Set(originals.map(row => weekStart(row.date)))
      // A newly deployed original may have taken the same week. Keep both;
      // the local copy can be scheduled into another week via recovery.
      for (const report of active) {
        if (ids.has(report.id) || weeks.has(weekStart(report.date))) bin.unshift({ kind: 'conflict', report })
        else data.rows.push(report)
      }
      data.rows.sort(latestFirst)
      data.bin = bin
    }
    data.revision = revision
  } catch {
    data.storageError = '本机周报读取失败，已暂停本机周报管理，未覆盖存储内容。请检查浏览器存储后重试。'
  }
  return data
}

function write(key: string, expected: string | null | undefined, value: string | null) {
  if (expected === undefined) throw new Error('未能读取原有数据，无法安全保存。')
  let current
  try { current = localStorage.getItem(key) ?? null }
  catch { throw new Error('无法读取本机数据，请检查浏览器存储。') }
  if (current !== expected) throw new Error('本机数据已在其他页面发生变化，请先备份本期再刷新。')
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch { throw new Error('本机保存失败，请检查浏览器存储权限和剩余空间。') }
}

// A single localStorage write moves a local report between active and removed.
// Do not include any original, preview file or unrelated v1 draft.
export function commitLocal(data: Dataset, rows: Report[], bin = data.bin): Dataset {
  if (data.imported || data.storageError) throw new Error(data.storageError || '导入预览不保存到本机。')
  const active = rows.filter(row => isLocal(data, row))
  const revision = JSON.stringify({ active, bin })
  write(localKey(), data.revision, revision)
  const warnings = new Map(data.warnings)
  for (const row of active) warnings.delete(row.id)
  return { ...data, revision, warnings, rows: rows.slice().sort(latestFirst), bin }
}

export function editDataset(data: Dataset, original: Report, next: Report | undefined, temporary: boolean): Dataset {
  const warnings = new Map(data.warnings)
  const rows = data.rows.map(row => row.id === original.id ? next ?? original : row)
  if (temporary || data.imported) return { ...data, rows }
  try {
    if (isLocal(data, original)) return commitLocal(data, rows)
    // A failed read must never turn into a silent overwrite of the damaged draft.
    if (next && data.unreadable.has(original.id)) throw new Error('无法读取本机草稿。')
    const value = next ? JSON.stringify(next) : null
    write(draftKey(original), data.drafts.get(original.id), value)
    const drafts = new Map(data.drafts).set(original.id, value)
    warnings.delete(original.id)
    const unreadable = new Set(data.unreadable)
    unreadable.delete(original.id)
    return { ...data, warnings, rows, drafts, unreadable }
  } catch (error) {
    warnings.set(original.id, (error as Error).message + (next ? ' 本次修改未保存，请在离开前下载本期 JSON。' : ' 未能清除本机草稿。'))
    return { ...data, warnings, rows: next ? rows : data.rows }
  }
}

export function validationMessage(report: Report) {
  try {
    parseReports(report)
    return ''
  } catch (error) {
    const message = (error as Error).message.replace(/^第 1 份周报 /, '').replaceAll('children', '子标题')
      .replace('annualPerformance', '年度绩效').replace('highlight', 'Highlight').replace('needhelp', 'Need Help')
      .replace('lowlight', 'Lowlight').replace('title', '标题').replace('text', '正文')
    return '导出前请补全：' + message
  }
}
