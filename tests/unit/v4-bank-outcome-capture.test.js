import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  CAPTURE_PLAN_PATH,
  OUTCOME_PACKET_ROLE,
  OUTCOME_YEAR_FIELDS,
  assertOutcomeReadable,
  checkCapturePlan,
  validateOutcomePacket,
} from '../../scripts/research/v4-bank-residual-income-outcome-capture.mjs'
import { readSourceSnapshot, sourceSnapshotContentSha256 } from '../../scripts/research/v4-bank-residual-income-source-audit.mjs'
import { BANK_VALIDATION_FISCAL_YEARS, BANK_VALIDATION_READ_DATES } from '../../scripts/research/v4-bank-residual-income-validation.mjs'

const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const ledger = read('scripts/research/v4-bank-residual-income-validation-ledger-2026-12-28.json')
const syntheticLedger = { ...ledger, registrationId: 'v4-bank-capture-synthetic-test' }
const packetPath = CAPTURE_PLAN_PATH
const AS_OF = '2030-05-01'
const FILING_DATES = { 2026: '2027-03-15', 2027: '2028-03-15', 2028: '2029-03-15', 2029: '2030-03-15' }

function evidence (value, locator, overrides = {}) {
  return { basis: 'reported', value, locator, ...overrides }
}

function source (year, index) {
  return {
    firstFiled: true,
    accession: 'SYNTHETIC-TEST-' + year + '-' + index,
    form: 'annual-report',
    filed: FILING_DATES[year],
    firstFiledEvidence: 'Synthetic unit-test fixture, not a real filing; earliest synthetic FY' + year + ' annual report selected.',
  }
}

function buildSyntheticPacket (issuerCount = 30) {
  const selected = syntheticLedger.issuers.filter((issuer) => issuer.modelCovered).slice(0, issuerCount)
  const baseline = selected.map((issuer, index) => {
    const value = 100000 + index * 1000
    return {
      issuer: issuer.canonicalSymbol,
      fiscalYear: '2026',
      tangibleCommonEquity: value,
      source: source(2026, index),
      evidence: { tangibleCommonEquity: evidence(value, 'Synthetic test fixture, consolidated balance sheet, tangible common equity line') },
    }
  })
  const years = []
  for (const [index, issuer] of selected.entries()) {
    for (const [yearIndex, fiscalYear] of BANK_VALIDATION_FISCAL_YEARS.entries()) {
      const values = {
        netIncomeToCommon: 5000 + index * 10 + yearIndex * 100,
        tangibleCommonEquity: 100000 + index * 1000 + (yearIndex + 1) * 2000,
        commonDividendsPaid: 1000 + index,
        commonShareRepurchases: 300 + index,
        commonShareIssuance: 100 + index,
      }
      years.push({
        issuer: issuer.canonicalSymbol,
        fiscalYear,
        ...values,
        source: source(fiscalYear, index),
        claim: { status: 'continuous' },
        evidence: Object.fromEntries(OUTCOME_YEAR_FIELDS.map((field) => [
          field,
          evidence(values[field], 'Synthetic test fixture, FY' + fiscalYear + ' annual report line for ' + field + ', corroborated by the synthetic statement and note fixture'),
        ])),
      })
    }
  }
  return {
    schemaVersion: 1,
    role: OUTCOME_PACKET_ROLE,
    registrationId: syntheticLedger.registrationId,
    baselineYear: '2026',
    fiscalYears: [...BANK_VALIDATION_FISCAL_YEARS],
    baseline,
    years,
  }
}

const clone = (value) => JSON.parse(JSON.stringify(value))
const sha256File = (path) => createHash('sha256').update(readFileSync(path)).digest('hex')
const validateTestPacket = (packet, { asOf = AS_OF } = {}) => validateOutcomePacket(packet, { asOf, ledger: syntheticLedger })

describe('v4 bank residual-income outcome capture readiness', () => {
  it('publishes a withdrawn, outcome-blind 42-issuer capture plan tied to the frozen ledger, protocol, audit and snapshot', () => {
    const plan = read(packetPath)
    expect(plan.role).toBe('v4-bank-residual-income-outcome-capture-plan')
    expect(plan.registrationId).toBe(ledger.registrationId)
    expect(plan.status).toBe('withdrawn-before-outcome-read')
    expect(plan.outcomeRead).toBe(false)
    expect(plan.withdrawal).toMatchObject({
      file: 'scripts/research/v4-bank-residual-income-validation-withdrawal-2026-12-28.json',
      status: 'withdrawn-before-outcome-read-due-to-design-defects',
      doNotReadOrScore: true,
    })
    expect(plan.withdrawal.sha256).toBe(sha256File('scripts/research/v4-bank-residual-income-validation-withdrawal-2026-12-28.json'))
    expect(plan.summary).toMatchObject({
      listingRows: 47,
      issuerClusters: 42,
      modelCoveredIssuers: 41,
      modelUncoveredIssuers: ['NASDAQ:FCNCA'],
      fy2025ReferenceAllFiveAvailable: 4,
      fy2025ReferenceRequiresNote: 38,
      minimumPairedIssuers: 30,
      pairedIssuersAchieved: 0,
      outcomeRowsCaptured: 0,
      outcomeRead: false,
      status: 'withdrawn-before-outcome-read',
    })
    expect(plan.issuers).toHaveLength(42)
    expect(plan.issuers.map((row) => row.issuer).sort()).toEqual(ledger.issuers.map((row) => row.canonicalSymbol).sort())
    expect(plan.issuers.filter((row) => row.fy2025Reference.requiresNoteFields.length > 0)).toHaveLength(38)
    expect(plan.issuers.filter((row) => !row.modelCovered).map((row) => row.issuer)).toEqual(['NASDAQ:FCNCA'])
    expect(plan.outcomeWindow).toMatchObject({
      baselineFiscalYear: '2026',
      fiscalYears: ['2027', '2028', '2029'],
      readDates: BANK_VALIDATION_READ_DATES,
      earliestVerificationAt: '2028-05-01',
    })
    expect(plan.inputHashes.ledger.sha256).toBe(sha256File('scripts/research/v4-bank-residual-income-validation-ledger-2026-12-28.json'))
    expect(plan.inputHashes.protocol.sha256).toBe(sha256File('scripts/research/v4-bank-residual-income-validation-protocol-2026-12-28.json'))
    expect(plan.inputHashes.sourceAudit.sha256).toBe(sha256File('docs/evidence/v4-bank-residual-income-outcome-source-audit-2025.json'))
    expect(plan.inputHashes.sourceSnapshot.contentSha256).toBe(sourceSnapshotContentSha256(readSourceSnapshot()))
    expect(plan.inputHashes.withdrawal.sha256).toBe(sha256File('scripts/research/v4-bank-residual-income-validation-withdrawal-2026-12-28.json'))
    expect(checkCapturePlan()).toMatchObject({ ok: true, issues: [] })
  })

  it('refuses any packet read before 2028-05-01 and refuses future fiscal-year rows before their own read date', () => {
    const packet = buildSyntheticPacket(1)
    expect(() => assertOutcomeReadable('2028-04-30')).toThrow(/cannot be read before 2028-05-01/)
    expect(() => validateTestPacket(packet, { asOf: '2026-12-28' })).toThrow(/cannot be read before 2028-05-01/)
    expect(() => assertOutcomeReadable(AS_OF)).not.toThrow()
    const early = validateTestPacket(packet, { asOf: '2028-05-01' })
    expect(early.ok).toBe(false)
    expect(early.issues.some((issue) => issue.includes('future-outcome-row-before-read-date-2029-05-01'))).toBe(true)
    expect(early.issues.some((issue) => issue.includes('future-outcome-row-before-read-date-2030-05-01'))).toBe(true)
  })

  it('refuses the withdrawn registration by effective ledger even when the packet registrationId is renamed or missing', () => {
    const correct = buildSyntheticPacket()
    correct.registrationId = ledger.registrationId
    const missing = clone(correct)
    delete missing.registrationId
    const renamed = clone(correct)
    renamed.registrationId = 'renamed-to-bypass-check'
    for (const packet of [correct, missing, renamed]) {
      const result = validateOutcomePacket(packet, { asOf: AS_OF, ledger })
      expect(result.ok).toBe(false)
      expect(result.issues).toEqual(['withdrawn-registration-do-not-read-or-score'])
      expect(result.score).toBeNull()
      expect(result.coverage).toBeNull()
      expect(result.rowCounts).toEqual({ baseline: 0, years: 0 })
    }
  })

  it('accepts a complete synthetic 30-issuer packet and reaches the frozen scorer minimum with full evidence', () => {
    const packet = buildSyntheticPacket()
    const result = validateTestPacket(packet, { asOf: AS_OF })
    expect(result.issues).toEqual([])
    expect(result.ok).toBe(true)
    expect(result.rowCounts).toEqual({ baseline: 30, years: 90 })
    expect(result.score.byHorizon['3'].coverage.pairedCompleteIssuers).toBe(30)
    expect(result.score.minimumMetAtAllHorizons).toBe(true)
    expect(result.coverage['3']).toMatchObject({ adequateForComparison: true, pairedCompleteIssuers: 30, readDate: '2030-05-01' })
  })

  it('requires first-filed verification and finite, fully evidenced values for every supplied row', () => {
    const packet = buildSyntheticPacket()
    const missingFirstFiled = clone(packet)
    delete missingFirstFiled.baseline[0].source.firstFiledEvidence
    expect(validateTestPacket(missingFirstFiled, { asOf: AS_OF }).issues).toContain('baseline[0]:' + missingFirstFiled.baseline[0].issuer + ':missing-first-filed-evidence')

    const mismatch = clone(packet)
    mismatch.years[0].evidence.netIncomeToCommon.value += 1
    expect(validateTestPacket(mismatch, { asOf: AS_OF }).issues).toContain('year[0]:' + mismatch.years[0].issuer + ':2027:netIncomeToCommon:evidence-value-mismatch')

    const missingFormula = clone(packet)
    missingFormula.years[0].evidence.tangibleCommonEquity = {
      ...missingFormula.years[0].evidence.tangibleCommonEquity,
      basis: 'derived',
      formula: '',
      components: [],
    }
    const formulaIssues = validateTestPacket(missingFormula, { asOf: AS_OF }).issues
    expect(formulaIssues.some((issue) => issue.endsWith(':tangibleCommonEquity:missing-evidence-formula'))).toBe(true)
    expect(formulaIssues.some((issue) => issue.endsWith(':tangibleCommonEquity:missing-evidence-components'))).toBe(true)

    const blank = clone(packet)
    blank.years[0].netIncomeToCommon = ''
    expect(validateTestPacket(blank, { asOf: AS_OF }).issues.some((issue) => issue.endsWith(':netIncomeToCommon:invalid-or-blank-amount'))).toBe(true)

    const boolean = clone(packet)
    boolean.years[0].commonShareRepurchases = true
    expect(validateTestPacket(boolean, { asOf: AS_OF }).issues.some((issue) => issue.endsWith(':commonShareRepurchases:invalid-or-blank-amount'))).toBe(true)

    const array = clone(packet)
    array.years[0].commonDividendsPaid = [1000]
    expect(validateTestPacket(array, { asOf: AS_OF }).issues.some((issue) => issue.endsWith(':commonDividendsPaid:invalid-or-blank-amount'))).toBe(true)

    const missingClaim = clone(packet)
    delete missingClaim.years[0].claim
    expect(validateTestPacket(missingClaim, { asOf: AS_OF }).issues.some((issue) => issue.endsWith(':missing-claim-status'))).toBe(true)

    const missingEvidence = clone(packet)
    delete missingEvidence.years[0].evidence.commonShareIssuance
    expect(validateTestPacket(missingEvidence, { asOf: AS_OF }).issues.some((issue) => issue.endsWith(':commonShareIssuance:missing-evidence'))).toBe(true)
  })

  it('rejects duplicate, unknown, wrong-year and stale-before-filing rows instead of letting them count toward coverage', () => {
    const packet = buildSyntheticPacket()
    const duplicate = clone(packet)
    duplicate.years.push(clone(duplicate.years[0]))
    expect(validateTestPacket(duplicate, { asOf: AS_OF }).issues.some((issue) => issue.includes(':duplicate-issuer-year'))).toBe(true)

    const unknown = clone(packet)
    unknown.years[0].issuer = 'NYSE:NOT-IN-LEDGER'
    expect(validateTestPacket(unknown, { asOf: AS_OF }).issues.some((issue) => issue.includes(':unknown-or-noncanonical-issuer'))).toBe(true)

    const wrongYear = clone(packet)
    wrongYear.years[0].fiscalYear = '2026'
    expect(validateTestPacket(wrongYear, { asOf: AS_OF }).issues.some((issue) => issue.includes(':wrong-fiscal-year'))).toBe(true)

    const stale = clone(packet)
    stale.baseline[0].source.filed = '2026-12-31'
    expect(validateTestPacket(stale, { asOf: AS_OF }).issues.some((issue) => issue.includes(':filed-before-period-end'))).toBe(true)

    const lateBaseline = clone(packet)
    lateBaseline.baseline[0].source.filed = '2028-05-02'
    expect(validateTestPacket(lateBaseline, { asOf: AS_OF }).issues.some((issue) => issue.includes(':filed-after-read-date'))).toBe(true)
  })
})
