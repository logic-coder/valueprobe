import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const freeze = JSON.parse(readFileSync('docs/evidence/v4-watchlist-comparison-freeze-2026-12-29.json', 'utf8'))
const stockOf = (ticker) => freeze.stocks.find((s) => s.ticker === ticker)

describe('v4 watchlist comparison freeze (v0.2)', () => {
  it('is a trial freeze that changes no published value or signal', () => {
    expect(freeze.role).toBe('v4-watchlist-comparison-freeze')
    expect(freeze.evidenceUse).toBe('watchlist-comparison-trial-freeze')
    expect(freeze.confirmatory).toBe(false)
    expect(freeze.notValidation).toBe(true)
    expect(freeze.publicClaimEffect).toBe('none')
    expect(freeze.futureOutcomeRead).toBe(false)
    expect(freeze.protocol.version).toBe('v0.2')
    expect(freeze.protocol.timeBudgetMinutes).toBe(10)
    expect(freeze.protocol.practiceStock).toBe('EOG')
  })

  it('fixes the 12-stock, 6-pair sample with the required coverage', () => {
    expect(freeze.stocks).toHaveLength(12)
    expect(freeze.pairs).toHaveLength(6)
    expect(freeze.selection.coverageAchieved).toEqual({ 'comparable-below-low': 2, 'comparable-within-band': 2, 'comparable-above-high': 2, scenario: 2, 'non-comparable-value': 1, refused: 3 })
    expect(freeze.selection.coverageTargets).toEqual(freeze.selection.coverageAchieved)
    const tickers = freeze.stocks.map((s) => s.ticker).sort()
    expect(tickers).toEqual(['600036', '600519', 'ADBE', 'AMD', 'COP', 'COST', 'DVN', 'FCNCA', 'JPM', 'QCOM', 'SNOW', 'V'])
  })

  it('assigns one simple-method and one ValueProbe stock per pair and rotates the first method', () => {
    expect(freeze.selection.methodBalance).toEqual({ simple: 6, valueProbe: 6, firstSimplePairs: ['P1', 'P3', 'P5'], firstValueProbePairs: ['P2', 'P4', 'P6'] })
    for (const pair of freeze.pairs) {
      const members = freeze.stocks.filter((s) => s.pairId === pair.pairId)
      expect(members).toHaveLength(2)
      expect(members.map((m) => m.method).sort()).toEqual(['simple', 'valueProbe'])
      expect(members.find((m) => m.order === 'first').method).toBe(pair.firstMethod)
    }
  })

  it('records the known valuation state, quote date and snapshot hash for every stock', () => {
    for (const s of freeze.stocks) {
      expect(s.price, s.ticker).toBeGreaterThan(0)
      expect(s.priceDate, s.ticker).toMatch(/^2026-12-\d\d$/)
      expect(s.snapshot.sha256, s.ticker).toMatch(/^[0-9a-f]{64}$/)
      expect(s.snapshot.as_of, s.ticker).toBeTruthy()
      expect(s.valuationKnownAtSelection.status, s.ticker).toMatch(/^(ok|refused)$/)
    }
    expect(Object.keys(freeze.frozenArtifacts.snapshots)).toHaveLength(12)
    expect(freeze.frozenArtifacts.v4.generatedAt).toBe('2026-12-24')
    expect(freeze.frozenArtifacts.v4.sha256).toMatch(/^[0-9a-f]{64}$/)
  })

  it('refuses three names for three different reasons', () => {
    const refused = freeze.stocks.filter((s) => s.valuationKnownAtSelection.status === 'refused')
    expect(refused.map((s) => s.ticker).sort()).toEqual(['FCNCA', 'SNOW', 'V'])
    expect(stockOf('SNOW').valuationKnownAtSelection.reasons).toContain('NON_POSITIVE_EPS')
    expect(stockOf('FCNCA').valuationKnownAtSelection.reasons).toContain('BASE_QUALITY_INSUFFICIENT')
    expect(stockOf('V').valuationKnownAtSelection.reasons).toContain('UNIT_UNRECONCILED')
  })

  it('pins the filings-in-scope for the US names and leaves EOG out of the formal sample', () => {
    for (const s of freeze.stocks) {
      if (s.ticker === '600036' || s.ticker === '600519') { expect(s.latestFilings).toBeNull(); continue }
      expect(s.latestFilings.tenK.accession, s.ticker).toBeTruthy()
      expect(s.latestFilings.tenQ.accession, s.ticker).toBeTruthy()
      expect(s.latestFilings.tenK.filingDate <= '2026-12-24').toBe(true)
    }
    expect(freeze.stocks.some((s) => s.ticker === 'EOG')).toBe(false)
  })
})
