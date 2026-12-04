import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { reserveRevenueStress } from './v4-reserve-stress.mjs'

const source = new URL('./v4-evidence/proved-reserve-runoff-2013-2015.json', import.meta.url)
const sourceBytes = readFileSync(source)
const base = JSON.parse(sourceBytes)
assert.equal(base.role, 'finite-reserve-cash-sensitivity-before-shareholder-scoring')

// Later original annual reports, consolidated totals in USD. They are never entry inputs.
const subsequent = [
  { cik: 945764, ticker: 'DNR', periodEnd: '2015-12-31', source: 'https://www.sec.gov/Archives/edgar/data/945764/000094576416000092/dnr-20151231x10k.htm',
    schedule: { inflows: 13_413_758_000, production: 7_649_757_000, development: 1_712_693_000, taxes: 657_560_000,
      net: 3_393_748_000, discount: 1_503_624_000, present: 1_890_124_000 } },
  { cik: 821189, ticker: 'EOG', periodEnd: '2015-12-31', source: 'https://www.sec.gov/Archives/edgar/data/821189/000082118916000054/a2015123110-k.htm',
    schedule: { inflows: 68_720_648_000, production: 32_060_855_000, development: 15_785_811_000, taxes: 4_616_201_000,
      net: 16_257_781_000, discount: 6_636_385_000, present: 9_621_396_000 } },
  { cik: 315852, ticker: 'RRC', periodEnd: '2015-12-31', source: 'https://www.sec.gov/Archives/edgar/data/315852/000156459016013402/rrc-10k_20151231.htm',
    schedule: { inflows: 21_290_873_000, production: 10_411_360_000, development: 2_213_582_000, taxes: 2_007_794_000,
      net: 6_658_137_000, discount: 3_932_274_000, present: 2_725_863_000 } },
]

const sample = subsequent.map((later) => {
  const prior = base.sample.find(({ cik }) => cik === later.cik)
  assert.equal(prior.ticker, later.ticker)
  assert.equal(prior.reserve.periodEnd, '2014-12-31')
  assert.ok(prior.decisionAt < later.periodEnd)
  const before = prior.reserve.schedule
  const after = later.schedule
  const first = reserveRevenueStress(before, [after.inflows / before.inflows])
  const second = reserveRevenueStress(after, [1])
  assert.ok(first && second)
  const meanFactor = (first.timingFactor + second.timingFactor) / 2
  const meanNet = (after.net + before.net) / 2
  const changes = {
    salesProceeds: meanFactor * (after.inflows - before.inflows),
    productionCosts: meanFactor * (before.production - after.production),
    developmentCosts: meanFactor * (before.development - after.development),
    incomeTaxes: meanFactor * (before.taxes - after.taxes),
    timingFactor: meanNet * (second.timingFactor - first.timingFactor),
  }
  const observedChange = after.present - before.present
  assert.ok(Math.abs(Object.values(changes).reduce((sum, value) => sum + value, 0) - observedChange) < 0.01)
  const contributionUSD = Object.fromEntries(Object.entries(changes).map(([key, value]) => [key, Math.round(value)]))
  const roundingUSD = observedChange - Object.values(contributionUSD).reduce((sum, value) => sum + value, 0)
  return { cik: prior.cik, ticker: prior.ticker, startingPeriodEnd: prior.reserve.periodEnd, startingSource: prior.filing.source,
    startingPresentValueUSD: before.present, subsequent: later, observedChangeUSD: observedChange,
    subsequentInflowsOnlyAtStartingCostsAndTimingUSD: first.scenarios[0].presentValue,
    contributionUSD, roundingUSD }
})
const report = { schemaVersion: 1, role: 'after-entry-reserve-remeasurement-accounting-diagnostic', scoredIssuers: 0,
  sourceSha256: createHash('sha256').update(sourceBytes).digest('hex'),
  interpretation: 'Exact midpoint decomposition of change in net cash times the disclosed timing factor. These are changes in reserve estimates, not realized cash or causal price-only effects. The fixed-cost sensitivity uses later inflows to diagnose assumptions and is not a historical forecast.',
  sample }
const output = new URL('./v4-evidence/proved-reserve-remeasurement-2015.json', import.meta.url)
const body = `${JSON.stringify(report, null, 2)}\n`
if (process.argv.includes('--check')) assert.equal(readFileSync(output, 'utf8'), body)
else {
  const temporary = new URL(`${output.href}.tmp`)
  writeFileSync(temporary, body)
  renameSync(temporary, output)
}
console.log(JSON.stringify(sample.map(({ ticker, startingPresentValueUSD, subsequentInflowsOnlyAtStartingCostsAndTimingUSD, subsequent: row, contributionUSD }) => ({
  ticker, startingPresentValueUSD, subsequentInflowsOnlyAtStartingCostsAndTimingUSD, reportedEndUSD: row.schedule.present, contributionUSD,
})), null, 2))
