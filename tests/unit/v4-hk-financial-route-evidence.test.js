import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { V4_FINANCIAL_ROUTE_EVIDENCE } from '../../src/config/v4FinancialRouteEvidence.js'
import { routeEvidence } from '../../src/lib/valuationV4.js'
import { standardizeStock } from '../../src/lib/stockRecord.js'

const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const symbols = ['HKSE:00005', 'HKSE:00939', 'HKSE:01288', 'HKSE:01299', 'HKSE:01398', 'HKSE:02318', 'HKSE:02601', 'HKSE:02628', 'HKSE:03328', 'HKSE:03988']

describe('v4-only HK financial-route evidence', () => {
  it('has a citable evidence row for exactly the ten intended HK financial symbols', () => {
    expect(Object.keys(V4_FINANCIAL_ROUTE_EVIDENCE).sort()).toEqual([...symbols].sort())
    for (const symbol of symbols) {
      const row = V4_FINANCIAL_ROUTE_EVIDENCE[symbol]
      expect(row.financial).toBe(true)
      expect(typeof row.industry).toBe('string')
      expect(row.source).toMatch(/^https?:/)
    }
  })

  it('changes only the v4 confidence route and records the evidence on the artifact', () => {
    const artifact = read('public/data/intrinsic/v4.json')
    const stamped = Object.values(artifact.entries).filter((entry) => entry.inputs?.v4FinancialRouteEvidence)
    expect(stamped.map((entry) => entry.symbol).sort()).toEqual([...symbols].sort())

    const prepared = standardizeStock(read('public/data/HKSE-00939.json'))
    const withoutEvidence = routeEvidence(prepared.stock, prepared.annual, {})
    expect(withoutEvidence).toMatchObject({ financial: true, basis: 'name', confidence: 'unverified' })
    const withEvidence = routeEvidence(prepared.stock, prepared.annual)
    expect(withEvidence).toMatchObject({ financial: true, basis: 'industry', confidence: 'verified' })
    expect(withEvidence.v4FinancialRouteEvidence).toEqual(V4_FINANCIAL_ROUTE_EVIDENCE['HKSE:00939'])

    for (const symbol of symbols) {
      const entry = artifact.entries[symbol]
      expect(entry.status).toBe('ok')
      expect(entry.inputs.pointEstimateAllowed).toBe(true)
      expect(entry.inputs.comparability).toBe('comparable')
      expect(entry.warnings).not.toContain('ROUTE_UNVERIFIED')
      expect(Number.isFinite(entry.marginOfSafety)).toBe(true)
      expect(entry.inputs.v4FinancialRouteEvidence).toEqual(V4_FINANCIAL_ROUTE_EVIDENCE[symbol])
    }
  })

  it('expands residual-income comparison coverage from 70 to 80 while freezing v3 bytes', () => {
    // The 70 -> 80 comparison claim is frozen to the 2026-12-29 baseline.
    const artifact = read('scripts/research/baseline-2026-12-29/files/public/data/intrinsic/v4.json')
    const residual = Object.values(artifact.entries).filter((entry) => entry.inputs?.model === 'residual')
    const comparable = residual.filter((entry) => entry.status === 'ok' && entry.inputs.pointEstimateAllowed && Number.isFinite(entry.marginOfSafety))
    const signals = residual.filter((entry) => entry.marginOfSafety > 0)
    expect(residual).toHaveLength(95)
    expect(comparable).toHaveLength(80)
    expect(signals.length).toBeLessThanOrEqual(comparable.length)
    expect(signals.every((entry) => comparable.includes(entry))).toBe(true)
    expect(artifact.coverage).toMatchObject({ valued: 937, refused: 182 })
    expect(artifact.policyHash).toBe('04c9ce7719231358738ca61b12d69c196af325e1617569d114110a711d528be4')
    const current = read('public/data/intrinsic/v4.json')
    const currentResidual = Object.values(current.entries).filter((entry) => entry.inputs?.model === 'residual')
    expect(currentResidual).toHaveLength(current.coverage.models.residual)
    expect(current.entries['NASDAQ:IBKR'].withheld).toBeTruthy()
  })
})
