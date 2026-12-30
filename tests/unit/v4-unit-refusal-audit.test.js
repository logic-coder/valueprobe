import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { KNOWN_FACT_ISSUES } from '../../src/config/knownFactIssues.js'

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
    expect(audit.summary.clearedFlagCounterfactual).toMatchObject({ wouldBeValued: 21, wouldBePointEstimate: 1, wouldRemainOtherRefusal: 15, wouldRemainUnitRefused: 7 })
    expect(audit.summary.clearedFlagCandidateSymbols).toHaveLength(21)
    const entries = Object.values(artifact.entries)
    const valued = entries.filter((entry) => entry.status === 'ok').length
    expect(artifact.coverage.valued).toBe(valued)
    expect(artifact.coverage.refused).toBe(entries.length - valued)
    expect(artifact.coverage.reasons.KNOWN_FACT_ISSUE_WITHHELD).toBe(Object.keys(KNOWN_FACT_ISSUES).length)
  })

  it('pins the historical unit audit to the pre-route-evidence v4 bytes it describes', () => {
    expect(audit.artifact.sha256).toBe('b60cffabd277da66b97531d1b18713e73f6e6904d7fe66ae046e17ded4cb858a')
    expect(audit.artifact.policyHash).toBe('dece54a8c987e6477f6daa81b378b4dbf9b0eabe94a5bbbbe29d79f05256aa3d')
    expect(audit.artifact.policyHash).not.toBe(artifact.policyHash)
  })
})
