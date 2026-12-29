import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildEvidence, checkEvidence, EVIDENCE_PATH, SAMPLE_PATH, SOURCE_PATH } from '../../scripts/research/v4-software-first-filed-reconciliation.mjs'

const evidence = JSON.parse(readFileSync(EVIDENCE_PATH, 'utf8'))
const source = JSON.parse(readFileSync(SOURCE_PATH, 'utf8'))
const sample = JSON.parse(readFileSync(SAMPLE_PATH, 'utf8'))
const company = (ticker) => evidence.companies.find((item) => item.ticker === ticker)
const variant = (ticker, key) => company(ticker).variants[key]
const sha = (path) => createHash('sha256').update(readFileSync(path)).digest('hex')

describe('v4 software first-filed reconciliation', () => {
  it('is development-only and covers exactly the five frozen names with the fixed model baseline', () => {
    expect(evidence.role).toBe('v4-software-first-filed-reconciliation')
    expect(evidence.evidenceUse).toBe('development-diagnostic-only')
    expect(evidence.confirmatory).toBe(false)
    expect(evidence.notValidation).toBe(true)
    expect(evidence.publicClaimEffect).toBe('none')
    expect(evidence.futureOutcomeRead).toBe(false)
    expect(evidence.companies.map((item) => item.ticker)).toEqual(['ADBE', 'ADSK', 'CRM', 'NOW', 'PAYC'])
    expect(sample.companies.map((item) => item.ticker)).toEqual(['ADBE', 'ADSK', 'CRM', 'NOW', 'PAYC'])
    expect(source.companies.map((item) => item.ticker)).toEqual(['ADBE', 'ADSK', 'CRM', 'NOW', 'PAYC'])
    expect(evidence.sampleFreeze.sha256).toBe(sha(SAMPLE_PATH))
    expect(evidence.sourceData.sha256).toBe(sha(SOURCE_PATH))
    expect(evidence.sampleFreeze.sha256).toBe(source.sampleFreeze.sha256)
    expect(evidence.companies.map((item) => item.variants.baseline.value)).toEqual([271.82, 63.45, 161.58, 35.32, 160.51])
    expect(evidence.companies.map((item) => item.variants.baseline.comparability)).toEqual(['scenario', 'scenario', 'scenario', 'scenario', 'comparable'])
    expect(evidence.companies.map((item) => item.variants.baseline.marginOfSafety)).toEqual([null, null, null, null, -51.39])
  })

  it('records the exact v4 blocking reasons and paths that explain the present gate', () => {
    expect(variant('ADBE', 'baseline')).toMatchObject({ valuationPath: 'cash-conversion-proxy', blockingReasons: ['V4_PROXY_PATH', 'V4_CASH_PROXY_UNINDEPENDENT'] })
    expect(variant('ADSK', 'baseline')).toMatchObject({ valuationPath: 'assumed-payout-proxy', blockingReasons: ['V4_PROXY_PATH'] })
    expect(variant('CRM', 'baseline')).toMatchObject({ valuationPath: 'cash-conversion-proxy', blockingReasons: ['V4_PROXY_PATH', 'V4_CASH_PROXY_UNINDEPENDENT'] })
    expect(variant('NOW', 'baseline')).toMatchObject({ valuationPath: 'owner-funding-consistent', blockingReasons: ['V4_MODEL_DISAGREEMENT'] })
    expect(variant('PAYC', 'baseline')).toMatchObject({ valuationPath: 'owner-funding-consistent', blockingReasons: [] })
    expect(variant('ADBE', 'baseline').allowedReasons).toEqual(['V4_BASE_TREND_ADJUSTED'])
    expect(company('NOW').modelBaseline).toMatchObject({ tangibleBookPerShare: 7.8963, fundingRoePct: 28.2892 })
    expect(company('ADBE').modelBaseline).toMatchObject({ tangibleBookPerShare: -4.0492, fundingRoePct: null })
    expect(company('ADSK').comparison.flags.engineOwnerCashBridgeStatus).toBeNull()
    expect(company('NOW').comparison.flags.engineOwnerCashBridgeStatus).toBe('complete')
    expect(company('PAYC').comparison.flags.engineOwnerCashBridgeStatus).toBe('incomplete')
    expect(company('PAYC').comparison.flags.engineOwnerCashBridgeMissing).toEqual(['share_based_comp_per_share'])
    expect(evidence.checks.baselineReplayMatches).toBe(5)
    expect(evidence.checks.valuationPathCounts).toEqual({ 'cash-conversion-proxy': 2, 'assumed-payout-proxy': 1, 'owner-funding-consistent': 2 })
  })

  it('reconciles all first-filed annual rows to provider FCF, SBC and D&A within rounding tolerance', () => {
    expect(evidence.checks.annualRows).toBe(15)
    expect(evidence.checks.providerFcfWithinTolerance).toBe(15)
    expect(evidence.checks.providerSbcWithinTolerance).toBe(15)
    expect(evidence.checks.providerDaWithinTolerance).toBe(15)
    expect(evidence.checks.providerMaxAbsoluteDifferencePerShare).toMatchObject({ fcf: 0.0009, sbc: 0.0001, da: 0.0008 })
    expect(evidence.checks.providerCashMedianMatches).toBe(5)
    expect(evidence.checks.firstFiledFcfMedianMatches).toBe(5)
    expect(evidence.checks.sourceAccessionMismatches).toBe(0)
    expect(evidence.checks.documentHashesRecorded).toBe(30)
    expect(evidence.checks.tolerancePerShare).toBe(0.001)
    for (const item of evidence.companies) {
      expect(item.firstFiledRows).toHaveLength(3)
      for (const row of item.firstFiledRows) expect(row.providerWithinTolerance, item.ticker + ' ' + row.reportDate).toBe(true)
    }
    const payc2024 = company('PAYC').firstFiledRows.find((row) => row.fiscalYear === 2024)
    expect(payc2024.firstFiled.sbc).toBe(-22900000)
    expect(payc2024.firstFiled.sbcPerShare).toBe(-0.4068)
    expect(payc2024.provider.shareBasedCompPerShare).toBe(-0.4068)
    expect(company('NOW').firstFiledRows.map((row) => row.splitFactor)).toEqual([5, 5, 1])
    expect(company('NOW').comparison.shares.weightedDilutedAdjusted).toEqual([1027955000, 1042115000, 1046691000])
    expect(evidence.checks.acquisitionCashLineMissing).toEqual(['PAYC 2023', 'PAYC 2024', 'PAYC 2025'])
  })

  it('accounts for net share changes and keeps capitalized software inside existing capex', () => {
    expect(Object.fromEntries(evidence.companies.map((item) => [item.ticker, item.comparison.shares.netOutstandingChangePct]))).toEqual({ ADBE: -9.2308, ADSK: -0.9346, CRM: -4.3254, NOW: 2.3112, PAYC: -3.0569 })
    expect(Object.fromEntries(evidence.companies.map((item) => [item.ticker, item.comparison.shares.weightedDilutedChangePct]))).toEqual({ ADBE: -6.9919, ADSK: -0.463, CRM: -2.8455, NOW: 1.8226, PAYC: -3.2049 })
    expect(company('ADBE').comparison.totals.buybacks).toBe(25181000000)
    expect(company('CRM').comparison.totals.acquisitions).toBe(12084000000)
    expect(company('NOW').comparison.totals.sbc).toBe(5305000000)
    expect(evidence.checks.capitalizedSoftwareNoAdditionalCashCompanies).toBe(5)
    for (const item of evidence.companies) {
      expect(item.capitalizedSoftware.additionalCashCapexRequired).toBe(false)
      expect(item.capitalizedSoftware.conclusion).not.toBe('added-to-capex')
    }
    expect(company('ADSK').capitalizedSoftware.conclusion).toBe('explicitly-immaterial')
    expect(company('NOW').capitalizedSoftware.conclusion).toBe('software-development-costs-expensed')
    expect(company('PAYC').capitalizedSoftware.conclusion).toBe('included-in-provider-capex')
    expect(company('PAYC').firstFiledRows.map((row) => row.softwareTags[0]?.value)).toEqual([96700000, 125700000, 152900000])
  })

  it('runs one-at-a-time SBC, acquisition and period-end share sensitivities with unchanged model coverage', () => {
    expect(variant('ADBE', 'sbcDeducted')).toMatchObject({ value: 245.49, band: { low: 175.2, mid: 245.49, high: 377.19 }, comparability: 'scenario' })
    expect(variant('ADSK', 'sbcDeducted')).toMatchObject({ value: 63.45, comparability: 'scenario' })
    expect(variant('CRM', 'sbcDeducted')).toMatchObject({ value: 161.58, comparability: 'scenario' })
    expect(variant('NOW', 'sbcDeducted')).toMatchObject({ value: 35.32, comparability: 'comparable', pointEstimateAllowed: true, marginOfSafety: -125.06 })
    expect(variant('PAYC', 'sbcDeducted')).toMatchObject({ value: 160.51, comparability: 'scenario', blockingReasons: ['V4_CASH_SHORTFALL'] })
    expect(variant('ADBE', 'acquisitionsDeducted')).toMatchObject({ value: 271.82, comparability: 'scenario' })
    expect(variant('CRM', 'sbcAndAcquisitionsDeducted')).toMatchObject({ value: 138.82, band: { low: 98.68, mid: 138.82, high: 214.13 }, comparability: 'scenario' })
    expect(variant('NOW', 'sbcAndAcquisitionsDeducted')).toMatchObject({ value: 35.32, comparability: 'comparable', pointEstimateAllowed: true })
    expect(variant('ADBE', 'periodEndShareBasis')).toMatchObject({ value: 271.82, cashBase: 17.8526, comparability: 'scenario' })
    expect(evidence.checks.coverageByVariant.baseline).toMatchObject({ valued: 5, comparable: 1, pointEstimateAllowed: 1, marginPresent: 1, pointEstimateAllowedTickers: ['PAYC'], ownerCashBridgeComplete: 1, ownerCashBridgeIncomplete: 1, ownerCashBridgeNotComputed: 3 })
    for (const [key, coverage] of Object.entries(evidence.checks.coverageByVariant)) {
      expect(coverage, key).toMatchObject({ valued: 5, refused: 0, comparable: 1, scenario: 4, pointEstimateAllowed: 1, marginPresent: 1 })
    }
    expect(evidence.checks.coverageByVariant.sbcDeducted.pointEstimateAllowedTickers).toEqual(['NOW'])
    expect(evidence.checks.coverageByVariant.acquisitionsDeducted.pointEstimateAllowedTickers).toEqual(['PAYC'])
    expect(evidence.checks.coverageByVariant.periodEndShareBasis.pointEstimateAllowedTickers).toEqual(['PAYC'])
  })

  it('does not claim validation, policy change or automatic screening restoration', () => {
    expect(evidence.decision).toMatchObject({ status: 'diagnostic-complete-no-policy-change', implementHeadlineChangesNow: false, registerValidation: false, buildSoftwareSpecificModelNow: false, changeSignalState: false })
    expect(evidence.decision.sharedFixCandidates.map((item) => item.id)).toEqual(['SBC-consistency', 'acquisition-cash-envelope', 'negative-tangible-book-path'])
    expect(evidence.method.capitalizedSoftwareVariant).toContain('already inside the provider property-and-equipment purchase line')
    expect(evidence.findings.paycOneOff).toContain('$117.5m reversal')
    expect(evidence.limitations.join(' ')).toContain('No post-2026-12-24 filing')
  })

  it('rebuilds deterministically and passes its own check', () => {
    expect(checkEvidence()).toMatchObject({ ok: true, issues: [] })
    expect(buildEvidence()).toEqual(evidence)
  })
})
