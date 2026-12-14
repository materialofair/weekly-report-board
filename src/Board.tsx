import { useEffect, useState } from 'react'
import { ArrowUpRight, ChartColumn, ChevronRight, HandHelping, Maximize2, TrendingDown, TrendingUp } from 'lucide-react'
import { annualBlocks, addDays, weekNumber, weekStart, type Block, type Entry, type Report, type SectionKey } from './model'
import { full, keyOf, period, short } from './weekly'
import { Picture, type Preview } from './Media'
import { EditBlocks, EditEntries } from './Editor'
import { ContentHistory } from './ContentActions'
import { ReportTable } from './ReportTable'
import { Formatted } from './Formatted'
import { assetUrl } from './assets'
import { ReportSidebar, SidebarPanel } from './SidebarPanel'
import { ColorPicker, inkClass } from './ColorPicker'

export const sections = [
  { key: 'highlight', name: 'Highlight', label: '本周亮点', Icon: TrendingUp },
  { key: 'lowlight', name: 'Lowlight', label: '问题与不足', Icon: TrendingDown },
  { key: 'needhelp', name: 'Need Help', label: '需协调支持', Icon: HandHelping },
] as const
const annual = '年度绩效完成情况'
const ids = ['highlight', 'lowlight', 'needhelp', 'annual']
type Show = (item: Preview) => void
type Illustration = Extract<Block, { type: 'image' }>

function groups(content: Block[]) {
  const result: (Exclude<Block, Illustration> | Illustration[])[] = []
  for (const block of content) {
    const previous = result.at(-1)
    if (block.type !== 'image') result.push(block)
    else if (Array.isArray(previous)) previous.push(block)
    else result.push([block])
  }
  return result
}

export function EntryBody({ entry, preview, number = '', anchor = '', depth = 0 }: {
  entry: Entry, preview?: Show, number?: string, anchor?: string, depth?: number
}) {
  const Title = depth === 0 ? 'h4' : depth === 1 ? 'h5' : 'h6'
  const images = entry.content.filter((block): block is Illustration => block.type === 'image')
  const gallery = { title: entry.title, images: images.map(x => x.url), captions: images.map(x => x.caption || entry.title) }
  return <>{groups(entry.content).map((group, i) => !Array.isArray(group)
    ? group.type === 'table' ? <ReportTable key={i} table={group} />
      : group.type === 'markdown' ? <Formatted text={group.text} key={i} /> : <p key={i}>{group.text}</p>
    : <div key={i} className={'figures' + (group.length > 1 ? ' paired' : '')}>
      {group.map((image, j) => {
        const index = images.indexOf(image)
        const alt = image.caption || entry.title + ' · 图 ' + (index + 1)
        return <figure key={j}>
          {preview ? <button aria-label={'放大查看 ' + alt} onClick={() => preview({ report: gallery, start: index })}>
            <Picture src={image.url} alt={alt} /><Maximize2 size={16} /></button>
            : <img src={assetUrl(image.url)} alt={alt} referrerPolicy="no-referrer" />}
          {image.caption && <figcaption>{image.caption}</figcaption>}
        </figure>
      })}
    </div>)}
    {entry.children?.map((child, i) => {
      const path = number + '.' + (i + 1)
      const id = anchor ? anchor + '-' + (i + 1) : undefined
      return <div className="subentry" key={i} id={id}>
        <Title className={inkClass(child.titleColor)}><span>{path}</span>{child.title}</Title>
        <EntryBody entry={child} preview={preview} number={path} anchor={id} depth={depth + 1} />
      </div>
    })}
  </>
}

function Directory({ report }: { report: Report }) {
  const [active, setActive] = useState('highlight')
  useEffect(() => {
    const parts = ids.map(id => document.getElementById(id)!)
    const firstStyle = getComputedStyle(parts[0])
    function onScroll() {
      const bottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4
      const threshold = Math.max(window.innerHeight * 0.35, parseFloat(firstStyle.scrollMarginTop) + 1)
      const part = parts.findLast(node => node.getBoundingClientRect().top <= threshold)
      setActive(bottom ? 'annual' : part?.id || 'highlight')
    }
    onScroll()
    const observer = new ResizeObserver(onScroll)
    observer.observe(parts[0].parentElement!)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [])
  const jump = (key: string) => document.getElementById(key)?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  return <SidebarPanel name="directory">
    {sections.map(({ key, name, Icon }) =>
      <button key={key} className={key} aria-current={active === key ? 'location' : undefined} onClick={() => jump(key)}>
        <Icon />{name}<span>{report[key].length}</span>
      </button>)}
    <button className="annual" aria-current={active === 'annual' ? 'location' : undefined} onClick={() => jump('annual')}>
      <ChartColumn /><span className="annual-name">年度绩效<span>完成情况</span></span><ArrowUpRight />
    </button>
  </SidebarPanel>
}

export function Board({ report, reports, preview, edit }: {
  report: Report, reports: Report[], preview: Show, edit?: (report: Report) => void
}) {
  const past = reports.filter(row => row.date < report.date).slice(0, 5)
  function sectionPicker(key: SectionKey | 'annual', label: string) {
    return edit && <ColorPicker label={label + '标题颜色'} value={report.sectionColors?.[key]} change={color => {
      const sectionColors = { ...report.sectionColors }
      if (color) sectionColors[key] = color
      else delete sectionColors[key]
      edit({ ...report, sectionColors: Object.keys(sectionColors).length ? sectionColors : undefined })
    }} />
  }
  return <div className="board">
    <ContentHistory><div className="chapters">
      {sections.map(({ name, label, Icon, key }) => <section id={key} className={'chapter surface ' + key} key={key}>
        <h2 className={inkClass(report.sectionColors?.[key])}>
          <span className="symbol"><Icon /></span>{name}<small>{label}</small>
          {sectionPicker(key, name)}<span className="count">{report[key].length} 项</span>
        </h2>
        {edit ? <EditEntries entries={report[key]} anchor={key} change={entries => edit({ ...report, [key]: entries })} />
          : report[key].map((entry, i) => <article key={i} className="item" id={key + '-' + (i + 1)}>
          <h3 className={inkClass(entry.titleColor)}><span>{String(i + 1).padStart(2, '0')}</span>{entry.title}</h3>
          <EntryBody entry={entry} preview={preview} number={String(i + 1)} anchor={key + '-' + (i + 1)} />
        </article>)}
        {!edit && !report[key].length && <p className="no-items">本周无此类事项</p>}
      </section>)}
      <section className="chapter surface annual" id="annual">
        <h2 className={inkClass(report.sectionColors?.annual)}>
          <span className="symbol"><ChartColumn /></span>{annual}{sectionPicker('annual', annual)}
        </h2>
        <div className="item">
          {edit ? <EditBlocks content={annualBlocks(report)} change={content => edit({ ...report, annualPerformance: { content } })} />
            : !annualBlocks(report).length ? <p className="no-items">尚未填写年度绩效，切换到编辑后可添加文字、图片或表格。</p>
            : <EntryBody entry={{ title: annual, content: annualBlocks(report) }} preview={preview} />}
        </div>
      </section>
    </div></ContentHistory>
    <ReportSidebar>
      <Directory report={report} />
      {past.length > 0 && <SidebarPanel name="recent">
        {past.map(row => {
          const monday = weekStart(row.date)
          return <a href={keyOf(row)} key={row.id} title={period(row.date)}>
            <strong>第 {weekNumber(row.date)} 周</strong><span>{short(monday)} – {short(addDays(monday, 6))}</span><ChevronRight />
          </a>
        })}
      </SidebarPanel>}
    </ReportSidebar>
  </div>
}

export function Archive({ reports, today, originals }: { reports: Report[], today: string, originals: Report[] }) {
  return <div className="archive surface">
    {reports.map(row => <a href={keyOf(row)} key={row.id}>
      <div className="issue"><strong>第 {weekNumber(row.date)} 周</strong><small>{period(row.date)}</small></div>
      <div className="intro"><strong>{row.title || '未命名周报'}{row.sample && <small>示例</small>}
          {!originals.some(source => source.id === row.id) && <small className="local-week">本机周报</small>}</strong>
        <p>{row.highlight[0]?.title || row.lowlight[0]?.title || row.needhelp[0]?.title || annual}</p>
      </div>
      <div className="archive-meta">
        {sections.map(({ key, Icon, name }) => <span className={key} key={key} title={name}><Icon />{row[key].length}</span>)}
        <small>{row.date === today ? '今日报送' : full(row.date) + ' 报送'}</small>
      </div><ChevronRight size={18} />
    </a>)}
  </div>
}
