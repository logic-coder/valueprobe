import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { reserveRevenueStress } from './v4-reserve-stress.mjs'

const inputs = {}
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')
function read (path, unzip = false) {
  const raw = readFileSync(new URL(path, import.meta.url))
  const bytes = unzip ? gunzipSync(raw) : raw
  inputs[path.split('/').at(-1)] = hash(bytes)
  return { record: JSON.parse(bytes), rawHash: hash(raw) }
}
const registration = read('./v4-reserve-runoff-registration.json').record
const population = read('./v4-evidence/historical-proved-reserve-sic-2013-2015.json').record
assert.equal(population.role, 'pre-entry-upstream-sic-population')
assert.equal(inputs['v4-reserve-runoff-registration.json'], population.inputSha256['v4-reserve-runoff-registration.json'])

const legacy = 'DiscountedFutureNetCashFlowsRelatingToProvedOilAndGasReserves'
const modern = 'FutureNetCashFlowsRelatingToProvedOilAndGasReserves'
const standardized = 'StandardizedMeasureOfDiscountedFutureNetCashFlow'
const families = [
  { inflows: [legacy + 'FutureCashInflows'], production: [legacy + 'FutureProductionCosts', legacy + 'FutureProductionCosts1'],
    development: [legacy + 'FutureDevelopmentCosts', legacy + 'FutureDevelopmentCosts1'], taxes: [legacy + 'FutureIncomeTaxExpense', legacy + 'FutureIncomeTaxExpense1'],
    net: [legacy + 'FutureNetCashFlows'], discount: [legacy + '10PercentAnnualDiscountForEstimatedTimingOfCashFlows'], present: [legacy + 'StandardizedMeasure'] },
  { inflows: [modern + 'CashInflows'], production: [modern + 'ProductionCosts'], development: [modern + 'DevelopmentCosts'],
    taxes: [modern + 'IncomeTaxExpense'], net: [modern + 'NetCashFlows'], discount: [modern + 'TenPercentAnnualDiscountForEstimatedTimingOfCashFlows'],
    present: [standardized + 'RelatingToProvedOilAndGasReserves', standardized + 'sRelatingToProvedOilAndGasReserves'] },
]
function forFiling (raw, filing, periodEnd) {
  return (raw ?? []).filter(({ accn, filed, form, end }) => accn === filing.accession && filed === filing.filed && form === '10-K' &&
    (periodEnd ? end === periodEnd : end <= filed))
}
function ratioInputs (facts, filing) {
  const gaap = facts?.['us-gaap'] ?? {}
  const periodEnd = filing.periodEnd ?? forFiling(gaap.Assets?.units.USD, filing)
    .filter((row) => !row.start).map(({ end }) => end).sort().at(-1)
  if (!periodEnd) return { status: 'true-fiscal-period-unavailable' }
  const tables = []
  for (const family of families) {
    const candidates = Object.fromEntries(Object.entries(family).map(([key, aliases]) => [key, aliases.flatMap((tag) =>
      forFiling(gaap[tag]?.units.USD, filing, periodEnd).map((fact) => ({ ...fact, tag })))]))
    for (const start of new Set(candidates.inflows.map((row) => row.start ?? null))) {
      const lines = Object.fromEntries(Object.entries(candidates).map(([key, group]) => [key, group.filter((row) => (row.start ?? null) === start)]))
      const amounts = Object.fromEntries(Object.entries(lines).map(([key, group]) => {
        const values = new Set(group.map((row) => row.val))
        return [key, values.size === 1 ? [...values][0] : null]
      }))
      if (Object.values(amounts).some((amount) => !Number.isSafeInteger(amount))) continue
      const { inflows, net, present } = amounts
      const production = Math.abs(amounts.production)
      const development = Math.abs(amounts.development)
      const taxes = inflows - production - development - net
      const discount = net - present
      if (Math.abs(taxes) !== Math.abs(amounts.taxes) || Math.abs(discount) !== Math.abs(amounts.discount)) continue
      const schedule = { inflows, production, development, taxes, net, discount, present }
      if (reserveRevenueStress(schedule, [1])) tables.push({ periodEnd, start, schedule, tags: Object.fromEntries(
        Object.entries(lines).map(([key, group]) => [key, [...new Set(group.map((row) => row.tag))]])) })
    }
  }
  if (!tables.length) return { periodEnd, status: 'complete-entity-schedule-not-reconciled' }
  if (new Set(tables.map(({ schedule }) => JSON.stringify(schedule))).size !== 1) return { periodEnd, status: 'competing-entity-schedules' }
  return { ...tables[0], status: 'reconciled-company-facts' }
}

const originalControls = {
  945764: { accession: '0000945764-15-000013', periodEnd: '2014-12-31', source: 'https://www.sec.gov/Archives/edgar/data/945764/000094576415000013/dnr-20141231x10k.htm',
    schedule: { inflows: 34_761_067_000, production: 14_563_782_000, development: 2_319_727_000, taxes: 5_711_897_000,
      net: 12_165_661_000, discount: 6_257_533_000, present: 5_908_128_000 },
    common: { date: '2015-01-31', shares: 356_635_504 }, statedOilUsdPerBarrel: 94.99 },
  821189: { accession: '0000821189-15-000010', periodEnd: '2014-12-31', source: 'https://www.sec.gov/Archives/edgar/data/821189/000082118915000010/a2014123110-k.htm',
    schedule: { inflows: 146_950_221_000, production: 51_633_293_000, development: 20_494_765_000, taxes: 23_185_714_000,
      net: 51_636_449_000, discount: 23_713_031_000, present: 27_923_418_000 } },
}
const factsPaths = ['./v4-evidence/select-sector-companyfacts-asof-2015.json.gz',
  '../../tmp-sec-fsds/select-sector-supplemental-companyfacts-asof-2015.json.gz', '../../tmp-sec-fsds/midcap-400-companyfacts-asof-2013.json.gz']
const sourceByCik = new Map(population.rows.filter(({ sic }) => sic === 1311).map((row) => [row.cik, row]))
const sample = registration.sample.flatMap((name, index) => {
  const { record: entry } = read('./v4-evidence/' + name)
  const { record: facts, rawHash } = read(factsPaths[index], true)
  const factsName = factsPaths[index].split('/').at(-1)
  if (index === 0) assert.equal(rawHash, entry.inputSha256[factsName])
  else assert.equal(inputs[factsName], entry.factsPayloadSha256)
  assert.equal(inputs[name], population.inputSha256[name])
  assert.equal(entry.decisionAt, facts.decisionAt)
  const byCik = new Map(facts.issuers.map((row) => [row.cik, row.facts]))
  return entry.issuers.filter(({ cik }) => sourceByCik.has(cik)).map((entryRow) => {
    const basis = sourceByCik.get(entryRow.cik)
    assert.equal(basis.ticker, entryRow.ticker)
    assert.equal(basis.decisionAt, entry.decisionAt)
    assert.ok(basis.filing.filed < entry.decisionAt)
    const pack = byCik.get(entryRow.cik)
    let reserve = ratioInputs(pack, basis.filing)
    const control = originalControls[entryRow.cik]
    if (control) {
      assert.equal(control.accession, basis.filing.accession)
      assert.equal(control.source, basis.filing.source)
      if (reserve.schedule) assert.deepEqual(reserve.schedule, control.schedule)
      else reserve = { periodEnd: control.periodEnd, schedule: control.schedule, status: 'reconciled-original-consolidated-table' }
    }
    const common = forFiling(pack?.dei?.EntityCommonStockSharesOutstanding?.units.shares, basis.filing)
      .filter((row) => row.start == null && Number.isSafeInteger(row.val) && row.val > 0)
    const shareDate = common.map(({ end }) => end).sort().at(-1)
    const counts = new Set(common.filter(({ end }) => end === shareDate).map(({ val }) => val))
    const reported = counts.size === 1 ? { date: shareDate, shares: [...counts][0] } : null
    if (reported && control?.common) assert.deepEqual(reported, control.common)
    const shareCount = control?.common ?? reported
    const marketCapitalization = shareCount ? Math.round(entryRow.price * shareCount.shares) : null
    const sensitivity = reserve.schedule ? reserveRevenueStress(reserve.schedule, registration.scenarios.revenueMultipliers, marketCapitalization) : null
    return { ...basis, priceUSD: entryRow.price, v3: entryRow.forecast.v3, signals: entryRow.signals,
      reserve, ...(control ? { originalCheck: control } : {}), shareCount, marketCapitalization, sensitivity }
  })
})
assert.equal(sample.length, sourceByCik.size)
assert.equal(new Set(sample.map(({ cik }) => cik)).size, sample.length)
const summary = { comparable: population.comparableCount, confirmedUpstream: sample.length,
  sicUnavailable: population.rows.filter(({ sic }) => sic === null).length,
  schedulesReconciled: sample.filter(({ sensitivity }) => sensitivity).length,
  withShareCountAndSchedule: sample.filter(({ sensitivity, shareCount }) => sensitivity && shareCount).length }
const report = { schemaVersion: 1, role: 'finite-reserve-cash-sensitivity-before-shareholder-scoring', scoredIssuers: 0,
  inputSha256: inputs, summary, sample }
const file = new URL('./v4-evidence/proved-reserve-runoff-2013-2015.json', import.meta.url)
const body = `${JSON.stringify(report, null, 2)}\n`
if (process.argv.includes('--check')) assert.equal(readFileSync(file, 'utf8'), body)
else {
  const temporary = new URL(`${file.href}.tmp`)
  writeFileSync(temporary, body)
  renameSync(temporary, file)
}
console.log(JSON.stringify({ summary, cases: sample.map(({ ticker, reserve, sensitivity }) => ({ ticker, status: reserve.status,
  requiredResidualUSD: sensitivity?.scenarios.map(({ equityResidual }) => equityResidual) })) }, null, 2))
