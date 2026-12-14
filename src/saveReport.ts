import { editDataset, validationMessage, type Dataset } from './drafts.ts'
import type { Report } from './model.ts'

export function downloadReportJSON(report: Report) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json;charset=utf-8' }))
  try {
    const link = document.createElement('a')
    link.href = url
    link.download = report.title + '-' + report.date + (report.sample ? '-示例' : '') + '.json'
    link.click()
  } finally { setTimeout(() => URL.revokeObjectURL(url), 10000) }
}

// An anchor click only requests a download. Only the exact revision the user
// confirms is on disk can clear the guard; further edits are a new object.
export function previewChanged(file: Dataset | undefined, confirmed: Map<string, Report>) {
  return !!file?.imported && file.rows.some((row, index) =>
    row !== file.originals[index] && confirmed.get(row.id) !== row)
}

export function saveReport(data: Dataset, report: Report, download = downloadReportJSON) {
  if (!data.rows.includes(report)) return { data, ok: false, message: '本期已发生变化，请检查后重试。' }
  const invalid = validationMessage(report)
  if (invalid) return { data, ok: false, message: invalid.replace(/^导出前/, '保存前') }
  if (data.imported) {
    try {
      download(report)
      return { data, ok: true, message: '已发起本期 JSON 下载，请确认文件已保存。' }
    } catch {
      return { data, ok: false, message: '无法下载本期 JSON，请检查浏览器的下载权限。' }
    }
  }
  const original = data.originals.find(row => row.id === report.id)
  if (original === report) {
    const warning = data.warnings.get(report.id)
    return { data, ok: !warning, message: warning || '与原稿一致，没有需要保存的修改。' }
  }
  // Retry the same revision-checked write as autosave. A quota error or
  // stale tab leaves the current editor intact and must not report success.
  const next = editDataset(data, original ?? report, report, false)
  const warning = next.warnings.get(report.id)
  return { data: next, ok: !warning, message: warning || (original ? '已保存到本机草稿，未覆盖原稿。' : '本期已保存在此浏览器。') }
}
