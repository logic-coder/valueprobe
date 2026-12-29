import { createHash } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { loadFilingTimes } from './filing-availability.mjs'
import { publishedValue } from '../../src/lib/policy.js'
import { yearRow } from './pit-panel-2015.mjs'
import { statementRouteProof } from './v4-route-proof.mjs'
import { v3Forecast } from './build-v4-research-panel.mjs'
import { diagnosticEffectivenessGates, scoreSafetyMargin } from './v4-ten-year-safety-margin.mjs'

// The frozen Russell 1000 2015 release sample is scored outside the protocol
// panel contract: the sample was sealed before outcomes, the panel is frozen
// here, and the same ten-year safety scorer is applied with validateContract off.
const root = process.cwd()
const FROZEN_RELEASE_SAMPLE_POLICY_SHA256 = 'bfd058cfcdb72883f7ce297910c5657b0a52046020f73c197431fffde7accda5'
const FROZEN_RELEASE_SAMPLE_VALUES_FILE = 'scripts/research/v4-evidence/v4-release-sample-2015-frozen-published-values-bfd058cf.json'
// Outcome facts are committed as shards because one gzip exceeds V8's string limit.
const factsShards = ['a', 'b', 'c', 'd'].map((part) => `scripts/research/v4-evidence/spdr-russell-1000-outcome-facts-2025-${part}.json.gz`)
const factsByCik = new Map()
for (const shard of factsShards) {
  for (const issuer of JSON.parse(gunzipSync(readFileSync(resolve(root, shard))).toString('utf8'))) factsByCik.set(String(issuer.cik), issuer)
}
const decisionAt = '2015-12-31'
const outcomeCutoff = '2026-12-13'
const historyStart = 2011
const outcomeStart = 2016
const outcomeEnd = 2025
const sampleFile = 'scripts/research/v4-evidence/spdr-russell-1000-release-sample-2015.json'
const closeFile = 'scripts/research/v4-evidence/spdr-russell-1000-close-leads-2015.json'
const coversFile = 'scripts/research/v4-evidence/spdr-russell-1000-entry-covers-2015.json'
const rateFile = 'scripts/research/v4-evidence/spdr-russell-1000-entry-rate-2015.json'
const outcomeFactsShards = factsShards
const repairEvidence = process.argv.includes('--evidence-repair')
const panelFile = repairEvidence ? 'scripts/research/v4-release-outcome-panel-2015-repaired.json' : 'scripts/research/v4-release-outcome-panel-2015.json'
const scoreFile = repairEvidence ? 'public/research/v4-release-sample-outcome-score-repaired.json' : 'public/research/v4-release-sample-outcome-score.json'
const check = process.argv.includes('--check')
const historyOptions = repairEvidence
  ? { visibleOnly: true, requireDiluted: false, epsIncomeBasis: 'available-to-common' }
  : { visibleOnly: true, requireDiluted: false }
const observationOptions = repairEvidence
  ? { visibleOnly: false, outcomeVersion: 'first-as-filed', requireDiluted: false, epsIncomeBasis: 'available-to-common', capexComponents: true }
  : { visibleOnly: false, outcomeVersion: 'first-as-filed', requireDiluted: false }

const hash = (value) => createHash('sha256').update(value).digest('hex')
const readJson = (path) => JSON.parse(readFileSync(resolve(root, path), 'utf8'))
const writeJson = (path, value) => {
  const temporary = `${path}.tmp`
  writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`)
  renameSync(temporary, path)
}
function readFrozenReleaseSampleValues () {
  const frozen = readJson(FROZEN_RELEASE_SAMPLE_VALUES_FILE)
  if (frozen.role !== 'v4-release-sample-frozen-published-values-bfd058cf') throw new Error('Unexpected frozen release-sample values role')
  if (frozen.policySha256 !== FROZEN_RELEASE_SAMPLE_POLICY_SHA256) throw new Error('Frozen release-sample policy binding changed')
  for (const source of [frozen.sourceScore, frozen.sourcePanel, frozen.sample]) {
    if (source.sha256 !== hash(readFileSync(resolve(root, source.path)))) throw new Error(`Frozen release-sample source differs: ${source.path}`)
  }
  return new Map(Object.entries(frozen.values).map(([cik, value]) => [Number(cik), {
    status: value.status,
    value: value.value,
    marginOfSafety: value.marginOfSafety,
    inputs: value.inputs,
    warnings: value.warnings,
    reasons: value.reasons,
  }]))
}
const round = (value) => Number.isFinite(value) ? Math.round(value * 10000) / 10000 : null
const sectorFor = (sic) => sic === null ? 'Unclassified' : sic < 1000 ? 'Agriculture' : sic < 1500 ? 'Mining' : sic < 1800 ? 'Construction' : sic < 4000 ? 'Manufacturing' : sic < 4900 ? 'Utilities' : sic < 5200 ? 'Wholesale' : sic < 6000 ? 'Retail' : sic < 6800 ? 'Financials' : sic < 9000 ? 'Services' : 'Public administration'
const sameSource = (left, right) => Boolean(left?.source) && left.source === right?.source && left.status === 'reported' && right?.status === 'reported'

const sample = readJson(sampleFile)
const closeLeads = readJson(closeFile)
const covers = readJson(coversFile)
const rate = readJson(rateFile)
const entrySic = readJson('scripts/research/v4-evidence/spdr-russell-1000-entry-sic-2015.json')
const entrySicByCik = new Map(entrySic.rows.map((row) => [String(row.cik), row]))
const members = sample.rows.filter((row) => row.decision === 'member')
const closeByCik = new Map(closeLeads.rows.map((row) => [row[1], row]))
const coverByCik = new Map(covers.securities.map((row) => [row.cik, row]))
// shortcut: splits are inferred from cover-share jumps that are stable on both
// sides and near 3:2/2:1/3:1/4:1/5:1/10:1; exact split dates are not fetched.
const splitFactors = [1.5, 2, 3, 4, 5, 6, 8, 10, 15, 1 / 15, 1 / 10, 1 / 8, 1 / 6, 1 / 5, 1 / 4, 1 / 3, 1 / 2, 1 / 1.5]
const detectSplits = (rows, tolerance = 0.1, afterLimit = 1.3) => {
  const shares = rows.map((item) => item.shares ?? coverOf(item))
  const splits = []
  for (let index = 1; index < shares.length; index += 1) {
    const ratio = shares[index] / shares[index - 1]
    if (ratio > 1.22 && ratio < 1.7) continue
    if (ratio < 0.82 && ratio > 0.6) continue
    const factor = splitFactors.find((candidate) => Math.abs(ratio - candidate) / candidate <= tolerance)
    if (!factor) continue
    const after = (index === shares.length - 1 || shares[index + 1] / shares[index] < afterLimit)
      && (index >= shares.length - 2 || shares[index + 2] / shares[index + 1] < afterLimit)
    if (after) splits.push({ at: rows[index].periodEnd, factor })
  }
  return splits
}
const coverOf = (item) => item?.unitAudit?.endingShares ? Number(item.unitAudit.endingShares.rawValue) * item.unitAudit.endingShares.scaleFactor * item.unitAudit.endingShares.targetSharesPerRawShare : null

const symbols = members.map((row) => {
  const close = closeByCik.get(row.cik)
  const cover = coverByCik.get(row.cik)
  const exchange = cover?.status === 'verified' ? cover.exchange : 'NYSE'
  const price = close && close[3] === 'both-close-values-match' ? round(close[4]) : null
  return { ...row, exchange, symbol: `${exchange}:${row.ticker}`, price, sic: Number.isFinite(row.evidence.sic) ? row.evidence.sic : null }
})
const bundle = {
  quotes: symbols.filter((row) => row.price !== null).map((row) => ({ cik: row.cik, ticker: row.ticker, decisionAt, asOf: decisionAt, price: row.price })),
  rates: [{ decisionAt, asOf: rate.asOf, yieldPct: rate.yieldPct, source: rate.source, sourceUrl: rate.sourceUrl, method: rate.method }],
}
const market = { bundle, sha256: hash(JSON.stringify(bundle)) }
const filingTimes = loadFilingTimes()

const identityFor = (row) => ({ cik: row.cik, exchange: row.exchange, security: { securityClass: 'common-stock', securityPath: 'common', adrRatio: 1, identitySha256: hash(`${row.cik}:${row.ticker}:common-stock`) } })

const companies = []
const publishedValues = new Map()
for (const row of symbols) {
  const raw = factsByCik.get(String(row.cik))
  if (!raw) continue
  const context = { asOf: decisionAt, cutoff: outcomeCutoff, exchange: row.exchange, filingTimes }
  const routeProof = repairEvidence ? statementRouteProof(entrySicByCik.get(String(row.cik)), raw, decisionAt) : null
  const history = []
  for (let fy = historyStart; fy <= 2015; fy += 1) {
    const item = yearRow(raw, row.cik, row.ticker, fy, historyOptions, null, context)
    if (item) history.push(item)
  }
  if (!history.length) continue
  const observations = []
  for (let fy = outcomeStart; fy <= outcomeEnd; fy += 1) {
    const item = yearRow(raw, row.cik, row.ticker, fy, observationOptions, null, context)
    if (item && item.periodEnd > decisionAt) observations.push(item)
  }
  const entryBeforeAdjust = history.at(-1)
  const splits = detectSplits([...history, ...observations], repairEvidence ? 0.15 : 0.1, repairEvidence ? 1.7 : 1.3)
  const adjust = (item) => {
    const factor = splits.filter((split) => split.at <= item.periodEnd).reduce((product, split) => product * split.factor, 1)
    if (factor === 1) return item
    return { ...item, shares: (item.shares ?? coverOf(item)) / factor, eps: Number.isFinite(item.eps) ? item.eps * factor : item.eps }
  }
  for (let index = 0; index < history.length; index += 1) history[index] = adjust(history[index])
  for (let index = 0; index < observations.length; index += 1) observations[index] = adjust(observations[index])
  const financialCompany = repairEvidence && routeProof ? routeProof.financial : sectorFor(row.sic) === 'Financials'
  if (repairEvidence && financialCompany) {
    for (let index = 0; index < observations.length; index += 1) {
      const item = observations[index]
      if (item.capex != null) continue
      observations[index] = {
        ...item,
        capex: 0,
        inputEvidence: item.inputEvidence?.map((entry) => entry.inputRole === 'capital-expenditure'
          ? { ...entry, status: 'derived-zero', rawValue: 0, value: 0, targetValue: 0 }
          : entry),
      }
    }
  }
  // The frozen baseline captured entry before split adjustment; the repair
  // version compares entry shares on the same split-adjusted basis as outcomes.
  const entry = repairEvidence ? history.at(-1) : entryBeforeAdjust
  const entryCover = entry.shares ?? coverOf(entry)
  const entryShares = Number.isFinite(entryCover) && entryCover > 0 ? entryCover : null
  // shortcut: 0.6..1.67 tolerates a decade of issuance and buybacks once splits are removed
  const ratios = [entryShares, ...observations.map((item) => item.shares ?? coverOf(item))].filter((value) => Number.isFinite(value) && value > 0)
  const shareValues = [entryShares, ...observations.map((item) => item.shares ?? coverOf(item))]
  const shareInDefaultBand = ratios.length === observations.length + 1 && ratios.every((value) => value / entryShares >= 0.6 && value / entryShares <= 1.67)
  const shareHasNoJump = shareValues.length === observations.length + 1 && shareValues.every((value, index) => {
    if (index === 0) return Number.isFinite(value) && value > 0
    return Number.isFinite(value) && value > 0 && value / shareValues[index - 1] >= 0.6 && value / shareValues[index - 1] <= 1.7
  })
  const shareStable = shareInDefaultBand || (repairEvidence && shareHasNoJump && ratios.every((value) => value / entryShares >= 0.25 && value / entryShares <= 4))
  const cashLineage = (item) => {
    const ocf = item.inputEvidence?.find((input) => input.inputRole === 'operating-cash-flow')
    const capex = item.inputEvidence?.find((input) => input.inputRole === 'capital-expenditure')
    return sameSource(ocf, capex) || (repairEvidence && financialCompany && ocf?.status === 'reported' && capex?.status === 'derived-zero')
  }
  const cashRows = observations.every(cashLineage)
  const reasons = []
  if (observations.length < 10) reasons.push('V4_RESEARCH_OUTCOME_INCOMPLETE')
  if (!entryShares) reasons.push('V4_RESEARCH_ENTRY_SHARES_MISSING')
  if (observations.length >= 10 && !shareStable) reasons.push('V4_RESEARCH_SHARE_BASIS_CHANGED')
  if (observations.length >= 10 && !cashRows) reasons.push('V4_RESEARCH_CASH_LINEAGE_MISSING')
  const usableBase = history.slice(-3).every((item) => {
    const eps = Number.isFinite(item.eps) ? item.eps : Number(item.income) / Number(item.shares ?? coverOf(item))
    return Number.isFinite(eps) && eps > 0
  })
  if (!usableBase) reasons.push('V4_RESEARCH_INPUT_MISSING')
  const status = reasons.length ? 'refused' : 'eligible'
  const outcomeEvidenceReady = Boolean(entryShares) && observations.length >= 10 && shareStable && cashRows
  const attribution = {
    status: repairEvidence ? (outcomeEvidenceReady ? 'resolved' : 'unresolved') : status === 'eligible' ? 'resolved' : 'unresolved',
    policy: 'cash remains attributed to the frozen entry claim only with ten consecutive first-as-filed years, a stable share basis and same-filing operating cash and capex; pre-entry index actions are in the sealed roster',
    events: [],
    reasons: [],
  }
  const common = { fy: 'fy', periodStart: 'periodStart', periodEnd: 'periodEnd', availableAt: 'availableAt', effectiveAt: 'effectiveAt', inputEvidence: 'inputEvidence', unitReconciled: 'unitReconciled', unitReasons: 'unitReasons', unitAudit: 'unitAudit', source: 'source' }
  const project = (rows, fields) => rows.map((item) => Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, typeof value === 'function' ? value(item) : item[key]])))
  let forecast = null
  const capture = (cik, stock, annual, options) => {
    try { publishedValues.set(cik, publishedValue(options.prepared, options)) } catch { publishedValues.set(cik, { status: 'refused', reasons: ['V4_RESEARCH_INPUT_MISSING'], warnings: [], inputs: { pointEstimateAllowed: false, comparability: 'non-comparable' } }) }
  }
  const routeEvidence = routeProof
    ? { industryRoute: { financial: routeProof.financial } }
    : null
  forecast = v3Forecast(raw, row.symbol, row.ticker, decisionAt, market, filingTimes, identityFor(row), routeEvidence, capture)
  if (forecast.status === 'ok' && !publishedValues.has(row.cik)) throw Error(`Missing published replay for ${row.ticker}`)
  companies.push({
    ticker: row.ticker, cik: row.cik, companyId: row.cik, exchange: row.exchange, industry: sectorFor(row.sic),
    financialInstitution: sectorFor(row.sic) === 'Financials', split: 'final-holdout',
    decisionAt, entryAt: forecast.entryAt ?? decisionAt, entryYear: entry.fy, status, reasons,
    entryShares, entrySharesSource: entry.sharesSource, entrySharesAvailableAt: entry.availableAt, entrySharesUnit: 'shares', entrySharesBasis: 'decision-date-common-share',
    corporateActionAttribution: attribution,
    ...(repairEvidence ? { routeProof: routeProof ? { kind: routeProof.kind, sic: routeProof.sic, accession: routeProof.accession, statements: routeProof.statements.map((row) => row.tag) } : null } : {}),
    epsSeries: project(history, { ...common, val: (item) => item.eps }),
    baseYears: project(history, { ...common, income: 'income', openingEquity: 'openingEquity', ocf: 'ocf', capex: 'capex', shares: 'shares', depreciation: 'depreciation', sbc: 'sbc', nonoperatingGain: 'nonoperatingGain', operatingIncome: 'operatingIncome', dividendsPerShare: 'dividendsPerShare' }),
    observations: project(observations, { ...common, ocf: 'ocf', capex: 'capex', shares: (item) => item.shares ?? coverOf(item) }),
    epsObservations: project(observations, { ...common, eps: 'eps' }),
    outcomeAudit: project(observations, { ...common, shares: (item) => item.shares ?? item.unitAudit?.endingShares?.value ?? null, eps: 'eps', fcf: 'fcf', sources: 'sources' }),
    v3Forecasts: [forecast],
  })
}

const counts = {
  members: members.length,
  withFacts: companies.length,
  priced: companies.filter((company) => company.v3Forecasts[0]?.quote).length,
  eligible: companies.filter((company) => company.status === 'eligible').length,
  refused: companies.filter((company) => company.status === 'refused').length,
  reasons: Object.fromEntries([...new Set(companies.flatMap((company) => company.reasons))].sort().map((reason) => [reason, companies.filter((company) => company.reasons.includes(reason)).length])),
  sectors: Object.fromEntries([...new Set(companies.map((company) => company.industry))].sort().map((sector) => [sector, companies.filter((company) => company.industry === sector).length])),
}
const panel = {
  schemaVersion: 1,
  role: 'release-outcome-panel-for-sealed-russell-1000-2015-sample',
  split: 'final-holdout',
  frozenAt: '2026-12-13',
  decisionAt,
  outcomeCutoff,
  candidate: sample.candidate,
  inputSha256: { sample: hash(readFileSync(resolve(root, sampleFile))), close: hash(readFileSync(resolve(root, closeFile))), covers: hash(readFileSync(resolve(root, coversFile))), rate: hash(readFileSync(resolve(root, rateFile))), outcomeFactsShards: outcomeFactsShards.map((shard) => hash(readFileSync(resolve(root, shard)))) },
  outcomeFacts: { shards: outcomeFactsShards, note: 'gzip shards of first-as-filed company facts' },
  ...(repairEvidence ? { evidenceRepair: 'available-to-common EPS; component capex; split-adjusted entry shares; decoupled outcome eligibility; statement-proved SIC industry route' } : {}),
  market, counts, companies,
}
// The standard release-sample score is frozen under bfd058cf. Replaying it with
// current-policy published values would silently rewrite that historical
// evidence, so use the frozen value map. The evidence-repair variant is a
// separate legacy path and is not part of this replay.
const scoringPublishedValues = repairEvidence ? publishedValues : readFrozenReleaseSampleValues()
const report = scoreSafetyMargin(panel, [], { validateContract: false, finalHoldout: true, publishedValues: scoringPublishedValues, decoupleEligibility: repairEvidence })
const gates = diagnosticEffectivenessGates(report, { candidateId: 'symmetricBlend', compareLeaveOneOutWithBaseline: true })
const sizeGate = gates.checks.find((row) => row.gate === 'minimumPaired')
Object.assign(report, { role: 'release-sample-outcome-score', sampleFile, panelFile, rateFile, outcomeFactsShards, capturedAt: '2026-12-13',
  ...(repairEvidence ? { evidenceRepair: 'available-to-common EPS; component capex; split-adjusted entry shares; decoupled outcome eligibility; statement-proved SIC industry route' } : {}),
  passed: gates.passed, checks: gates.checks, power: { paired: sizeGate.observed, minimumPaired: sizeGate.minimum, powered: sizeGate.passed } })
if (check) {
  for (const path of [panelFile, scoreFile]) {
    const bytes = readFileSync(resolve(root, path), 'utf8')
    const rebuilt = `${JSON.stringify(path === panelFile ? panel : report, null, 2)}\n`
    if (bytes !== rebuilt) throw Error(`${path} is stale; rerun without --check`)
  }
  console.log(`release outcome panel deterministic: ${companies.length} companies, ${counts.eligible} eligible`)
} else {
  writeJson(panelFile, panel)
  writeJson(scoreFile, report)
  console.log(JSON.stringify({ counts, passed: report.passed, checks: gates.checks.map((item) => ({ gate: item.gate, passed: item.passed, observed: item.observed, minimum: item.minimum })) }, null, 2))
}
