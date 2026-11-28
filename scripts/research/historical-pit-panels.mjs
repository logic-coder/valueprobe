import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { buildFrozenPanel } from './pit-panel-2015.mjs'

const read = path => JSON.parse(readFileSync(resolve(process.cwd(), path), 'utf8'))
const roster = { ...read('scripts/research/dia-2015.json'), ...read('scripts/research/sectors-2015.json') }
const changedClaims = ['HON', 'RTN', 'EMC', 'BRCM', 'EBAY', 'HPQ', 'DHR']
const nasdaq = ['AAPL', 'CSCO', 'INTC', 'MSFT', 'CTSH', 'ADP', 'BRCM', 'EBAY', 'ACN']
const cohorts = [
  { year: 2014, asOf: '2014-12-31', yieldPct: 2.17, source: 'FRED DGS10 2014-12-31' },
  { year: 2013, asOf: '2013-12-31', yieldPct: 3.04, source: 'FRED DGS10 2013-12-31' },
  { year: 2012, asOf: '2012-12-31', yieldPct: 1.78, source: 'FRED DGS10 2012-12-31' },
  { year: 2011, asOf: '2011-12-30', yieldPct: 1.89, source: 'FRED DGS10 2011-12-30' },
  { year: 2010, asOf: '2010-12-31', yieldPct: 3.3, source: 'FRED DGS10 2010-12-31' },
  { year: 2006, asOf: '2006-12-29', yieldPct: 4.71, source: 'FRED DGS10 2006-12-29' },
]

export function buildHistoricalPanels () {
  return cohorts.map(({ year, asOf, yieldPct, source }) => {
    const panel = `scripts/research/pit-panel-${year}-issuer-cohort.json`
    const report = buildFrozenPanel({
      roster, asOf, yieldPct, source: panel, selectionSource: source,
      financial: ['AXP', 'GS', 'JPM', 'TRV'], nasdaq, changedClaims,
      classificationSource: 'frozen-issuer-sector-review',
      methodology: `同一组 ${Object.keys(roster).length} 家后来进入 2015 研究名单的发行人，不是 ${year} 年指数成分回测。只允许 ${asOf} 前申报的 10-K 事实进入预测；按绝对金额和股数重建每股现金流，并统一到入口股数基准。结果为入口财年之后十个财年。发行人/请求权变化、股数基准未解释跳变和结果不完整者排除。金融路由按入口时期已知业务复核，UNH 不按后来的保险业务分类。`,
    })
    return { panel, report }
  })
}

export function runHistoricalPanels ({ check = false } = {}) {
  const counts = {}
  for (const { panel, report } of buildHistoricalPanels()) {
    const body = JSON.stringify(report, null, 2) + '\n'
    const path = resolve(process.cwd(), panel)
    if (check) {
      if (readFileSync(path, 'utf8') !== body) throw Error('Historical PIT panel differs from committed artifact: ' + panel)
    } else {
      mkdirSync(resolve(process.cwd(), 'scripts/research'), { recursive: true })
      writeFileSync(path, body)
    }
    const statuses = {}
    for (const company of report.companies) statuses[company.status] = (statuses[company.status] || 0) + 1
    counts[report.asOf] = statuses
  }
  console.log(JSON.stringify(counts, null, 2))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runHistoricalPanels({ check: process.argv.includes('--check') })
}
