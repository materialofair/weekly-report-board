import { parseReports, type Report } from './model.ts'

export type Dataset = {
  name: string
  rows: Report[]
  originals: Report[]
  warnings: Map<string, string>
}

// Namespace drafts by deployment and by the original report revision, so a
// fresh file at the same date never silently acquires another report's edits.
function draftKey(original: Report) {
  const json = JSON.stringify(original)
  let hash = 2166136261
  for (let i = 0; i < json.length; i++) hash = Math.imul(hash ^ json.charCodeAt(i), 16777619)
  return 'weekly-report:v1:' + JSON.stringify([location.pathname, original.id, original.date, hash])
}

export function dataset(rows: Report[], importedName?: string): Dataset {
  const warnings = new Map<string, string>()
  const originals = rows
  // Import is a temporary preview. Never restore/store a file behind the user's back.
  if (importedName !== undefined) return { rows, originals, warnings, name: importedName }
  const restored = originals.map(original => {
    try {
      const saved = localStorage.getItem(draftKey(original))
      if (!saved) return original
      const [row] = parseReports(JSON.parse(saved), { draft: true })
      if (row.id !== original.id || row.date !== original.date || row.sample !== original.sample) throw new Error()
      return row
    } catch {
      warnings.set(original.id, '无法读取本机草稿，当前显示原稿。')
      return original
    }
  })
  return { rows: restored, originals, warnings, name: 'reports.json' }
}

export function editDataset(data: Dataset, original: Report, next: Report | undefined, temporary: boolean): Dataset {
  const warnings = new Map(data.warnings)
  if (!temporary) {
    try {
      if (next) localStorage.setItem(draftKey(original), JSON.stringify(next))
      else localStorage.removeItem(draftKey(original))
      warnings.delete(original.id)
    } catch {
      warnings.set(original.id, next ? '草稿未能保存，请在离开前下载本期 JSON。' : '未能清除本机草稿，请检查浏览器设置。')
      if (!next) return { ...data, warnings }
    }
  }
  return { ...data, warnings, rows: data.rows.map(row => row.id === original.id ? next ?? original : row) }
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
