// Sensitivity check: recompute the beta diagnostic with total-return ETF
// benchmarks instead of the price-index primary. The ETF adjusted closes come
// from the separately captured monthly-series-total-return-etfs.json after
// month labels are normalised to the exchange-local month.
//   npx vite-node --script scripts/research/v4-cost-of-equity-beta-robustness.mjs
//   npx vite-node --script scripts/research/v4-cost-of-equity-beta-robustness.mjs --check
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { betaStatistics } from '../../src/lib/costOfEquityDiagnostic.js'

const ROOT = process.cwd()
const MONTHLY = 'docs/evidence/v4-cost-of-equity-2026-12-25/monthly-series.json'
const ETFS = 'docs/evidence/v4-cost-of-equity-2026-12-25/monthly-series-total-return-etfs.json'
const OUT = 'docs/evidence/v4-cost-of-equity-2026-12-25/benchmark-robustness.json'
const BENCHMARK_BY_EXCHANGE = { NASDAQ: 'SPY', NYSE: 'SPY', HKSE: '2800.HK', SHSE: '510300.SS', SZSE: '510300.SS' }
const FIRST_MONTH = '2021-11'
const LAST_MONTH = '2026-11'
const sha = (text) => createHash('sha256').update(text).digest('hex')
const monthNumber = (month) => { const [year, number] = month.split('-').map(Number); return year * 12 + number }
const monthLabel = (number) => { const year = Math.floor((number - 1) / 12); const month = ((number - 1) % 12) + 1; return year + '-' + String(month).padStart(2, '0') }
const returnMonths = []
for (let month = monthNumber('2021-12'); month <= monthNumber(LAST_MONTH); month++) returnMonths.push(monthLabel(month))

const monthCloses = (rows) => {
  const byMonth = new Map()
  for (const [date, close] of rows) {
    const month = String(date).slice(0, 7)
    if (month < FIRST_MONTH || month > LAST_MONTH) continue
    if (byMonth.has(month)) throw new Error('duplicate month in benchmark input: ' + date)
    byMonth.set(month, Number(close))
  }
  return byMonth
}
const monthReturns = (closes) => {
  const returns = new Map()
  for (const month of returnMonths) {
    const previous = monthLabel(monthNumber(month) - 1)
    if (closes.has(month) && closes.has(previous)) returns.set(month, closes.get(month) / closes.get(previous) - 1)
  }
  return returns
}
const quantile = (sorted, p) => { const index = (sorted.length - 1) * p; const lower = Math.floor(index); const upper = Math.ceil(index); return sorted[lower] + (sorted[upper] - sorted[lower]) * (index - lower) }

const monthlyText = readFileSync(resolve(ROOT, MONTHLY), 'utf8')
const etfText = readFileSync(resolve(ROOT, ETFS), 'utf8')
const monthly = JSON.parse(monthlyText)
const etf = JSON.parse(etfText)
const artifact = JSON.parse(readFileSync(resolve(ROOT, 'public/data/intrinsic/v4.json'), 'utf8'))
const benchmarkReturns = {}
for (const [symbol, data] of Object.entries(etf.series)) benchmarkReturns[symbol] = monthReturns(monthCloses(data.rows))

const rows = []
for (const entry of Object.values(artifact.entries)) {
  if (entry.status !== 'ok' || entry.inputs.costOfEquityDiagnostic?.costOfEquityPct == null) continue
  const [exchange] = entry.symbol.split(':')
  const benchmark = BENCHMARK_BY_EXCHANGE[exchange]
  const stockCloses = monthCloses(monthly.symbols[entry.symbol].rows)
  const stockReturns = monthReturns(stockCloses)
  const altBenchmarkReturns = benchmarkReturns[benchmark]
  const stock = []
  const market = []
  for (const month of returnMonths) {
    if (stockReturns.has(month) && altBenchmarkReturns.has(month)) { stock.push(stockReturns.get(month)); market.push(altBenchmarkReturns.get(month)) }
  }
  const alt = betaStatistics(stock, market)
  const original = entry.inputs.costOfEquityDiagnostic
  rows.push({ symbol: entry.symbol, benchmark, observations: alt.observations, betaIndex: original.betaObserved, betaTotalReturnEtf: alt.betaObserved, difference: Math.round((alt.betaObserved - original.betaObserved) * 10_000) / 10_000 })
}
const changes = rows.map((row) => Math.abs(row.difference)).sort((a, b) => a - b)
const byCurrency = {}
for (const currency of ['USD', 'HKD', 'CNY']) {
  const changed = rows.filter((row) => artifact.entries[row.symbol].inputs.valuationCurrency === currency).map((row) => Math.abs(row.difference)).sort((a, b) => a - b)
  byCurrency[currency] = { observations: changed.length, medianAbsDifference: quantile(changed, 0.5), maxAbsDifference: changed.at(-1) }
}
const maxRow = [...rows].sort((a, b) => Math.abs(b.difference) - Math.abs(a.difference))[0]
const report = {
  schemaVersion: 1,
  role: 'v4-cost-of-equity-beta-total-return-robustness',
  asOf: '2026-11-30',
  baseInputSha256: sha(monthlyText),
  totalReturnEtfInputSha256: sha(etfText),
  note: 'Sensitivity only: primary beta uses price-index benchmarks. This check swaps in adjusted-close total-return ETFs: SPY (US), 2800.HK (HK), 510300.SS (CN).',
  observations: rows.length,
  medianAbsBetaDifference: quantile(changes, 0.5),
  p95AbsBetaDifference: quantile(changes, 0.95),
  maxAbsBetaDifference: changes.at(-1),
  maxAbsDifferenceSymbol: maxRow.symbol,
  byCurrency,
  rows: rows.sort((a, b) => a.symbol.localeCompare(b.symbol)),
}
const text = JSON.stringify(report, null, 2) + '\n'
if (process.argv.includes('--check')) {
  const current = readFileSync(resolve(ROOT, OUT), 'utf8')
  if (current !== text) throw new Error(OUT + ' is stale')
  console.log('beta total-return robustness matches: ' + rows.length + ' rows')
} else {
  writeFileSync(resolve(ROOT, OUT), text)
  console.log('wrote ' + OUT)
}
console.log(JSON.stringify({ observations: rows.length, median: report.medianAbsBetaDifference, p95: report.p95AbsBetaDifference, max: report.maxAbsBetaDifference, maxSymbol: report.maxAbsDifferenceSymbol, byCurrency }))
