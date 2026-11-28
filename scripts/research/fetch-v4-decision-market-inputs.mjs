import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const root = process.cwd()
const out = 'scripts/research/v4-evidence/decision-market-inputs.json'
const panels = ['scripts/research/v4-research-panel-2015.json', 'scripts/research/v4-research-holdout-2018.json'].map((path) => JSON.parse(readFileSync(resolve(root, path), 'utf8')))
const requests = [...new Map(panels.flatMap((panel) => panel.companies.flatMap((company) =>
  (company.v3Forecasts ?? []).map((row) => [`${company.ticker}:${row.decisionAt}`, { ticker: company.ticker, exchange: company.exchange, decisionAt: row.decisionAt }])
))).values()].sort((left, right) => left.decisionAt.localeCompare(right.decisionAt) || left.ticker.localeCompare(right.ticker))
const quotes = []
const rates = []
const missingQuotes = []

async function fetchJson (url) {
  const response = await fetch(url, { headers: { 'User-Agent': 'ValueProbe research contact logic-coder' }, signal: AbortSignal.timeout(30000) })
  if (!response.ok) throw Error(`${response.status} ${url}`)
  return response.json()
}

async function fetchInputs () {
  const retrievedAt = new Date().toISOString()
  const start = requests.map((row) => row.decisionAt).sort().at(0).slice(0, 10).replaceAll('-', '')
  const end = requests.map((row) => row.decisionAt).sort().at(-1).slice(0, 10).replaceAll('-', '')
  const series = new Map()
  for (const ticker of [...new Set(requests.map((row) => row.ticker))].sort()) {
    const exchange = requests.find((row) => row.ticker === ticker).exchange
    const market = exchange === 'NASDAQ' ? 105 : 106
    const sourceUrl = `https://push2his.eastmoney.com/api/qt/stock/kline/get?secid=${market}.${ticker}&klt=102&fqt=0&beg=${start}&end=${end}&fields1=f1,f2,f3&fields2=f51,f53`
    const body = await fetchJson(sourceUrl)
    const rows = (body.data?.klines ?? []).map((line) => {
      const [asOf, close] = line.split(',')
      return { asOf, price: Number(close) }
    }).filter((row) => /^\d{4}-\d{2}-\d{2}$/.test(row.asOf) && Number.isFinite(row.price) && row.price > 0)
    if (!rows.length) {
      console.log(`${ticker}: no unadjusted price history`)
      series.set(ticker, { sourceUrl, rows })
      continue
    }
    series.set(ticker, { sourceUrl, rows })
    console.log(`${ticker}: ${rows.length} unadjusted daily closes`)
  }
  for (const request of requests) {
    const source = series.get(request.ticker)
    const prior = source.rows.filter((row) => row.asOf <= request.decisionAt).at(-1)
    const days = prior ? (Date.parse(request.decisionAt) - Date.parse(prior.asOf)) / 86400000 : Infinity
    if (!prior || days > 7) {
      missingQuotes.push({ ...request, reason: !prior ? 'NO_PRIOR_UNADJUSTED_CLOSE' : 'PRIOR_CLOSE_STALE', priorAsOf: prior?.asOf ?? null })
      continue
    }
    quotes.push({
      ticker: request.ticker, decisionAt: request.decisionAt, asOf: prior.asOf, price: prior.price,
      currency: 'USD', adjustment: 'none', source: 'eastmoney-kline', sourceUrl: source.sourceUrl,
      method: 'unadjusted-daily-close-on-or-before-decision', priorCalendarDays: days,
    })
  }
  const rateSourceUrl = `https://fred.stlouisfed.org/graph/fredgraph.csv?id=DGS10&cosd=${start.slice(0, 4)}-01-01&coed=${end}`
  const response = await fetch(rateSourceUrl, { headers: { 'User-Agent': 'ValueProbe research contact logic-coder' }, signal: AbortSignal.timeout(30000) })
  if (!response.ok) throw Error(`${response.status} DGS10`)
  const rateRows = (await response.text()).trim().split(/\r?\n/).slice(1).map((line) => {
    const [date, value] = line.split(',')
    return { asOf: date, yieldPct: value === '.' || value === '' ? null : Number(value) }
  }).filter((row) => Number.isFinite(row.yieldPct))
  for (const decisionAt of [...new Set(requests.map((row) => row.decisionAt))].sort()) {
    const prior = rateRows.filter((row) => row.asOf <= decisionAt).at(-1)
    if (!prior) throw Error(`No prior DGS10 observation for ${decisionAt}`)
    rates.push({ decisionAt, asOf: prior.asOf, yieldPct: prior.yieldPct, source: 'FRED-DGS10', sourceUrl: rateSourceUrl, method: 'prior-available-daily-observation' })
  }
  const bundle = {
    schemaVersion: 1, retrievedAt,
    quoteMethod: 'unadjusted-original-currency close on or before decision date; maximum seven calendar days',
    rateMethod: 'DGS10 percent; last published daily observation on or before decision date',
    quotes, rates, missingQuotes,
  }
  writeFileSync(resolve(root, out), `${JSON.stringify(bundle, null, 2)}\n`)
  console.log(JSON.stringify({ out, quotes: quotes.length, rates: rates.length, missingQuotes: missingQuotes.length }, null, 2))
}

function checkInputs () {
  const bytes = readFileSync(resolve(root, out))
  const bundle = JSON.parse(bytes)
  const expectedQuotes = new Set(requests.map((row) => `${row.ticker}:${row.decisionAt}`))
  const expectedRates = new Set(requests.map((row) => row.decisionAt))
  const errors = []
  for (const quote of bundle.quotes) {
    const key = `${quote.ticker}:${quote.decisionAt}`
    if (!expectedQuotes.delete(key)) errors.push(`unexpected quote ${key}`)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(quote.asOf) || quote.asOf > quote.decisionAt || !(quote.price > 0) || quote.currency !== 'USD' || quote.adjustment !== 'none') errors.push(`invalid quote ${key}`)
    if (!Number.isFinite(quote.priorCalendarDays) || quote.priorCalendarDays < 0 || quote.priorCalendarDays > 7) errors.push(`stale quote ${key}`)
    if (!quote.sourceUrl?.includes('fqt=0')) errors.push(`adjustment lineage missing ${key}`)
  }
  for (const missing of bundle.missingQuotes) {
    const key = `${missing.ticker}:${missing.decisionAt}`
    if (!expectedQuotes.delete(key)) errors.push(`unexpected missing quote ${key}`)
    if (!['NO_PRIOR_UNADJUSTED_CLOSE', 'PRIOR_CLOSE_STALE'].includes(missing.reason)) errors.push(`invalid missing quote reason ${key}`)
  }
  for (const key of expectedQuotes) errors.push(`missing quote record ${key}`)
  for (const rate of bundle.rates) {
    if (!expectedRates.delete(rate.decisionAt)) errors.push(`unexpected rate ${rate.decisionAt}`)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rate.asOf) || rate.asOf > rate.decisionAt || !Number.isFinite(rate.yieldPct)) errors.push(`invalid rate ${rate.decisionAt}`)
  }
  for (const decisionAt of expectedRates) errors.push(`missing rate record ${decisionAt}`)
  if (errors.length) throw Error(errors.join('\n'))
  console.log(JSON.stringify({ valid: true, sha256: createHash('sha256').update(bytes).digest('hex'), quotes: bundle.quotes.length, missingQuotes: bundle.missingQuotes.length }, null, 2))
}

if (process.argv.includes('--check') || (!process.argv.includes('--fetch') && process.argv.length === 2)) checkInputs()
else await fetchInputs()
