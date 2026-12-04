import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

const inputSha256 = {}
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
function read (path, compressed = false) {
  const raw = readFileSync(new URL(path, import.meta.url))
  const bytes = compressed ? gunzipSync(raw) : raw
  inputSha256[path.split('/').at(-1)] = sha256(bytes)
  return { raw, data: JSON.parse(bytes) }
}

const registration = read('./v4-cash-scale-registration.json').data
assert.equal(registration.role, 'point-in-time-cash-scale-diagnostic-registration')
const benchmark = read(`./v4-evidence/${registration.benchmark}`).data
assert.equal(benchmark.role, 'point-in-time-comparative-cash-forecast-diagnostic')
const sectorEvidence = read('./v4-evidence/paired-cash-sensitivity-2013-2015.json').data
const benchmarkByCik = new Map(benchmark.sample.map(row => [row.cik, row]))
const sectorByCik = new Map(sectorEvidence.sample.map(row => [row.cik, row.sector]))
const factsFiles = [
  './v4-evidence/select-sector-companyfacts-asof-2015.json.gz',
  '../../tmp-sec-fsds/select-sector-supplemental-companyfacts-asof-2015.json.gz',
  '../../tmp-sec-fsds/midcap-400-companyfacts-asof-2013.json.gz',
]
const periods = [1, 3, 5, 10]
const median = values => {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2
}
const round = amount => Number(amount.toFixed(8))

function matchedRevenue (tags, reports) {
  const series = []
  for (const tag of registration.revenueTags) {
    const facts = tags?.[tag]?.units?.USD ?? []
    const values = reports.map(report => {
      const amounts = new Set(facts.filter(fact => fact.accn === report.accession && fact.filed === report.filed &&
        fact.form === '10-K' && fact.start === report.periodStart && fact.end === report.periodEnd).map(fact => fact.val))
      const [value] = amounts
      return amounts.size === 1 && Number.isFinite(value) && value > 0 ? value : null
    })
    if (values.every(value => value !== null)) series.push({ tag, values })
  }
  if (!series.length) return { status: 'revenue-duration-pair-unavailable' }
  if (new Set(series.map(({ values }) => values.join('/'))).size !== 1) return { status: 'revenue-tags-conflict' }
  return { status: 'aligned', ...series[0] }
}

function compare (row, sector, tags) {
  const summary = { cik: row.cik, ticker: row.ticker, decisionAt: row.decisionAt, sector }
  if (row.status !== 'entry-cash-aligned') return { ...summary, status: row.status }
  const reports = row.entryReports
  assert.equal(reports.length, 3)
  assert.ok(reports.every(report => report.filed < row.decisionAt))
  const revenue = matchedRevenue(tags, reports)
  if (revenue.status !== 'aligned') return { ...summary, status: revenue.status }
  const cash = reports.map(report => report.cashUSD)
  const sourceScale = median(cash.map(Math.abs))
  const cashAnchor = median(cash)
  const margin = median(cash.map((value, i) => value / revenue.values[i]))
  assert.equal(cashAnchor, row.flatAnnualCashUSD.signedCashMedian)
  const anchors = { signedCashMedian: cashAnchor, marginAtLatestRevenue: Math.round(margin * revenue.values.at(-1)),
    marginAtMedianRevenue: Math.round(margin * median(revenue.values)) }
  const horizons = {}
  let ordinary = 0
  let actual = 0
  let weight = 0
  for (const year of row.outcomePeriods) {
    ordinary += Number(year.ordinaryYear)
    actual += year.cashUSD * year.discount
    weight += year.duration * year.discount
    if (!year.ordinaryYear || !periods.includes(ordinary) || !(sourceScale > 0)) continue
    const previous = row.horizons[ordinary]
    const error = anchor => round((anchor * weight - actual) / (sourceScale * weight))
    assert.equal(Math.round(actual), previous.actualCashPresentValueUSD)
    assert.ok(Math.abs(error(cashAnchor) - previous.scaledSignedError.signedCashMedian) <= 1e-8)
    horizons[ordinary] = Object.fromEntries(Object.entries(anchors).map(([key, value]) => [key, error(value)]))
  }
  return { ...summary, status: 'aligned', revenueTag: revenue.tag,
    entryReports: reports.map((report, i) => ({ accession: report.accession, end: report.periodEnd, revenueUSD: revenue.values[i] })),
    cashMargin: round(margin), anchors, horizons }
}

const sample = registration.entryReplay.flatMap((name, i) => {
  const replay = read(`./v4-evidence/${name}`).data
  const path = factsFiles[i]
  const factsName = path.split('/').at(-1)
  const archive = read(path, true)
  assert.equal(archive.data.decisionAt, replay.decisionAt)
  assert.equal(inputSha256[factsName], benchmark.inputSha256[factsName])
  if (i === 0) assert.equal(sha256(archive.raw), replay.inputSha256[factsName])
  else assert.equal(inputSha256[factsName], replay.factsPayloadSha256)
  const facts = new Map(archive.data.issuers.map(row => [row.cik, row.facts?.['us-gaap']]))
  return replay.issuers.filter(row => row.signals).map(({ cik, ticker }) => {
    const history = benchmarkByCik.get(cik)
    assert.equal(history.ticker, ticker)
    assert.equal(history.decisionAt, replay.decisionAt)
    assert.ok(sectorByCik.has(cik))
    return compare(history, sectorByCik.get(cik), facts.get(cik))
  })
})
assert.equal(sample.length, benchmark.sample.length)
assert.equal(new Set(sample.map(row => row.cik)).size, sample.length)

function summarize (rows) {
  const methods = Object.keys(registration.forecasts)
  return { issuers: rows.length, revenueAligned: rows.filter(row => row.status === 'aligned').length,
    horizons: Object.fromEntries(periods.map(horizon => {
      const pairs = rows.map(row => row.horizons?.[horizon]).filter(Boolean)
      return [horizon, { paired: pairs.length, methods: Object.fromEntries(methods.map(method => {
        const absolute = pairs.map(row => Math.abs(row[method]))
        const differences = pairs.map((row, i) => absolute[i] - Math.abs(row.signedCashMedian))
        const wins = differences.filter(delta => delta < -1e-8).length
        const losses = differences.filter(delta => delta > 1e-8).length
        return [method, { medianAbsoluteError: median(absolute),
          ...(method === 'signedCashMedian' ? {} : { wins, losses, ties: pairs.length - wins - losses }) }]
      })) }]
    })) }
}
const summary = { all: summarize(sample), energyAndMaterials: summarize(sample.filter(row => ['Energy', 'Materials'].includes(row.sector))) }
const commonSampleReferences = Object.fromEntries(periods.map(horizon => {
  const references = sample.filter(row => row.horizons?.[horizon]).map(row => benchmarkByCik.get(row.cik).horizons[horizon].scaledSignedError)
  return [horizon, Object.fromEntries(['signedCashMean', 'lastCash'].map(method =>
    [method, median(references.map(row => Math.abs(row[method])))]))]
}))
summary.postHocExistingBenchmarks = commonSampleReferences
const report = { schemaVersion: 1, role: 'scale-normalized-cash-forecast-diagnostic', scoredIssuers: 0, inputSha256, summary, sample }
const output = new URL('./v4-evidence/cash-scale-diagnostic-2013-2015.json', import.meta.url)
const body = `${JSON.stringify(report, null, 2)}\n`
if (process.argv.includes('--check')) assert.equal(readFileSync(output, 'utf8'), body)
else {
  const temporary = new URL(`${output.href}.tmp`)
  writeFileSync(temporary, body)
  renameSync(temporary, output)
}
console.log(JSON.stringify(summary, null, 2))
