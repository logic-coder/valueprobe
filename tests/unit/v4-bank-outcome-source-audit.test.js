import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const audit = read('docs/evidence/v4-bank-residual-income-outcome-source-audit-2025.json')
const ledger = read('scripts/research/v4-bank-residual-income-validation-ledger-2026-12-28.json')
const fields = ['netIncomeToCommon', 'tangibleCommonEquity', 'commonDividends', 'commonRepurchases', 'commonIssuance']
const statuses = ['direct', 'derived', 'requires-note']

describe('FY2025 bank residual-income outcome source-field audit', () => {
  it('audits all 42 canonical issuers and is explicitly pre-entry, FY2025-only, and not an outcome run', () => {
    expect(audit.role).toBe('v4-bank-residual-income-outcome-source-audit')
    expect(audit.period).toBe('FY2025')
    expect(audit.outcomeRead).toBe(false)
    expect(audit.registrationId).toBe(ledger.registrationId)
    expect(audit.scope).toMatchObject({
      listings: 47,
      issuerClusters: 42,
      primaryIssuers: 42,
      modelCoveredIssuers: 41,
    })
    expect(audit.issuers).toHaveLength(42)
    expect(audit.issuers.map((row) => row.symbol).sort()).toEqual(ledger.issuers.map((row) => row.canonicalSymbol).sort())
    expect(audit.issuers.filter((row) => row.market === 'US')).toHaveLength(31)
    expect(audit.issuers.filter((row) => row.market === 'A-share')).toHaveLength(10)
    expect(audit.issuers.filter((row) => row.market === 'HK')).toHaveLength(1)
    expect(audit.issuers.find((row) => row.symbol === 'NASDAQ:FCNCA').modelCovered).toBe(false)
    expect(audit.issuers.filter((row) => row.modelCovered)).toHaveLength(41)
    expect(audit.summary).not.toHaveProperty('benchmarkImprovement')
    expect(audit.summary).not.toHaveProperty('worstDecile')
    expect(audit.issuers.every((row) => row.source.periodEnd === '2025-12-31')).toBe(true)
  })

  it('reports the frozen-field coverage counts and the 39 issuers needing annual-report notes', () => {
    const expected = {
      netIncomeToCommon: { direct: 29, derived: 1, 'requires-note': 12 },
      tangibleCommonEquity: { direct: 0, derived: 28, 'requires-note': 14 },
      commonDividends: { direct: 18, derived: 0, 'requires-note': 24 },
      commonRepurchases: { direct: 29, derived: 0, 'requires-note': 13 },
      commonIssuance: { direct: 11, derived: 0, 'requires-note': 31 },
    }
    for (const field of fields) {
      const counts = { direct: 0, derived: 0, 'requires-note': 0 }
      for (const issuer of audit.issuers) counts[issuer.fieldStatus[field]] += 1
      expect(counts).toEqual(expected[field])
      expect(audit.summary.totals[field]).toEqual(expected[field])
      for (const issuer of audit.issuers) {
        expect(statuses).toContain(issuer.fieldStatus[field])
        expect(typeof issuer.fields[field].method).toBe('string')
        expect(issuer.fields[field].method.trim().length).toBeGreaterThan(0)
      }
    }
    const allFive = audit.issuers.filter((issuer) => issuer.manualExtractionRequired.length === 0).map((issuer) => issuer.symbol).sort()
    expect(allFive).toEqual(['NYSE:BNY', 'NYSE:COF', 'NYSE:USB'])
    expect(audit.summary.allFiveAvailable.slice().sort()).toEqual(allFive)
    expect(audit.summary.manualExtractionRequired).toBe(39)
    expect(audit.summary.byMarket.US).toMatchObject({ issuers: 31, allFiveAvailable: ['NYSE:BNY', 'NYSE:COF', 'NYSE:USB'] })
    expect(audit.summary.byMarket['A-share'].allFiveAvailable).toEqual([])
    expect(audit.summary.byMarket.HK.allFiveAvailable).toEqual([])
  })

  it('records the known field-specific gaps without treating absence as zero', () => {
    const by = new Map(audit.issuers.map((row) => [row.symbol, row]))
    expect(by.get('NYSE:JPM').fieldStatus).toMatchObject({
      netIncomeToCommon: 'direct',
      tangibleCommonEquity: 'derived',
      commonDividends: 'requires-note',
      commonRepurchases: 'direct',
      commonIssuance: 'requires-note',
    })
    expect(by.get('NYSE:JPM').fields.tangibleCommonEquity.method).toContain('goodwill')
    expect(by.get('SHSE:600036').fieldStatus.tangibleCommonEquity).toBe('derived')
    expect(by.get('SHSE:600036').fieldStatus.commonDividends).toBe('requires-note')
    expect(by.get('SHSE:601398').fieldStatus.tangibleCommonEquity).toBe('requires-note')
    expect(by.get('HKSE:00005').fieldStatus).toMatchObject({
      netIncomeToCommon: 'requires-note',
      tangibleCommonEquity: 'requires-note',
      commonDividends: 'requires-note',
      commonRepurchases: 'direct',
      commonIssuance: 'direct',
    })
    expect(by.get('NASDAQ:FCNCA').manualExtractionRequired.length).toBeGreaterThan(0)
    for (const issuer of audit.issuers) {
      for (const field of fields) {
        if (issuer.fieldStatus[field] === 'requires-note') {
          expect(issuer.fields[field]).not.toHaveProperty('value')
        }
      }
    }
  })
})
