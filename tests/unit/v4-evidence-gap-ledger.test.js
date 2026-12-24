import { describe, expect, it } from 'vitest'
import { buildEvidenceGapLedger } from '../../scripts/research/v4-evidence-gap-ledger.mjs'

describe('v4 evidence-gap ledger', () => {
  const ledger = buildEvidenceGapLedger()

  it('accounts for every valued record that is not a point estimate', () => {
    const s = ledger.summary
    expect(s.universe).toBe(1119)
    expect(s.valued).toBe(918)
    expect(s.pointEstimateAllowed).toBe(190)
    expect(s.nonPoint).toBe(728)
    expect(s.scenario + s.nonComparable).toBe(s.nonPoint)
    expect(ledger.records).toHaveLength(s.nonPoint)
    expect(ledger.records.every((record) => record.blockers.length > 0)).toBe(true)
    expect(Object.values(s.blockerCounts).reduce((a, b) => a + b, 0)).toBeGreaterThan(s.nonPoint)
    expect(Object.values(s.singleBlockerCounts).reduce((a, b) => a + b, 0)).toBe(s.singleBlocker)
    expect(s.pointCeilingIfEverySingleBlockerIsResolved).toBe(s.pointEstimateAllowed + s.singleBlocker)
    expect(s.singleBlockerCounts.FUNDING_ROE_LEVEL_ONLY).toBe(128)
    expect(s.singleBlocker).toBe(287)
  })

  it('keeps the sample blocker counts next to the ledger and pins its source hashes', () => {
    expect(ledger.releaseSample).toMatchObject({ universe: 194, outputs: 134, blocked: 134 })
    expect(ledger.releaseSample.reasons.V4_RESEARCH_INPUT_MISSING).toBe(43)
    expect(ledger.sources.policyHash).toBe('a745544d731a847b08d324454e1844da9b6c713748c08a270a9b7cf26986657d')
    expect(ledger.sources.artifactSha256).toMatch(/^[0-9a-f]{64}$/)
    expect(ledger.sources.validationSha256).toMatch(/^[0-9a-f]{64}$/)
  })
})
