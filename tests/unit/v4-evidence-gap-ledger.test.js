import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { buildEvidenceGapLedger } from '../../scripts/research/v4-evidence-gap-ledger.mjs'

const artifact = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
const valued = Object.values(artifact.entries).filter((entry) => entry.status === 'ok')
const point = valued.filter((entry) => entry.inputs.pointEstimateAllowed === true)

describe('v4 evidence-gap ledger', () => {
  const ledger = buildEvidenceGapLedger()

  it('accounts for every valued record that is not a point estimate', () => {
    const s = ledger.summary
    expect(s.universe).toBe(1119)
    expect(s.valued).toBe(valued.length)
    expect(s.valued).toBe(artifact.coverage.valued)
    expect(s.pointEstimateAllowed).toBe(point.length)
    expect(s.nonPoint).toBe(valued.length - point.length)
    expect(s.scenario + s.nonComparable).toBe(s.nonPoint)
    expect(ledger.records).toHaveLength(s.nonPoint)
    expect(ledger.records.every((record) => record.blockers.length > 0)).toBe(true)
    expect(Object.values(s.blockerCounts).reduce((a, b) => a + b, 0)).toBeGreaterThan(s.nonPoint)
    expect(Object.values(s.singleBlockerCounts).reduce((a, b) => a + b, 0)).toBe(s.singleBlocker)
    expect(s.pointCeilingIfEverySingleBlockerIsResolved).toBe(s.pointEstimateAllowed + s.singleBlocker)
    expect(s.singleBlockerCounts.FUNDING_ROE_LEVEL_ONLY).toBeGreaterThan(0)
    expect(s.singleBlocker).toBeGreaterThan(0)
  })

  it('keeps the sample blocker counts next to the ledger and pins its source hashes', () => {
    expect(ledger.releaseSample).toMatchObject({ universe: 194, outputs: 134, blocked: 134 })
    expect(ledger.releaseSample.reasons.V4_RESEARCH_INPUT_MISSING).toBe(43)
    expect(ledger.sources.policyHash).toBe('04c9ce7719231358738ca61b12d69c196af325e1617569d114110a711d528be4')
    expect(ledger.sources.artifactSha256).toMatch(/^[0-9a-f]{64}$/)
    expect(ledger.sources.validationSha256).toMatch(/^[0-9a-f]{64}$/)
  })
})
