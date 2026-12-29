#!/usr/bin/env node
// Cross-industry shadow evaluation of the "cash after SBC" caliber on the v4
// owner-earnings path. Diagnostic only: it does not change any published value,
// band, eligibility, policy, or signal state, and it reads no future results.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { standardizeStock } from '../../src/lib/stockRecord.js'
import { publishedValue } from '../../src/lib/policy.js'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const V4_PATH = 'public/data/intrinsic/v4.json'
export const EVIDENCE_PATH = 'docs/evidence/v4-sbc-cash-shadow-2026-12-29.json'
export const EVIDENCE_ROLE = 'v4-sbc-cash-shadow'
const bytes = (path) => readFileSync(resolve(ROOT, path))
const sha256 = (value) => createHash('sha256').update(value).digest('hex')
const round4 = (value) => Number.isFinite(value) ? Math.round(value * 10000) / 10000 : null
const clone = (value) => JSON.parse(JSON.stringify(value))
const asFinite = (value) => { if (value === null || value === undefined || value === '') return null; const parsed = Number(value); return Number.isFinite(parsed) ? parsed : null }

function evaluate (raw, rates, generatedAt) {
  const prepared = standardizeStock(raw)
  return publishedValue(prepared, { rates, generatedAt })
}

// Deduct reported SBC from each year's free cash flow per share, leaving the
// share count untouched. Years missing either input are left unchanged and
// counted; a negative SBC (a reversal) is deducted as-is, which raises cash.
function sbcVariant (raw) {
  const variant = clone(raw)
  const rows = variant.financials?.annual || []
  let modified = 0; let fcfMissing = 0; let sbcMissing = 0; let negativeSbc = 0
  for (const row of rows) {
    const fcf = asFinite(row.free_cash_flow_per_share)
    const sbc = asFinite(row.share_based_comp_per_share)
    if (fcf === null) { fcfMissing++; continue }
    if (sbc === null) { sbcMissing++; continue }
    if (sbc < 0) negativeSbc++
    row.free_cash_flow_per_share = round4(fcf - sbc)
    modified++
  }
  return { raw: variant, modified, fcfMissing, sbcMissing, negativeSbc }
}

function packageResult (published) {
  return {
    status: published.status ?? null, value: published.value ?? null, band: published.band ?? null,
    marginOfSafety: published.marginOfSafety ?? null, scenarioMarginOfSafety: published.scenarioMarginOfSafety ?? null,
    comparability: published.inputs?.comparability ?? null, pointEstimateAllowed: published.inputs?.pointEstimateAllowed ?? null,
    valuationPath: published.inputs?.valuationPath ?? null, payoutSource: published.inputs?.payoutSource ?? null,
    cashBase: published.inputs?.v4CashMedian ?? published.inputs?.cashMedian ?? null,
    cashAlternativeValue: published.cash?.value ?? null, crossModelGapPct: published.inputs?.crossModelGapPct ?? null,
    payoutRatio: published.inputs?.payoutRatio ?? null, earningsBase: published.inputs?.earningsBase ?? null,
    warnings: published.warnings ?? [],
  }
}

function packageArtifactEntry (entry) {
  return {
    status: entry.status ?? null, value: entry.value ?? null, band: entry.band ?? null,
    marginOfSafety: entry.marginOfSafety ?? null, scenarioMarginOfSafety: entry.scenarioMarginOfSafety ?? null,
    comparability: entry.inputs?.comparability ?? null, pointEstimateAllowed: entry.inputs?.pointEstimateAllowed ?? null,
    valuationPath: entry.inputs?.valuationPath ?? null, payoutSource: entry.inputs?.payoutSource ?? null,
    cashBase: entry.inputs?.v4CashMedian ?? entry.inputs?.cashMedian ?? null,
    cashAlternativeValue: entry.cash?.value ?? null, crossModelGapPct: entry.inputs?.crossModelGapPct ?? null,
    warnings: entry.warnings ?? [],
  }
}

function sbcMateriality (raw) {
  const rows = (raw.financials?.annual || []).slice(-3)
  const sbc = rows.map((row) => asFinite(row.share_based_comp_per_share)).filter((value) => value !== null && value !== 0)
  const ocf = rows.map((row) => asFinite(row.operating_cash_flow_per_share)).filter((value) => value !== null)
  if (!sbc.length || !ocf.length) return null
  const avgSbc = sbc.reduce((a, b) => a + b, 0) / sbc.length
  const avgOcf = ocf.reduce((a, b) => a + b, 0) / ocf.length
  return avgOcf > 0 ? avgSbc / avgOcf : null
}

const stratumOf = (ratio) => ratio === null ? 'no-sbc-data' : ratio < 0.10 ? 'lt-10pct' : ratio < 0.30 ? '10-30pct' : ratio < 0.60 ? '30-60pct' : 'gte-60pct'

function compareResults (baseline, variant) {
  const valueDeltaPct = baseline.value > 0 && variant.value !== null && variant.value !== undefined ? (variant.value / baseline.value - 1) * 100 : null
  return {
    valueChanged: baseline.value !== variant.value,
    bandChanged: JSON.stringify(baseline.band) !== JSON.stringify(variant.band),
    comparabilityChanged: baseline.comparability !== variant.comparability,
    eligibilityChanged: baseline.pointEstimateAllowed !== variant.pointEstimateAllowed,
    marginChanged: baseline.marginOfSafety !== variant.marginOfSafety || baseline.scenarioMarginOfSafety !== variant.scenarioMarginOfSafety,
    cashChanged: baseline.cashBase !== variant.cashBase || baseline.cashAlternativeValue !== variant.cashAlternativeValue,
    modelDisagreementAdded: !baseline.warnings.includes('MODEL_DISAGREEMENT') && variant.warnings.includes('MODEL_DISAGREEMENT'),
    modelDisagreementRemoved: baseline.warnings.includes('MODEL_DISAGREEMENT') && !variant.warnings.includes('MODEL_DISAGREEMENT'),
    valueDeltaPct: valueDeltaPct === null ? null : round4(valueDeltaPct),
  }
}

// Categorise a modified issuer whose cash result did not move. The dominant reason is
// that the v4 cash base was already unavailable (null), so a deduction has nothing to
// change; the remainder split into deductions falling outside the three-year cash
// window and deductions that leave the three-year median unchanged.
function categorizeNoEffect (raw, baseline) {
  const rows = [...(raw.financials?.annual || [])].sort((a, b) => String(a.date).localeCompare(String(b.date)))
  const cashRows = rows.filter((row) => asFinite(row.free_cash_flow_per_share) !== null).slice(-3)
  const cashWindowHasNonZeroSbc = cashRows.some((row) => { const sbc = asFinite(row.share_based_comp_per_share); return sbc !== null && sbc !== 0 })
  let category
  if (baseline.cashBase === null) category = 'cash-base-unavailable'
  else if (!cashWindowHasNonZeroSbc) category = 'outside-window'
  else category = 'median-unchanged'
  return { category, cashWindowHasNonZeroSbc, cashWindowYears: cashRows.map((row) => row.date) }
}

// Attribute the cash-after-SBC effect to the three places cashBase is consumed: the
// cash cross-check, the cash-conversion payout ratio, and the cash-confirmed earnings
// base. Payout applies only on the cash-conversion path; the earnings base only when
// the base uses CASH_CONFIRMED_FALLBACK; the cross-check applies to every owner-path
// issuer. A company whose value does not move is a clean cash-cross-check-only case.
function mechanismAttribution (baseline, variant, valuationPath, changes, hasModification) {
  if (!hasModification || !variant) return null
  const payoutApplies = valuationPath === 'cash-conversion-proxy'
  const earningsBaseApplies = (baseline.warnings || []).includes('BASE_CASH_CONFIRMED')
  const payoutChanged = payoutApplies && baseline.payoutRatio !== variant.payoutRatio
  const earningsBaseChanged = earningsBaseApplies && baseline.earningsBase !== variant.earningsBase
  const crossCheckChanged = baseline.cashBase !== variant.cashBase || baseline.cashAlternativeValue !== variant.cashAlternativeValue || baseline.crossModelGapPct !== variant.crossModelGapPct
  const valueMechanism = !changes.valueChanged ? null : payoutApplies ? 'payout-ratio' : earningsBaseApplies ? 'cash-constrained-earnings-base' : 'other'
  return { payoutApplies, payoutChanged, earningsBaseApplies, earningsBaseChanged, crossCheckChanged, valueMechanism }
}

export function buildEvidence (options = {}) {
  const v4Bytes = options.v4Bytes ?? bytes(V4_PATH)
  const v4 = JSON.parse(v4Bytes)
  const rates = v4.rates
  const generatedAt = v4.generatedAt
  const universe = Object.entries(v4.entries)
    .filter(([, entry]) => entry.status === 'ok' && entry.inputs && entry.inputs.valuationPath && entry.inputs.valuationPath !== 'residual-income')
    .map(([symbol, entry]) => ({ symbol, entry }))
  const records = []
  const snapshotHashes = {}
  let currencyMatches = 0; let currencyMismatches = 0; const currencyMismatchList = []
  for (const { symbol, entry } of universe) {
    const snapshotFile = 'public/data/' + symbol.replace(':', '-') + '.json'
    let snapshotBytes
    let raw
    try { snapshotBytes = bytes(snapshotFile); raw = JSON.parse(snapshotBytes.toString('utf8')) } catch { raw = null }
    if (!raw) { currencyMismatches++; currencyMismatchList.push({ symbol, reason: 'snapshot-missing' }); continue }
    const artifactBaseline = packageArtifactEntry(entry)
    const baseline = packageResult(evaluate(raw, rates, generatedAt))
    const currencyMatch = baseline.value === artifactBaseline.value && baseline.comparability === artifactBaseline.comparability && baseline.pointEstimateAllowed === artifactBaseline.pointEstimateAllowed && baseline.status === artifactBaseline.status
    if (currencyMatch) currencyMatches++; else { currencyMismatches++; currencyMismatchList.push({ symbol, reason: 'baseline-replay-differs', artifactValue: artifactBaseline.value, replayValue: baseline.value }) }
    const variantInfo = sbcVariant(raw)
    const materiality = sbcMateriality(raw)
    const stratum = stratumOf(materiality)
    const hasModification = variantInfo.modified > 0
    const variantResult = hasModification ? packageResult(evaluate(variantInfo.raw, rates, generatedAt)) : baseline
    const changes = hasModification ? compareResults(baseline, variantResult) : { valueChanged: false, bandChanged: false, comparabilityChanged: false, eligibilityChanged: false, marginChanged: false, cashChanged: false, modelDisagreementAdded: false, modelDisagreementRemoved: false, valueDeltaPct: null }
    const noEffect = hasModification && !changes.valueChanged && !changes.bandChanged && !changes.comparabilityChanged && !changes.cashChanged && !changes.marginChanged
    snapshotHashes[symbol] = sha256(snapshotBytes)
    records.push({
      symbol, valuationPath: baseline.valuationPath, payoutSource: baseline.payoutSource,
      sbcMaterialityRatio: materiality === null ? null : round4(materiality), sbcStratum: stratum,
      sbcYearsModified: variantInfo.modified, sbcYearsMissing: variantInfo.sbcMissing, negativeSbcYears: variantInfo.negativeSbc,
      currencyMatch,
      baseline, variant: hasModification ? variantResult : null, hasModification, changes,
      noEffectCategory: noEffect ? categorizeNoEffect(raw, baseline) : null,
      mechanism: mechanismAttribution(baseline, hasModification ? variantResult : null, baseline.valuationPath, changes, hasModification),
    })
  }
  const modified = records.filter((record) => record.hasModification)
  const byPath = (key) => {
    const groups = {}
    for (const record of modified) {
      const path = record[key] || 'none'
      ;(groups[path] ||= []).push(record)
    }
    return Object.fromEntries(Object.entries(groups).map(([path, items]) => [path, {
      count: items.length,
      valueChanged: items.filter((item) => item.changes.valueChanged).length,
      comparabilityChanged: items.filter((item) => item.changes.comparabilityChanged).length,
      eligibilityChanged: items.filter((item) => item.changes.eligibilityChanged).length,
      modelDisagreementAdded: items.filter((item) => item.changes.modelDisagreementAdded).length,
      modelDisagreementRemoved: items.filter((item) => item.changes.modelDisagreementRemoved).length,
    }]))
  }
  const byStratum = (key) => {
    const groups = {}
    for (const record of modified) {
      const stratumValue = record[key] || 'none'
      ;(groups[stratumValue] ||= []).push(record)
    }
    return Object.fromEntries(Object.entries(groups).map(([stratumValue, items]) => [stratumValue, {
      count: items.length,
      valueChanged: items.filter((item) => item.changes.valueChanged).length,
      comparabilityChanged: items.filter((item) => item.changes.comparabilityChanged).length,
      eligibilityChanged: items.filter((item) => item.changes.eligibilityChanged).length,
      medianValueDeltaPct: (() => { const deltas = items.map((item) => item.changes.valueDeltaPct).filter((value) => value !== null).sort((a, b) => a - b); return deltas.length ? (deltas.length % 2 ? deltas[(deltas.length - 1) / 2] : (deltas[deltas.length / 2 - 1] + deltas[deltas.length / 2]) / 2) : null })(),
    }]))
  }
  const deltas = modified.map((record) => record.changes.valueDeltaPct).filter((value) => value !== null).sort((a, b) => a - b)
  const eligibleFlips = { comparableToScenario: [], scenarioToComparable: [] }
  for (const record of modified) {
    if (record.changes.eligibilityChanged) {
      if (record.baseline.pointEstimateAllowed === true && record.variant && record.variant.pointEstimateAllowed === false) eligibleFlips.comparableToScenario.push({ symbol: record.symbol, valueDeltaPct: record.changes.valueDeltaPct })
      if (record.baseline.pointEstimateAllowed === false && record.variant && record.variant.pointEstimateAllowed === true) eligibleFlips.scenarioToComparable.push({ symbol: record.symbol, valueDeltaPct: record.changes.valueDeltaPct })
    }
  }
  const valueChanged = modified.filter((record) => record.changes.valueChanged)
  const topValueDecreases = [...valueChanged].sort((a, b) => a.changes.valueDeltaPct - b.changes.valueDeltaPct).slice(0, 12).map((record) => ({ symbol: record.symbol, valuationPath: record.valuationPath, sbcStratum: record.sbcStratum, baselineValue: record.baseline.value, variantValue: record.variant.value, valueDeltaPct: record.changes.valueDeltaPct }))
  const topValueIncreases = [...valueChanged].sort((a, b) => b.changes.valueDeltaPct - a.changes.valueDeltaPct).slice(0, 12).map((record) => ({ symbol: record.symbol, valuationPath: record.valuationPath, sbcStratum: record.sbcStratum, baselineValue: record.baseline.value, variantValue: record.variant.value, valueDeltaPct: record.changes.valueDeltaPct }))
  const noEffectRecords = modified.filter((record) => record.noEffectCategory !== null)
  const noEffectCategorization = {
    total: noEffectRecords.length,
    headline: 'Cash result unchanged after the SBC deduction: value, band, comparability, eligibility, margin and cash base are all unchanged.',
    cashBaseUnavailable: noEffectRecords.filter((record) => record.noEffectCategory.category === 'cash-base-unavailable').length,
    outsideWindow: noEffectRecords.filter((record) => record.noEffectCategory.category === 'outside-window').length,
    medianUnchanged: noEffectRecords.filter((record) => record.noEffectCategory.category === 'median-unchanged').length,
    cashBaseUnavailableWithNonZeroSbcInCashWindow: noEffectRecords.filter((record) => record.noEffectCategory.category === 'cash-base-unavailable' && record.noEffectCategory.cashWindowHasNonZeroSbc).length,
    note: 'cash-base-unavailable means the v4 cash base was already null before the deduction, so there was nothing for the deduction to change; it is not the same as the deduction falling outside the cash window. outside-window means a non-null cash base whose three most recent cash-flow years carry no non-zero SBC. median-unchanged means a non-null cash base with SBC in the window whose three-year median did not move.',
  }
  const withMechanism = modified.filter((record) => record.mechanism)
  const mechanismSummary = {
    note: 'Post-hoc attribution of the cash-after-SBC effect to the three places cashBase is consumed. Where several mechanisms apply to one company they are not fully separable from snapshot inputs alone; isolating a single mechanism for those would need engine-level diagnostic hooks. A company whose value does not move is a clean cash-cross-check-only case.',
    payoutMechanismApplies: withMechanism.filter((record) => record.mechanism.payoutApplies).length,
    payoutRatioChanged: withMechanism.filter((record) => record.mechanism.payoutChanged).length,
    earningsBaseMechanismApplies: withMechanism.filter((record) => record.mechanism.earningsBaseApplies).length,
    earningsBaseChanged: withMechanism.filter((record) => record.mechanism.earningsBaseChanged).length,
    crossCheckChanged: withMechanism.filter((record) => record.mechanism.crossCheckChanged).length,
    valueMechanismCounts: withMechanism.reduce((counts, record) => { const key = record.mechanism.valueMechanism || 'no-value-change'; counts[key] = (counts[key] || 0) + 1; return counts }, {}),
  }
  const evidence = {
    schemaVersion: 1, role: EVIDENCE_ROLE, generatedAt: '2026-12-29', evidenceUse: 'diagnostic-shadow-only', confirmatory: false, publicClaimEffect: 'none', notValidation: true, futureOutcomeRead: false, changesPublishedValues: false,
    modelState: { file: V4_PATH, sha256: sha256(v4Bytes), generatedAt, policyVersion: v4.policyVersion, policyHash: v4.policyHash },
    inputManifest: {
      note: 'The shadow reads the committed v4 artifact and the committed public/data snapshots. This manifest pins the exact inputs for this run so a later snapshot refresh is detectable; regenerating after a refresh produces a new diagnostic rather than silently reusing these results.',
      v4File: { file: V4_PATH, sha256: sha256(v4Bytes) },
      snapshotCount: Object.keys(snapshotHashes).length,
      snapshotSha256: snapshotHashes,
    },
    method: {
      question: 'How would deducting reported share-based compensation from free cash flow (cash after SBC) change v4 owner-path values, bands and comparability eligibility across sectors, versus the published caliber that adds SBC back in FCF?',
      universe: 'All v4 status-ok entries whose valuationPath is not residual-income (owner-earnings path), evaluated against the frozen 2026-12-24 v4 artifact and committed snapshots.',
      variant: 'For each annual row with both free_cash_flow_per_share and share_based_comp_per_share finite, set free_cash_flow_per_share = round4(FCF - SBC); leave the share count untouched. Years missing either input are left unchanged and counted. A negative SBC (reversal) is deducted as-is, raising cash.',
      comparison: 'Variant is compared to a fresh baseline replay of the same snapshot (apples-to-apples); the fresh baseline is also compared to the published artifact entry as a currency check.',
      doubleCountingAvoidance: 'Deducting SBC from cash and forecasting future dilution are two alternative ways to capture the same economic cost of equity compensation. This shadow uses the cash-deduction approach with the share count held at the current/baseline diluted count, and explicitly does NOT add a separate future-dilution forecast. The v4 headline already uses an earnings base that expenses SBC, so deducting SBC from the cash cross-check aligns the two measures without counting the expense twice; adding a dilution forecast on top would double-count it.',
      shareCountConvention: 'Weighted-average diluted shares as standardized from the snapshot; no forward dilution, option-overhang or buyback forecast is applied.',
    },
    scope: { ownerPathUniverse: universe.length, withSbcModification: modified.length, withoutSbcModification: records.length - modified.length, currencyMatches, currencyMismatches },
    currencyCheck: { matches: currencyMatches, mismatches: currencyMismatches, mismatchList: currencyMismatchList.slice(0, 40) },
    aggregates: {
      byValuationPath: byPath('valuationPath'),
      bySbcStratum: byStratum('sbcStratum'),
      valueChanged: valueChanged.length,
      comparabilityChanged: modified.filter((record) => record.changes.comparabilityChanged).length,
      eligibilityChanged: modified.filter((record) => record.changes.eligibilityChanged).length,
      modelDisagreementAdded: modified.filter((record) => record.changes.modelDisagreementAdded).length,
      modelDisagreementRemoved: modified.filter((record) => record.changes.modelDisagreementRemoved).length,
      valueDeltaPct: deltas.length ? { min: deltas[0], max: deltas[deltas.length - 1], median: deltas.length % 2 ? deltas[(deltas.length - 1) / 2] : (deltas[deltas.length / 2 - 1] + deltas[deltas.length / 2]) / 2, mean: round4(deltas.reduce((a, b) => a + b, 0) / deltas.length) } : null,
      eligibilityFlips: eligibleFlips,
      topValueDecreases, topValueIncreases,
      noEffectCategorization, mechanismSummary,
    },
    records,
    decision: {
      status: 'shadow-evaluation-complete-no-policy-change',
      implementHeadlineChangesNow: false, registerValidation: false, changeSignalState: false,
      rationale: 'This is a cross-sector diagnostic of the cash-after-SBC caliber. It quantifies how values, bands and eligibility would move if the cash cross-check (and cash-conversion payout) deducted SBC instead of adding it back. It does not adopt the caliber, change any published value, or restore automatic screening.',
      nextStep: 'Review the aggregate and per-path movement, decide whether the cash-after-SBC caliber is worth a formal proposal, and if so scope a frozen shadow with independent review before any headline change. Keep share-count convention explicit to avoid double-counting SBC and future dilution.',
    },
    limitations: [
      'Diagnostic shadow on committed snapshots and the frozen 2026-12-24 v4 artifact; not a validation and not a public claim.',
      'Deducting SBC from cash is one caliber choice; it does not establish that cash-after-SBC is the correct economic measure, and acquisition spending, one-off SBC reversals and capitalised software are not separately normalised.',
      'The share count is held at the snapshot diluted count; no future dilution, option overhang or buyback forecast is modelled, which is deliberate to avoid double-counting SBC.',
      'Companies without SBC data in the last three annual rows cannot be evaluated for this caliber and are reported as no-modification.',
      'No post-2026-12-24 filing, forecast, realization or future expected result is used. No policy, signal, public claim or published v4 value is changed by this evidence.',
    ],
  }
  return evidence
}

export function writeEvidence () {
  const evidence = buildEvidence()
  const target = resolve(ROOT, EVIDENCE_PATH)
  mkdirSync(dirname(target), { recursive: true })
  const temporary = target + '.tmp'
  writeFileSync(temporary, JSON.stringify(evidence, null, 2) + '\n')
  renameSync(temporary, target)
  return evidence
}

export function checkEvidence () {
  const evidence = buildEvidence()
  let actual
  try { actual = JSON.parse(readFileSync(resolve(ROOT, EVIDENCE_PATH), 'utf8')) } catch { return { ok: false, issues: ['evidence file is missing or invalid JSON'] } }
  const issues = []
  if (JSON.stringify(evidence, null, 2) + '\n' !== JSON.stringify(actual, null, 2) + '\n') issues.push('evidence differs from deterministic rebuild')
  if (actual.evidenceUse !== 'diagnostic-shadow-only' || actual.confirmatory !== false || actual.notValidation !== true || actual.changesPublishedValues !== false) issues.push('evidence is not marked diagnostic-shadow-only/no-change')
  return { ok: issues.length === 0, issues, summary: { ownerPathUniverse: actual.scope?.ownerPathUniverse, withSbcModification: actual.scope?.withSbcModification, currencyMatches: actual.currencyCheck?.matches } }
}

if (process.argv[1] && resolve(process.argv[1]).endsWith('v4-sbc-cash-shadow.mjs')) {
  const args = process.argv.slice(2)
  try {
    if (args.includes('--write')) { const evidence = writeEvidence(); process.stdout.write(JSON.stringify({ written: true, file: EVIDENCE_PATH, scope: evidence.scope, currencyCheck: { matches: evidence.currencyCheck.matches, mismatches: evidence.currencyCheck.mismatches }, aggregates: evidence.aggregates }, null, 2) + '\n') }
    else if (args.includes('--check')) { const result = checkEvidence(); process.stdout.write(JSON.stringify(result, null, 2) + '\n'); if (!result.ok) process.exitCode = 1 }
    else { const evidence = buildEvidence(); process.stdout.write(JSON.stringify({ role: evidence.role, scope: evidence.scope, aggregates: evidence.aggregates }, null, 2) + '\n') }
  } catch (error) { process.stderr.write(error.message + '\n'); process.exitCode = 1 }
}