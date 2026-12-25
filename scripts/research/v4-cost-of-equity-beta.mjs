// Rebuild the CAPM beta input used by the V4 diagnostic from the captured
// monthly series. No network access is needed to check the committed result.
//   npx vite-node --script scripts/research/v4-cost-of-equity-beta.mjs --check
//   npx vite-node --script scripts/research/v4-cost-of-equity-beta.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { alignedMonthlyReturnPairs, betaStatistics } from '../../src/lib/costOfEquityDiagnostic.js'

const root = process.cwd()
const INPUT = 'docs/evidence/v4-cost-of-equity-2026-12-25/monthly-series.json'
const OUTPUT = 'src/data/costEquityBetaEvidence.json'
const FIRST_PRICE_MONTH = '2021-11'
const FIRST_RETURN_MONTH = '2021-12'
const LAST_RETURN_MONTH = '2026-11'
const BENCHMARKS = {
  NASDAQ: { name: 'S&P 500', symbol: 'us.INX' },
  NYSE: { name: 'S&P 500', symbol: 'us.INX' },
  HKSE: { name: 'Hang Seng Index', symbol: 'hkHSI' },
  SHSE: { name: 'CSI 300', symbol: 'sh000300' },
  SZSE: { name: 'CSI 300', symbol: 'sh000300' },
}

const monthNumber = (month) => {
  const [year, number] = month.split('-').map(Number)
  return year * 12 + number
}
const monthLabel = (number) => {
  const year = Math.floor((number - 1) / 12)
  const month = ((number - 1) % 12) + 1
  return year + '-' + String(month).padStart(2, '0')
}
const returnMonths = []
for (let month = monthNumber(FIRST_RETURN_MONTH); month <= monthNumber(LAST_RETURN_MONTH); month++) returnMonths.push(monthLabel(month))


const inputBytes = readFileSync(resolve(root, INPUT))
const source = JSON.parse(inputBytes.toString('utf8'))
const artifact = JSON.parse(readFileSync(resolve(root, 'public/data/intrinsic/v4.json'), 'utf8'))
const entries = {}
for (const symbol of Object.keys(artifact.entries).sort()) {
  const [exchange] = symbol.split(':')
  const benchmark = BENCHMARKS[exchange]
  const stock = source.symbols[symbol]
  const index = benchmark ? source.indexes?.[benchmark.symbol] : null
  if (!stock || !index || !benchmark) throw new Error('missing price series or benchmark for ' + symbol)
  const { stockReturns, marketReturns, usedMonths } = alignedMonthlyReturnPairs(stock.rows, index.rows, returnMonths, FIRST_PRICE_MONTH, { stock: symbol, market: benchmark.symbol })
  const stats = betaStatistics(stockReturns, marketReturns)
  entries[symbol] = {
    ...stats,
    firstReturnMonth: usedMonths[0] ?? null,
    lastReturnMonth: usedMonths.at(-1) ?? null,
    benchmarkName: benchmark.name,
    benchmarkSymbol: benchmark.symbol,
  }
}
const evidence = {
  schemaVersion: 1,
  asOf: new Date(Date.UTC(Number(LAST_RETURN_MONTH.slice(0, 4)), Number(LAST_RETURN_MONTH.slice(5, 7)), 0)).toISOString().slice(0, 10),
  window: {
    firstPriceMonth: FIRST_PRICE_MONTH,
    firstReturnMonth: FIRST_RETURN_MONTH,
    lastReturnMonth: LAST_RETURN_MONTH,
    plannedReturnMonths: returnMonths.length,
    minimumObservations: 36,
  },
  source: {
    provider: 'Tencent Finance',
    endpoint: 'https://web.ifzq.gtimg.cn/appstock/app/fqkline/get',
    series: 'monthly forward-adjusted (qfq) closing price for listings; monthly closing index level for benchmarks',
    capturedAt: source.generatedAt ?? null,
    capturedFileSha256: createHash('sha256').update(inputBytes).digest('hex'),
  },
  benchmarks: BENCHMARKS,
  entries,
}
const text = JSON.stringify(evidence, null, 2) + '\n'
if (process.argv.includes('--check')) {
  const current = readFileSync(resolve(root, OUTPUT), 'utf8')
  if (current !== text) throw new Error(OUTPUT + ' does not match the captured monthly series')
  console.log('capm beta evidence matches: ' + Object.keys(entries).length + ' entries')
} else {
  writeFileSync(resolve(root, OUTPUT), text)
  console.log('wrote ' + OUTPUT + ': ' + Object.keys(entries).length + ' entries')
}
const counts = {}
for (const row of Object.values(entries)) counts[row.observations] = (counts[row.observations] ?? 0) + 1
console.log('observations histogram: ' + JSON.stringify(counts))
