import { describe, expect, it } from 'vitest'
import { buildReconciliationEvidence, checkReconciliation, RECONCILIATION_PATH } from '../../scripts/research/v4-bank-filing-share-reconciliation.mjs'
import { buildPrecheck, checkPrecheck, PRECHECK_PATH } from '../../scripts/research/v4-bank-design-precheck.mjs'
import { readFileSync } from 'node:fs'

const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const reconciliation = read(RECONCILIATION_PATH)
const precheck = read(PRECHECK_PATH)
const bySymbol = new Map(reconciliation.banks.map((bank) => [bank.symbol, bank]))

describe('bank first-filed and per-share reconciliation', () => {
  it('is development-only, uses the seven full banks plus two merger exits, and avoids the withdrawn outcome window', () => {
    expect(reconciliation.role).toBe('v4-bank-filing-and-share-reconciliation')
    expect(reconciliation.evidenceUse).toBe('development-only')
    expect(reconciliation.confirmatory).toBe(false)
    expect(reconciliation.sampleIsConsumed).toBe(true)
    expect(reconciliation.publicClaimEffect).toBe('none')
    expect(reconciliation.notForPublicClaim).toBe(true)
    expect(reconciliation.banks.map((bank) => bank.symbol)).toEqual(['CBSH', 'BNY', 'FITB', 'ASB', 'SNV', 'PB', 'RF'])
    expect(reconciliation.mergerTargets.map((bank) => bank.symbol)).toEqual(['FNFG', 'FMER'])
    expect(reconciliation.summary).toMatchObject({ fullWindowBanks: 7, mergerTargetBanks: 2, baseYear: 2014, horizonYear: 2019 })
    expect(reconciliation).not.toHaveProperty('outcomeWindow')
  })

  it('records the first-filed CBSH example and the real SNV TCE corrections', () => {
    const cbsh = reconciliation.firstFiledExamples.filter((row) => row.symbol === 'CBSH')
    expect(cbsh).toHaveLength(3)
    expect(cbsh.find((row) => row.field === 'netIncomeToCommon')).toMatchObject({ fiscalYear: 2013, oldValue: 260961000, firstFiledValue: 260961000, firstFiling: '0000022356-14-000010' })
    expect(cbsh.find((row) => row.field === 'tangibleCommonEquity')).toMatchObject({ oldValue: 2062453000, firstFiledValue: 2062453000 })
    expect(cbsh.find((row) => row.field === 'commonShareIssuance')).toMatchObject({ oldValue: null, firstFiledValue: 10242000 })
    const snv2016 = reconciliation.firstFiledExamples.find((row) => row.symbol === 'SNV' && row.fiscalYear === 2016)
    expect(snv2016).toMatchObject({ oldValue: 2715820000, firstFiledValue: 2729043000 })
    expect(snv2016.impact).toContain('-0.4576pp')
    const snv2018 = reconciliation.firstFiledExamples.find((row) => row.symbol === 'SNV' && row.fiscalYear === 2018)
    expect(snv2018).toMatchObject({ oldValue: 2861397000, firstFiledValue: 2871272000 })
    expect(reconciliation.summary.firstFiledExampleCount).toBe(5)
    expect(reconciliation.summary.oldH5DistributionMembers).toEqual(['CFR@2012', 'SNV@2014', 'VLY@2014', 'BNY@2014', 'RF@2014'])
  })

  it('reconciles shares, acquisitions, split factor and total/per-share growth for each bank', () => {
    for (const bank of reconciliation.banks) {
      const expectedResidual = bank.closingShares / bank.splitFactor - bank.openingShares - bank.acquisitionShares
      expect(bank.shareBridgeResidualShares).toBeCloseTo(expectedResidual, 2)
      const expectedTotal = 100 * (bank.tce1 / bank.tce0 - 1)
      expect(bank.totalCapitalGrowthPct).toBeCloseTo(expectedTotal, 3)
      const expectedPerShare = 100 * ((bank.tce1 / (bank.closingShares / bank.splitFactor)) / (bank.tce0 / bank.openingShares) - 1)
      expect(bank.perShareCapitalGrowthPct).toBeCloseTo(expectedPerShare, 3)
      expect(bank.modelErrorVsTotalPp).toBeCloseTo(bank.modelCapitalGrowth5yPct - bank.totalCapitalGrowthPct, 3)
      expect(bank.modelErrorVsPerSharePp).toBeCloseTo(bank.modelCapitalGrowth5yPct - bank.perShareCapitalGrowthPct, 3)
      expect(bank.errorConventionShiftPp).toBeCloseTo(bank.modelErrorVsPerSharePp - bank.modelErrorVsTotalPp, 3)
    }
    expect(bySymbol.get('CBSH').splitFactor).toBeCloseTo(1.05 ** 5, 10)
    expect(bySymbol.get('FITB').acquisitionShares).toBe(122495223)
    expect(bySymbol.get('ASB').acquisitionShares).toBe(19500000)
    expect(bySymbol.get('SNV').acquisitionShares).toBe(49500000)
    expect(bySymbol.get('PB').acquisitionShares).toBe(26228148)
    expect(bySymbol.get('CBSH').inputMinusReportedBookPct).toBeCloseTo(11.4852, 3)
    expect(bySymbol.get('BNY').inputMinusReportedBookPct).toBeCloseTo(16.2306, 3)
    expect(reconciliation.summary.perShareMinusTotalRangePp).toEqual([-52.9062, 36.6881])
    expect(reconciliation.summary.inputBookMinusReportedRangePct).toEqual([-2.8227, 16.2306])
  })

  it('shows that the first-filing fix leaves H5 earnings/capital errors unchanged but distribution extraction changes coverage and BNY values', () => {
    expect(reconciliation.summary.h5EarningsAndCapitalErrorsUnchangedForAuditedBanks).toBe(true)
    expect(reconciliation.summary.oldH5DistributionCasesAmongAuditedBanks).toEqual(['BNY', 'SNV', 'RF'])
    expect(reconciliation.summary.correctedH5DistributionCasesAmongAuditedBanks).toBe(7)
    const bny = bySymbol.get('BNY')
    expect(bny.oldDiagnostic.distributionActualPct).toBe(133.242095)
    expect(bny.actualDistributionsPct).toBe(123.59)
    expect(bny.distributionActualShiftFromOldPp).toBe(-9.6521)
    expect(bny.issuance5y).toBe(1488000000)
    expect(bny.repurchases5y).toBe(14035000000)
    expect(bySymbol.get('SNV').distributionActualShiftFromOldPp).toBeCloseTo(-0.1953, 3)
    expect(bySymbol.get('RF').distributionActualShiftFromOldPp).toBe(0)
    expect(bySymbol.get('RF').issuance5y).toBe(39000000)
    expect(bySymbol.get('RF').actualDistributionsPct).toBeCloseTo(71.8812, 4)
    expect(bySymbol.get('CBSH').issuance5y).toBe(1914000)
    expect(bySymbol.get('CBSH').actualDistributionsPct).toBeCloseTo(42.4663, 4)
    expect(bySymbol.get('PB').repurchases5y).toBe(145541000)
    expect(bySymbol.get('PB').actualDistributionsPct).toBeCloseTo(48.6129, 4)
  })

  it('rebuilds deterministically and passes its accounting checks', () => {
    expect(JSON.stringify(buildReconciliationEvidence(), null, 2) + '\n').toBe(readFileSync(RECONCILIATION_PATH, 'utf8'))
    expect(checkReconciliation()).toMatchObject({ ok: true, issues: [] })
  })
})

describe('entry-only bank design precheck', () => {
  it('uses only entry inputs and does not register a new validation', () => {
    expect(precheck.role).toBe('v4-bank-design-precheck')
    expect(precheck.outcomeRead).toBe(false)
    expect(precheck.evidenceUse).toBe('design-precheck-only')
    expect(precheck.confirmatory).toBe(false)
    expect(precheck.verdict.passes).toBe(false)
    expect(precheck.verdict.decision).toBe('do-not-register-new-validation')
    expect(precheck.verdict.failures).toEqual([
      'NO_FRESH_INDEPENDENT_SAMPLE_WITH_30_COVERAGE',
      'H1_MODEL_AND_BENCHMARK_IDENTICAL_BY_CONSTRUCTION',
      'H3_FADE_DIFFERENCE_BELOW_PRE_ENTRY_ROE_VOLATILITY',
    ])
    expect(precheck.sample.verifiedFreshIndependentIssuers).toBe(0)
    expect(precheck.sample.eligibleFreshSamplesInRepository).toBe(0)
    expect(precheck).not.toHaveProperty('outcomeWindow')
    expect(precheck.inputSnapshot).toMatchObject({ file: 'scripts/research/v4-evidence/v4-bank-design-precheck-inputs-2026-12-28.json', sha256: '027e35b6344a29b574bd4fc1e11968aca0e4460887edd1c8e17b127ba0d65b05', frozenForPrecheckDate: '2026-12-28', capturedAt: '2026-12-29' })
    expect(precheck.method.entryInputs).toContain('Current public/data is not read')
    expect(precheck.method.noiseProxy).toContain('frozen input snapshot')
  })

  it('reports the mechanical fade difference, entry-only noise, and earnings-base sensitivity', () => {
    for (const target of ['earningsPctOfBeginningBook', 'capitalGrowthPct', 'distributionsPctOfBeginningBook']) {
      expect(precheck.summary.h1[target]).toMatchObject({ n: 41, median: 0, max: 0 })
    }
    expect(precheck.summary.h3.earningsPctOfBeginningBook.median).toBe(0.5782)
    expect(precheck.summary.h3.capitalGrowthPct.median).toBe(0.9)
    expect(precheck.summary.h10.earningsPctOfBeginningBook.median).toBe(16.1394)
    expect(precheck.summary.preEntryRoeVolatilityPp).toMatchObject({ n: 41, median: 3.82, p90: 9.9371 })
    expect(precheck.method.noiseProxy).toContain('not treated as zero')
    expect(precheck.method.noiseProxy).toContain('at least three usable annual observations')
    expect(precheck.summary.baseChoiceDifferencePp.latestFyEps.median).toBe(0.8743)
    expect(precheck.summary.baseChoiceDifferencePp.fiveYearMedianEps.median).toBe(0.7482)
    expect(precheck.summary.baseChoiceDifferencePp.trailingTwelveMonthsEps.median).toBe(2.146)
    expect(JSON.stringify(buildPrecheck(), null, 2) + '\n').toBe(readFileSync(PRECHECK_PATH, 'utf8'))
    expect(checkPrecheck()).toMatchObject({ ok: true, issues: [] })
  })
})
