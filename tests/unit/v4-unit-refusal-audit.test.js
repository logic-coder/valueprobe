import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const audit = read('scripts/research/v4-unit-refusal-audit-2026-12-22.json')
const artifact = read('public/data/intrinsic/v4.json')

describe('v4 unit-refusal audit', () => {
  it('covers every UNIT_UNRECONCILED row with current diagnostics', () => {
    const unit = Object.entries(artifact.entries).filter(([, e]) => e.reasons.includes('UNIT_UNRECONCILED'))
    expect(audit.rows).toHaveLength(43)
    expect(audit.rows.map((row) => row.symbol).sort()).toEqual(unit.map(([symbol]) => symbol).sort())
    expect(audit.summary).toMatchObject({ unitTotal: 43, shareBasisFailed: 40, currencyMismatch: 7 })
    expect(audit.summary.shareBasisSource).toEqual({ 'latest-annual-weighted-average': 26, 'latest-dei-cover': 14 })
    expect(audit.summary.shareRatioBand).toEqual({ below0_8: 10, above1_25: 30 })
    expect(audit.summary.currencyOnlyBasisPassed).toEqual(['NASDAQ:TCOM', 'NYSE:AMX', 'NYSE:IX'])
  })

  it('does not turn the 18 hypothetical values into installed coverage', () => {
    expect(audit.summary.clearedFlagCounterfactual).toMatchObject({ wouldBeValued: 18, wouldBePointEstimate: 1, wouldRemainOtherRefusal: 18, wouldRemainUnitRefused: 7 })
    expect(audit.summary.clearedFlagCandidateSymbols).toHaveLength(18)
    expect(artifact.coverage).toMatchObject({ valued: 919, refused: 200 })
  })

  it('pins the audit to the current v4 bytes', () => {
    const sha = createHash('sha256').update(readFileSync('public/data/intrinsic/v4.json')).digest('hex')
    expect(audit.artifact.sha256).toBe(sha)
    expect(audit.artifact.policyHash).toBe(artifact.policyHash)
  })
})
