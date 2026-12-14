import { createContext, useContext, useId, useState, type ReactNode } from 'react'
import { ChevronDown, ChevronRight, Clock3, List } from 'lucide-react'

const panels = {
  directory: { title: '本期目录', Icon: List },
  recent: { title: '往期周报', Icon: Clock3 },
}
type Panel = keyof typeof panels
type Panels = Record<Panel, [boolean, (open: boolean) => void]>
const Sidebar = createContext<(Panels & { showAll: () => void }) | null>(null)

// Keep view preferences across report and history changes, not in the report data.
export function SidebarProvider({ children, showAll }: { children: ReactNode, showAll: () => void }) {
  const directory = useState(true)
  const recent = useState(true)
  return <Sidebar value={{ directory, recent, showAll }}>{children}</Sidebar>
}

export function SidebarPanel({ name, children }: { name: Panel, children: ReactNode }) {
  const { title, Icon } = panels[name]
  const sidebar = useContext(Sidebar)!
  const [expanded, setExpanded] = sidebar[name]
  const id = useId()
  return <section className={'surface ' + name} aria-label={title}>
    <div className="panel-heading">
      <h2><button type="button" className="panel-toggle" aria-label={title} aria-expanded={expanded}
        aria-controls={id} title={(expanded ? '收起' : '展开') + title} onClick={() => setExpanded(!expanded)}>
        <Icon /><span>{title}</span><ChevronDown />
      </button></h2>
      {name === 'recent' && <a href="#history" onClick={sidebar.showAll}>全部<ChevronRight /></a>}
    </div>
    <div id={id} className={name + '-links'} hidden={!expanded}>{children}</div>
  </section>
}
