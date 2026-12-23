import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const report = read('scripts/research/v4-refused-root-cause-2026-12-22.json')
const artifact = read('public/data/intrinsic/v4.json')

describe('v4 refusal root-cause ledger', () => {
  it('has a mutually exclusive partition that sums to the published refused count', () => {
    const classes = Object.fromEntries(report.exclusiveRootCauses.map((row) => [row.id, row.count]))
    expect(Object.values(classes).reduce((total, count) => total + count, 0)).toBe(artifact.coverage.refused)
    expect(classes).toMatchObject({ 'unit-unreconciled': 43, 'industry-model-pending': 3, other: 21 })
    expect(classes).not.toHaveProperty('cash-conflict')
    expect(classes['eps-data-missing'] + classes['normalized-base-nonpositive'] + classes['non-positive-eps'] + classes['unstable-base-regime'] + classes['base-quality-insufficient']).toBe(131)
  })

  it('records NO_GROWTH as compound, never as an independent refusal', () => {
    const noGrowthRows = Object.values(artifact.entries).filter((entry) => entry.reasons.includes('NO_GROWTH'))
    expect(noGrowthRows).toHaveLength(116)
    expect(report.noGrowth.total).toBe(116)
    expect(report.noGrowth.standalone).toBe(0)
  })

  it('keeps missing annual EPS separate from a non-positive normalized base', () => {
    expect(report.noEps.count).toBe(3)
    expect(report.normalizedBaseNonpositive.count).toBe(37)
    expect(report.noEps.symbols.every((row) => row.annualEpsYears === 0)).toBe(true)
    expect(report.normalizedBaseNonpositive.symbols.every((row) => row.annualEpsYears > 0)).toBe(true)
    expect(artifact.coverage.reasons.NO_EPS).toBe(3)
    expect(artifact.coverage.reasons.NON_POSITIVE_BASE).toBe(37)
  })

  it('keeps counterfactual probes labelled and internally consistent', () => {
    expect(report.probes.unitFlagCleared.summary).toMatchObject({ total: 43, wouldBeValued: 18, wouldBePointEstimate: 1, wouldRemainOtherRefusal: 18, wouldRemainUnitRefused: 7 })
    expect(report.probes.sbcAdjustedCash.summary).toMatchObject({ testedEntries: 888, testedCashConflictRows: 0, untestedCashConflictRows: 0, valueShiftOver10Pct: 661, cashConflictCleared: 0, cashConflictClearedPointEstimate: 0, cashConflictStillRefused: 0 })
  })

  it('pins the report to the exact v4 artifact bytes it describes', () => {
    const actual = createHash('sha256').update(readFileSync('public/data/intrinsic/v4.json')).digest('hex')
    expect(report.artifact.sha256).toBe(actual)
    expect(report.artifact.policyHash).toBe(artifact.policyHash)
  })
})
