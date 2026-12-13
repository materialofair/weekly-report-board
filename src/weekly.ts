import { addDays, weekNumber, weekStart, type Report } from './model'

export const short = (d: string) => d.slice(5).replace('-', '.')
export const full = (d: string) => d.replaceAll('-', '.')
export const issue = (date: string) => addDays(weekStart(date), 3).slice(0, 4) + ' 年 第 ' + weekNumber(date) + ' 周'
export const keyOf = (report: Report) => '#week/' + weekStart(report.date)

export function period(date: string) {
  const start = weekStart(date)
  const end = addDays(start, 6)
  return full(start) + ' – ' + (start.slice(0, 4) === end.slice(0, 4) ? short(end) : full(end))
}

export function selection(hash: string, reports: Report[], today: string) {
  const current = reports.find(row => weekStart(row.date) === weekStart(today))
  if (hash === '#today') return reports.find(row => row.date === today)
  if (hash === '#current') return current
  if (hash.startsWith('#week/')) return reports.find(row => keyOf(row) === hash)
  return current ?? reports.find(row => row.date <= today) ?? reports[0]
}
