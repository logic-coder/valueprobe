import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { checkDesignAudit, DESIGN_AUDIT_EVIDENCE_PATH, DESIGN_AUDIT_LEDGER_PATH, DESIGN_AUDIT_PROTOCOL_PATH, DESIGN_AUDIT_WITHDRAWAL_PATH } from '../../scripts/research/v4-bank-driver-validation-design-audit.mjs'
import { HISTORICAL_DIAGNOSTIC_PATH, HISTORICAL_HORIZONS, HISTORICAL_SOURCE_SNAPSHOT_PATH, buildHistoricalDiagnostic, checkHistoricalDiagnostic, historicalSnapshotContentSha256, readHistoricalSourceSnapshot, simulateDriverPath } from '../../scripts/research/v4-bank-driver-historical-development-diagnostic.mjs'

const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const audit = read(DESIGN_AUDIT_EVIDENCE_PATH)
const withdrawal = read(DESIGN_AUDIT_WITHDRAWAL_PATH)
const diagnostic = read(HISTORICAL_DIAGNOSTIC_PATH)
const snapshot = readHistoricalSourceSnapshot()

describe('withdrawn bank prospective validation design audit', () => {
  it('withdraws the frozen registration before any outcome read without changing it', () => {
    expect(audit.role).toBe('v4-bank-driver-validation-design-audit')
    expect(audit.outcomeRead).toBe(false)
    expect(audit.outcomesRead).toBe(0)
    expect(audit.decision).toBe('withdraw-before-outcome-read')
    expect(withdrawal.role).toBe('v4-bank-residual-income-validation-withdrawal')
    expect(withdrawal.status).toBe('withdrawn-before-outcome-read-due-to-design-defects')
    expect(withdrawal.outcomeRead).toBe(false)
    expect(withdrawal.doNotReadOrScore).toBe(true)
    expect(withdrawal.frozenProtocolUnchanged).toBe(true)
    expect(withdrawal.protocol.sha256).toBe(audit.protocol.sha256)
    expect(withdrawal.ledger.sha256).toBe(audit.ledger.sha256)
    expect(withdrawal.designAudit.sha256).toMatch(/^[0-9a-f]{64}$/)
    expect(withdrawal.defectIds).toEqual(['H1_BENCHMARK_TAUTOLOGY', 'FADE_OUTSIDE_SHORT_SCORING_HORIZON', 'MODEL_YEAR_BASELINE_MISALIGNMENT', 'CALENDAR_WAIT_AS_WORK'])
    expect(checkDesignAudit()).toMatchObject({ ok: true, issues: [] })
  })

  it('records the structural proof: identical H1, short fade coverage and misaligned model years', () => {
    const h1 = audit.defects.find((defect) => defect.id === 'H1_BENCHMARK_TAUTOLOGY')
    expect(h1.evidence).toMatchObject({ modelCoveredListings: 46, h1IdenticalListings: 46, allH1Identical: true })
    const fade = audit.defects.find((defect) => defect.id === 'FADE_OUTSIDE_SHORT_SCORING_HORIZON')
    expect(fade.evidence).toMatchObject({
      issuerPaths: 41,
      fadeYears: { min: 10, median: 13, max: 15 },
      maxFadeWeightAtH3: 0.222222,
      weightAtH1: 0,
      weightAtH2Max: 0.111111,
    })
    const alignment = audit.defects.find((defect) => defect.id === 'MODEL_YEAR_BASELINE_MISALIGNMENT')
    expect(alignment.evidence).toMatchObject({
      declaredBaselineFiscalYear: '2026',
      baseYearDistribution: { 2025: 41 },
      firstPathYearDistribution: { 2027: 41 },
      rowsWithFirstPathYearNotBaseline: 41,
      issuerRowsWhoseFirstBeginningBookEqualsInputBook: 41,
    })
    expect(audit.protocol.sha256).toBe('9c42b5c94de66dae7ed937b7f9f55a7243f754973e8bfe4bf1e4990f91da306b')
    expect(audit.ledger.sha256).toBe('0a398ad38b160c7a80ca42eedae085d716d138bb009ed74d344d7ce3975b687f')
    expect(readFileSync(DESIGN_AUDIT_PROTOCOL_PATH, 'utf8').length).toBeGreaterThan(0)
    expect(readFileSync(DESIGN_AUDIT_LEDGER_PATH, 'utf8').length).toBeGreaterThan(0)
  })
})

describe('historical consumed-cohort bank driver diagnostic', () => {
  it('is explicitly development-only, consumed, non-confirmatory and outside the registered outcome window', () => {
    expect(diagnostic.role).toBe('v4-bank-driver-historical-development-diagnostic')
    expect(diagnostic.evidenceUse).toBe('development-only')
    expect(diagnostic.confirmatory).toBe(false)
    expect(diagnostic.sampleIsConsumed).toBe(true)
    expect(diagnostic.publicClaimEffect).toBe('none')
    expect(diagnostic.notForFrozenRegistration).toBe(true)
    expect(diagnostic.frozenProspectiveOutcomeRead).toBe(false)
    expect(diagnostic.historicalOutcomesUsed).toBe(true)
    expect(diagnostic.sample).toMatchObject({
      cohortRows: 38,
      uniqueBanks: 24,
      cohorts: ['midcap-400-2014', 'midcap-400-2015', 'spy-500-2015'],
      baseYearDistribution: { 2012: 17, 2014: 21 },
    })
    expect(diagnostic.sample.exclusions).toMatchObject({ candidateRows: 58, nonBankSic: 18, nonDecemberFiscalYearEnd: 2, selected: 38 })
    expect(diagnostic.sample.baseCoverage).toMatchObject({
      rows: 38,
      baseTceAvailableRows: 17,
      baseTceMissingRows: 21,
      basePositiveTceRows: 17,
      baseNetIncomeAvailableRows: 31,
    })
    expect(snapshot.role).toBe('v4-bank-driver-historical-development-source-snapshot')
    expect(snapshot.evidenceUse).toBe('development-only')
    expect(snapshot.confirmatory).toBe(false)
    expect(snapshot.publicClaimEffect).toBe('none')
    expect(snapshot.sampleIsConsumed).toBe(true)
    expect(Object.keys(snapshot.companies)).toHaveLength(24)
    expect(snapshot.sourceFiles).toHaveLength(51)
    expect(snapshot.sourceFiles.filter((row) => row.kind === 'feature-file')).toHaveLength(3)
    expect(snapshot.sourceFiles.filter((row) => row.kind === 'sec-companyfacts')).toHaveLength(24)
    expect(snapshot.sourceFiles.filter((row) => row.kind === 'sec-submissions')).toHaveLength(24)
    expect(diagnostic.sample.sourceSnapshot).toEqual({
      file: HISTORICAL_SOURCE_SNAPSHOT_PATH,
      contentSha256: historicalSnapshotContentSha256(snapshot),
    })
    for (const company of Object.values(snapshot.companies)) {
      for (const concept of Object.values(company.facts)) {
        for (const rows of Object.values(concept.units)) {
          for (const row of rows) {
            expect(row.form).toBe('10-K')
            expect(row.end <= '2025-12-31').toBe(true)
            expect(row.filed > row.end).toBe(true)
          }
        }
      }
    }
  })

  it('reproduces the diagnostic from the committed compact snapshot and shows the fade test cannot distinguish H1', () => {
    expect(JSON.stringify(buildHistoricalDiagnostic(snapshot), null, 2) + '\n').toBe(readFileSync(HISTORICAL_DIAGNOSTIC_PATH, 'utf8'))
    expect(checkHistoricalDiagnostic()).toMatchObject({ ok: true, issues: [] })
    expect(HISTORICAL_HORIZONS).toEqual([1, 2, 3, 5, 10])
    expect(diagnostic.modelMechanismChecks).toMatchObject({
      residualFadeYears: { min: 10, median: 12, max: 15 },
      fadeWeightAtH1: 0,
      rowsModelEqualsBenchmarkAtH1: 38,
      allRowsModelEqualsBenchmarkAtH1: true,
      fadeWeightAtH3Max: 0.222222,
    })
    for (const target of ['earnings', 'capitalGrowth', 'distributions']) {
      expect(diagnostic.metrics['1'][target].nRows).toBeGreaterThan(0)
      expect(diagnostic.metrics['1'][target].modelMae).toBe(diagnostic.metrics['1'][target].benchmarkMae)
      expect(diagnostic.metrics['1'][target].meanPairedImprovement).toBe(0)
      expect(diagnostic.metrics['1'][target].medianPairedImprovement).toBe(0)
    }
    expect(diagnostic.metrics['3']).toMatchObject({
      earnings: { nRows: 15, nUniqueBanks: 13 },
      capitalGrowth: { nRows: 12, nUniqueBanks: 10 },
      distributions: { nRows: 5, nUniqueBanks: 5 },
    })
    expect(diagnostic.metrics['10'].capitalGrowth.nRows).toBe(9)
    expect(diagnostic.limitations.join(' ')).toContain('not independent validation')
    const inputs = { base: 4, tangibleBook: 40, growth: 0.05, discountRate: 0.1, terminalGrowthRate: 0.03, residualFadeYears: 10 }
    expect(simulateDriverPath(inputs, 'model', 1)['1']).toEqual(simulateDriverPath(inputs, 'benchmark', 1)['1'])
  })
})
