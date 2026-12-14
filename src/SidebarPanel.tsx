import { createContext, useContext, useId, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { ChevronDown, ChevronRight, Clock3, List, PanelRightClose, PanelRightOpen } from 'lucide-react'

const panels = {
  directory: { title: '本期目录', Icon: List },
  recent: { title: '往期周报', Icon: Clock3 },
}
type Panel = keyof typeof panels
type Panels = Record<Panel | 'rail', [boolean, (open: boolean) => void]>
const Sidebar = createContext<(Panels & { showAll: () => void }) | null>(null)

// Keep view preferences across report and history changes, not in the report data.
export function SidebarProvider({ children, showAll }: { children: ReactNode, showAll: () => void }) {
  const rail = useState(true)
  const directory = useState(true)
  const recent = useState(true)
  return <Sidebar value={{ rail, directory, recent, showAll }}>{children}</Sidebar>
}

export function ReportSidebar({ children }: { children: ReactNode }) {
  const [open, setOpen] = useContext(Sidebar)!.rail
  const id = useId()
  const anchor = useRef<{ node: Element, top: number } | null>(null)

  function toggle(event: MouseEvent<HTMLButtonElement>) {
    // Keep the reader at the same paragraph when wrapping and image sizes change.
    const chapters = event.currentTarget.closest('.board')?.querySelector('.chapters')
    const top = document.querySelector('.topbar')!.getBoundingClientRect().bottom + 20
    const parts = chapters?.querySelectorAll('.chapter, .item, .subentry, .ordered-block, .figures, p, table')
    const node = parts && Array.from(parts).findLast(part => part.getBoundingClientRect().top <= top)
    if (node) anchor.current = { node, top: node.getBoundingClientRect().top }
    setOpen(!open)
  }

  useLayoutEffect(() => {
    const point = anchor.current
    if (!point) return
    window.scrollBy(0, point.node.getBoundingClientRect().top - point.top)
    anchor.current = null
  }, [open])

  return <aside className={open ? '' : 'rail-closed'}>
    <button className="rail-toggle" type="button" aria-expanded={open} aria-controls={id} onClick={toggle}>
      {open ? <PanelRightClose /> : <PanelRightOpen />}
      <span>{open ? '收起侧栏' : '展开侧栏'}</span>
    </button>
    <div className="side-panels" id={id}>{children}</div>
  </aside>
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
