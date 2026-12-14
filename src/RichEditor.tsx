import { useLayoutEffect, useRef, useState } from 'react'
import { Bold, Code2, Eraser, Italic, Strikethrough, Underline } from 'lucide-react'
import { Schema, Slice, type Mark, type MarkSpec, type Node } from 'prosemirror-model'
import { EditorState, type Command } from 'prosemirror-state'
import { EditorView } from 'prosemirror-view'
import { baseKeymap, splitBlock, toggleMark } from 'prosemirror-commands'
import { closeHistory, history, redo, undo } from 'prosemirror-history'
import { keymap } from 'prosemirror-keymap'
import 'prosemirror-view/style/prosemirror.css'
import { inline, markdown, styles, type Format, type Group, type Ink, type Run } from './inline'
import { ColorPicker } from './ColorPicker'
import { Formatted } from './Formatted'
import type { Block } from './model'

type Paragraph = Extract<Block, { type: 'text' | 'markdown' }>
const formats = [
  ['strong', '加粗', Bold], ['em', '斜体', Italic], ['underline', '下划线', Underline],
  ['strike', '删除线', Strikethrough], ['code', '行内代码', Code2],
] as const
const highlights = [['yellow', '黄'], ['green', '绿'], ['blue', '蓝'], ['pink', '粉']] as const

function tag(name: string): MarkSpec {
  return { parseDOM: [{ tag: name }], toDOM: () => [name, 0] }
}

function background(color: Format): MarkSpec {
  const cls = 'ink-' + color
  return { group: 'background', excludes: 'background', parseDOM: [{ tag: 'mark.' + cls }], toDOM: () => ['mark', { class: cls }, 0] }
}

const groups = Object.keys(styles) as Group[]
const styleMarks: Record<string, MarkSpec> = {}
for (const group of groups) {
  for (const value of Object.keys(styles[group])) {
    const cls = group + '-' + value
    styleMarks[cls] = {
      group, excludes: group, parseDOM: [{ tag: 'span.' + cls }],
      toDOM: () => ['span', { class: cls }, 0],
    }
  }
}

// Only text nodes with known marks can reach the report. Pasted HTML and
// arbitrary styles/URLs are never used. Each paragraph block owns its history.
const schema: Schema = new Schema({
  nodes: {
    doc: { content: 'paragraph+' },
    paragraph: { content: 'text*', parseDOM: [{ tag: 'div' }], toDOM: () => ['div', 0] },
    text: { inline: true },
  },
  marks: {
    strong: tag('strong'), em: tag('em'), underline: tag('u'), strike: tag('s'),
    yellow: background('yellow'), green: background('green'), blue: background('blue'), pink: background('pink'),
    ...styleMarks, code: tag('code'),
  },
})

function documentFrom(source: string) {
  return schema.node('doc', null, source.split(/\r?\n/).map(line =>
    schema.node('paragraph', null, inline(line).map(run =>
      schema.text(run.text, run.marks.map(mark => schema.mark(mark)))))))
}

function serialize(doc: Node) {
  const lines: string[] = []
  doc.forEach(paragraph => {
    const runs: Run[] = []
    paragraph.forEach(node => runs.push({
      text: node.text || '', marks: node.marks.map(mark => mark.type.name as Format),
    }))
    lines.push(markdown(runs))
  })
  return lines.join('\n')
}

const bindings = {
  'Mod-b': toggleMark(schema.marks.strong), 'Mod-i': toggleMark(schema.marks.em),
  'Mod-u': toggleMark(schema.marks.underline), 'Shift-Enter': splitBlock,
  'Mod-z': undo, 'Mod-Shift-z': redo, 'Mod-y': redo,
}
const clear: Command = ({ tr, selection }, dispatch) => {
  dispatch?.(tr.removeMark(selection.from, selection.to).setStoredMarks([]))
  return true
}

// A select applies a value (even to a mixed selection) or resets just its
// own group. Keep the cursor's stored marks and the selection history intact.
function applyStyle(group: Group, value?: string): Command {
  return ({ tr, selection: { empty, from, to } }, dispatch) => {
    if (value) {
      const mark = schema.mark(group + '-' + value)
      if (empty) tr.addStoredMark(mark)
      else tr.addMark(from, to, mark)
    } else {
      for (const key of Object.keys(styles[group])) {
        const mark = schema.marks[group + '-' + key]
        if (empty) tr.removeStoredMark(mark)
        else tr.removeMark(from, to, mark)
      }
    }
    dispatch?.(tr)
    return true
  }
}

function selected(state?: EditorState) {
  const marks = new Set<string>()
  const choice: Partial<Record<Group, string>> = {}
  function include(set: readonly Mark[]) {
    for (const mark of set) marks.add(mark.type.name)
    for (const group of groups) {
      const active = set.find(mark => mark.type.spec.group === group)
      const value = active ? active.type.name.slice(group.length + 1) : ''
      choice[group] = choice[group] === undefined || choice[group] === value ? value : 'mixed'
    }
  }
  if (state) {
    const { empty, from, to, $from } = state.selection
    if (empty) include(state.storedMarks || $from.marks())
    else state.doc.nodesBetween(from, to, node => { if (node.isText) include(node.marks) })
  }
  return { marks, choice }
}

function richSource(block: Paragraph) {
  return block.type === 'markdown' ? block.text : markdown([{ text: block.text, marks: [] }])
}

export function RichEditor({ block, change }: { block: Paragraph, change: (value: Paragraph) => void }) {
  const [source, setSource] = useState(false)
  const [{ marks, choice }, setMarks] = useState(() => selected())
  const host = useRef<HTMLDivElement>(null)
  const editor = useRef<EditorView | null>(null)
  const previousState = useRef<EditorState | null>(null)
  const notify = useRef(change)
  const initial = useRef(block)
  notify.current = change
  initial.current = block

  useLayoutEffect(() => {
    if (source) return
    // Inspecting Markdown should not discard the selection or undo stack.
    // A changed source becomes one undoable edit when returning to rich text.
    const doc = documentFrom(richSource(initial.current))
    const previous = previousState.current
    const state = previous ?? EditorState.create({ doc, plugins: [history(), keymap(bindings), keymap(baseKeymap)] })
    const view = new EditorView(host.current!, {
      state: state.doc.eq(doc) ? state : state.apply(closeHistory(state.tr.replaceWith(0, state.doc.content.size, doc.content))),
      attributes: { role: 'textbox', 'aria-label': '正文', 'aria-multiline': 'true', class: 'rich-text' },
      handleDOMEvents: {
        paste(view, event) {
          event.preventDefault()
          const text = event.clipboardData?.getData('text/plain')
          if (text) view.dispatch(view.state.tr.replaceSelection(Slice.maxOpen(documentFrom(text).content)).scrollIntoView())
          return true
        },
        drop(_view, event) { event.preventDefault(); return true },
      },
      dispatchTransaction(tr) {
        const next = view.state.apply(tr)
        view.updateState(next)
        setMarks(selected(next))
        if (tr.docChanged) notify.current({ type: 'markdown', text: serialize(next.doc) })
      },
    })
    editor.current = view
    setMarks(selected(view.state))
    previousState.current = null
    return () => {
      previousState.current = view.state
      editor.current = null
      view.destroy()
    }
  }, [source])

  function run(command: Command) {
    const view = editor.current
    if (!view) return
    command(view.state, view.dispatch, view)
    view.focus()
  }

  function stylePicker(group: 'font' | 'size', label: string, placeholder: string) {
    return <select className="style-picker" aria-label={label} title={label} value={choice[group] ?? ''}
      onChange={e => run(applyStyle(group, e.target.value))}>
      {choice[group] === 'mixed' && <option disabled value="mixed">多种{label}</option>}
      <option value="">{placeholder}</option>
      {Object.entries(styles[group]).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
    </select>
  }

  return <div className="editor">
    <div className="format-tools" role="group" aria-label="文字格式"
      onMouseDown={e => { if ((e.target as Element).closest('button')) e.preventDefault() }}>
      {!source && <>
        {stylePicker('font', '字体', '系统字体')}
        {stylePicker('size', '字号', '标准')}
        <ColorPicker label="文字颜色" value={(choice.color || undefined) as Ink | 'mixed' | undefined}
          change={color => run(applyStyle('color', color))} />
        {formats.map(([format, label, Icon]) => <button key={format} aria-label={label} title={label}
          aria-pressed={marks.has(format)} onClick={() => run(toggleMark(schema.marks[format]))}><Icon /></button>)}
        <span className="tool-divider" />
        {highlights.map(([format, color]) => <button key={format} aria-label={color + '色高亮'} title={color + '色高亮'}
          aria-pressed={marks.has(format)} onClick={() => run(toggleMark(schema.marks[format]))}>
          <span className={'swatch ink-' + format} /></button>)}
        <button aria-label="清除格式" title="清除格式" onClick={() => run(clear)}><Eraser /></button>
      </>}
      <button className="source-mode" aria-pressed={source} onClick={() => setSource(!source)}>
        {source ? '返回富文本' : 'Markdown'}
      </button>
    </div>
    {source ? <>
      <textarea aria-label="Markdown 源码" value={richSource(block)} autoFocus
        onChange={e => change({ type: 'markdown', text: e.target.value })} />
      <small>**加粗**　_斜体_　++下划线++　~~删除线~~　==高亮==　==[blue]蓝底==<br />
        [color=red]红字[/color]　[font=serif]宋体[/font]　[size=large]大号[/size]</small>
      <div className="md-preview"><Formatted text={block.type === 'markdown' ? block.text : richSource(block)} /></div>
    </> : <div ref={host} />}
  </div>
}
