import { describe, expect, it } from 'vitest'
import { buildCashPerShare, CASH_PER_SHARE_PATH } from '../../scripts/research/v4-residual-income-cash-per-share.mjs'
import { readFileSync } from 'node:fs'

describe('residual-income derived per-share cash candidate', () => {
  it('derives 2016-2025 per-share OCF, capex, and FCF for 19 of the 30 candidate signals', () => {
    const data = buildCashPerShare()
    expect(data.summary).toMatchObject({
      candidateSignalsWithComplete2016to2025Cash: 19, symbolRows: 19, fiscalYearRows: 190,
      symbolsWithPerShareToQuoteFxNotOne: 6, candidateSignals: 30,
      requiredResolvedFor30SignalCohort: 23, candidateSignalsWithoutDerivedCashSeries: 11,
      minimumMoreResolvedNeeded: 4,
    })
    expect(data.summary.excludedCandidateSignals).toContain('HKSE:02318')
    expect(data.summary.excludedCandidateSignals).toContain('HKSE:02628')
    expect(data.summary.excludedCandidateSignals).toContain('NASDAQ:AGNC')
    expect(data.records.every((row) => row.rows.length === 10 && row.candidateSignal)).toBe(true)
    expect(data.records.every((row) => row.rows.every((year) => Number.isFinite(year.operatingCashFlowPerShare) && Number.isFinite(year.capexPerShare) && Number.isFinite(year.freeCashFlowPerShare)))).toBe(true)
    const bySymbol = new Map(data.records.map((row) => [row.symbol, row]))
    expect(bySymbol.get('SHSE:600036').rows.at(-1)).toMatchObject({ operatingCashFlowPerShare: 17.9008, capexPerShare: 1.1158, freeCashFlowPerShare: 16.785 })
    expect(bySymbol.get('HKSE:00939').rows.at(-1)).toMatchObject({ operatingCashFlowPerShare: 9.3881, capexPerShare: 0.1053, freeCashFlowPerShare: 9.2828 })
    expect(bySymbol.get('HKSE:00939').perShareToQuoteFx).toBe(1.1688)
    expect(bySymbol.get('SHSE:601939').perShareToQuoteFx).toBe(1)
    expect(JSON.parse(readFileSync(CASH_PER_SHARE_PATH, 'utf8'))).toEqual(data)
  })

  it('keeps the derived dataset explicitly uninstalled and non-outcome', () => {
    const data = buildCashPerShare()
    expect(data.status).toBe('derived-candidate-not-written-to-snapshot')
    expect(data.windows.outcomeWindow).toBe('not-an-outcome-window')
    expect(data.caveats.join(' ')).toContain('not yet installed')
    expect(data.caveats.join(' ')).toContain('not a claim of historical per-share restatement')
  })
})
