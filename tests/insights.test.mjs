import test from 'node:test'
import assert from 'node:assert/strict'
import { parseReports } from '../src/model.ts'
import { analyze, cohorts, buildRequest, headline, searchEvidence, exportBrief } from '../src/insights.ts'

const base = { date:'2026-12-13', department:'运营部', title:'运营部周报', annualPerformance:'https://example.com/private.jpg',
  highlight:[], lowlight:[], needhelp:[] }
const old = { ...base, date:'2026-12-06', lowlight:[{title:'交付延期',text:'上周有 10 箱货未交付',topic:'补交'}],
  needhelp:[{title:'协调加班',text:'还有 10 箱货要发',topic:'补交',status:'pending'}] }
const current = { ...base, highlight:[{ title:'上周延迟交付',text:'已补交 10 箱',topic:'补交',status:'resolved'}],
  needhelp:[{ title:'采购申请',text:'申请复购',due:'2026-12-15' }] }
const analyzeAll = rows => analyze(parseReports(rows), '2026-11-30','2026-12-07')

test('累计指标的标题区分目标上限和下限，未指定方向时只比较数值', () => {
  function report(direction, actual) {
    const metrics = [{name:'报废数', unit:'件', aggregate:'sum', actual, target:10, direction}]
    return analyzeAll([{...old, metrics}, {...base, metrics}])
  }
  assert.equal(headline(report('lower',8)),'报废数低于上限 4 件')
  assert.match(exportBrief(report('lower',11)),/^报废数超出上限 2 件/)
  assert.equal(headline(report(undefined,8)),'报废数低于目标 4 件')
  assert.equal(headline(report('higher',8)),'报废数距目标还差 4 件')
})

test('跨周关联依赖明确证据，不从后文未提及推断完成', () => {
  const a = analyzeAll([old,current])
  assert.equal(a.tracks[0].state,'已解决')
  assert.equal(a.tracks[0].events.length,3)
  assert.equal(a.decisions.length,1)
  assert.equal(analyzeAll([old,base]).tracks[0].state,'待核实')
  assert.equal(analyzeAll([old,{...current,highlight:[{title:'又一批',text:'等待复验',topic:'补交'}]}]).tracks[0].state,'待核实')
})

test('选择期次和部门后仅分析对应范围，示例与正式数据分开', () => {
  const groups = cohorts(parseReports([old,{...base,department:'其他'}, {...base,sample:true,date:'2026-11-01'}]))
  assert.equal(groups.length,3)
  const a = analyze(parseReports([current,old]),'2026-11-30','2026-11-30')
  assert.equal(a.rows.length,1)
  assert.equal(a.latest.date,old.date)
  assert.equal(a.decisions.length,1)
  assert.ok(!JSON.stringify(buildRequest(a,'预算')).includes('采购申请'))
})

test('问题检索返回原文，发给模型的是有限事实，不附图片、地址、作者或报告 ID', () => {
  const currentWithImage = {...current,author:'测试负责人',id:'internal-123',lowlight:[{title:'排程',content:[
    {type:'image',url:'https://example.com/pic',caption:'排产记录'},'内部链接 https://example.com/review?v=2'
  ]}]}
  const a = analyzeAll([currentWithImage,old])
  const input = buildRequest(a,'补交')
  assert.equal(input.question,'补交')
  assert.ok(input.sources.every((s,i)=>s.id==='S'+(i+1)))
  assert.ok(input.sources.some(s=>s.text.includes('排产记录')))
  assert.doesNotMatch(JSON.stringify(input), /example\.com|internal-123|测试负责人/)
  assert.equal(searchEvidence(a,'加班')[0].entry.title,'协调加班')
  assert.equal(searchEvidence(a,'不存在的主题').length,0)
})

test('缺报不会被当成零，跨期重复问题可查，导出附依据与核验状态', () => {
  const a = analyze(parseReports([old,{...base,lowlight:old.lowlight}]),'2026-11-23','2026-12-07')
  assert.equal(a.missing.length,1)
  assert.equal(a.tracks.filter(t=>t.recurring).length,1)
  const doc = exportBrief(a,{question:'上周发生了什么',answer:{items:[{text:'查看事实',refs:['S1']}]},reviewed:false})
  assert.match(doc,/待复核/)
  assert.match(doc,/2026-12-13/)
  assert.match(doc,/查看事实/)
  assert.doesNotMatch(doc,/example\.com/)
})

test('预生成简报只匹配指定六周内容，改动正文或改变周期后失效', async () => {
  const { readFileSync } = await import('node:fs')
  const { sampleBrief } = await import('../src/sampleBrief.ts')
  const rows = parseReports(JSON.parse(readFileSync(new URL('../public/reports.json',import.meta.url))))
  const original = analyze(rows,'2026-11-02','2026-12-07')
  assert.equal((await sampleBrief(buildRequest(original,''))).items.length,4)
  assert.equal(await sampleBrief(buildRequest(analyze(rows,'2026-11-16','2026-12-07'),'')),undefined)
  rows[0].highlight[0].title = '修订后的标题'
  assert.equal(await sampleBrief(buildRequest(analyze(rows,'2026-11-02','2026-12-07'),'')),undefined)
})
