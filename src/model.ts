import { inks, plain, type Ink } from './inline.ts'
import { parseTable, type TableBlock, type TableCell } from './table.ts'

export type Block = TableCell | TableBlock | { type: 'image', url: string, caption: string }
export type Entry = { title: string, titleColor?: Ink, content: Block[], children?: Entry[] }
export const maxChildDepth = 3
export type SectionKey = 'highlight' | 'lowlight' | 'needhelp'
export type Report = {
  id: string
  date: string
  title: string
  titleColor?: Ink
  sectionColors?: Partial<Record<SectionKey | 'annual', Ink>>
  department: string
  author: string
  sample: boolean
  highlight: Entry[]
  lowlight: Entry[]
  needhelp: Entry[]
  annualPerformance: string | { content: Block[] }
}

export function localDay(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear().toString().padStart(4, '0')}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

// Keep local calendar labels, but do arithmetic in UTC to avoid daylight-saving jumps.
const DAY = 86_400_000

export function addDays(day: string, n: number): string {
  return new Date(Date.parse(day) + n * DAY).toISOString().slice(0, 10)
}

export function weekStart(day: string): string {
  return addDays(day, 1 - (new Date(day).getUTCDay() || 7))
}

export function weekNumber(day: string): number {
  const thursday = addDays(weekStart(day), 3)
  const first = thursday.slice(0, 4) + '-01-01'
  return 1 + Math.floor((Date.parse(thursday) - Date.parse(first)) / (7 * DAY))
}

// Reserve the last four-digit year for weeks and months that cross December.
export function isDay(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    value >= '0001-01-01' && value <= '9998-12-31' &&
    Number.isFinite(Date.parse(value)) && addDays(value, 0) === value
}

function validDay(value: unknown, label: string): string {
  if (!isDay(value)) {
    throw new Error(`${label} 需要有效日期，格式为 YYYY-MM-DD`)
  }
  return value
}

export function imagePath(value: unknown, label: string): string {
  const path = typeof value === 'string' ? value.trim() : ''
  const badUrl = new Error(`${label} 需要相对路径或 HTTP(S) 图片地址`)
  if (!path || /[\u0000-\u001f\\]|^\/\//.test(path)) throw badUrl
  if (/^[a-z][\w+.-]*:/i.test(path) && !/^https?:\/\/[^/]/i.test(path)) throw badUrl
  try {
    new URL(path, 'https://example.invalid/')
  } catch {
    throw badUrl
  }
  return path
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function textField(raw: unknown, label: string, optional = false): string {
  if (optional && raw === undefined) return ''
  if (typeof raw !== 'string' || (!optional && !raw.trim())) throw new Error(`${label} 需要文本且不能为空`)
  return raw.trim()
}

function parseBlock(value: unknown, label: string, draft: boolean): Block {
  if (typeof value === 'string') return { type: 'text', text: textField(value, label) }
  if (isRecord(value)) {
    if (value.type === 'text' || value.type === 'markdown') {
      if (draft && typeof value.text === 'string') return { type: value.type, text: value.text }
      return { type: value.type, text: textField(value.text, label + ' ' + value.type + '.text') }
    }
    if (value.type === 'table') return parseTable(value, label, draft)
    if (value.type === 'image') return {
      type: 'image',
      url: imagePath(value.url, label + ' url'),
      caption: textField(value.caption, label + ' caption', true),
    }
  }
  throw new Error(label + ' 需要普通字符串或 type 为 text、markdown、image、table 的对象。富文本请写成 {"type":"markdown","text":"**重点**"}。')
}

function blocks(entry: Record<string, unknown>, path: string, draft: boolean): Block[] {
  const content: Block[] = []
  if (entry.content !== undefined) {
    if (!Array.isArray(entry.content)) throw new Error(path + ' content 需要数组')
    if ('text' in entry || 'images' in entry) throw new Error(path + ' 请勿同时填写 content 和 text、images')
    return entry.content.map((block, index) => parseBlock(block, path + ' 的第 ' + (index + 1) + ' 段', draft))
  } else {
    const { images = [] } = entry
    if (!Array.isArray(images)) throw new Error(path + ' images 需要数组')
    const text = textField(entry.text, path + ' text', true)
    if (text) content.push({ type: 'text', text })
    images.forEach((url, index) => content.push({
      type: 'image', url: imagePath(url, path + ' 的第 ' + (index + 1) + ' 张图片'), caption: '',
    }))
  }
  return content
}

function ink(value: unknown, path: string): Ink {
  const color = inks.find(key => key === value)
  if (!color) throw new Error(path + ' 只能为 ' + inks.join('、'))
  return color
}

function heading(row: Record<string, unknown>, path: string, draft: boolean) {
  const title = textField(row.title, path + ' title', draft)
  return row.titleColor === undefined ? { title } : { title, titleColor: ink(row.titleColor, path + ' titleColor') }
}

function sectionColors(value: unknown, path: string) {
  if (!isRecord(value)) throw new Error(path + ' 需要对象')
  const result: NonNullable<Report['sectionColors']> = {}
  for (const [key, color] of Object.entries(value)) {
    if (key !== 'highlight' && key !== 'lowlight' && key !== 'needhelp' && key !== 'annual') {
      throw new Error(path + ' 中的栏目名无效')
    }
    result[key] = ink(color, path + '.' + key)
  }
  return result
}

function section(value: unknown, label: string, draft: boolean, depth = 0): Entry[] {
  if (!Array.isArray(value)) throw new Error(label + ' 需要数组，无内容时请填写 []')
  if (value.length && depth > maxChildDepth) throw new Error(label + ' 每条事项下最多允许三级子标题')
  return value.map((entry, i) => {
    const path = label + ' 第 ' + (i + 1) + ' 条'
    if (!isRecord(entry)) throw new Error(path + ' 需要对象')
    const title = heading(entry, path, draft)
    const content = blocks(entry, path, draft)
    const children = entry.children === undefined ? [] : section(entry.children, path + ' children', draft, depth + 1)
    if (children.length) return { ...title, content, children }
    if (!content.length && !draft) throw new Error(path + ' 至少需要一段文字、一张图片或一张表格')
    return { ...title, content }
  })
}

function performance(value: unknown, path: string, draft: boolean): Report['annualPerformance'] {
  if (typeof value === 'string') return imagePath(value, path)
  const entry = Array.isArray(value) ? { content: value } : value
  if (!isRecord(entry)) throw new Error(path + ' 需要图片地址或图文内容')
  const content = blocks(entry, path, draft)
  if (!content.length && !draft) throw new Error(path + ' 至少需要一段文字、一张图片或一张表格')
  return { content }
}

export function annualBlocks(report: Report): Block[] {
  const value = report.annualPerformance
  return typeof value === 'string' ? [{ type: 'image', url: value, caption: '' }] : value.content
}

// Only a local, unfinished draft may have blank titles or text. Image URLs,
// dates, depth and other invariants are checked even when restoring a draft.
export function parseReports(value: unknown, { draft = false } = {}): Report[] {
  const rows = isRecord(value) && 'reports' in value ? value.reports : Array.isArray(value) ? value : [value]
  if (!Array.isArray(rows)) throw new Error('reports 需要周报数组')
  const ids = new Set<string>()
  const weeks = new Set<string>()

  const reports = rows.map((row, index): Report => {
    const label = `第 ${index + 1} 份周报`
    if (!isRecord(row)) throw new Error(`${label} 需要对象`)
    const date = validDay(row.date, label + ' date')
    const monday = weekStart(date)
    if (weeks.has(monday)) throw new Error(`${label} 与前面的周报落在同一周，每周只可有一份周报`)
    weeks.add(monday)

    const id = row.id === undefined ? date : textField(row.id, label + ' id')
    if (/[\ud800-\udfff]/u.test(id)) throw new Error(label + ' 的 id 含有损坏的字符')
    if (ids.has(id)) throw new Error(`${label} 的 id 与前面的周报重复`)
    ids.add(id)
    const { sample = false } = row
    if (typeof sample !== 'boolean') throw new Error(`${label} 的 sample 只能为 true 或 false`)

    return {
      id, date, sample,
      ...heading(row, label, draft),
      ...(row.sectionColors !== undefined && { sectionColors: sectionColors(row.sectionColors, label + ' sectionColors') }),
      department: textField(row.department, label + ' department', true),
      author: textField(row.author, label + ' author', true),
      highlight: section(row.highlight, label + ' highlight', draft),
      lowlight: section(row.lowlight, label + ' lowlight', draft),
      needhelp: section(row.needhelp, label + ' needhelp', draft),
      annualPerformance: performance(row.annualPerformance, label + ' annualPerformance', draft),
    }
  })
  return reports.sort((a, b) => b.date.localeCompare(a.date))
}

export function searchReports(reports: Report[], query: string): Report[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return reports
  const matches = (text: string) => text.toLowerCase().includes(needle)
  const keys: SectionKey[] = ['highlight', 'lowlight', 'needhelp']
  const hasText = (block: TableCell) => matches(block.type === 'markdown' ? plain(block.text) : block.text)
  const hasContent = (content: Block[]) => content.some(block => {
    if (block.type === 'image') return matches(block.caption)
    if (block.type === 'table') return matches(block.caption) || block.rows.some(row => row.some(hasText))
    return hasText(block)
  })
  const hasEntry = (entry: Entry): boolean => matches(entry.title) || hasContent(entry.content) || !!entry.children?.some(hasEntry)
  return reports.filter(r => [r.date, r.title, r.department, r.author].some(matches) ||
    keys.some(key => r[key].length && (matches(key) || r[key].some(hasEntry))) ||
    hasContent(annualBlocks(r)))
}
