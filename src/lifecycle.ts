import { addDays, isDay, weekStart, type Report } from './model.ts'
import { commitLocal, draftKey, editDataset, isLocal, type Dataset, type Removed } from './drafts.ts'

export type Details = Pick<Report, 'date' | 'title' | 'department' | 'author'>
export type Saved = { data: Dataset, report: Report }
const newId = () => 'local-' + [...crypto.getRandomValues(new Uint32Array(4))].map(n => n.toString(16)).join('-')

export function occupied(rows: Report[], date: string, except?: string) {
  return rows.find(row => row.id !== except && weekStart(row.date) === weekStart(date))
}

export function freeDate(rows: Report[], from: string) {
  const weeks = new Set(rows.map(row => weekStart(row.date)))
  let date = from
  while (isDay(date) && weeks.has(weekStart(date))) date = addDays(date, 7)
  return isDay(date) ? date : ''
}

function checkDate(data: Dataset, date: string, except?: string) {
  if (!isDay(date)) throw new Error('请输入有效的报送日期。')
  const conflict = occupied(data.rows, date, except)
  if (conflict) throw new Error('该周已有「' + conflict.title + '」，请另选一周。')
}

export function createReport(data: Dataset, details: Details, copy?: Report): Saved {
  checkDate(data, details.date)
  const title = details.title.trim()
  if (!title) throw new Error('请填写周报标题。')
  const blank = { sample: false, highlight: [], lowlight: [], needhelp: [], annualPerformance: { content: [] } }
  const report = {
    ...(copy ? structuredClone(copy) : blank), id: newId(), date: details.date,
    title, department: details.department.trim(), author: details.author.trim(),
  }
  return { data: commitLocal(data, [...data.rows, report]), report }
}

export function moveReport(data: Dataset, target: Report, date: string): Saved {
  if (!isLocal(data, target) || !data.rows.includes(target)) throw new Error('原稿日期不可修改。')
  checkDate(data, date, target.id)
  const report = { ...target, date }
  return { data: commitLocal(data, data.rows.map(row => row === target ? report : row)), report }
}

export function removeReport(data: Dataset, target: Report): Dataset {
  const original = data.originals.find(row => row.id === target.id)
  if (original === target || !data.rows.includes(target)) throw new Error('不能删除原稿。')
  if (data.unreadable.has(target.id)) throw new Error('原草稿无法读取，已保留当前修改。请先下载本期 JSON。')
  if (!original) {
    return commitLocal(data, data.rows.filter(row => row !== target), [{ kind: 'local', report: target }, ...data.bin])
  }

  // The published draft uses the legacy per-revision key. Keep a durable
  // recovery copy before touching that key, even if the second write fails.
  const saved = commitLocal(data, data.rows, [{ kind: 'draft', report: target, sourceKey: draftKey(original) }, ...data.bin])
  return editDataset(saved, original, undefined, false)
}

export function restorableOriginal(data: Dataset, item: Removed) {
  if (item.kind !== 'draft') return
  return data.originals.find(row => row.id === item.report.id && row.date === item.report.date &&
    row.sample === item.report.sample && draftKey(row) === item.sourceKey && data.rows.includes(row) && !data.warnings.has(row.id))
}

export function recoverReport(data: Dataset, item: Removed, date = item.report.date): Saved {
  if (!data.bin.includes(item)) throw new Error('找不到要恢复的周报。')
  const bin = data.bin.filter(row => row !== item)
  const original = restorableOriginal(data, item)
  if (original && date === original.date) {
    const edited = editDataset(data, original, item.report, false)
    const warning = edited.warnings.get(original.id)
    if (warning) throw new Error(warning)
    try {
      return { data: commitLocal(edited, edited.rows, bin), report: item.report }
    } catch {
      // If cleanup fails after restoring the legacy key, keep both copies.
      edited.warnings.set(original.id, '草稿已恢复，但未能移出最近删除，已保留备份。')
      return { data: edited, report: item.report }
    }
  }
  checkDate(data, date)
  const id = data.rows.some(row => row.id === item.report.id) ? newId() : item.report.id
  const report = { ...item.report, id, date }
  return { data: commitLocal(data, [...data.rows, report], bin), report }
}
