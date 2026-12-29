import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { EVIDENCE_PATH } from '../../scripts/research/v4-sbc-cash-shadow.mjs'

const evidence = JSON.parse(readFileSync(EVIDENCE_PATH, 'utf8'))

describe('v4 SBC cash shadow', () => {
  it('is a diagnostic shadow that changes no published value or signal', () => {
    expect(evidence.role).toBe('v4-sbc-cash-shadow')
    expect(evidence.evidenceUse).toBe('diagnostic-shadow-only')
    expect(evidence.confirmatory).toBe(false)
    expect(evidence.notValidation).toBe(true)
    expect(evidence.publicClaimEffect).toBe('none')
    expect(evidence.futureOutcomeRead).toBe(false)
    expect(evidence.changesPublishedValues).toBe(false)
    expect(evidence.decision).toMatchObject({ status: 'shadow-evaluation-complete-no-policy-change', implementHeadlineChangesNow: false, registerValidation: false, changeSignalState: false })
  })

  it('covers the cross-industry owner-path universe with a clean baseline currency check', () => {
    expect(evidence.scope.ownerPathUniverse).toBe(857)
    expect(evidence.scope.withSbcModification).toBe(713)
    expect(evidence.scope.withoutSbcModification).toBe(144)
    expect(evidence.currencyCheck.matches).toBe(857)
    expect(evidence.currencyCheck.mismatches).toBe(0)
    expect(evidence.records).toHaveLength(857)
    expect(evidence.records.filter((record) => record.hasModification)).toHaveLength(713)
  })

  it('records value declines only and two-way eligibility flips', () => {
    expect(evidence.aggregates.valueChanged).toBe(71)
    expect(evidence.aggregates.comparabilityChanged).toBe(28)
    expect(evidence.aggregates.eligibilityChanged).toBe(28)
    expect(evidence.aggregates.modelDisagreementAdded).toBe(28)
    expect(evidence.aggregates.modelDisagreementRemoved).toBe(53)
    expect(evidence.aggregates.valueDeltaPct.max).toBe(0)
    expect(evidence.aggregates.eligibilityFlips.comparableToScenario).toHaveLength(20)
    expect(evidence.aggregates.eligibilityFlips.scenarioToComparable).toHaveLength(8)
    expect(evidence.aggregates.topValueDecreases[0]).toMatchObject({ symbol: 'NYSE:DY', valueDeltaPct: -40.8769 })
  })

  it('attributes value changes to cash-conversion and cash-confirmed paths, not SBC size', () => {
    expect(evidence.aggregates.byValuationPath['cash-conversion-proxy']).toMatchObject({ count: 148, valueChanged: 69 })
    expect(evidence.aggregates.byValuationPath['owner-funding-consistent']).toMatchObject({ count: 481, valueChanged: 2, comparabilityChanged: 28 })
    expect(evidence.aggregates.byValuationPath['assumed-payout-proxy']).toMatchObject({ count: 84, valueChanged: 0 })
    expect(evidence.aggregates.bySbcStratum['gte-60pct']).toMatchObject({ count: 16, valueChanged: 0 })
    const amzn = evidence.records.find((record) => record.symbol === 'NASDAQ:AMZN')
    expect(amzn.changes.valueChanged).toBe(false)
    expect(amzn.changes.comparabilityChanged).toBe(true)
    const now = evidence.records.find((record) => record.symbol === 'NYSE:NOW')
    expect(now.changes.comparabilityChanged).toBe(true)
  })

  it('explains how SBC deduction avoids double-counting future dilution', () => {
    expect(evidence.method.doubleCountingAvoidance).toContain('two alternative ways')
    expect(evidence.method.doubleCountingAvoidance).toContain('does NOT add a separate future-dilution forecast')
    expect(evidence.method.shareCountConvention).toContain('no forward dilution')
  })
})
