import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { CONTINUATION_CANDIDATE } from './v4-continuation-policy.mjs'

const inputSha256 = {}
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')
function read (relative, unzip = false) {
  const raw = readFileSync(new URL(relative, import.meta.url))
  const bytes = unzip ? gunzipSync(raw) : raw
  inputSha256[relative.split('/').at(-1)] = hash(bytes)
  return { data: JSON.parse(bytes), rawSha256: hash(raw), payloadSha256: hash(bytes) }
}
const registration = read('./v4-refinancing-diagnostic-registration.json').data
assert.equal(registration.role, 'point-in-time-refinancing-diagnostic-registration')
const cohortInputs = [
  ['select-sector-exchange-cover-evidence-2015.json', './v4-evidence/select-sector-companyfacts-asof-2015.json.gz'],
  ['select-sector-supplemental-covers-2015.json', '../../tmp-sec-fsds/select-sector-supplemental-companyfacts-asof-2015.json.gz'],
  ['midcap-400-covers-2013.json', '../../tmp-sec-fsds/midcap-400-companyfacts-asof-2013.json.gz'],
]
const DAY = 86_400_000
const elapsed = (from, to) => (Date.parse(to) - Date.parse(from)) / DAY
const usd = (tags, tag) => tags[tag]?.units?.USD ?? []
const matchingAccession = (fact, filing) => fact.accn === filing.accession && fact.filed === filing.filed && fact.form === registration.filing.form

function pickFact (tags, tag, filing, instant) {
  const unique = new Map()
  for (const fact of usd(tags, tag)) {
    if (!matchingAccession(fact, filing) || fact.end !== filing.periodEnd || !Number.isFinite(fact.val)) continue
    const length = elapsed(fact.start, fact.end) + 1
    if (instant ? fact.start != null : !(length >= 350 && length <= 380)) continue
    unique.set(`${fact.start ?? ''}/${fact.val}`, { tag, valueUSD: fact.val, ...(fact.start ? { periodStart: fact.start } : {}) })
  }
  return unique.size === 1 ? [...unique.values()][0] : null
}

function evaluate (entry, cover, pack, decisionAt, sector) {
  const row = { cik: entry.cik, ticker: entry.ticker, decisionAt, sector, model: entry.forecast.kernel.model, signals: entry.signals }
  if (row.model !== 'owner') return { ...row, status: 'other-valuation-model' }
  if (!cover?.filing || !pack?.facts?.['us-gaap']) return { ...row, status: 'filing-or-us-gaap-facts-unavailable' }
  assert.equal(cover.ticker, entry.ticker)
  const tags = pack.facts['us-gaap']
  const periodEnd = cover.filing.periodEnd ?? usd(tags, 'Assets')
    .filter((fact) => matchingAccession(fact, cover.filing) && fact.start == null && fact.end <= cover.filing.filed)
    .map((fact) => fact.end).sort().at(-1)
  const filing = { ...cover.filing, periodEnd: periodEnd ?? null }
  assert.ok(filing.filed < decisionAt)
  if (!periodEnd || periodEnd > filing.filed || elapsed(periodEnd, decisionAt) > registration.filing.maximumFiscalEndAgeDays) {
    return { ...row, filing, status: 'period-missing-or-outside-annual-window' }
  }
  const facts = Object.fromEntries(Object.entries(registration.metrics).map(([key, aliases]) => {
    const instant = key === 'cashOnBalanceSheet' || key === 'currentDebtLowerBound'
    const found = aliases.map((tag) => pickFact(tags, tag, filing, instant)).filter(Boolean)
    const allowNegative = key === 'operatingCash' || key === 'operatingIncome'
    return [key, found.filter((fact) => allowNegative || fact.valueUSD >= 0)]
  }))
  const balances = facts.currentDebtLowerBound.map((item) => item.valueUSD)
  const cash = facts.cashOnBalanceSheet[0]?.valueUSD ?? null
  const debt = balances.length ? Math.max(...balances) : null
  const [operating] = facts.operatingCash
  const [property] = facts.propertyPurchases
  const annualCashLessPropertyUSD = operating && property && operating.periodStart === property.periodStart
    ? operating.valueUSD - property.valueUSD : null
  const [income] = facts.operatingIncome
  const [interest] = facts.cashInterest
  const coverageFlag = income && interest && income.periodStart === interest.periodStart
    ? interest.valueUSD > 0 && income.valueUSD < interest.valueUSD : null
  const currentDebtExceedsCash = cash !== null && debt !== null ? debt > cash : null
  const fundingFlag = annualCashLessPropertyUSD !== null && currentDebtExceedsCash !== null
    ? annualCashLessPropertyUSD < 0 && currentDebtExceedsCash : null
  return { ...row, status: 'annual-diagnostic', filing, facts, annualCashLessPropertyUSD,
    currentDebtLowerBoundUSD: debt, currentDebtExceedsCash, coverageFlag, fundingFlag }
}

const holdings = read('./v4-evidence/select-sector-settlement-identity-audit-2015.json').data
const originalSectors = new Map(holdings.securities.map(({ cik, holding }) => [cik, holding.sector]))
const sample = registration.sample.flatMap((name, index) => {
  const entry = read(`./v4-evidence/${name}`).data
  const [coverName, factsPath] = cohortInputs[index]
  const { data: listings, rawSha256: coverSha256 } = read(`./v4-evidence/${coverName}`)
  const archive = read(factsPath, true)
  assert.equal(coverSha256, entry.inputSha256[coverName])
  if (index === 0) assert.equal(archive.rawSha256, entry.inputSha256[factsPath.split('/').at(-1)])
  else assert.equal(archive.payloadSha256, entry.factsPayloadSha256)
  assert.equal(listings.decisionAt, entry.decisionAt)
  assert.equal(archive.data.decisionAt, entry.decisionAt)
  assert.deepEqual(entry.candidate, CONTINUATION_CANDIDATE)
  const covers = new Map(listings.securities.map((row) => [row.cik, row]))
  const packs = new Map(archive.data.issuers.map((row) => [row.cik, row]))
  return entry.issuers.filter(({ signals }) => signals).map((row) => {
    const sector = row.sector ?? (index === 0 ? originalSectors.get(row.cik) : null) ?? null
    return evaluate(row, covers.get(row.cik), packs.get(row.cik), entry.decisionAt, sector)
  })
})
assert.equal(sample.length, new Set(sample.map(({ cik }) => cik)).size)
const candidateId = CONTINUATION_CANDIDATE.id
const groups = {
  retainedPositive: sample.filter(({ signals }) => signals[candidateId]),
  removedPositive: sample.filter(({ signals }) => signals.v3 && !signals[candidateId]),
  neitherPositive: sample.filter(({ signals }) => !signals.v3 && !signals[candidateId]),
}
assert.equal(Object.values(groups).reduce((sum, rows) => sum + rows.length, 0), sample.length)
const summary = Object.fromEntries(Object.entries(groups).map(([name, rows]) => [name, {
  entries: rows.length, ownerEntries: rows.filter((row) => row.model === 'owner').length,
  fundingFlagKnown: rows.filter((row) => typeof row.fundingFlag === 'boolean').length,
  fundingFlagTrue: rows.filter((row) => row.fundingFlag === true).length,
  cashInterestCoverageFlagKnown: rows.filter((row) => typeof row.coverageFlag === 'boolean').length,
  cashInterestCoverageFlagTrue: rows.filter((row) => row.coverageFlag === true).length,
}]))
const report = { schemaVersion: 1, role: 'diagnostic-funding-risk-without-release-scoring', inputSha256, scoredIssuers: 0, summary, sample }
const output = new URL('./v4-evidence/refinancing-diagnostic-2013-2015.json', import.meta.url)
const body = `${JSON.stringify(report, null, 2)}\n`
if (process.argv.includes('--check')) assert.equal(readFileSync(output, 'utf8'), body)
else {
  const temporary = new URL(`${output.href}.tmp`)
  writeFileSync(temporary, body)
  renameSync(temporary, output)
}
console.log(JSON.stringify(summary, null, 2))
