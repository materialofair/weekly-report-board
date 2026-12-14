import { Fragment, type ReactNode } from 'react'
import { colors, inline, type Run } from './inline'

function Styled({ run }: { run: Run }) {
  return run.marks.reduceRight<ReactNode>((text, mark) => {
    switch (mark) {
      case 'strong': return <strong>{text}</strong>
      case 'em': return <em>{text}</em>
      case 'underline': return <u>{text}</u>
      case 'strike': return <s>{text}</s>
      case 'code': return <code>{text}</code>
      default: return colors.includes(mark)
        ? <mark className={'ink-' + mark}>{text}</mark>
        : <span className={mark}>{text}</span>
    }
  }, run.text)
}

// Content remains React text. Never pass author input to an HTML interpreter.
export function Formatted({ text }: { text: string }) {
  return <p className="rich-text">{text.split('\n').map((line, i) => <Fragment key={i}>
    {i > 0 && '\n'}{inline(line).map((run, j) => <Styled key={j} run={run} />)}
  </Fragment>)}</p>
}
