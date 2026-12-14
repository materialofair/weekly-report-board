import { useLayoutEffect, useRef, useState } from 'react'
import { Bold, Code2, Eraser, Italic, Strikethrough, Underline } from 'lucide-react'
import { Schema, Slice, type MarkSpec, type Node } from 'prosemirror-model'
import { EditorState, type Command } from 'prosemirror-state'
import { EditorView } from 'prosemirror-view'
import { baseKeymap, splitBlock, toggleMark } from 'prosemirror-commands'
import { history, redo, undo } from 'prosemirror-history'
import { keymap } from 'prosemirror-keymap'
import 'prosemirror-view/style/prosemirror.css'
import { inline, markdown, type Format, type Run } from './inline'
import { Formatted } from './Formatted'
import type { Block } from './model'

type Paragraph = Exclude<Block, { type: 'image' }>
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
  return { group: 'color', excludes: 'color', parseDOM: [{ tag: 'mark.' + cls }], toDOM: () => ['mark', { class: cls }, 0] }
}

// Only text nodes with known marks can reach the report. Pasted HTML and
// arbitrary styles/URLs are never used. Each paragraph block owns its history.
const schema = new Schema({
  nodes: {
    doc: { content: 'paragraph+' },
    paragraph: { content: 'text*', parseDOM: [{ tag: 'div' }], toDOM: () => ['div', 0] },
    text: { inline: true },
  },
  marks: {
    strong: tag('strong'), em: tag('em'), underline: tag('u'), strike: tag('s'),
    yellow: background('yellow'), green: background('green'), blue: background('blue'), pink: background('pink'),
    code: tag('code'),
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

function selected(state: EditorState) {
  const { empty, from, to, $from } = state.selection
  return Object.keys(schema.marks).filter(name => {
    const mark = schema.marks[name as Format]
    return empty ? mark.isInSet(state.storedMarks || $from.marks()) : state.doc.rangeHasMark(from, to, mark)
  })
}

function richSource(block: Paragraph) {
  return block.type === 'markdown' ? block.text : markdown([{ text: block.text, marks: [] }])
}

export function RichEditor({ block, change }: { block: Paragraph, change: (value: Paragraph) => void }) {
  const [source, setSource] = useState(false)
  const [marks, setMarks] = useState<string[]>([])
  const host = useRef<HTMLDivElement>(null)
  const editor = useRef<EditorView | null>(null)
  const notify = useRef(change)
  const initial = useRef(block)
  notify.current = change
  initial.current = block

  useLayoutEffect(() => {
    if (source) return
    const view = new EditorView(host.current!, {
      state: EditorState.create({
        doc: documentFrom(richSource(initial.current)),
        plugins: [history(), keymap(bindings), keymap(baseKeymap)],
      }),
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
    return () => { editor.current = null; view.destroy() }
  }, [source])

  function run(command: Command) {
    const view = editor.current
    if (!view) return
    command(view.state, view.dispatch, view)
    view.focus()
  }

  return <div className="editor">
    <div className="format-tools" role="group" aria-label="文字格式" onMouseDown={e => e.preventDefault()}>
      {!source && <>
        {formats.map(([format, label, Icon]) => <button key={format} aria-label={label} title={label}
          aria-pressed={marks.includes(format)} onClick={() => run(toggleMark(schema.marks[format]))}><Icon /></button>)}
        <span className="tool-divider" />
        {highlights.map(([format, color]) => <button key={format} aria-label={color + '色高亮'} title={color + '色高亮'}
          aria-pressed={marks.includes(format)} onClick={() => run(toggleMark(schema.marks[format]))}>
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
      <small>**加粗**　_斜体_　++下划线++　~~删除线~~　==高亮==　==[blue]蓝色==</small>
      <div className="md-preview"><Formatted text={block.type === 'markdown' ? block.text : richSource(block)} /></div>
    </> : <div ref={host} />}
  </div>
}
