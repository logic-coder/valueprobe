import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  BANK_VALIDATION_AUDIT_PATH,
  BANK_VALIDATION_FISCAL_YEARS,
  BANK_VALIDATION_LEDGER_PATH,
  BANK_VALIDATION_MIN_PRIMARY_ISSUERS,
  BANK_VALIDATION_PROTOCOL_PATH,
  BANK_VALIDATION_READ_DATES,
  BANK_VALIDATION_REGISTRATION_ID,
  BANK_VALIDATION_TEN_YEAR_PROTOCOL_PATH,
  checkBankValidation,
  scoreBankValidation,
  simulateResidualPath,
  verifyBankValidationLedger,
} from '../../scripts/research/v4-bank-residual-income-validation.mjs'

const readText = (path) => readFileSync(path, 'utf8')
const readJson = (path) => JSON.parse(readText(path))
const sha256 = (path) => createHash('sha256').update(readText(path)).digest('hex')
const ledger = readJson(BANK_VALIDATION_LEDGER_PATH)
const protocol = readJson(BANK_VALIDATION_PROTOCOL_PATH)
const audit = readJson(BANK_VALIDATION_AUDIT_PATH)
const baseRow = (symbol) => ledger.rows.find((row) => row.symbol === symbol)
const coveredIssuers = () => ledger.issuers.filter((issuer) => issuer.modelCovered)
const filedDate = (fiscalYear) => ({ '2026': '2027-02-15', '2027': '2028-02-15', '2028': '2029-02-15', '2029': '2030-02-15' }[String(fiscalYear)])
const sourceFor = (fiscalYear, overrides = {}) => ({
  firstFiled: true,
  accession: '0000000000-' + String(fiscalYear).slice(2) + '-000001',
  form: '10-K',
  filed: filedDate(fiscalYear),
  ...overrides,
})

function shadowOutcomesForSymbols (symbols) {
  const baseline = []
  const years = []
  for (const symbol of symbols) {
    const issuer = ledger.issuers.find((row) => row.canonicalSymbol === symbol)
    if (!issuer || !issuer.modelCovered) throw Error('shadow outcome issuer is not model-covered: ' + symbol)
    const row = ledger.rows.find((candidate) => candidate.symbol === symbol)
    const tce0 = 1000
    baseline.push({ issuer: symbol, fiscalYear: '2026', tangibleCommonEquity: tce0, source: sourceFor('2026') })
    let priorEarnings = 0
    let priorDistributions = 0
    for (let h = 1; h <= 3; h++) {
      const cumulative = row.modelPath.cumulative[String(h)]
      const cumulativeEarnings = cumulative.earningsPctOfBeginningBook / 100 * tce0
      const cumulativeDistributions = cumulative.distributionsPctOfBeginningBook / 100 * tce0
      const fiscalYear = BANK_VALIDATION_FISCAL_YEARS[h - 1]
      years.push({
        issuer: symbol,
        fiscalYear,
        netIncomeToCommon: cumulativeEarnings - priorEarnings,
        tangibleCommonEquity: tce0 * (1 + cumulative.capitalGrowthPct / 100),
        commonDividendsPaid: cumulativeDistributions - priorDistributions,
        commonShareRepurchases: 0,
        commonShareIssuance: 0,
        claim: { status: 'continuous' },
        source: sourceFor(fiscalYear),
      })
      priorEarnings = cumulativeEarnings
      priorDistributions = cumulativeDistributions
    }
  }
  return { baseline, years }
}

const shadowOutcomes = (count) => shadowOutcomesForSymbols(coveredIssuers().slice(0, count).map((issuer) => issuer.canonicalSymbol))
const yearRow = (outcomes, issuer, fiscalYear) => outcomes.years.find((row) => row.issuer === issuer && row.fiscalYear === fiscalYear)
const unusableReasons = (result, h, symbol) => (result.byHorizon[String(h)].coverage.unusableIssuers.find((row) => row.issuer === symbol)?.reasons ?? []).join(' ')

describe('v4 bank residual-income independent validation registration', () => {
  it('freezes the 47 listed bank rows as 42 issuer clusters with 41 model-covered issuers', () => {
    expect(ledger.registrationId).toBe(BANK_VALIDATION_REGISTRATION_ID)
    expect(ledger.sample).toMatchObject({
      listingRows: 47,
      issuerClusters: 42,
      primaryIssuerRows: 42,
      duplicateListingRows: 5,
      modelCoveredListings: 46,
      modelCoveredIssuers: 41,
      refusedIssuers: ['NASDAQ:FCNCA'],
    })
    expect(ledger.rows.filter((row) => row.primaryRow)).toHaveLength(42)
    expect(ledger.rows.filter((row) => row.duplicateListing).map((row) => row.symbol)).toEqual([
      'HKSE:00939', 'HKSE:01288', 'HKSE:01398', 'HKSE:03328', 'HKSE:03988',
    ])
    expect(ledger.issuers.find((issuer) => issuer.canonicalSymbol === 'SHSE:601398').listingSymbols)
      .toEqual(['HKSE:01398', 'SHSE:601398'])
    expect(ledger.rows.every((row) => row.lastAnnualPeriod === '2025-12')).toBe(true)
    expect(baseRow('NASDAQ:FCNCA')).toMatchObject({ status: 'refused', modelCovered: false, modelPath: null, benchmarkPath: null })
    expect(ledger.rows.filter((row) => row.primaryRow).every((row) => row.canonicalSymbol === row.symbol)).toBe(true)
  })

  it('reproduces the residual-income fade/retention path and constant-driver benchmark', () => {
    const jpm = baseRow('NYSE:JPM')
    expect(jpm.modelCovered).toBe(true)
    expect(jpm.modelPath.base.roe0Pct).toBeCloseTo(jpm.inputs.base / jpm.inputs.tangibleBook * 100, 5)
    expect(jpm.modelPath.years[0].earningsPerShare).toBe(jpm.inputs.base)
    expect(jpm.modelPath.years[0].beginningBookPerShare).toBe(jpm.inputs.tangibleBook)
    expect(jpm.modelPath.cumulative['1'].earningsPctOfBeginningBook).toBeCloseTo(jpm.modelPath.base.roe0Pct, 4)
    expect(jpm.modelPath.cumulative['1'].capitalGrowthPct).toBeCloseTo(jpm.inputs.growth, 4)
    expect(jpm.modelPath.cumulative['1'].distributionsPctOfBeginningBook + jpm.modelPath.cumulative['1'].capitalGrowthPct)
      .toBeCloseTo(jpm.modelPath.cumulative['1'].earningsPctOfBeginningBook, 2)
    expect(jpm.benchmarkPath.cumulative['3'].capitalGrowthPct)
      .toBeCloseTo(100 * ((1 + jpm.inputs.growth / 100) ** 3 - 1), 4)
    expect(JSON.stringify(simulateResidualPath(jpm.inputs, { variant: 'residual-income-model', horizon: 3 }))).toBe(JSON.stringify(jpm.modelPath))
    expect(JSON.stringify(simulateResidualPath(jpm.inputs, { variant: 'constant-driver-benchmark', horizon: 3 }))).toBe(JSON.stringify(jpm.benchmarkPath))
    expect(verifyBankValidationLedger(ledger)).toEqual([])
    const icbcA = baseRow('SHSE:601398')
    const icbcH = baseRow('HKSE:01398')
    expect(icbcA.duplicateListing).toBe(false)
    expect(icbcH.duplicateListing).toBe(true)
    expect(icbcH.canonicalSymbol).toBe('SHSE:601398')
    expect(icbcA.modelPath.cumulative['3'].capitalGrowthPct).not.toBe(icbcH.modelPath.cumulative['3'].capitalGrowthPct)
  })

  it('keeps the protocol and audit frozen, outcome-blind, and separate from the ten-year registration', () => {
    const checked = checkBankValidation()
    expect(checked.ok).toBe(true)
    expect(checked.issues).toEqual([])
    expect(protocol.registrationId).toBe(BANK_VALIDATION_REGISTRATION_ID)
    expect(protocol.status).toBe('pre-registered-awaiting-outcomes')
    expect(protocol.publicClaimEffect).toBe('none')
    expect(protocol.independence).toMatchObject({
      outcomeUnseenAtRegistration: true,
      sampleSelectionOutcomeBlind: true,
      predictionInputsFrozenBeforeOutcomes: true,
      historicalOutcomesReusedForThisValidation: false,
      tenYearProtocolReused: false,
    })
    expect(protocol.existingFrozen).toMatchObject({
      thirtySignalsUnchanged: true,
      formalReadConditionsUnchanged: true,
      publicClaim: 'research-preview',
      historical23SeriesStatus: 'maintenance-only',
      modifiedByThisProtocol: false,
    })
    expect(protocol.existingFrozen.tenYearProtocolSha256).toBe(sha256(BANK_VALIDATION_TEN_YEAR_PROTOCOL_PATH))
    expect(protocol.horizon.fiscalYears).toEqual(['2027', '2028', '2029'])
    expect(protocol.horizon.readDates).toEqual({ 1: '2028-05-01', 2: '2029-05-01', 3: '2030-05-01' })
    expect(protocol.horizon.earliestVerificationAt).toBe(BANK_VALIDATION_READ_DATES[1])
    expect(protocol.coverage.minimumPairedIssuers).toBe(BANK_VALIDATION_MIN_PRIMARY_ISSUERS)
    expect(protocol.outcomes.readDateGuard).toContain('throws before 2028-05-01')
    expect(protocol.outcomes.sourceEvidenceRequired).toContain('source.firstFiled === true')
    expect(protocol.outcomes.claimEvidenceRequired).toContain('successor-resolved')
    expect(protocol.execution).toMatchObject({ outcomeRead: false, outcomesRead: 0, historicalRunPerformed: false })
    expect(audit.historicalSampleAudit.conclusion).toContain('No mature historical bank sample')
    expect(audit.historicalSampleAudit.consumedPanels).toHaveLength(5)
    expect(audit.sampleAvailability).toMatchObject({
      listingRows: 47,
      issuerClusters: 42,
      modelCoveredListings: 46,
      modelCoveredIssuers: 41,
      annualHistoryEnding2025: 47,
    })
    expect(audit.futureOutcomeAvailability.firstPossibleOutcomeRead).toBe('2028-05-01')
    expect(protocol.hashes.ledgerSha256).toBe(sha256(BANK_VALIDATION_LEDGER_PATH))
    expect(protocol.hashes.dataAuditSha256).toBe(sha256(BANK_VALIDATION_AUDIT_PATH))
  })

  it('scores synthetic outcomes with benchmark worst-decile fields and a 47-listing sensitivity', () => {
    const outcomes = shadowOutcomes(3)
    const result = scoreBankValidation(ledger, outcomes, { asOf: '2030-05-01' })
    expect(result.primaryHorizon).toBe(3)
    expect(result.minimumPairedIssuers).toBe(30)
    expect(result.minimumMetAtAllHorizons).toBe(false)
    expect(result.allHorizonsOpen).toBe(true)
    expect(result.byHorizon['3'].coverage).toMatchObject({
      universeIssuers: 42,
      modelCoveredIssuers: 41,
      pairedCompleteIssuers: 3,
      adequateForComparison: false,
    })
    expect(result.listingSensitivity).toMatchObject({ primaryEvidence: false })
    expect(result.listingSensitivity.byHorizon['3'].coverage.universeListings).toBe(47)
    expect(result.listingSensitivity.byHorizon['3'].coverage.modelCoveredListings).toBe(46)
    for (const horizon of ['1', '2', '3']) {
      for (const target of ['earnings', 'capital', 'distributions']) {
        const block = result.byHorizon[horizon].targets[target]
        expect(block.n).toBe(3)
        expect(block.model.mean).toBeLessThan(0.01)
        expect(block.model.median).toBeLessThan(0.01)
        expect(block.worstDecile.count).toBe(1)
        expect(block.worstDecile.banks).toHaveLength(1)
        expect(block.worstDecile.benchmark.count).toBe(1)
        expect(block.worstDecile.benchmark.banks).toHaveLength(1)
        expect(block.benchmarkImprovement.bootstrap95Median).toHaveLength(2)
      }
    }
    const truncated = shadowOutcomes(3)
    const firstIssuer = coveredIssuers()[0].canonicalSymbol
    truncated.years = truncated.years.filter((row) => !(row.issuer === firstIssuer && row.fiscalYear === '2029'))
    const missing = scoreBankValidation(ledger, truncated, { asOf: '2030-05-01' })
    expect(missing.byHorizon['3'].coverage.pairedCompleteIssuers).toBe(2)
    expect(unusableReasons(missing, 3, firstIssuer)).toContain('missing-2029')
  })

  it('uses all 47 listings for sensitivity while keeping the 42 issuers primary', () => {
    const result = scoreBankValidation(ledger, shadowOutcomesForSymbols(['SHSE:601398', 'HKSE:00005']), { asOf: '2030-05-01' })
    expect(result.byHorizon['3'].coverage.pairedCompleteIssuers).toBe(2)
    expect(result.byHorizon['3'].coverage.usableIssuers).toEqual(['HKSE:00005', 'SHSE:601398'])
    expect(result.listingSensitivity.byHorizon['3'].coverage.pairedCompleteListings).toBe(3)
    expect(result.listingSensitivity.byHorizon['3'].coverage.usableListings).toEqual(['HKSE:00005', 'HKSE:01398', 'SHSE:601398'])
    expect(result.byHorizon['3'].targets.earnings.worstDecile.benchmark.banks).toHaveLength(1)
    expect(result.listingSensitivity.byHorizon['3'].targets.earnings.worstDecile.benchmark.banks).toHaveLength(1)
  })

  it('requires the frozen 30-issuer minimum before a comparative conclusion', () => {
    const result = scoreBankValidation(ledger, shadowOutcomes(30), { asOf: '2030-05-01' })
    expect(result.byHorizon['3'].coverage.pairedCompleteIssuers).toBe(30)
    expect(result.byHorizon['3'].coverage.adequateForComparison).toBe(true)
    expect(result.minimumMetAtAllHorizons).toBe(true)
    expect(result.byHorizon['3'].coverage.usableIssuers).toHaveLength(30)
  })

  it('guards per-horizon read dates and locks horizons not yet open', () => {
    const outcomes = shadowOutcomes(3)
    expect(() => scoreBankValidation(ledger, outcomes, { asOf: '2026-12-28' })).toThrow(/before 2028-05-01/)
    const firstYear = scoreBankValidation(ledger, outcomes, { asOf: '2028-05-01' })
    expect(firstYear.byHorizon['1'].coverage.pairedCompleteIssuers).toBe(3)
    expect(firstYear.byHorizon['2'].locked).toBe(true)
    expect(firstYear.byHorizon['3'].locked).toBe(true)
    expect(firstYear.listingSensitivity.byHorizon['2'].locked).toBe(true)
    expect(firstYear.allHorizonsOpen).toBe(false)
    const secondYear = scoreBankValidation(ledger, outcomes, { asOf: '2029-05-01' })
    expect(secondYear.byHorizon['2'].locked).not.toBe(true)
    expect(secondYear.byHorizon['3'].locked).toBe(true)
    const thirdYear = scoreBankValidation(ledger, outcomes, { asOf: '2030-05-01' })
    expect(thirdYear.byHorizon['1'].locked).not.toBe(true)
    expect(thirdYear.byHorizon['2'].locked).not.toBe(true)
    expect(thirdYear.byHorizon['3'].locked).not.toBe(true)
  })

  it('rejects blank, boolean, non-first-filed, late, and unresolved-claim outcome components', () => {
    const symbol = coveredIssuers()[0].canonicalSymbol
    for (const badValue of [' ', false, [], {}]) {
      const outcomes = shadowOutcomes(3)
      yearRow(outcomes, symbol, '2027').commonShareIssuance = badValue
      const result = scoreBankValidation(ledger, outcomes, { asOf: '2028-05-01' })
      expect(result.byHorizon['1'].coverage.pairedCompleteIssuers).toBe(2)
      expect(unusableReasons(result, 1, symbol)).toContain('missing-2027:commonShareIssuance')
    }
    const notFirst = shadowOutcomes(3)
    yearRow(notFirst, symbol, '2027').source.firstFiled = false
    expect(unusableReasons(scoreBankValidation(ledger, notFirst, { asOf: '2028-05-01' }), 1, symbol)).toContain('2027:not-first-filed')
    const late = shadowOutcomes(3)
    yearRow(late, symbol, '2027').source.filed = '2028-06-01'
    const lateResult = scoreBankValidation(ledger, late, { asOf: '2028-05-01' })
    expect(lateResult.byHorizon['1'].coverage.pairedCompleteIssuers).toBe(2)
    expect(unusableReasons(lateResult, 1, symbol)).toContain('2027:filed-after-read-date')
    const noClaim = shadowOutcomes(3)
    delete yearRow(noClaim, symbol, '2027').claim
    expect(unusableReasons(scoreBankValidation(ledger, noClaim, { asOf: '2028-05-01' }), 1, symbol)).toContain('2027:missing-claim-status')
    const unresolved = shadowOutcomes(3)
    yearRow(unresolved, symbol, '2027').claim = { status: 'successor-resolved', verified: false, attributionRatio: 1 }
    const unresolvedReasons = unusableReasons(scoreBankValidation(ledger, unresolved, { asOf: '2028-05-01' }), 1, symbol)
    expect(unresolvedReasons).toContain('2027:successor-not-verified')
    expect(unresolvedReasons).toContain('2027:successor-evidence-missing')
    const successor = shadowOutcomes(3)
    yearRow(successor, symbol, '2027').claim = { status: 'successor-resolved', verified: true, attributionRatio: 1, evidence: 'first-filed merger 8-K' }
    expect(scoreBankValidation(ledger, successor, { asOf: '2028-05-01' }).byHorizon['1'].coverage.pairedCompleteIssuers).toBe(3)
  })
})
