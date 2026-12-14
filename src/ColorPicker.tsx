import { ChevronDown } from 'lucide-react'
import { inks, styles, type Ink } from './inline'

export function inkClass(value?: Ink) {
  return value && 'color-' + value
}

// A native select works with a keyboard or a touch picker, including in narrow
// table cells. The letter and underline preview the chosen foreground color.
export function ColorPicker({ label, value, change }: {
  label: string, value?: Ink | 'mixed', change: (value?: Ink) => void
}) {
  return <label className="ink-picker" title={label}>
    <b aria-hidden="true" className={inkClass(value === 'mixed' ? undefined : value)}>A</b>
    <ChevronDown aria-hidden="true" />
    <select aria-label={label} value={value ?? ''} onChange={e => change(inks.find(key => key === e.target.value))}>
      {value === 'mixed' && <option disabled value="mixed">多种颜色</option>}
      <option value="">默认字色</option>
      {inks.map(key => <option key={key} value={key} className={inkClass(key)}>{styles.color[key]}</option>)}
    </select>
  </label>
}
