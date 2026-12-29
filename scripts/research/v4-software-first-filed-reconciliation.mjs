#!/usr/bin/env node
// First-filed reconciliation and one-at-a-time cash-definition diagnostics for
// the five-name mature-software sample. Development diagnostics only: this
// script does not change any published value, policy, or signal state.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { standardizeStock } from '../../src/lib/stockRecord.js'
import { policyValue, publishedValue } from '../../src/lib/policy.js'
import { evaluateV4 } from '../../src/lib/valuationV4.js'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const SAMPLE_PATH = 'scripts/research/v4-evidence/v4-software-sample-freeze-2026-12-29.json'
export const SOURCE_PATH = 'scripts/research/v4-evidence/v4-software-first-filed-source-2026-12-29.json'
export const EVIDENCE_PATH = 'docs/evidence/v4-software-first-filed-reconciliation-2026-12-29.json'
export const EVIDENCE_ROLE = 'v4-software-first-filed-reconciliation'
export const ARCHIVE_PATH = 'scripts/research/v4-evidence/v4-software-reconciliation-archive-2026-12-29.json'
export const ARCHIVED_MODEL_FILE = 'public/data/intrinsic/v4.json'
const TOLERANCE_PER_SHARE = 0.001
const ALLOWED_REASONS = new Set(['V4_BASE_TREND_ADJUSTED', 'V4_EXCESS_ROE_EXTENDED', 'V4_REINVESTMENT_QUALITY'])
const VARIANT_DEFINITIONS = [
  { key: 'sbcDeducted', label: 'Subtract reported SBC from FCF', description: 'Subtract each year\'s first-filed share-based compensation per split-adjusted diluted share from the provider FCF per share; keep all other inputs, including diluted share counts, at the current model baseline.' },
  { key: 'acquisitionsDeducted', label: 'Subtract cash acquisitions from FCF', description: 'Subtract first-filed net cash paid for business acquisitions per split-adjusted diluted share from the provider FCF per share; treat an absent acquisition cash line as zero and flag it.' },
  { key: 'sbcAndAcquisitionsDeducted', label: 'Subtract SBC and cash acquisitions', description: 'Supplemental joint lens: subtract both SBC and net acquisition cash from the provider FCF per share; not a one-at-a-time attribution.' },
  { key: 'periodEndShareBasis', label: 'Use period-end shares for FCF per share', description: 'Recompute each year\'s FCF per share as first-filed (OCF - capex) divided by period-end common shares (split-adjusted), replacing the weighted-average diluted share denominator for that series only.' },
]
const bytes = (path) => readFileSync(resolve(ROOT, path))
const sha256 = (value) => createHash('sha256').update(value).digest('hex')
const round4 = (value) => Number.isFinite(value) ? Math.round(value * 10000) / 10000 : null
const round6 = (value) => Number.isFinite(value) ? Math.round(value * 1000000) / 1000000 : null
const finiteValues = (values) => values.filter((value) => Number.isFinite(value))
const mean = (values) => { const rows = finiteValues(values); return rows.length ? rows.reduce((total, value) => total + value, 0) / rows.length : null }
const median = (values) => { const rows = finiteValues(values); if (!rows.length) return null; const sorted = [...rows].sort((a, b) => a - b); const middle = Math.floor(sorted.length / 2); return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2 }
const asFiniteNumber = (value) => { if (value === null || value === undefined || value === '') return null; const parsed = Number(value); return Number.isFinite(parsed) ? parsed : null }
const factStatus = (value) => { const parsed = asFiniteNumber(value); return parsed === null ? 'fact-absent' : (parsed === 0 ? 'fact-zero' : 'fact-present') }
const clone = (value) => JSON.parse(JSON.stringify(value))
const asNumber = (entry) => { if (!entry || entry.value === null || entry.value === undefined || entry.value === '') return null; const parsed = Number(entry.value); return Number.isFinite(parsed) ? parsed : null }
const pickTag = (group, tag) => (group || []).find((entry) => entry.tag === tag) ?? null
const pickFirstMoney = (group) => { const values = (group || []).map(asNumber).filter((value) => value !== null); return values.length ? values[0] : 0 }
const pickFirstValue = (group) => { const values = (group || []).map(asNumber).filter((value) => value !== null); return values.length ? values[0] : null }
const trailingZeros = (value) => { let count = 0; let rest = Math.abs(value); while (rest > 0 && rest % 10 === 0) { count++; rest /= 10 } return count }
const leastRounded = (values) => { const unique = [...new Set(values.filter((value) => Number.isFinite(value)))]; if (unique.length === 1) return unique[0]; return [...unique].sort((a, b) => trailingZeros(a) - trailingZeros(b) || b - a)[0] }
const largest = (values) => { const numeric = values.filter((value) => Number.isFinite(value)); return numeric.length ? Math.max(...numeric) : null }
const splitFactorFor = (source, ticker, reportDate) => source.corporateActions
  .filter((action) => action.ticker === ticker && action.type === 'common-stock-split' && reportDate < action.effectiveDate)
  .reduce((factor, action) => factor * action.ratio, 1)

// Three-state provider comparison. A row only counts as matched when BOTH the
// first-filed and provider values are finite numbers; missing on either side is
// reported as missing, never as a zero difference. An explicit zero fact stays a
// present value ('fact-zero'), distinct from an absent fact ('fact-absent').
export function compareProviderField (firstFiledValue, providerValue) {
  const firstFiled = asFiniteNumber(firstFiledValue)
  const provider = asFiniteNumber(providerValue)
  if (firstFiled === null && provider === null) return { status: 'missing-both', difference: null, withinTolerance: false }
  if (firstFiled === null) return { status: 'missing-first-filed', difference: null, withinTolerance: false }
  if (provider === null) return { status: 'missing-provider', difference: null, withinTolerance: false }
  const difference = round6(firstFiled - provider)
  const withinTolerance = Math.abs(difference) <= TOLERANCE_PER_SHARE
  return { status: withinTolerance ? 'matched' : 'mismatched', difference, withinTolerance }
}

function evaluateRaw (raw, rates, generatedAt) {
  const prepared = standardizeStock(raw)
  const v3 = policyValue(prepared.stock, { rates, generatedAt, units: prepared.units })
  const v4 = evaluateV4(prepared, { v3, rates })
  const published = publishedValue(prepared, { rates, generatedAt })
  return { prepared, v3, v4, published }
}

function packageVariant (outcome) {
  const { v4, published } = outcome
  const reasons = v4.reasons || []
  return {
    status: published.status, value: published.value, band: published.band,
    marginOfSafety: published.marginOfSafety ?? null, scenarioMarginOfSafety: published.scenarioMarginOfSafety ?? null,
    comparability: v4.comparability, pointEstimateAllowed: v4.pointEstimateAllowed,
    reasons, blockingReasons: reasons.filter((reason) => !ALLOWED_REASONS.has(reason)), allowedReasons: reasons.filter((reason) => ALLOWED_REASONS.has(reason)),
    warnings: published.warnings ?? [],
    valuationPath: v4.inputs?.valuationPath ?? null, model: v4.model ?? null,
    payoutSource: v4.payout?.source ?? null, payoutRatio: v4.payout?.ratio ?? null,
    cashBase: v4.cashBase ?? null, cashAlternativeValue: v4.cash?.value ?? null,
    cashGapPctOfValue: v4.cash?.gapPct ?? null, comparisonGapPct: v4.crossModelGapPct ?? null,
    cashEvidence: v4.inputs?.cashEvidence ?? null,
    ownerCashBridgeStatus: v4.inputs?.ownerCashBridge?.status ?? null,
    ownerCashBridgeMissing: v4.inputs?.ownerCashBridge?.missingFields ?? null,
    ownerCashCapexEnvelopeStatus: v4.inputs?.ownerCashCapexEnvelope?.status ?? null,
  }
}

function buildCompany (sampleCompany, sourceCompany, source, officialEntry, raw, rates, generatedAt) {
  const rows = []
  for (const annual of sourceCompany.annuals) {
    const provider = (raw.financials?.annual || []).find((row) => String(row.date || '').slice(0, 7) === annual.reportDate.slice(0, 7))
    if (!provider) throw Error('Provider annual row missing: ' + sourceCompany.ticker + ' ' + annual.reportDate)
    const factor = splitFactorFor(source, sourceCompany.ticker, annual.reportDate)
    const dilutedFiled = leastRounded(annual.facts.dilutedShares.map((entry) => Number(entry.value)))
    const dilutedAdjusted = dilutedFiled * factor
    const issued = pickFirstValue(annual.facts.issuedShares)
    const treasury = pickFirstValue(annual.facts.treasuryShares)
    const endFiled = issued !== null && treasury !== null ? issued - treasury : leastRounded(annual.facts.endShares.map((entry) => Number(entry.value)))
    const endAdjusted = endFiled * factor
    const daCandidates = annual.facts.da.map((entry) => ({ tag: entry.tag, value: asNumber(entry) })).filter((entry) => entry.value !== null)
    const selectedDa = largest(daCandidates.map((entry) => entry.value))
    const sbc = pickFirstValue(annual.facts.sbc)
    const ocf = pickFirstValue(annual.facts.ocf)
    const capex = pickFirstValue(annual.facts.capex)
    const acquisitionFiled = annual.facts.acquisitions.length ? pickFirstValue(annual.facts.acquisitions) : null
    const acquisition = acquisitionFiled ?? 0
    const acquisitionStatus = annual.facts.acquisitions.length === 0 ? 'disclosed-absent-treated-as-zero' : (acquisitionFiled === null ? 'label-present-amount-null' : (acquisition === 0 ? 'explicit-zero' : 'present'))
    const firstFiled = {
      ocf, capex, sbc, da: selectedDa, acquisition, dilutedFiled, dilutedAdjusted, endFiled, endAdjusted,
      fcfPerShare: ocf !== null && capex !== null ? round4((ocf - capex) / dilutedAdjusted) : null,
      sbcPerShare: sbc !== null ? round4(sbc / dilutedAdjusted) : null,
      daPerShare: selectedDa !== null ? round4(selectedDa / dilutedAdjusted) : null,
      acquisitionPerShare: round4(acquisition / dilutedAdjusted),
      fcfUsingEndShares: ocf !== null && capex !== null ? round4((ocf - capex) / endAdjusted) : null,
    }
    const firstFiledStatus = {
      ocf: factStatus(ocf), capex: factStatus(capex), sbc: factStatus(sbc), da: factStatus(selectedDa),
      acquisition: annual.facts.acquisitions.length === 0 ? 'fact-absent' : factStatus(acquisitionFiled),
    }
    const providerComparison = {
      fcf: compareProviderField(firstFiled.fcfPerShare, provider.free_cash_flow_per_share),
      sbc: compareProviderField(firstFiled.sbcPerShare, provider.share_based_comp_per_share),
      da: compareProviderField(firstFiled.daPerShare, provider.depreciation_amortization_per_share),
    }
    const providerWithinTolerance = providerComparison.fcf.status === 'matched' && providerComparison.sbc.status === 'matched' && providerComparison.da.status === 'matched'
    rows.push({
      fiscalYear: annual.fiscalYear, reportDate: annual.reportDate, periodStart: annual.periodStart, accession: annual.accession, filed: annual.filed,
      primaryDocumentUrl: annual.documents.primary.url, instanceDocumentUrl: annual.documents.instance.url,
      primaryDocumentSha256: annual.documents.primary.sha256, instanceDocumentSha256: annual.documents.instance.sha256,
      splitFactor: factor, acquisitionCashLinePresent: annual.facts.acquisitions.length > 0, acquisitionStatus, softwareTags: annual.softwareTags,
      provider: {
        eps: provider.eps_without_nri ?? null, freeCashFlowPerShare: provider.free_cash_flow_per_share ?? null,
        shareBasedCompPerShare: provider.share_based_comp_per_share ?? null, daPerShare: provider.depreciation_amortization_per_share ?? null,
        operatingCashFlowPerShare: provider.operating_cash_flow_per_share ?? null, capexPerShare: provider.capex_per_share ?? null,
      },
      firstFiled, firstFiledStatus, providerComparison,
      providerWithinTolerance,
    })
  }

  const baselineRaw = clone(raw)
  const baseline = evaluateRaw(baselineRaw, rates, generatedAt)
  if (baseline.published.status !== officialEntry.status || baseline.published.value !== officialEntry.value || JSON.stringify(baseline.published.warnings) !== JSON.stringify(officialEntry.warnings)) throw Error('Baseline replay differs from official v4 entry: ' + sourceCompany.symbol)
  const baselinePackage = packageVariant(baseline)
  const v4Reasons = baseline.v4.reasons || []
  const baselineModel = {
    official: {
      status: officialEntry.status, value: officialEntry.value, band: officialEntry.band, price: officialEntry.price, priceDate: officialEntry.priceDate,
      marginOfSafety: officialEntry.marginOfSafety ?? null, scenarioMarginOfSafety: officialEntry.scenarioMarginOfSafety ?? null,
      warnings: officialEntry.warnings, cash: officialEntry.cash,
    },
    replay: baselinePackage, tangibleBookPerShare: officialEntry.inputs?.tangibleBook ?? null,
    fundingRoePct: officialEntry.inputs?.fundingRoe ?? null, marginalRoePct: officialEntry.inputs?.marginalRoe ?? null,
    allowedReasons: v4Reasons.filter((reason) => ALLOWED_REASONS.has(reason)), blockingReasons: v4Reasons.filter((reason) => !ALLOWED_REASONS.has(reason)),
  }
  return { raw, rows, baselineModel, baselinePackage, providerReconciliation: rows.map((row) => ({ reportDate: row.reportDate, providerComparison: row.providerComparison, providerWithinTolerance: row.providerWithinTolerance })) }
}

function buildComparisonSummary (rows, sourceCompany, officialEntry) {
  const ocf = rows.map((row) => row.firstFiled.ocf / row.firstFiled.dilutedAdjusted)
  const capex = rows.map((row) => row.firstFiled.capex / row.firstFiled.dilutedAdjusted)
  const sbc = rows.map((row) => row.firstFiled.sbc / row.firstFiled.dilutedAdjusted)
  const da = rows.map((row) => row.firstFiled.da / row.firstFiled.dilutedAdjusted)
  const acquisitions = rows.map((row) => row.firstFiled.acquisition / row.firstFiled.dilutedAdjusted)
  const fcf = rows.map((row) => (row.firstFiled.ocf - row.firstFiled.capex) / row.firstFiled.dilutedAdjusted)
  const ownerCash = rows.map((row, index) => ocf[index] - da[index] - sbc[index])
  const capexEnvelope = rows.map((row, index) => ocf[index] - capex[index] - sbc[index])
  const fcfAfterSbc = rows.map((row, index) => fcf[index] - sbc[index])
  const fcfAfterAcquisitions = rows.map((row, index) => fcf[index] - acquisitions[index])
  const fcfAfterSbcAndAcquisitions = rows.map((row, index) => fcf[index] - sbc[index] - acquisitions[index])
  const buybackCash = sourceCompany.annuals.map((annual) => {
    const preferred = pickTag(annual.facts.buybackCash, 'PaymentsForRepurchaseOfCommonStock')
    return preferred ? Number(preferred.value) : pickFirstMoney(annual.facts.buybackCash)
  })
  const taxWithholding = sourceCompany.annuals.map((annual) => annual.facts.taxWithholding.length ? pickFirstMoney(annual.facts.taxWithholding) : null)
  const hasNegativeSbc = rows.some((row) => row.firstFiled.sbc < 0)
  const coreFieldMissing = (fields) => rows.some((row) => fields.some((field) => row.firstFiled[field] === null))
  const ownerCashIncomplete = coreFieldMissing(['ocf', 'da', 'sbc'])
  const capexEnvelopeIncomplete = coreFieldMissing(['ocf', 'capex', 'sbc'])
  return {
    basis: 'First-filed absolute amounts divided by the least-rounded first-filed diluted share count, split-adjusted to the latest filing basis. Averages are arithmetic means of the three annual per-share observations; medians are three-year medians. An owner-cash or capex-envelope average is withheld (null) when any year is missing a component it needs, so a missing first-filed value propagates instead of being averaged away.',
    periods: rows.map((row, index) => ({
      fiscalYear: row.fiscalYear, reportDate: row.reportDate, providerFcfPerShare: row.provider.freeCashFlowPerShare,
      operatingCashFlowPerShare: round4(ocf[index]), capexPerShare: round4(capex[index]), sbcPerShare: round4(sbc[index]), daPerShare: round4(da[index]),
      acquisitionCashPerShare: round4(acquisitions[index]), fcfPerShare: round4(fcf[index]), ownerCashPerShare: round4(ownerCash[index]),
      capexEnvelopePerShare: round4(capexEnvelope[index]), fcfAfterSbcPerShare: round4(fcfAfterSbc[index]), fcfAfterAcquisitionsPerShare: round4(fcfAfterAcquisitions[index]),
      fcfAfterSbcAndAcquisitionsPerShare: round4(fcfAfterSbcAndAcquisitions[index]),
    })),
    averages: {
      operatingCashFlowPerShare: round4(mean(ocf)), capexPerShare: round4(mean(capex)), sbcPerShare: round4(mean(sbc)), daPerShare: round4(mean(da)),
      acquisitionCashPerShare: round4(mean(acquisitions)), fcfPerShare: round4(mean(fcf)),
      ownerCashDaProxyPerShare: (hasNegativeSbc || ownerCashIncomplete) ? null : round4(mean(ownerCash)),
      capexEnvelopePerShare: (hasNegativeSbc || capexEnvelopeIncomplete) ? null : round4(mean(capexEnvelope)),
      fcfAfterSbcPerShare: round4(mean(fcfAfterSbc)), fcfAfterAcquisitionsPerShare: round4(mean(fcfAfterAcquisitions)),
      fcfAfterSbcAndAcquisitionsPerShare: round4(mean(fcfAfterSbcAndAcquisitions)),
    },
    medians: {
      fcfPerShare: round4(median(fcf)), fcfAfterSbcPerShare: round4(median(fcfAfterSbc)),
      fcfAfterAcquisitionsPerShare: round4(median(fcfAfterAcquisitions)), fcfAfterSbcAndAcquisitionsPerShare: round4(median(fcfAfterSbcAndAcquisitions)),
    },
    totals: {
      operatingCashFlow: rows.reduce((sum, row) => sum + row.firstFiled.ocf, 0), capex: rows.reduce((sum, row) => sum + row.firstFiled.capex, 0),
      sbc: rows.reduce((sum, row) => sum + row.firstFiled.sbc, 0), acquisitions: rows.reduce((sum, row) => sum + row.firstFiled.acquisition, 0),
      buybacks: buybackCash.reduce((sum, value) => sum + value, 0), taxWithholding: taxWithholding.filter((value) => value !== null).reduce((sum, value) => sum + value, 0),
      taxWithholdingYearsPresent: taxWithholding.filter((value) => value !== null).length,
      sbcAsPctOfOperatingCashFlow: round4(100 * rows.reduce((sum, row) => sum + row.firstFiled.sbc, 0) / rows.reduce((sum, row) => sum + row.firstFiled.ocf, 0)),
      buybacksAsPctOfOperatingCashFlow: round4(100 * buybackCash.reduce((sum, value) => sum + value, 0) / rows.reduce((sum, row) => sum + row.firstFiled.ocf, 0)),
    },
    shares: {
      weightedDilutedFiled: rows.map((row) => row.firstFiled.dilutedFiled), weightedDilutedAdjusted: rows.map((row) => row.firstFiled.dilutedAdjusted),
      periodEndFiled: rows.map((row) => row.firstFiled.endFiled), periodEndAdjusted: rows.map((row) => row.firstFiled.endAdjusted),
      netOutstandingChangePct: round4(100 * (rows.at(-1).firstFiled.endAdjusted / rows[0].firstFiled.endAdjusted - 1)),
      weightedDilutedChangePct: round4(100 * (rows.at(-1).firstFiled.dilutedAdjusted / rows[0].firstFiled.dilutedAdjusted - 1)),
      latestPeriodEndVsWeightedDilutedPct: round4(100 * (rows.at(-1).firstFiled.endAdjusted / rows.at(-1).firstFiled.dilutedAdjusted - 1)),
    },
    flags: { negativeSbcInAnyFiscalYear: hasNegativeSbc, negativeSbcYears: rows.filter((row) => row.firstFiled.sbc < 0).map((row) => row.fiscalYear), missingFirstFiledCoreFields: rows.flatMap((row) => ['ocf', 'capex', 'sbc', 'da'].filter((field) => row.firstFiled[field] === null).map((field) => row.fiscalYear + ':' + field)), engineOwnerCashBridgeStatus: null },
    modelReference: { earningsBase: officialEntry.inputs?.earningsBase ?? null, v4CashBase: officialEntry.inputs?.cashMedian ?? null, tangibleBookPerShare: officialEntry.inputs?.tangibleBook ?? null, fundingRoePct: officialEntry.inputs?.fundingRoe ?? null, marginalRoePct: officialEntry.inputs?.marginalRoe ?? null },
  }
}

function variantSeries (raw, rows, key) {
  const byMonth = Object.fromEntries(rows.map((row) => [row.reportDate.slice(0, 7), row]))
  const variant = clone(raw)
  const modified = []
  for (const annual of variant.financials?.annual || []) {
    const row = byMonth[String(annual.date || '').slice(0, 7)]
    if (!row) continue
    if (key === 'sbcDeducted') annual.free_cash_flow_per_share = round4(Number(annual.free_cash_flow_per_share) - row.firstFiled.sbcPerShare)
    else if (key === 'acquisitionsDeducted') annual.free_cash_flow_per_share = round4(Number(annual.free_cash_flow_per_share) - row.firstFiled.acquisitionPerShare)
    else if (key === 'sbcAndAcquisitionsDeducted') annual.free_cash_flow_per_share = round4(Number(annual.free_cash_flow_per_share) - row.firstFiled.sbcPerShare - row.firstFiled.acquisitionPerShare)
    else if (key === 'periodEndShareBasis') annual.free_cash_flow_per_share = row.firstFiled.fcfUsingEndShares
    else throw Error('Unknown variant: ' + key)
    modified.push({ fiscalYear: row.fiscalYear, reportDate: row.reportDate, fcfPerShare: annual.free_cash_flow_per_share })
  }
  if (modified.length !== 3) throw Error('Variant did not touch all three annual rows')
  return { raw: variant, modified }
}


function buildCoverage (companies, variantKey) {
  const entries = companies.map((company) => ({ ticker: company.ticker, ...company.variants[variantKey] }))
  const picked = (predicate) => entries.filter(predicate).map((entry) => entry.ticker)
  return {
    valued: picked((entry) => entry.status === 'ok' && Number.isFinite(entry.value)).length,
    refused: picked((entry) => entry.status !== 'ok' || !Number.isFinite(entry.value)).length,
    comparable: picked((entry) => entry.comparability === 'comparable').length,
    scenario: picked((entry) => entry.comparability === 'scenario').length,
    pointEstimateAllowed: picked((entry) => entry.pointEstimateAllowed === true).length,
    marginPresent: picked((entry) => entry.marginOfSafety !== null).length,
    ownerCashBridgeComplete: picked((entry) => entry.ownerCashBridgeStatus === 'complete').length,
    ownerCashBridgeIncomplete: picked((entry) => entry.ownerCashBridgeStatus === 'incomplete').length,
    ownerCashBridgeNotComputed: picked((entry) => entry.ownerCashBridgeStatus === null).length,
    pointEstimateAllowedTickers: picked((entry) => entry.pointEstimateAllowed === true),
    comparableTickers: picked((entry) => entry.comparability === 'comparable'),
    scenarioTickers: picked((entry) => entry.comparability === 'scenario'),
    ownerCashBridgeCompleteTickers: picked((entry) => entry.ownerCashBridgeStatus === 'complete'),
  }
}

export function buildEvidence (options = {}) {
  const sampleBytes = options.sampleBytes ?? bytes(SAMPLE_PATH)
  const sourceBytes = options.sourceBytes ?? bytes(SOURCE_PATH)
  const archiveBytes = options.archiveBytes ?? bytes(ARCHIVE_PATH)
  const sample = JSON.parse(sampleBytes)
  const source = JSON.parse(sourceBytes)
  const archive = JSON.parse(archiveBytes)
  if (sha256(sampleBytes) !== source.sampleFreeze.sha256) throw Error('Software sample freeze differs from the hash pinned in the first-filed source')
  if (archive.sampleFreeze.sha256 !== sha256(sampleBytes)) throw Error('Reconciliation archive does not match the frozen software sample')
  const model = archive.modelState
  if (!model || model.sha256 !== sample.v4File.sha256) throw Error('Archived model state differs from the frozen software sample baseline')
  if (model.generatedAt !== sample.modelGeneratedAt) throw Error('Archived model generation date differs from the frozen sample')
  const v4 = { generatedAt: model.generatedAt, policyVersion: model.policyVersion, policyHash: model.policyHash, rates: model.rates, entries: model.entries }
  const companies = []
  const sourceMismatches = []
  for (const sampleCompany of sample.companies) {
    const sourceCompany = source.companies.find((company) => company.cik === sampleCompany.cik)
    if (!sourceCompany) throw Error('Missing source company: ' + sampleCompany.ticker)
    for (const period of sampleCompany.annualPeriods) {
      const firstFiling = sourceCompany.annuals.find((annual) => annual.reportDate === period.reportDate)
      if (!firstFiling || firstFiling.accession !== period.accession || firstFiling.filed !== period.filed) sourceMismatches.push(sampleCompany.ticker + ' ' + period.reportDate)
    }
    const officialEntry = v4.entries[sampleCompany.symbol]
    if (!officialEntry) throw Error('Missing official v4 entry: ' + sampleCompany.symbol)
    const archivedSnapshot = archive.snapshots[sampleCompany.sourceSnapshot.file]
    if (!archivedSnapshot) throw Error('Missing archived snapshot: ' + sampleCompany.sourceSnapshot.file)
    if (archivedSnapshot.sha256 !== sampleCompany.sourceSnapshot.sha256) throw Error('Archived snapshot hash differs from the frozen sample: ' + sampleCompany.sourceSnapshot.file)
    const built = buildCompany(sampleCompany, sourceCompany, source, officialEntry, archivedSnapshot.content, v4.rates, v4.generatedAt)
    const comparison = buildComparisonSummary(built.rows, sourceCompany, officialEntry)
    comparison.flags.engineOwnerCashBridgeStatus = built.baselinePackage.ownerCashBridgeStatus
    comparison.flags.engineOwnerCashBridgeMissing = built.baselinePackage.ownerCashBridgeMissing
    const variants = { baseline: { ...built.baselinePackage, modifiedFcfPerShare: null } }
    for (const definition of VARIANT_DEFINITIONS) {
      const modified = variantSeries(built.raw, built.rows, definition.key)
      const outcome = evaluateRaw(modified.raw, v4.rates, v4.generatedAt)
      variants[definition.key] = { ...packageVariant(outcome), modifiedFcfPerShare: modified.modified }
    }
    companies.push({
      ticker: sampleCompany.ticker, symbol: sampleCompany.symbol, name: sampleCompany.name, cik: sampleCompany.cik,
      firstFiledRows: built.rows, modelBaseline: built.baselineModel, comparison, variants,
      capitalizedSoftware: sourceCompany.capitalizedSoftware, notes: sourceCompany.notes,
    })
  }
  if (sourceMismatches.length) throw Error('First-filed source accessions do not match the frozen sample: ' + sourceMismatches.join('; '))
  const variantKeys = ['baseline', ...VARIANT_DEFINITIONS.map((definition) => definition.key)]
  const coverageByVariant = Object.fromEntries(variantKeys.map((key) => [key, buildCoverage(companies, key)]))
  const firstFiledRows = companies.flatMap((company) => company.firstFiledRows.map((row) => ({ ticker: company.ticker, ...row })))
  const countProviderMatches = (field) => firstFiledRows.filter((row) => row.providerComparison[field].status === 'matched').length
  const matchedDifferences = (field) => firstFiledRows.filter((row) => row.providerComparison[field].status === 'matched').map((row) => Math.abs(row.providerComparison[field].difference))
  const maxAbs = (field) => { const values = matchedDifferences(field); return values.length ? Math.max(...values) : null }
  const providerRowsMatched = firstFiledRows.filter((row) => row.providerWithinTolerance).length
  const providerRowsWithMissingFields = firstFiledRows.filter((row) => ['fcf', 'sbc', 'da'].some((field) => row.providerComparison[field].status.startsWith('missing-'))).length
  const providerExplicitZeroDisclosures = firstFiledRows.flatMap((row) => ['ocf', 'capex', 'sbc', 'da', 'acquisition'].filter((field) => row.firstFiledStatus[field] === 'fact-zero').map((field) => ({ ticker: row.ticker, fiscalYear: row.fiscalYear, field })))
  const cashMedianMatches = companies.filter((company) => {
    const fcf = company.firstFiledRows.map((row) => row.provider.freeCashFlowPerShare)
    return Math.abs(median(fcf) - company.variants.baseline.cashBase) <= 0.0001
  }).length
  const firstFilingMedianMatches = companies.filter((company) => {
    const fcf = company.firstFiledRows.map((row) => row.firstFiled.fcfPerShare)
    return Math.abs(median(fcf) - company.variants.baseline.cashBase) <= 0.0002
  }).length
  const documentHashCount = firstFiledRows.reduce((count, row) => count + (row.primaryDocumentSha256?.length === 64 ? 1 : 0) + (row.instanceDocumentSha256?.length === 64 ? 1 : 0), 0)
  const fieldYearCount = (group) => source.companies.reduce((count, company) => count + company.annuals.filter((annual) => annual.facts[group].length > 0).length, 0)
  const acquisitionMissing = source.companies.flatMap((company) => company.annuals.filter((annual) => annual.facts.acquisitions.length === 0).map((annual) => company.ticker + ' ' + annual.fiscalYear))
  const capitalizedSoftwareNoExtraCash = companies.filter((company) => company.capitalizedSoftware?.additionalCashCapexRequired === false).length
  const changedValues = (key, ticker) => {
    const baseline = companies.find((company) => company.ticker === ticker).variants.baseline
    const variant = companies.find((company) => company.ticker === ticker).variants[key]
    return { baselineValue: baseline.value, variantValue: variant.value, baselineBand: baseline.band, variantBand: variant.band, baselinePoint: baseline.pointEstimateAllowed, variantPoint: variant.pointEstimateAllowed, baselineComparability: baseline.comparability, variantComparability: variant.comparability }
  }
  const findings = {
    classification: companies.map((company) => ({
      ticker: company.ticker, path: company.variants.baseline.valuationPath, status: company.variants.baseline.comparability,
      blockingReasons: company.variants.baseline.blockingReasons, allowedReasons: company.modelBaseline.allowedReasons,
      tangibleBookPerShare: company.modelBaseline.tangibleBookPerShare, fundingRoePct: company.modelBaseline.fundingRoePct,
    })),
    providerReconciliation: 'Each first-filed annual row is compared field-by-field as matched / mismatched / missing-first-filed / missing-provider / missing-both; only rows where FCF, SBC and D&A are all matched count toward the tolerance totals. ' + providerRowsMatched + ' of ' + firstFiledRows.length + ' rows match within ' + TOLERANCE_PER_SHARE + ' per share (maximum matched-row absolute differences $' + round6(maxAbs('fcf')) + ' FCF, $' + round6(maxAbs('sbc')) + ' SBC, $' + round6(maxAbs('da')) + ' D&A; the largest is PAYC FY2023, from later 10-K filings rounding thousand-denominated amounts to millions). Missing on either side is never counted as a zero difference.' + (providerRowsMatched === firstFiledRows.length ? '' : ' The ' + (firstFiledRows.length - providerRowsMatched) + ' unmatched rows have a missing or mismatched field, are excluded from the tolerance totals, and their owner-cash/capex-envelope averages are withheld.'),
    sharedCashDefinition: 'All five issuers\' FCF series is OCF less capex, which adds back reported SBC while the owner earnings base expenses it. Subtracting first-filed SBC changes the point-estimate eligibility composition (baseline ' + coverageByVariant.baseline.pointEstimateAllowedTickers.join(', ') + '; SBC-only ' + coverageByVariant.sbcDeducted.pointEstimateAllowedTickers.join(', ') + ') but not the count of point-estimate-allowed issuers (' + coverageByVariant.sbcDeducted.pointEstimateAllowed + '/5).',
    negativeTangibleBook: 'ADBE, ADSK and CRM have negative tangible book and no positive funding ROE, so they cannot use the owner-funding-consistent path. Their current scenario status is structural (V4_PROXY_PATH), not a stale-data or extraction failure.',
    capitalization: 'No additional cash capex for capitalized software was identified in these five: ADSK says the amounts are immaterial, NOW expenses software development costs, ADBE and CRM disclose no separate software cash outflow, and PAYC includes capitalized software additions in property and equipment within the provider capex line.',
    acquisitions: 'Cash acquisitions are absent from provider FCF by the existing FCF definition. They are large for CRM (3-year total $' + (companies.find((company) => company.ticker === 'CRM').comparison.totals.acquisitions / 1e9).toFixed(3) + 'b), material for ADSK and NOW, and zero/not reported for PAYC. A single acquisition-only lever changes the cash cross-check but no headline value or point-estimate status in this sample; the joint SBC-plus-acquisition lens lowers CRM to $' + changedValues('sbcAndAcquisitionsDeducted', 'CRM').variantValue + '.',
    shareBasis: 'The period-end share basis changes cash bases by at most a few percent and changes no headline value or status (baseline point estimate: ' + coverageByVariant.baseline.pointEstimateAllowedTickers.join(', ') + '; period-end share basis: ' + coverageByVariant.periodEndShareBasis.pointEstimateAllowedTickers.join(', ') + '). Net outstanding shares over the three years change by ' + companies.map((company) => company.ticker + ' ' + company.comparison.shares.netOutstandingChangePct + '%').join(', ') + '. ServiceNow is the only net increase.',
    paycOneOff: 'The negative FY2024 SBC at PAYC is first-filed and repeated in the FY2025 comparative; it reflects a $117.5m reversal on forfeiture of restricted stock. The existing owner-cash bridge rejects negative SBC and labels the field as missing; this is a real one-off disclosure, not a provider error.',
  }
  const evidence = {
    schemaVersion: 1, role: EVIDENCE_ROLE, generatedAt: '2026-12-29', evidenceUse: 'development-diagnostic-only', confirmatory: false, publicClaimEffect: 'none', notValidation: true, futureOutcomeRead: false,
    sampleFreeze: { file: SAMPLE_PATH, sha256: sha256(sampleBytes) },
    sourceData: { file: SOURCE_PATH, sha256: sha256(sourceBytes) },
    modelState: {
      source: 'archive',
      archive: { file: ARCHIVE_PATH, sha256: sha256(archiveBytes) },
      archivedModel: { file: ARCHIVED_MODEL_FILE, sha256: model.sha256, generatedAt: model.generatedAt, policyVersion: model.policyVersion, policyHash: model.policyHash },
      liveDataRead: false,
    },
    method: {
      sampleRule: sample.sampleRule,
      filingRule: source.filingRule,
      providerRoundingNote: source.providerNote,
      splitAdjustment: source.corporateActions,
      perShareReconciliation: 'First-filed OCF, capex, SBC, selected D&A, acquisitions, buybacks and share counts come from undimensioned annual contexts of each fiscal year\'s earliest-filed 10-K. Per-share first-filed values use the least-rounded diluted share count from the filing, multiplied by any later stock-split factor; provider values are the archived v4 snapshot annual rows. The recompute reads the frozen reconciliation archive, not live public/data.',
      bridgeDefinitions: { ownerCashDaProxy: 'annual OCF/share - D&A/share - SBC/share; arithmetic 3-year mean, the same formula as src/lib/ownerCashBridge.js', capexEnvelope: 'annual OCF/share - capex/share - SBC/share; arithmetic 3-year mean, the same formula as src/lib/ownerCashCapexEnvelope.js', fcfAfterSbc: 'annual FCF/share - SBC/share', fcfAfterAcquisitions: 'annual FCF/share - net cash paid for business acquisitions/share' },
      variants: VARIANT_DEFINITIONS,
      capitalizedSoftwareVariant: 'No capitalized-software cash adjustment was run because no additional cash capex was identified for any of the five; gross disclosed capitalized-software additions at PAYC are already inside the provider property-and-equipment purchase line and include noncash SBC separately disclosed.',
    },
    scope: { sampleSize: 5, annualPeriods: firstFiledRows.length, providerValueReplay: true, sector: 'mature software', noPolicyOrSignalChange: true },
    companies,
    checks: {
      baselineReplayMatches: companies.length,
      annualRows: firstFiledRows.length,
      providerFcfWithinTolerance: countProviderMatches('fcf'), providerSbcWithinTolerance: countProviderMatches('sbc'), providerDaWithinTolerance: countProviderMatches('da'),
      providerRowsMatched, providerRowsWithMissingFields, providerExplicitZeroDisclosures,
      providerMaxAbsoluteDifferencePerShare: { fcf: round6(maxAbs('fcf')), sbc: round6(maxAbs('sbc')), da: round6(maxAbs('da')) },
      providerCashMedianMatches: cashMedianMatches, firstFiledFcfMedianMatches: firstFilingMedianMatches,
      sourceAccessionMismatches: sourceMismatches.length, documentHashesRecorded: documentHashCount,
      firstFiledFieldYears: { ocf: fieldYearCount('ocf'), capex: fieldYearCount('capex'), sbc: fieldYearCount('sbc'), da: fieldYearCount('da'), dilutedShares: fieldYearCount('dilutedShares'), periodEndShares: fieldYearCount('endShares'), buybacks: fieldYearCount('buybackCash'), acquisitions: fieldYearCount('acquisitions') },
      acquisitionCashLineMissing: acquisitionMissing,
      capitalizedSoftwareNoAdditionalCashCompanies: capitalizedSoftwareNoExtraCash,
      valuationPathCounts: Object.fromEntries(['cash-conversion-proxy', 'assumed-payout-proxy', 'owner-funding-consistent'].map((path) => [path, companies.filter((company) => company.variants.baseline.valuationPath === path).length])),
      baselineCoverage: coverageByVariant.baseline, coverageByVariant,
      tolerancePerShare: TOLERANCE_PER_SHARE,
    },
    findings,
    decision: {
      status: 'diagnostic-complete-no-policy-change',
      implementHeadlineChangesNow: false, registerValidation: false, buildSoftwareSpecificModelNow: false, changeSignalState: false,
      rationale: 'The sample establishes that the main blockers are (1) a shared SBC cash-versus-earnings definition issue that changes who passes the point-estimate gate, and (2) the negative-tangible-book funding-ROE gap that makes three of five firms fall to proxy paths. Neither is a simple software-only field repair. No current policy, signal, public claim or v4 value is changed.',
      sharedFixCandidates: [
        { id: 'SBC-consistency', priority: 'first', scope: 'All owner paths with material SBC; not software-only', proposal: 'Make the cash cross-check and any cash-conversion payout use cash after SBC, matching the existing owner-cash diagnostic rather than raw FCF with SBC added back. Decide and document the share-count convention (weighted diluted is used in this test). Run as a shadow across a broader universe and obtain independent review before adoption.', sampleEffect: 'Point-estimate count stays ' + coverageByVariant.sbcDeducted.pointEstimateAllowed + '/5 but changes from ' + coverageByVariant.baseline.pointEstimateAllowedTickers.join(', ') + ' to ' + coverageByVariant.sbcDeducted.pointEstimateAllowedTickers.join(', ') + '; ADBE value ' + changedValues('sbcDeducted', 'ADBE').baselineValue + ' -> ' + changedValues('sbcDeducted', 'ADBE').variantValue + '.' },
        { id: 'acquisition-cash-envelope', priority: 'second', scope: 'Owner paths with recurring or material M&A cash, including software and other sectors', proposal: 'Expose an after-SBC-and-acquisitions cash envelope (and keep the existing capex envelope) rather than changing headline FCF automatically. Acquisitions are lumpy and may be growth investment.', sampleEffect: 'Acquisition-only leaves all values and statuses unchanged in this sample; the joint SBC-plus-acquisition lens changes CRM from ' + changedValues('sbcAndAcquisitionsDeducted', 'CRM').baselineValue + ' to ' + changedValues('sbcAndAcquisitionsDeducted', 'CRM').variantValue + ' while coverage counts stay ' + coverageByVariant.sbcAndAcquisitionsDeducted.pointEstimateAllowed + '/5.' },
        { id: 'negative-tangible-book-path', priority: 'structural', scope: 'Asset-light, intangible-heavy and buyback-heavy companies beyond software', proposal: 'Do not create a software-only model yet. Define a separate research question for firms whose tangible book is negative or insufficient to anchor the funding-ROE owner path; test alternative capital/return measures before changing policy.', sampleEffect: 'ADBE, ADSK and CRM remain scenario under every one-at-a-time cash definition; their blocking reason includes V4_PROXY_PATH.' },
      ],
      issuerSpecific: ['PAYC FY2024 negative SBC is a disclosed $117.5m reversal; preserve the fact and distinguish negative/one-off SBC from missing data in diagnostics. Do not let this one-off drive a shared policy change.', 'The capitalized-software hypothesis is not supported as a source of difference in these five; do not add a separate software capex add-back from this evidence.'],
      nextStep: 'Decide whether to authorize a separate shadow review of SBC-consistent cash cross-checks and acquisition envelopes. Do not freeze a software industry-specific model from five names. Keep the financial line in maintenance and automatic screening paused until separate evidence supports any change.',
    },
    limitations: [
      'Five-name purposive sample; not random, not a validation, and not enough to establish software industry generalization.',
      'Only the three most recent annual 10-Ks per issuer were reconciled. TTM/quarterly data are recorded as context but not audited separately; the current v4 uses TTM for four of the five entries.',
      'The SBC and acquisition levers are definitional diagnostics, not claims that the adjusted cash series is the correct economic measure. Acquisition spending may be growth investment and one-off reversals need normalization.',
      'The period-end share basis replaces the cash denominator only; it does not model future dilution, option overhang, or forward buybacks. EPS normalization and retained-earnings funding assumptions were not re-estimated.',
      'Provider differences are small rounding effects; the first-filed source preserves the original reported amounts rather than later rounded comparatives.',
      'No post-2026-12-24 filing, forecast, realization, validation outcome, or future expected result was used. No public claim, signal, policy, or v4 headline is changed by this evidence.',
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
  if (actual.evidenceUse !== 'development-diagnostic-only' || actual.confirmatory !== false || actual.notValidation !== true) issues.push('evidence is not marked diagnostic-only/not-validation')
  return { ok: issues.length === 0, issues, summary: { companies: actual.scope?.sampleSize, annualRows: actual.scope?.annualPeriods, baselineCoverage: actual.checks?.baselineCoverage, providerFcfWithinTolerance: actual.checks?.providerFcfWithinTolerance } }
}

if (process.argv[1] && resolve(process.argv[1]).endsWith('v4-software-first-filed-reconciliation.mjs')) {
  const args = process.argv.slice(2)
  try {
    if (args.includes('--write')) { const evidence = writeEvidence(); process.stdout.write(JSON.stringify({ written: true, file: EVIDENCE_PATH, checks: evidence.checks, findings: evidence.findings, decision: evidence.decision }, null, 2) + '\n') }
    else if (args.includes('--check')) { const result = checkEvidence(); process.stdout.write(JSON.stringify(result, null, 2) + '\n'); if (!result.ok) process.exitCode = 1 }
    else { const evidence = buildEvidence(); process.stdout.write(JSON.stringify({ role: evidence.role, coverage: evidence.checks.baselineCoverage, variants: evidence.checks.coverageByVariant, provider: evidence.checks.providerMaxAbsoluteDifferencePerShare, decision: evidence.decision.status }, null, 2) + '\n') }
  } catch (error) { process.stderr.write(error.message + '\n'); process.exitCode = 1 }
}