// Inline-only Markdown subset. No raw HTML, links, embeds or user-supplied CSS.
const markers = {
  strong: '**', em: '_', underline: '++', strike: '~~',
  yellow: '==', blue: '==[blue]', green: '==[green]', pink: '==[pink]', code: '`',
} as const
export type Format = keyof typeof markers
export type Run = { text: string, marks: Format[] }
export const colors: Format[] = ['yellow', 'blue', 'green', 'pink']
const delimiters = new Map<string, Format>(Object.entries(markers).map(([key, value]) => [value, key as Format]))
delimiters.set('*', 'em')

// Pair delimiters before producing runs. Unclosed markers remain visible; nesting
// is limited to one of each mark, including at most one background color.
export function inline(line: string): Run[] {
  const tokens = line.split(/(\\[\\*_+~`=\[]|\*\*|\*|_|\+\+|~~|`|==(?:\[(?:green|pink|blue)\])?)/g)
  const open: number[] = []
  const paired = new Map<number, Format>()
  tokens.forEach((token, i) => {
    const format = delimiters.get(token)
    if (!format) return
    const top = open.at(-1)
    if (top !== undefined) {
      const active = delimiters.get(tokens[top])!
      if (tokens[top] === token || (colors.includes(active) && token === '==')) {
        if (i !== top + 2 || tokens[top + 1]) {
          paired.set(top, active)
          paired.set(i, active)
        }
        open.pop()
        return
      }
      if (active === 'code') return
    }
    if (!open.some(j => {
      const active = delimiters.get(tokens[j])!
      return active === format || (colors.includes(active) && colors.includes(format))
    })) open.push(i)
  })

  const runs: Run[] = []
  const marks: Format[] = []
  let content = ''
  const flush = () => {
    if (content) runs.push({ text: content, marks: [...marks] })
    content = ''
  }
  tokens.forEach((token, i) => {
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
    const start = marks.map(mark => markers[mark]).join('')
    const end = marks.map(mark => colors.includes(mark) ? '==' : markers[mark]).reverse().join('')
    return start + text.replace(/[\\*_+~`=\[]/g, '\\$&') + end
  }).join('')
}
