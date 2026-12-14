// Inline-only Markdown subset. No raw HTML, links, embeds or user-supplied CSS.
const markers = {
  strong: '**', em: '_', underline: '++', strike: '~~',
  yellow: '==', blue: '==[blue]', green: '==[green]', pink: '==[pink]', code: '`',
} as const
// These keys alone define the extra Markdown tags, CSS class names, editor
// controls and allowed title colors. Values are labels, never author CSS.
export const styles = {
  color: { red: '红色', orange: '橙色', green: '绿色', blue: '蓝色', purple: '紫色', gray: '灰色' },
  font: { sans: '黑体', serif: '宋体', kai: '楷体', mono: '等宽' },
  size: { small: '小号', large: '大号' },
} as const
export type Ink = keyof typeof styles.color
export const inks = Object.keys(styles.color) as Ink[]
export type Group = keyof typeof styles
type StyleMark = { [K in Group]: `${K}-${keyof typeof styles[K] & string}` }[Group]
export type Format = keyof typeof markers | StyleMark
export type Run = { text: string, marks: Format[] }
export const colors: Format[] = ['yellow', 'blue', 'green', 'pink']

// Background, foreground, family, and size are independent exclusive groups.
const tokens = new Map<string, { mark: Format, group: string, close: string }>()
const delimiters = new Map<Format, { start: string, end: string }>()
function register(mark: Format, group: string, start: string, end: string) {
  tokens.set(start, { mark, group, close: end })
  delimiters.set(mark, { start, end })
}
for (const mark of Object.keys(markers) as (keyof typeof markers)[]) {
  const background = colors.includes(mark)
  register(mark, background ? 'background' : mark, markers[mark], background ? '==' : markers[mark])
}
tokens.set('*', { mark: 'em', group: 'em', close: '*' })
for (const group of Object.keys(styles) as Group[]) {
  for (const value of Object.keys(styles[group])) {
    register(`${group}-${value}` as StyleMark, group, `[${group}=${value}]`, `[/${group}]`)
  }
}

// Pair delimiters before producing runs. Unclosed markers remain visible; nesting
// is bounded by the number of groups, and code keeps other markers literal.
export function inline(line: string): Run[] {
  const pieces = line.split(/(\\[\\*_+~`=\[]|\*\*|\*|_|\+\+|~~|`|==(?:\[(?:green|pink|blue)\])?|\[(?:\/(?:color|font|size)|(?:color|font|size)=[a-z]+)\])/g)
  const open: { i: number, mark: Format, group: string, close: string }[] = []
  const paired = new Map<number, Format>()
  pieces.forEach((token, i) => {
    if (!(i % 2)) return
    const top = open.at(-1)
    if (top && (top.close === token || (top.group === 'background' && pieces[top.i] === token))) {
      if (i !== top.i + 2 || pieces[top.i + 1]) {
        paired.set(top.i, top.mark)
        paired.set(i, top.mark)
      }
      open.pop()
      return
    }
    const opener = tokens.get(token)
    if (opener && top?.mark !== 'code' && !open.some(item => item.group === opener.group)) {
      open.push({ i, ...opener })
    }
  })

  const runs: Run[] = []
  const marks: Format[] = []
  let content = ''
  const flush = () => {
    if (content) runs.push({ text: content, marks: [...marks] })
    content = ''
  }
  pieces.forEach((token, i) => {
    const format = paired.get(i)
    if (!format) {
      content += i % 2 && token.startsWith('\\') ? token.slice(1) : token
      return
    }
    flush()
    if (marks.at(-1) === format) marks.pop()
    else marks.push(format)
  })
  flush()
  return runs
}

export function plain(source: string) {
  return source.split('\n').map(line => inline(line).map(run => run.text).join('')).join('\n')
}

export function markdown(runs: Run[]) {
  return runs.map(({ text, marks }) => {
    const start = marks.map(mark => delimiters.get(mark)!.start).join('')
    const end = marks.map(mark => delimiters.get(mark)!.end).reverse().join('')
    return start + text.replace(/[\\*_+~`=\[]/g, '\\$&') + end
  }).join('')
}
