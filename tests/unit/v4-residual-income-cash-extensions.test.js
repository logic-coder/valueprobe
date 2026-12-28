import { describe, expect, it } from 'vitest'
import { buildCashExtensionSummary, EXTENSIONS_SUMMARY_PATH } from '../../scripts/research/v4-residual-income-cash-extensions.mjs'
import { readFileSync } from 'node:fs'

describe('residual-income accepted and rejected capex extensions', () => {
  it('records 23 counted derived series after accepting ALLY and NLY and rejects WAL to sensitivity only', () => {
    const data = buildCashExtensionSummary()
    expect(data.status).toContain('ally-nly-one-issuer-extensions-accepted')
    expect(data.currentCounted).toBe(23)
    expect(data.requiredResolvedFor30SignalCohort).toBe(23)
    expect(data.countedExtensions.map((row) => row.symbol)).toEqual(['NYSE:ALLY', 'NYSE:NLY'])
    expect(data.rejectedSensitivityOnly.map((row) => row.symbol)).toEqual(['NYSE:WAL'])
    expect(data.rejectedSensitivityOnly[0].counted).toBe(false)
    expect(data.remaining).toMatchObject({ candidateSignalsWithoutDerivedCashSeries: 7, derivedSeriesStillNeededFor23: 0, outcomeResolved: 0, gatePassed: false })
    expect(data.remaining.note).toContain('NOT 23 resolved outcomes')
    expect(data.protocol.amendmentAt).toBe('2026-12-28T01:34:17.000Z')
    expect(JSON.parse(readFileSync(EXTENSIONS_SUMMARY_PATH, 'utf8'))).toEqual(data)
  })
})
