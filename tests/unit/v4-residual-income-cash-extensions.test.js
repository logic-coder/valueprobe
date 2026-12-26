import { describe, expect, it } from 'vitest'
import { buildCashExtensionSummary, EXTENSIONS_SUMMARY_PATH } from '../../scripts/research/v4-residual-income-cash-extensions.mjs'
import { readFileSync } from 'node:fs'

describe('residual-income accepted and rejected capex extensions', () => {
  it('records 22 counted derived series after accepting ALLY and rejects WAL to sensitivity only', () => {
    const data = buildCashExtensionSummary()
    expect(data.status).toContain('ally-extension-accepted')
    expect(data.currentCounted).toBe(22)
    expect(data.requiredResolvedFor30SignalCohort).toBe(23)
    expect(data.countedExtensions.map((row) => row.symbol)).toEqual(['NYSE:ALLY'])
    expect(data.rejectedSensitivityOnly.map((row) => row.symbol)).toEqual(['NYSE:WAL'])
    expect(data.rejectedSensitivityOnly[0].counted).toBe(false)
    expect(data.remaining).toMatchObject({ candidateSignalsWithoutDerivedCashSeries: 8, derivedSeriesStillNeededFor23: 1, outcomeResolved: 0, gatePassed: false })
    expect(data.protocol.amendmentAt).toBe('2026-12-26T05:32:41.000Z')
    expect(JSON.parse(readFileSync(EXTENSIONS_SUMMARY_PATH, 'utf8'))).toEqual(data)
  })
})
