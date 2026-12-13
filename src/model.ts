export type Block = { type: 'text', text: string } | { type: 'image', url: string, caption: string }
export type Entry = {
  title: string
  content: Block[]
  topic?: string
  status?: 'pending' | 'progress' | 'resolved' | 'unknown'
  due?: string
}
export type SectionKey = 'highlight' | 'lowlight' | 'needhelp'
type Measure = { name: string, actual: number, unit: string }
export type Metric = Measure & {
  target?: number
  direction?: 'higher' | 'lower'
  aggregate?: 'sum'
  source?: { section: SectionKey, item: number }
}
export type Report = {
  id: string
  date: string
  title: string
  department: string
  author: string
  sample: boolean
  highlight: Entry[]
  lowlight: Entry[]
  needhelp: Entry[]
  metrics?: Metric[]
  annualProgress?: Measure & { target: number }
  annualPerformance: string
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

function imagePath(value: unknown, label: string): string {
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

function parseBlock(value: unknown, label: string): Block {
  if (typeof value === 'string') return { type: 'text', text: textField(value, label) }
  if (isRecord(value)) {
    if (value.type === 'text') return { type: 'text', text: textField(value.text, label + ' text') }
    if (value.type === 'image') return {
      type: 'image',
      url: imagePath(value.url, label + ' url'),
      caption: textField(value.caption, label + ' caption', true),
    }
  }
  throw new Error(label + ' 需要文本或图片内容')
}

function section(value: unknown, label: string): Entry[] {
  if (!Array.isArray(value)) throw new Error(label + ' 需要数组，无内容时请填写 []')
  return value.map((entry, i) => {
    const path = label + ' 第 ' + (i + 1) + ' 条'
    if (!isRecord(entry)) throw new Error(path + ' 需要对象')
    const title = textField(entry.title, path + ' title')
    let content: Block[] = []
    if (entry.content !== undefined) {
      if (!Array.isArray(entry.content)) throw new Error(path + ' content 需要数组')
      if ('text' in entry || 'images' in entry) throw new Error(path + ' 请勿同时填写 content 和 text、images')
      content = entry.content.map((block, index) => parseBlock(block, path + ' 的第 ' + (index + 1) + ' 段'))
    } else {
      const { images = [] } = entry
      if (!Array.isArray(images)) throw new Error(path + ' images 需要数组')
      const text = textField(entry.text, path + ' text', true)
      if (text) content.push({ type: 'text', text })
      images.forEach((url, index) => content.push({
        type: 'image', url: imagePath(url, path + ' 的第 ' + (index + 1) + ' 张图片'), caption: '',
      }))
    }
    if (!content.length) throw new Error(path + ' 至少需要一段文字或一张图片')
    const result: Entry = { title, content }
    if (entry.topic !== undefined) result.topic = textField(entry.topic, path + ' topic')
    if (entry.due !== undefined) result.due = validDay(entry.due, path + ' due')
    const { status } = entry
    if (status !== undefined) {
      if (status !== 'pending' && status !== 'progress' && status !== 'resolved' && status !== 'unknown') {
        throw new Error(path + ' status 只能为 pending、progress、resolved 或 unknown')
      }
      result.status = status
    }
    return result
  })
}

function numberField(raw: unknown, label: string): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) throw new Error(label + ' 需要有限数值')
  return raw
}

function measure(value: Record<string, unknown>, label: string): Measure {
  return {
    name: textField(value.name, label + ' name'),
    actual: numberField(value.actual, label + ' actual'),
    unit: textField(value.unit, label + ' unit'),
  }
}

function parseMetrics(value: unknown, report: Report, label: string): Metric[] {
  if (!Array.isArray(value)) throw new Error(label + ' 需要数组')
  const names = new Set<string>()
  return value.map((row, index) => {
    const path = label + ' 第 ' + (index + 1) + ' 项'
    if (!isRecord(row)) throw new Error(path + ' 需要对象')
    const metric: Metric = measure(row, path)
    if (names.has(metric.name)) throw new Error(path + ' name 与本期其他指标重复')
    names.add(metric.name)
    if (row.target !== undefined) metric.target = numberField(row.target, path + ' target')
    if (row.direction !== undefined) {
      if (row.direction !== 'higher' && row.direction !== 'lower') throw new Error(path + ' direction 只能为 higher 或 lower')
      metric.direction = row.direction
    }
    if (row.aggregate !== undefined) {
      if (row.aggregate !== 'sum') throw new Error(path + ' aggregate 只能为 sum')
      metric.aggregate = row.aggregate
    }
    if (row.source !== undefined) {
      if (!isRecord(row.source)) throw new Error(path + ' source 需要对象')
      const { section, item } = row.source
      if (section !== 'highlight' && section !== 'lowlight' && section !== 'needhelp') {
        throw new Error(path + ' source.section 需要有效栏目')
      }
      if (typeof item !== 'number' || !Number.isInteger(item) || item < 1 || item > report[section].length) {
        throw new Error(path + ' source.item 需要该栏目中从 1 开始的条目序号')
      }
      metric.source = { section, item }
    }
    return metric
  })
}

export function parseReports(value: unknown): Report[] {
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

    const report: Report = {
      id, date, sample,
      title: textField(row.title, label + ' title'),
      department: textField(row.department, label + ' department', true),
      author: textField(row.author, label + ' author', true),
      highlight: section(row.highlight, label + ' highlight'),
      lowlight: section(row.lowlight, label + ' lowlight'),
      needhelp: section(row.needhelp, label + ' needhelp'),
      annualPerformance: imagePath(row.annualPerformance, label + ' annualPerformance'),
    }
    if (row.metrics !== undefined) report.metrics = parseMetrics(row.metrics, report, label + ' metrics')
    if (row.annualProgress !== undefined) {
      const path = label + ' annualProgress'
      if (!isRecord(row.annualProgress)) throw new Error(path + ' 需要对象')
      const target = numberField(row.annualProgress.target, path + ' target')
      if (target <= 0) throw new Error(path + ' target 必须大于零')
      report.annualProgress = { ...measure(row.annualProgress, path), target }
    }
    return report
  })
  return reports.sort((a, b) => b.date.localeCompare(a.date))
}

export function searchReports(reports: Report[], query: string): Report[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return reports
  const matches = (text: string) => text.toLowerCase().includes(needle)
  const keys: SectionKey[] = ['highlight', 'lowlight', 'needhelp']
  return reports.filter(r => [r.date, r.title, r.department, r.author].some(matches) ||
    keys.some(key => r[key].some(entry => matches(key) || matches(entry.title) ||
      entry.content.some(block => matches(block.type === 'text' ? block.text : block.caption)))))
}
