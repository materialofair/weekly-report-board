import { useEffect, useState } from 'react'
import { ArrowUpRight, ChartColumn, ChevronRight, Clock3, HandHelping, List, Maximize2, TrendingDown, TrendingUp } from 'lucide-react'
import { addDays, weekNumber, weekStart, type Block, type Entry, type Report } from './model'
import { full, keyOf, period, short } from './weekly'
import { Picture, type Preview } from './Media'
import { assetUrl } from './assets'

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
  const result: (string | Illustration[])[] = []
  for (const block of content) {
    const previous = result.at(-1)
    if (block.type === 'text') result.push(block.text)
    else if (Array.isArray(previous)) previous.push(block)
    else result.push([block])
  }
  return result
}

export function EntryBody({ entry, preview }: { entry: Entry, preview?: Show }) {
  const images = entry.content.filter((block): block is Illustration => block.type === 'image')
  const gallery = { title: entry.title, images: images.map(x => x.url), captions: images.map(x => x.caption || entry.title) }
  return <>{groups(entry.content).map((group, i) => typeof group === 'string'
    ? <p key={i}>{group}</p> : <div key={i} className={'figures' + (group.length > 1 ? ' paired' : '')}>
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
    </div>)}</>
}

function Directory({ report }: { report: Report }) {
  const [active, setActive] = useState('highlight')
  useEffect(() => {
    const parts = ids.map(id => document.getElementById(id)!)
    function onScroll() {
      const bottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4
      const part = parts.findLast(node => node.getBoundingClientRect().top <= window.innerHeight * 0.35)
      setActive(bottom ? 'annual' : part?.id || 'highlight')
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [])
  const jump = (key: string) => document.getElementById(key)?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  return <section className="directory surface" aria-label="本期目录">
    <h2><List />本期目录</h2>
    {sections.map(({ key, name, Icon }) =>
      <button key={key} className={key} aria-current={active === key ? 'location' : undefined} onClick={() => jump(key)}>
        <Icon />{name}<span>{report[key].length}</span>
      </button>)}
    <button className="annual" aria-current={active === 'annual' ? 'location' : undefined} onClick={() => jump('annual')}>
      <ChartColumn /><span className="annual-name">年度绩效<span>完成情况</span></span><ArrowUpRight />
    </button>
  </section>
}

export function Board({ report, reports, preview }: { report: Report, reports: Report[], preview: Show }) {
  const past = reports.filter(row => row.date < report.date).slice(0, 5)
  return <div className="board">
    <div className="chapters">
      {sections.map(({ name, label, Icon, key }) => <section id={key} className={'chapter surface ' + key} key={key}>
        <h2><span className="symbol"><Icon /></span>{name}<small>{label}</small><span className="count">{report[key].length} 项</span></h2>
        {report[key].map((entry, i) => <article key={i} className="item">
          <h3><span>{String(i + 1).padStart(2, '0')}</span>{entry.title}</h3>
          <EntryBody entry={entry} preview={preview} />
        </article>)}
        {!report[key].length && <p className="no-items">本周无此类事项</p>}
      </section>)}
      <section className="chapter surface annual" id="annual">
        <h2><span className="symbol"><ChartColumn /></span>{annual}</h2>
        <div className="item">
          <EntryBody entry={{ title: annual, content: [{ type: 'image', url: report.annualPerformance, caption: '' }] }} preview={preview} />
        </div>
      </section>
    </div>
    <aside>
      <Directory report={report} />
      {past.length > 0 && <section className="surface recent">
        <h2><Clock3 />往期周报<a href="#history">全部<ChevronRight /></a></h2>
        {past.map(row => {
          const monday = weekStart(row.date)
          return <a href={keyOf(row)} key={row.id} title={period(row.date)}>
            <strong>第 {weekNumber(row.date)} 周</strong><span>{short(monday)} – {short(addDays(monday, 6))}</span><ChevronRight />
          </a>
        })}
      </section>}
    </aside>
  </div>
}

export function Archive({ reports, today }: { reports: Report[], today: string }) {
  return <div className="archive surface">
    {reports.map(row => <a href={keyOf(row)} key={row.id}>
      <div className="issue"><strong>第 {weekNumber(row.date)} 周</strong><small>{period(row.date)}</small></div>
      <div className="intro"><strong>{row.title}{row.sample && <small>示例</small>}</strong>
        <p>{row.highlight[0]?.title || row.lowlight[0]?.title || row.needhelp[0]?.title || annual}</p>
      </div>
      <div className="archive-meta">
        {sections.map(({ key, Icon, name }) => <span className={key} key={key} title={name}><Icon />{row[key].length}</span>)}
        <small>{row.date === today ? '今日报送' : full(row.date) + ' 报送'}</small>
      </div><ChevronRight size={18} />
    </a>)}
  </div>
}
