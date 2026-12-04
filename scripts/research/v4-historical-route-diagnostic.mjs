import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { v3Forecast } from './build-v4-research-panel.mjs'
import { continuationFairValue } from './v4-ten-year-safety-margin.mjs'

const hashes = {}
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')
function read (relative, unzip = false) {
  const raw = readFileSync(new URL(relative, import.meta.url))
  const bytes = unzip ? gunzipSync(raw) : raw
  hashes[relative.split('/').at(-1)] = hash(bytes)
  return { record: JSON.parse(bytes), rawHash: hash(raw) }
}
const financialAudit = process.argv.includes('--financial')
const evidence = read(financialAudit ? './v4-evidence/historical-financial-entry-sic-2013-2015.json'
  : './v4-evidence/historical-residual-entry-sic-2013-2015.json').record
assert.equal(evidence.role, financialAudit ? 'pre-entry-depository-and-insurance-sic-population' : 'pre-entry-sic-of-residual-model-issuers')
const sicByCik = new Map(evidence.rows.map((row) => [row.cik, row]))
assert.equal(sicByCik.size, evidence.rows.length)
const originalRate = read('./v4-evidence/select-sector-entry-replay-2015.json').record.rate
const cohorts = [
  ['select-sector-expanded-entry-replay-2015.json', './v4-evidence/select-sector-companyfacts-asof-2015.json.gz'],
  ['select-sector-supplemental-entry-replay-2015.json', '../../tmp-sec-fsds/select-sector-supplemental-companyfacts-asof-2015.json.gz'],
  ['midcap-400-entry-replay-2013.json', '../../tmp-sec-fsds/midcap-400-companyfacts-asof-2013.json.gz'],
]

const insuranceBalances = ['LiabilityForClaimsAndClaimsAdjustmentExpense', 'LiabilityForFuturePolicyBenefits',
  'LiabilityForFuturePolicyBenefitsAndUnpaidClaimsAndClaimsAdjustmentExpense', 'LiabilityForUnpaidClaimsAndClaimsAdjustmentExpenseNet',
  'ReserveForLossesAndLossAdjustmentExpenses']

function financialBalanceEvidence (row, pack) {
  const { sic, filing } = row
  if (!filing || sic === null) return { status: 'sic-unavailable' }
  const bank = evidence.depositorySic.includes(sic)
  const kind = bank ? 'depository-bank' : sic === 6311 ? 'life-insurer' : 'insurance-carrier'
  const tags = pack?.facts?.['us-gaap']
  const instantFacts = tag => (tags?.[tag]?.units?.USD ?? []).filter(fact => fact.accn === filing.accession &&
    fact.filed === filing.filed && fact.form === '10-K' && fact.start == null && fact.end <= filing.filed)
  const periodEnd = filing.periodEnd ?? instantFacts('Assets').map(fact => fact.end).sort().at(-1)
  const balances = []
  if (periodEnd) {
    for (const tag of bank ? ['Deposits'] : insuranceBalances) {
      const amounts = new Set(instantFacts(tag).filter(fact => fact.end === periodEnd).map(fact => fact.val))
      const [valueUSD] = amounts
      if (amounts.size === 1 && Number.isFinite(valueUSD) && valueUSD > 0) balances.push({ tag, valueUSD })
    }
  }
  return { status: balances.length ? 'confirmed' : 'positive-balance-unverified', kind, periodEnd: periodEnd ?? null, balances }
}

const sample = cohorts.flatMap(([file, factsFile], index) => {
  const { record: entry } = read(`./v4-evidence/${file}`)
  const { record: facts, rawHash } = read(factsFile, true)
  const factsName = factsFile.split('/').at(-1)
  assert.equal(hashes[file], evidence.inputSha256[file])
  if (index === 0) assert.equal(rawHash, entry.inputSha256[factsName])
  else assert.equal(hashes[factsName], entry.factsPayloadSha256)
  const { decisionAt } = entry
  assert.equal(facts.decisionAt, decisionAt)
  const issuerFacts = new Map(facts.issuers.map((row) => [row.cik, row]))
  const rate = { ...(entry.rate ?? originalRate), decisionAt }
  const market = { bundle: { quotes: [], rates: [rate] }, sha256: hashes[file] }
  return entry.issuers.filter(({ cik, signals, forecast }) => signals && (financialAudit ? sicByCik.has(cik) : forecast.kernel.model === 'residual')).map((row) => {
    const sic = sicByCik.get(row.cik)
    assert.equal(sic.ticker, row.ticker)
    assert.equal(sic.decisionAt, decisionAt)
    const identity = { cik: row.cik, exchange: row.exchange, security: { securityClass: 'common-stock', securityPath: 'ordinary-common', adrRatio: 1 } }
    const pack = issuerFacts.get(row.cik)
    const args = [pack, `${row.exchange}:${row.ticker}`, row.ticker, decisionAt, market, new Map(), identity]
    const baseline = v3Forecast(...args, {})
    assert.equal(baseline.model, row.forecast.kernel.model)
    assert.equal(baseline.value, row.forecast.v3)
    const balance = financialAudit ? financialBalanceEvidence(sic, pack) : null
    const route = financialAudit ? { corroboratedFinancialKind: balance.status === 'confirmed' ? balance.kind : null }
      : { corroboratedOperatingSic: sic.sic }
    const alternative = v3Forecast(...args, route)
    const routeChanged = baseline.model !== alternative.model
    if (routeChanged) {
      assert.equal(baseline.classification, financialAudit ? 'none' : 'columns')
      assert.equal(alternative.classification, financialAudit ? 'historical-filing' : 'historical-sic')
      assert.equal(alternative.model, financialAudit ? 'residual' : 'owner')
    } else assert.equal(alternative.value, baseline.value)
    const continuationCapped = continuationFairValue(alternative.value, alternative.kernel)
    return { ...sic, ...(balance ? { balance } : {}), priceUSD: row.price, routeChanged,
      baseline: { model: baseline.model, classification: baseline.classification, value: baseline.value, positive: row.signals.v3 },
      alternative: { model: alternative.model, classification: alternative.classification, value: alternative.value,
        positive: alternative.value === null ? null : alternative.value > row.price,
        continuationCapped, status: alternative.status, reasons: alternative.reasons, warnings: alternative.warnings } }
  })
})
assert.equal(sample.length, evidence.rows.length)
const changed = sample.filter(({ routeChanged }) => routeChanged)
const report = { schemaVersion: 1, role: financialAudit ? 'historical-financial-model-route-diagnostic-not-a-published-policy'
  : 'historical-cash-model-route-diagnostic-not-a-published-policy', scoredIssuers: 0,
  inputSha256: hashes, summary: { audited: sample.length, sicKnown: sample.filter(({ sic }) => sic !== null).length,
    routeChanged: changed.length, valuationRetained: changed.filter(({ alternative }) => alternative.value !== null).length,
    valuationWithheld: changed.filter(({ alternative }) => alternative.value === null).length,
    positiveBefore: changed.filter(({ baseline }) => baseline.positive).length,
    positiveAfter: changed.filter(({ alternative }) => alternative.positive).length }, sample }
if (financialAudit) {
  const cash = read('./v4-evidence/comparative-cash-benchmark-2013-2015.json').record
  assert.equal(cash.sample.length, evidence.comparableCount)
  const cashByCik = new Map(cash.sample.map(row => [row.cik, row]))
  const affectedCashRows = changed.map(row => {
    const cashRow = cashByCik.get(row.cik)
    assert.equal(cashRow.decisionAt, row.decisionAt)
    return cashRow
  })
  report.summary.balanceConfirmed = sample.filter(({ balance }) => balance.status === 'confirmed').length
  report.summary.operatingCashBenchmarkImpact = Object.fromEntries([1, 3, 5, 10].map(horizon =>
    [horizon, { before: cash.sample.filter(row => row.horizons?.[horizon]).length,
      removed: affectedCashRows.filter(row => row.horizons?.[horizon]).length }]))
}
const output = new URL(financialAudit ? './v4-evidence/historical-financial-route-diagnostic-2013-2015.json'
  : './v4-evidence/historical-route-diagnostic-2013-2015.json', import.meta.url)
const body = `${JSON.stringify(report, null, 2)}\n`
if (process.argv.includes('--check')) assert.equal(readFileSync(output, 'utf8'), body)
else {
  const temporary = new URL(`${output.href}.tmp`)
  writeFileSync(temporary, body)
  renameSync(temporary, output)
}
console.log(JSON.stringify({ summary: report.summary, changed: changed.map(({ ticker, sic, priceUSD, baseline, alternative }) => ({
  ticker, sic, priceUSD, before: baseline.value, after: alternative.value, capped: alternative.continuationCapped,
})) }, null, 2))
