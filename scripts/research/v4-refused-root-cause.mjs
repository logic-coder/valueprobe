// Read-only root-cause ledger for the 231 refused rows in the current v4 artifact.
// Run: npx vite-node scripts/research/v4-refused-root-cause.mjs --write
//      npx vite-node scripts/research/v4-refused-root-cause.mjs --check
// This does not alter public policy outputs. Counterfactuals are diagnostics only.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { publishedValue, policyValue } from '../../src/lib/policy.js'
import { toStock } from '../../src/lib/stockRecord.js'
import { REASON } from '../../src/lib/reasons.js'

const ROOT = process.cwd()
const OUT = 'scripts/research/v4-refused-root-cause-2026-12-22.json'
const ARTIFACT = 'public/data/intrinsic/v4.json'
const RATES = 'public/data/rates.json'
const readJson = (relative) => JSON.parse(readFileSync(resolve(ROOT, relative), 'utf8'))
const sha256 = (relative) => createHash('sha256').update(readFileSync(resolve(ROOT, relative))).digest('hex')
const count = (values) => Object.fromEntries([...new Set(values)].sort().map((value) => [value, values.filter((item) => item === value).length]))
const sum = (values) => values.reduce((total, value) => total + value, 0)

export function primaryRefusal (entry) {
  const reasons = new Set(entry.reasons)
  if (reasons.has('UNIT_UNRECONCILED')) return 'unit-unreconciled'
  if (reasons.has('CASH_UNRECONCILED')) return 'cash-conflict'
  if (reasons.has('INDUSTRY_MODEL_PENDING')) return 'industry-model-pending'
  if (reasons.has('UNSTABLE_BASE_REGIME')) return 'unstable-base-regime'
  if (reasons.has('BASE_QUALITY_INSUFFICIENT')) return 'base-quality-insufficient'
  if (reasons.has('NON_POSITIVE_BASE')) return 'normalized-base-nonpositive'
  if (reasons.has('NON_POSITIVE_EPS')) return 'non-positive-eps'
  if (reasons.has('NO_EPS')) return 'eps-data-missing'
  return 'other'
}

export function buildReport () {
  const artifact = readJson(ARTIFACT)
  const rates = readJson(RATES).rates
  const refused = Object.entries(artifact.entries).filter(([, entry]) => entry.status === 'refused')
  const classes = count(refused.map(([, entry]) => primaryRefusal(entry)))
  const expected = { 'unit-unreconciled': 43, 'cash-conflict': 45, 'industry-model-pending': 3, 'unstable-base-regime': 13, 'base-quality-insufficient': 11, 'normalized-base-nonpositive': 37, 'non-positive-eps': 68, 'eps-data-missing': 11 }
  if (JSON.stringify(classes) !== JSON.stringify(Object.fromEntries(Object.entries(expected).sort()))) {
    throw new Error('refusal partition changed: ' + JSON.stringify(classes))
  }
  if (sum(Object.values(classes)) !== refused.length || artifact.coverage.refused !== refused.length) throw new Error('refusal partition does not sum to coverage')

  const noGrowth = refused.filter(([, entry]) => entry.reasons.includes(REASON.NO_GROWTH))
  const noGrowthWith = count(noGrowth.map(([, entry]) => entry.reasons.filter((code) => code !== REASON.NO_GROWTH).join('+') || 'NO_OTHER_REASON'))

  const annualEpsCount = (symbol) => {
    const annual = JSON.parse(readFileSync(resolve(ROOT, 'public/data/' + symbol.replace(':', '-') + '.json'), 'utf8')).financials?.annual || []
    return annual.filter((row) => Number.isFinite(row.eps_without_nri)).length
  }
  const noEps = refused.filter(([, entry]) => entry.reasons.includes(REASON.NO_EPS)).map(([symbol, entry]) => ({ symbol, name: entry.name, annualEpsYears: annualEpsCount(symbol), latestEps: entry.inputs.epsLatest, latestFyEps: entry.inputs.latestFyEps, cashMedian: entry.inputs.cashMedian }))
  const normalizedNegative = refused.filter(([, entry]) => entry.reasons.includes(REASON.NON_POSITIVE_BASE)).map(([symbol, entry]) => ({ symbol, name: entry.name, annualEpsYears: annualEpsCount(symbol), latestEps: entry.inputs.epsLatest, latestFyEps: entry.inputs.latestFyEps }))
  if (noEps.some((row) => row.annualEpsYears !== 0)) throw new Error('NO_EPS now contains annual EPS')
  if (normalizedNegative.some((row) => row.annualEpsYears === 0)) throw new Error('NON_POSITIVE_BASE lacks annual EPS')

  const unitRows = refused.filter(([, entry]) => entry.reasons.includes(REASON.UNIT_UNRECONCILED))
  const unitProbe = []
  for (const [symbol, entry] of unitRows) {
    const raw = readJson('public/data/' + symbol.replace(':', '-') + '.json')
    const cleared = { ...raw, unit_unreconciled: false }
    const stock = toStock(cleared)
    const result = publishedValue(stock, cleared.financials?.annual, { rates, generatedAt: artifact.generatedAt })
    const outcome = result.status === 'ok' ? 'valued' : result.reasons.includes(REASON.UNIT_UNRECONCILED) ? 'unit-still-unresolved' : 'other-refusal'
    unitProbe.push({ symbol, originalReasons: entry.reasons, outcome, reasons: result.reasons, unitFlag: raw.unit_unreconciled === true, perShareCurrency: raw.per_share_currency, quoteCurrency: entry.inputs.currency, ...(result.status === 'ok' ? { value: result.value, comparability: result.inputs.comparability, pointEstimateAllowed: result.inputs.pointEstimateAllowed === true } : {}) })
  }
  const unitSummary = {
    total: unitProbe.length,
    wouldBeValued: unitProbe.filter((row) => row.outcome === 'valued').length,
    wouldBePointEstimate: unitProbe.filter((row) => row.outcome === 'valued' && row.pointEstimateAllowed).length,
    wouldRemainOtherRefusal: unitProbe.filter((row) => row.outcome === 'other-refusal').length,
    wouldRemainUnitRefused: unitProbe.filter((row) => row.outcome === 'unit-still-unresolved').length,
  }

  const cashRows = refused.filter(([, entry]) => entry.reasons.includes(REASON.CASH_UNRECONCILED))
  const cashProbe = cashRows.map(([symbol, entry]) => {
    const raw = readJson('public/data/' + symbol.replace(':', '-') + '.json')
    const value = policyValue(toStock(raw), { rates, generatedAt: artifact.generatedAt })
    const recentSbc = (raw.financials?.annual || []).slice(-3).map((row) => row.share_based_comp_per_share)
    return { symbol, name: entry.name, gapPct: value.cash?.gapPct ?? null, cashAboveEarnings: (value.cash?.gapPct ?? 0) > 0, eps: value.inputs.eps, cashMedian: value.inputs.cashMedian, inputSbcPerShare: value.inputs.sbcPerShare, samePeriodSbc: recentSbc.length === 3 && recentSbc.every(Number.isFinite) }
  })
  const cashCounts = {
    cashAboveEarnings: cashProbe.filter((row) => row.cashAboveEarnings).length,
    earningsAboveCash: cashProbe.filter((row) => !row.cashAboveEarnings).length,
    inputSbcKnown: cashProbe.filter((row) => Number.isFinite(row.inputSbcPerShare)).length,
    samePeriodSbc: cashProbe.filter((row) => row.samePeriodSbc).length,
  }

  // What-if only: remove the non-cash stock-compensation add-back from FCF
  // before it is compared with an EPS base that already expenses SBC.
  const sbcRows = []
  let affected = { valuedToValued: 0, valuedToRefused: 0, refusedToValued: 0, unchanged: 0 }
  let valueShiftOver10Pct = 0
  const newlyRefused = []
  const newlyValued = []
  for (const [symbol, entry] of Object.entries(artifact.entries)) {
    const raw = readJson('public/data/' + symbol.replace(':', '-') + '.json')
    const modified = structuredClone(raw)
    let hasSbc = false
    for (const row of modified.financials?.annual || []) {
      if (Number.isFinite(row.free_cash_flow_per_share) && Number.isFinite(row.share_based_comp_per_share)) {
        row.free_cash_flow_per_share = Number((row.free_cash_flow_per_share - row.share_based_comp_per_share).toFixed(4))
        hasSbc = true
      }
    }
    if (!hasSbc) continue
    const result = publishedValue(toStock(modified), modified.financials?.annual, { rates, generatedAt: artifact.generatedAt })
    if (entry.status === 'ok' && result.status === 'ok') {
      affected.valuedToValued++
      if (Math.abs(result.value / entry.value - 1) > 0.1) valueShiftOver10Pct++
    } else if (entry.status === 'ok' && result.status !== 'ok') { affected.valuedToRefused++; newlyRefused.push(symbol + ' ' + result.reasons.join('+')) }
    else if (entry.status === 'refused' && result.status === 'ok') { affected.refusedToValued++; newlyValued.push(symbol) }
    else affected.unchanged++
    if (entry.reasons.includes(REASON.CASH_UNRECONCILED)) sbcRows.push({ symbol, outcome: result.status === 'ok' ? 'valued' : 'refused', reasons: result.reasons, value: result.value ?? null, comparability: result.inputs?.comparability ?? null, pointEstimateAllowed: result.inputs?.pointEstimateAllowed === true })
  }
  const samePeriodCash = new Set(cashProbe.filter((row) => row.samePeriodSbc).map((row) => row.symbol))
  const testedSbcCash = sbcRows.filter((row) => samePeriodCash.has(row.symbol))
  const sbcSummary = {
    scope: 'all entries with at least one matched FCF and SBC year; counterfactual only',
    testedEntries: affected.valuedToValued + affected.valuedToRefused + affected.refusedToValued + affected.unchanged,
    testedCashConflictRows: testedSbcCash.length,
    untestedCashConflictRows: cashRows.length - testedSbcCash.length,
    affected,
    valueShiftOver10Pct,
    cashConflictCleared: testedSbcCash.filter((row) => row.outcome === 'valued').length,
    cashConflictClearedPointEstimate: testedSbcCash.filter((row) => row.outcome === 'valued' && row.pointEstimateAllowed).length,
    cashConflictStillRefused: testedSbcCash.filter((row) => row.outcome === 'refused').length,
    newlyRefused,
    newlyValued,
  }

  return {
    schemaVersion: 1,
    role: 'v4-refusal-root-cause-ledger',
    at: '2026-12-22',
    status: 'read-only-replay',
    artifact: { path: ARTIFACT, generatedAt: artifact.generatedAt, policyVersion: artifact.policyVersion, policyHash: artifact.policyHash, sha256: sha256(ARTIFACT) },
    inputs: { rates: RATES, universe: artifact.universe.declared },
    coverage: { valued: artifact.coverage.valued, refused: artifact.coverage.refused, refusalRate: Number((artifact.coverage.refused / artifact.universe.declared).toFixed(6)) },
    recordedReasonCounts: artifact.coverage.reasons,
    exclusiveRootCauses: Object.entries(classes).map(([id, countValue]) => ({ id, count: countValue, shareOfRefused: Number((countValue / refused.length).toFixed(4)) })),
    reasonCombinations: Object.entries(count(refused.map(([, entry]) => entry.reasons.join('+')))).sort((a, b) => b[1] - a[1]).map(([reasons, countValue]) => ({ reasons, count: countValue })),
    noGrowth: { total: noGrowth.length, otherReasons: noGrowthWith, standalone: noGrowthWith.NO_OTHER_REASON || 0 },
    noEps: { count: noEps.length, definition: 'No annual EPS value exists in the snapshot.', symbols: noEps },
    normalizedBaseNonpositive: { count: normalizedNegative.length, definition: 'Annual EPS exists, but the recency-weighted normalized base is not positive; relabelled from NO_EPS to NON_POSITIVE_BASE.', symbols: normalizedNegative },
    cashConflict: { total: cashProbe.length, ...cashCounts, samePeriod: cashProbe.map(({ symbol, gapPct, cashAboveEarnings, samePeriodSbc }) => ({ symbol, gapPct, cashAboveEarnings, samePeriodSbc })) },
    probes: {
      unitFlagCleared: { note: 'Clear only unit_unreconciled and recompute from the existing snapshot. Does not establish that the underlying share basis is correct.', summary: unitSummary, rows: unitProbe },
      sbcAdjustedCash: { note: 'Subtract share_based_comp_per_share from annual free_cash_flow_per_share, then recompute. SBC is already expensed in EPS; FCF is OCF-capex and generally adds it back. This is a shadow diagnosis, not an installed policy.', summary: sbcSummary, cashConflictRows: sbcRows },
    },
  }
}

const report = buildReport()
const text = JSON.stringify(report, null, 2) + '\n'
if (process.argv.includes('--write')) { writeFileSync(resolve(ROOT, OUT), text); console.log('wrote ' + OUT) }
else if (process.argv.includes('--check')) {
  const committed = readFileSync(resolve(ROOT, OUT), 'utf8')
  if (committed !== text) { console.error('refusal ledger is stale: rerun with --write'); process.exit(1) }
  console.log('refusal ledger reproducible')
} else console.log(text)
console.log(JSON.stringify({ coverage: report.coverage, classes: report.exclusiveRootCauses, noGrowth: { total: report.noGrowth.total, standalone: report.noGrowth.standalone }, unit: report.probes.unitFlagCleared.summary, sbc: report.probes.sbcAdjustedCash.summary }, null, 2))
