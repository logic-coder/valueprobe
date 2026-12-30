import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const report = read('scripts/research/v4-refused-root-cause-2026-12-22.json')
const artifact = read('public/data/intrinsic/v4.json')
const FROZEN_ARTIFACT_SHA256 = 'c41e9c7262e338cf7a69f5ceda9ae317dcde2ff8e22c345d934cf952ec58f967'

describe('v4 refusal root-cause ledger', () => {
  it('has a mutually exclusive partition that sums to the published refused count', () => {
    const classes = Object.fromEntries(report.exclusiveRootCauses.map((row) => [row.id, row.count]))
    const reportTotal = Object.values(classes).reduce((total, count) => total + count, 0)
    const withheld = artifact.coverage.reasons.KNOWN_FACT_ISSUE_WITHHELD ?? 0
    expect(reportTotal + withheld).toBe(artifact.coverage.refused)
    expect(classes).toMatchObject({ 'unit-unreconciled': 43, 'industry-model-pending': 5, other: 3 })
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
    expect(report.probes.unitFlagCleared.summary).toMatchObject({ total: 43, wouldBeValued: 21, wouldBePointEstimate: 1, wouldRemainOtherRefusal: 15, wouldRemainUnitRefused: 7 })
    expect(report.probes.sbcAdjustedCash.summary).toMatchObject({ testedEntries: 888, testedCashConflictRows: 0, untestedCashConflictRows: 0, valueShiftOver10Pct: 660, cashConflictCleared: 0, cashConflictClearedPointEstimate: 0, cashConflictStillRefused: 0 })
  })

  it('keeps the report pinned to the 2026-12-24 v4 artifact it describes', () => {
    expect(report.artifact.sha256).toBe(FROZEN_ARTIFACT_SHA256)
    expect(report.artifact.policyHash).toBe(artifact.policyHash)
  })
})
