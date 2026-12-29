#!/usr/bin/env node
// Development-only reconciliation of first-filed annual-report extraction and
// per-share versus total-dollar capital growth for a sample of consumed historical
// banks. It is not an independent validation and must not be used for a public
// claim. The evidence file is deliberately separate from the withdrawn prospective
// registration.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readHistoricalSourceSnapshot, simulateDriverPath } from './v4-bank-driver-historical-development-diagnostic.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const RECONCILIATION_DATE = '2026-12-28'
export const RECONCILIATION_PATH = 'docs/evidence/v4-bank-first-filed-share-reconciliation-2026-12-28.json'
export const RECONCILIATION_ROLE = 'v4-bank-filing-and-share-reconciliation'
const OLD_DIAGNOSTIC_PATH = 'docs/evidence/v4-bank-driver-historical-development-diagnostic-2026-12-28.json'
const readJson = (path) => JSON.parse(readFileSync(resolve(ROOT, path), 'utf8'))
const sha256 = (text) => createHash('sha256').update(text).digest('hex')
const round = (value, digits = 6) => Number.isFinite(value) ? Number(value.toFixed(digits)) : null
const pct = (numerator, denominator) => 100 * (numerator / denominator - 1)

const BANKS = [
  { symbol: 'CBSH', cik: 22356, name: 'Commerce Bancshares', baseYear: 2014, horizonYear: 2019, baseAccession: '0000022356-15-000013', baseFiled: '2015-02-24', endAccession: '0000022356-20-000009', endFiled: '2020-02-25', openingShares: 96443657, closingShares: 112086942, splitFactor: 1.05 ** 5, splitNote: '5% stock dividends in each of FY2015-FY2019; 1.05^5', tce0: 2039038000, tce1: 2841445000, netIncome5y: 1668277000, dividends5y: 477354000, repurchases5y: 390463000, issuance5y: 1914000, acquisitionShares: 0, acquisitionNote: 'No material acquisition share issuance in this window; share schedule records 0 acquisition shares.', cashFlowNote: 'repurchases5y includes $100m accelerated share repurchase agreement net outflow in FY2015 not captured by PaymentsForRepurchaseOfCommonStock alone. First-filed cash-flow issuance lines for FY2015-FY2019 are +$1,914k, -$6k, -$8k, -$10k and -$8k; only the positive FY2015 line is counted as gross issuance. Negative lines are net share-settlement/withholding presentations and are not treated as issuance cash.' },
  { symbol: 'BNY', cik: 1390777, name: 'Bank of New York Mellon', baseYear: 2014, horizonYear: 2019, baseAccession: '0001628280-15-001194', baseFiled: '2015-02-27', endAccession: '0001390777-20-000044', endFiled: '2020-02-27', openingShares: 1113892372, closingShares: 890210117, splitFactor: 1, splitNote: 'No stock split in window', tce0: 13883000000, tce1: 17448000000, netIncome5y: 18762000000, dividends5y: 4611000000, repurchases5y: 14035000000, issuance5y: 1488000000, acquisitionShares: 0, acquisitionNote: 'No material acquisition share issuance in this window.', cashFlowNote: 'issuance5y includes both ProceedsFromIssuanceOfCommonStock ($148m) and ProceedsFromStockOptionsExercised ($1,340m), both shown in the first-filed cash-flow statements.' },
  { symbol: 'FITB', cik: 35527, name: 'Fifth Third Bancorp', baseYear: 2014, horizonYear: 2019, baseAccession: '0001193125-15-062849', baseFiled: '2015-02-25', endAccession: '0001193125-20-057751', endFiled: '2020-03-02', openingShares: 814765191, closingShares: 709552415, splitFactor: 1, splitNote: 'No stock split in window', tce0: 11864000000, tce1: 14980000000, netIncome5y: 9782000000, dividends5y: 2381000000, repurchases5y: 6332000000, issuance5y: 0, acquisitionShares: 122495223, acquisitionNote: 'MB Financial acquisition completed 2019-03-22; 1.45 FITB shares per MBFI share. MBFI reported 84,479,464 shares outstanding as of 2019-02-28; 84,479,464 x 1.45 = 122,495,223 shares (approx.; derived).', cashFlowNote: 'No cash common-share issuance line in first-filed FY2015-FY2019 cash-flow statements; stock options were settled from treasury. issuance5y=0 under that first-filed statement reading.' },
  { symbol: 'ASB', cik: 7789, name: 'Associated Banc-Corp', baseYear: 2014, horizonYear: 2019, baseAccession: '0001193125-15-035516', baseFiled: '2015-02-05', endAccession: '0000007789-20-000011', endFiled: '2020-02-11', openingShares: 148694456, closingShares: 156455138, splitFactor: 1, splitNote: 'No stock split in window', tce0: 1743774000, tce1: 2400877000, netIncome5y: 1226800000, dividends5y: 423995000, repurchases5y: 404828000, issuance5y: 99045000, acquisitionShares: 19500000, acquisitionNote: 'Bank Mutual acquisition in 2018; 0.422 ASB shares per BKM share, approximately 19.5 million shares issued.', cashFlowNote: 'repurchases5y uses statements treatment: excludes separate tax-withholding share purchases in FY2016/FY2017 and includes treasury purchases in FY2018/FY2019. issuance5y is Proceeds from issuance of common stock for stock-based compensation plans.' },
  { symbol: 'SNV', cik: 18349, name: 'Synovus Financial', baseYear: 2014, horizonYear: 2019, baseAccession: '0001628280-15-001358', baseFiled: '2015-03-02', endAccession: '0000018349-20-000011', endFiled: '2020-03-02', openingShares: 134922132, closingShares: 147256201, splitFactor: 1, splitNote: '1-for-7 reverse split occurred before the FY2014 base year; no split in window', tce0: 2889559000, tce1: 3795936000, netIncome5y: 1669003000, dividends5y: 443596000, repurchases5y: 1537854000, issuance5y: 32553000, acquisitionShares: 49500000, acquisitionNote: 'FCB Financial acquisition on 2019-01-01: 22,043,000 new shares plus 27,434,000 treasury shares reissued; 49.5m shares outstanding added.', cashFlowNote: 'issuance5y is stock options/warrants exercised (ProceedsFromStockOptionsExercised); acquisition shares are noncash consideration and not included in issuance5y.' },
  { symbol: 'PB', cik: 1068851, name: 'Prosperity Bancshares', baseYear: 2014, horizonYear: 2019, baseAccession: '0001437749-15-003837', baseFiled: '2015-03-02', endAccession: '0001564590-20-007837', endFiled: '2020-02-28', openingShares: 70033040, closingShares: 94743519, splitFactor: 1, splitNote: 'No stock split in window', tce0: 1311688000, tce1: 2660760000, netIncome5y: 1487641000, dividends5y: 493325000, repurchases5y: 145541000, issuance5y: 1216000, acquisitionShares: 26228148, acquisitionNote: 'LegacyTexas acquisition on 2019-11-01; 26,228,148 shares issued.', cashFlowNote: 'repurchases5y = FY2016 $51,057k + FY2019 $94,484k = $145,541k. FY2015 first-filed financing activities has no repurchase line; FY2017/FY2018 lines are explicitly zero. The prior $247,655k aggregate was not supported by first-filed cash-flow lines and was corrected on 2026-12-29. issuance5y is stock options exercised.' },
  { symbol: 'RF', cik: 1281761, name: 'Regions Financial', baseYear: 2014, horizonYear: 2019, baseAccession: '0001281761-15-000022', baseFiled: '2015-02-17', endAccession: '0001281761-20-000010', endFiled: '2020-02-21', openingShares: 1342894228, closingShares: 957381827, splitFactor: 1, splitNote: 'No stock split in window', tce0: 11014000000, tce1: 10035000000, netIncome5y: 6494000000, dividends5y: 1996000000, repurchases5y: 5960000000, issuance5y: 39000000, acquisitionShares: 0, acquisitionNote: 'No material acquisition share issuance in this window.', cashFlowNote: 'No separate common-share issuance line in first-filed FY2015-FY2019 cash-flow statements. First-filed financial-statement notes disclose cash received from options exercised of $4m, $11m, $8m, $11m and $5m for FY2015-FY2019 (total $39m); that total is counted as equity issuance. The old extractor also used $39m in total, so the old H5 distribution is unchanged.' },
]
const MERGER_TARGETS = [
  { symbol: 'FNFG', cik: 1051741, name: 'First Niagara Financial Group', baseYear: 2014, baseAccession: '0001051741-15-000035', baseTce: 2338000000, baseShares: 353343381, lastStandaloneYear: 2015, lastStandaloneAccession: '0001051741-16-000251', lastStandaloneTce: 2392000000, lastStandaloneShares: 354756081, event: 'Acquired by KeyCorp in 2016; no standalone FY2016 Form 10-K, so no comparable 2019 endpoint.' },
  { symbol: 'FMER', cik: 354869, name: 'FirstMerit', baseYear: 2014, baseAccession: '0000354869-15-000015', baseTce: 1921521000, baseShares: 165385707, lastStandaloneYear: 2015, lastStandaloneAccession: '0000354869-16-000064', lastStandaloneTce: 2037727000, lastStandaloneShares: 165754538, event: 'Acquired by Huntington Bancshares effective 2016-08-16; no standalone FY2016 Form 10-K, so no comparable 2019 endpoint.' },
]
const FIRST_FILED_CHANGES = [
  { symbol: 'CBSH', fiscalYear: 2013, field: 'netIncomeToCommon', oldValue: 260961000, firstFiledValue: 260961000, firstFiling: '0000022356-14-000010', firstFiledDate: '2014-02-24', oldSource: 'NetIncomeLossAvailableToCommonStockholdersBasic (later 2015 filing)', newSource: 'FY2013 first-filed income statement: Net income attributable to Commerce = 260,961k; preferred stock unissued ($0); no preferred dividend.', impact: 'Value unchanged; source filing corrected.' },
  { symbol: 'CBSH', fiscalYear: 2013, field: 'tangibleCommonEquity', oldValue: 2062453000, firstFiledValue: 2062453000, firstFiling: '0000022356-14-000010', firstFiledDate: '2014-02-24', oldSource: 'later comparative facts', newSource: 'Total equity attributable to parent 2,210,642k - preferred 0 - goodwill 138,921k - intangibles 9,268k = 2,062,453k, all from first-filed FY2013 10-K.', impact: 'Value unchanged; derivation now uses first filing.' },
  { symbol: 'CBSH', fiscalYear: 2013, field: 'commonShareIssuance', oldValue: null, firstFiledValue: 10242000, firstFiling: '0000022356-14-000010', firstFiledDate: '2014-02-24', oldSource: 'old selector returned unresolved', newSource: 'FY2013 first-filed cash flow: issuance of stock under stock purchase and equity compensation plans = $10,242k. The $9,426k option-and-SAR exercise amount is a separate note disclosure, not the cash-flow issuance line.', impact: 'Old extraction lost a real first-filed cash issuance line; using the option-note amount would understate that line by $816k.' },
  { symbol: 'SNV', fiscalYear: 2016, field: 'tangibleCommonEquity', oldValue: 2715820000, firstFiledValue: 2729043000, firstFiling: '0000018349-17-000003', firstFiledDate: '2017-02-27', oldSource: 'old selector', newSource: 'FY2016 first-filed balance sheet: equity 2,927,924k - preferred 125,980k - goodwill 59,678k - intangibles 13,223k = 2,729,043k.', impact: 'H2 capital actual -6.0126% -> -5.5550%; with model H2 capital +0.3705%, signed error changes from +6.3831pp to +5.9255pp (-0.4576pp). No H3/H5/H10 change.' },
  { symbol: 'SNV', fiscalYear: 2018, field: 'tangibleCommonEquity', oldValue: 2861397000, firstFiledValue: 2871272000, firstFiling: '0000018349-19-000021', firstFiledDate: '2019-02-28', oldSource: 'old selector', newSource: 'FY2018 first-filed balance sheet: equity 3,133,602k - preferred 195,140k - goodwill 57,315k - other intangibles 9,875k = 2,871,272k.', impact: 'Affects an intermediate H4 endpoint not in the published 1/2/3/5/10 targets.' },
]
const SOURCE_REFERENCES = [
  { file: 'scripts/research/v4-evidence/midcap-400-2015-v4-entry-features.json', role: 'entry inputs for midcap 2015 cohort' },
  { file: 'scripts/research/v4-evidence/spy-500-2015-v4-entry-features.json', role: 'entry inputs for SPY 2015 cohort' },
  { file: 'scripts/research/v4-evidence/v4-bank-driver-historical-development-source-snapshot.json.gz', role: 'FY2014/2015 historical cohort facts (consumed development data)' },
  { file: 'docs/evidence/v4-bank-driver-historical-development-diagnostic-2026-12-28.json', role: 'old diagnostic H5 cases; not a validation result' },
]

export function buildReconciliation () {
  const snapshot = readHistoricalSourceSnapshot()
  const oldDiagnostic = readJson(OLD_DIAGNOSTIC_PATH)
  const oldCap = new Map((oldDiagnostic.metrics?.['5']?.capitalGrowth?.cases ?? []).filter((row) => row.baseYear === 2014).map((row) => [row.ticker, row]))
  const oldDist = new Map((oldDiagnostic.metrics?.['5']?.distributions?.cases ?? []).filter((row) => row.baseYear === 2014).map((row) => [row.ticker, row]))
  const oldEarnings = new Map((oldDiagnostic.metrics?.['5']?.earnings?.cases ?? []).filter((row) => row.baseYear === 2014).map((row) => [row.ticker, row]))
  const banks = BANKS.map((bank) => {
    const feature = snapshot.featureRows.find((row) => row.ticker === bank.symbol && row.baseYear === bank.baseYear)
    if (!feature) throw Error('Missing entry feature for ' + bank.symbol)
    const model = simulateDriverPath(feature.inputs, 'model', 5)
    const benchmark = simulateDriverPath(feature.inputs, 'benchmark', 5)
    const adjustedClosingShares = bank.closingShares / bank.splitFactor
    const baseTangibleBookPerShare = bank.tce0 / bank.openingShares
    const endTangibleBookPerShare = bank.tce1 / adjustedClosingShares
    const totalCapitalGrowthPct = pct(bank.tce1, bank.tce0)
    const perShareCapitalGrowthPct = pct(endTangibleBookPerShare, baseTangibleBookPerShare)
    const modelCapitalGrowth5yPct = model['5'].capitalGrowthPct
    const benchmarkCapitalGrowth5yPct = benchmark['5'].capitalGrowthPct
    const modelErrorVsTotalPp = modelCapitalGrowth5yPct - totalCapitalGrowthPct
    const modelErrorVsPerSharePp = modelCapitalGrowth5yPct - perShareCapitalGrowthPct
    const shareBridgeResidualShares = adjustedClosingShares - bank.openingShares - bank.acquisitionShares
    const actualDistributionsPct = 100 * (bank.dividends5y + bank.repurchases5y - bank.issuance5y) / bank.tce0
    const modelDistributions5yPct = model['5'].distributionsPctOfBeginningBook
    const benchmarkDistributions5yPct = benchmark['5'].distributionsPctOfBeginningBook
    const oldCapCase = oldCap.get(bank.symbol) ?? null
    const oldDistCase = oldDist.get(bank.symbol) ?? null
    const oldEarningsCase = oldEarnings.get(bank.symbol) ?? null
    const actualEarningsPct = 100 * bank.netIncome5y / bank.tce0
    return {
      ...bank,
      modelInputs: feature.inputs,
      modelCapitalGrowth5yPct: round(modelCapitalGrowth5yPct, 4),
      benchmarkCapitalGrowth5yPct: round(benchmarkCapitalGrowth5yPct, 4),
      totalCapitalGrowthPct: round(totalCapitalGrowthPct, 4),
      perShareCapitalGrowthPct: round(perShareCapitalGrowthPct, 4),
      perShareMinusTotalPp: round(perShareCapitalGrowthPct - totalCapitalGrowthPct, 4),
      modelErrorVsTotalPp: round(modelErrorVsTotalPp, 4),
      modelErrorVsPerSharePp: round(modelErrorVsPerSharePp, 4),
      errorConventionShiftPp: round(modelErrorVsPerSharePp - modelErrorVsTotalPp, 4),
      baseTangibleBookPerShare: round(baseTangibleBookPerShare, 6),
      endTangibleBookPerShare: round(endTangibleBookPerShare, 6),
      inputTangibleBookPerShare: feature.inputs.tangibleBook,
      inputMinusReportedBookPct: round(100 * (feature.inputs.tangibleBook / baseTangibleBookPerShare - 1), 4),
      adjustedClosingShares: round(adjustedClosingShares, 3),
      shareBridgeResidualShares: round(shareBridgeResidualShares, 3),
      actualEarningsPct: round(actualEarningsPct, 4),
      modelDistributions5yPct: round(modelDistributions5yPct, 4),
      benchmarkDistributions5yPct: round(benchmarkDistributions5yPct, 4),
      actualDistributionsPct: round(actualDistributionsPct, 4),
      oldDiagnostic: {
        capitalActualPct: oldCapCase?.actual ?? null,
        capitalErrorPp: oldCapCase ? round(oldCapCase.model - oldCapCase.actual, 4) : null,
        earningsActualPct: oldEarningsCase?.actual ?? null,
        earningsErrorPp: oldEarningsCase ? round(oldEarningsCase.model - oldEarningsCase.actual, 4) : null,
        distributionActualPct: oldDistCase?.actual ?? null,
        distributionErrorPp: oldDistCase ? round(oldDistCase.model - oldDistCase.actual, 4) : null,
      },
      distributionActualShiftFromOldPp: oldDistCase ? round(actualDistributionsPct - oldDistCase.actual, 4) : null,
    }
  })
  const changesWithImpact = FIRST_FILED_CHANGES.map((row) => ({ ...row }))
  const oldH5DistributionCases = oldDiagnostic.metrics?.['5']?.distributions?.cases ?? []
  const summary = {
    fullWindowBanks: banks.length,
    mergerTargetBanks: MERGER_TARGETS.length,
    baseYear: 2014,
    horizonYear: 2019,
    firstFiledExampleCount: changesWithImpact.length,
    h5EarningsAndCapitalErrorsUnchangedForAuditedBanks: banks.every((bank) => (bank.oldDiagnostic.capitalActualPct === null || Math.abs(bank.oldDiagnostic.capitalActualPct - bank.totalCapitalGrowthPct) < 0.0001) && (bank.oldDiagnostic.earningsActualPct === null || Math.abs(bank.oldDiagnostic.earningsActualPct - bank.actualEarningsPct) < 0.0001)),
    oldH5DistributionCasesAmongAuditedBanks: banks.filter((bank) => bank.oldDiagnostic.distributionActualPct !== null).map((bank) => bank.symbol),
    correctedH5DistributionCasesAmongAuditedBanks: banks.filter((bank) => bank.actualDistributionsPct !== null).length,
    perShareMinusTotalRangePp: [round(Math.min(...banks.map((bank) => bank.perShareMinusTotalPp)), 4), round(Math.max(...banks.map((bank) => bank.perShareMinusTotalPp)), 4)],
    conventionShiftRangePp: [round(Math.min(...banks.map((bank) => bank.errorConventionShiftPp)), 4), round(Math.max(...banks.map((bank) => bank.errorConventionShiftPp)), 4)],
    inputBookMinusReportedRangePct: [round(Math.min(...banks.map((bank) => bank.inputMinusReportedBookPct)), 4), round(Math.max(...banks.map((bank) => bank.inputMinusReportedBookPct)), 4)],
    oldH5DistributionTotalAcross38: oldDiagnostic.metrics?.['5']?.distributions?.nRows ?? null,
    oldH5DistributionMembers: oldH5DistributionCases.map((row) => row.ticker + '@' + row.baseYear),
  }
  return {
    schemaVersion: 1,
    role: RECONCILIATION_ROLE,
    generatedAt: RECONCILIATION_DATE,
    evidenceUse: 'development-only',
    confirmatory: false,
    publicClaimEffect: 'none',
    notForPublicClaim: true,
    sampleIsConsumed: true,
    purpose: 'Reconcile first-filed annual-report extraction and per-share versus total-dollar capital growth in a consumed historical bank sample. Not a validation result and not a repair of the withdrawn prospective registration.',
    firstFilingRule: 'For each company and fiscal year, select the earliest-filed Form 10-K accession with fy=that fiscal year and fp=FY; then choose or derive every field only from facts in that accession. Later comparatives and amendments are excluded.',
    summary,
    firstFiledExamples: changesWithImpact,
    banks,
    mergerTargets: MERGER_TARGETS,
    sourceReferences: SOURCE_REFERENCES,
    limitations: [
      'Development-only re-use of the 2014/2015 cohorts already consumed by v4 research; not independent and not evidence for a public claim.',
      'Sample is seven full 2014-2019 banks plus two merger-target exits, selected ex ante for normal operations, buybacks and M&A coverage; it is not a random sample.',
      'First-filed statement extraction requires field-by-field statement mapping; tags that exist only in later comparative columns are not substitutes. Cash-flow mapping choices are documented per bank and some items remain non-comparable.',
      'Per-share TCE uses cover-page common shares outstanding from the first-filed Form 10-K, not period-end weighted shares; CBSH is adjusted for its five 5% stock dividends (factor 1.05^5). Acquisitions are shown separately in the share bridge.',
      'No outcome from the withdrawn 2027-2029 window was read. The figures here are historical development reconciliations only.',
      'Not every bank-year-field has per-field accession provenance. Most summarized amounts are hard-coded constants in the script; deterministic rebuild checks consistency with those constants, not complete source coverage.',
      'firstFiledExamples lists five highlighted corrections, not every bank-year change. Per-bank cash-flow and acquisition notes describe mapping choices but are not a full field-by-year source ledger.',
    ],
  }
}

export function buildReconciliationEvidence () {
  const evidence = { ...buildReconciliation() }
  // Keep a stable content fingerprint of the source inputs in the evidence file.
  evidence.inputFingerprintSha256 = sha256(JSON.stringify({
    banks: BANKS,
    mergerTargets: MERGER_TARGETS,
    firstFiledExamples: FIRST_FILED_CHANGES,
    sourceReferences: SOURCE_REFERENCES,
  }))
  return evidence
}

export function writeReconciliation () {
  const evidence = buildReconciliationEvidence()
  const target = resolve(ROOT, RECONCILIATION_PATH)
  mkdirSync(dirname(target), { recursive: true })
  const temporary = target + '.tmp'
  writeFileSync(temporary, JSON.stringify(evidence, null, 2) + '\n')
  renameSync(temporary, target)
  return evidence
}

export function checkReconciliation () {
  const built = buildReconciliationEvidence()
  const actual = readJson(RECONCILIATION_PATH)
  const issues = []
  if (JSON.stringify(built, null, 2) + '\n' !== JSON.stringify(actual, null, 2) + '\n') issues.push('reconciliation evidence differs from deterministic rebuild')
  if (actual.confirmatory !== false || actual.evidenceUse !== 'development-only' || actual.sampleIsConsumed !== true) issues.push('reconciliation is not marked development-only/consumed')
  if (actual.publicClaimEffect !== 'none' || actual.notForPublicClaim !== true) issues.push('reconciliation implies a public-claim use')
  for (const bank of actual.banks ?? []) {
    const expectedBridge = bank.adjustedClosingShares - bank.openingShares - bank.acquisitionShares
    if (Math.abs(expectedBridge - bank.shareBridgeResidualShares) > 0.01) issues.push(bank.symbol + ': share bridge does not reconcile')
    const expectedTotal = pct(bank.tce1, bank.tce0)
    if (Math.abs(expectedTotal - bank.totalCapitalGrowthPct) > 0.01) issues.push(bank.symbol + ': total TCE growth does not reconcile')
    const expectedPer = pct(bank.tce1 / bank.adjustedClosingShares, bank.tce0 / bank.openingShares)
    if (Math.abs(expectedPer - bank.perShareCapitalGrowthPct) > 0.01) issues.push(bank.symbol + ': per-share TCE growth does not reconcile')
    const expectedError = bank.modelCapitalGrowth5yPct - bank.totalCapitalGrowthPct
    if (Math.abs(expectedError - bank.modelErrorVsTotalPp) > 0.01) issues.push(bank.symbol + ': model-error arithmetic does not reconcile')
  }
  return { ok: issues.length === 0, issues, evidence: actual }
}

if (process.argv[1] && resolve(process.argv[1]).endsWith('v4-bank-filing-share-reconciliation.mjs')) {
  const args = process.argv.slice(2)
  try {
    if (args.includes('--write')) {
      const evidence = writeReconciliation()
      process.stdout.write(JSON.stringify({ written: true, file: RECONCILIATION_PATH, summary: evidence.summary }, null, 2) + '\n')
    } else if (args.includes('--check')) {
      const result = checkReconciliation()
      process.stdout.write(JSON.stringify({ ok: result.ok, issues: result.issues, summary: result.evidence.summary }, null, 2) + '\n')
      if (!result.ok) process.exitCode = 1
    } else {
      const evidence = buildReconciliation()
      process.stdout.write(JSON.stringify({ summary: evidence.summary, banks: evidence.banks.map((bank) => ({ ticker: bank.symbol, inputMinusReportedBookPct: bank.inputMinusReportedBookPct, totalCapitalGrowthPct: bank.totalCapitalGrowthPct, perShareCapitalGrowthPct: bank.perShareCapitalGrowthPct, modelCapitalGrowth5yPct: bank.modelCapitalGrowth5yPct, modelErrorVsTotalPp: bank.modelErrorVsTotalPp, modelErrorVsPerSharePp: bank.modelErrorVsPerSharePp, actualDistributionsPct: bank.actualDistributionsPct, oldDistributionActualPct: bank.oldDiagnostic.distributionActualPct })) }, null, 2) + '\n')
    }
  } catch (error) {
    process.stderr.write(error.message + '\n')
    process.exitCode = 1
  }
}
