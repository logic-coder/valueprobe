import { describe, expect, it } from 'vitest'
import { buildCashPerShare, CASH_PER_SHARE_PATH } from '../../scripts/research/v4-residual-income-cash-per-share.mjs'
import { readFileSync } from 'node:fs'

describe('residual-income derived per-share cash candidate', () => {
  it('derives 2016-2025 per-share OCF, capex, and FCF for 21 of the 30 candidate signals using same-issuer A-share statements', () => {
    const data = buildCashPerShare()
    expect(data.summary).toMatchObject({
      candidateSignalsWithComplete2016to2025Cash: 21, symbolRows: 21, fiscalYearRows: 210,
      symbolsWithPerShareToQuoteFxNotOne: 8, candidateSignals: 30,
      requiredResolvedFor30SignalCohort: 23, candidateSignalsWithoutDerivedCashSeries: 9,
      minimumMoreResolvedNeeded: 2, hkCandidatesUsingSameIssuerAShareSource: 8,
      hkRawComparisonsChecked: 8, hkRawComparisonsDifferingOnObservedCapex: 2, hkRawComparisonsWithMissingHYears: 2,
      minimumResolvedSignalsGate: 7, maximumUnresolvedShareGate: 0.25,
    })
    expect(data.summary.excludedCandidateSignals).toEqual(['NASDAQ:AGNC', 'NASDAQ:ARCC', 'NYSE:ALLY', 'NYSE:JXN', 'NYSE:LNC', 'NYSE:NLY', 'NYSE:RNR', 'NYSE:SYF', 'NYSE:WAL'])
    expect(data.records.every((row) => row.rows.length === 10 && row.candidateSignal)).toBe(true)
    expect(data.records.every((row) => row.rows.every((year) => Number.isFinite(year.operatingCashFlowPerShare) && Number.isFinite(year.capexPerShare) && Number.isFinite(year.freeCashFlowPerShare)))).toBe(true)
    const bySymbol = new Map(data.records.map((row) => [row.symbol, row]))
    expect(bySymbol.get('SHSE:600036').rows.at(-1)).toMatchObject({ operatingCashFlowPerShare: 17.9008, capexPerShare: 1.1158, freeCashFlowPerShare: 16.7849 })
    expect(data.capexComparabilityWarnings.map((row) => [row.hk, row.a])).toEqual([['HKSE:01398', 'SHSE:601398'], ['HKSE:03328', 'SHSE:601328']])
    expect(bySymbol.get('HKSE:00939').rows.at(-1)).toMatchObject({ operatingCashFlowPerShare: 9.3881, capexPerShare: 0.1053, freeCashFlowPerShare: 9.2828 })
    expect(bySymbol.get('HKSE:01398')).toMatchObject({ cashSourceSymbol: 'SHSE:601398', cashSourceMapping: 'same-issuer-A/H-crossListing-peer-A-share-statement' })
    expect(bySymbol.get('HKSE:01398').rows.at(-1)).toMatchObject({ operatingCashFlowPerShare: 6.1998, capexPerShare: 0.1254, freeCashFlowPerShare: 6.0744 })
    expect(bySymbol.get('HKSE:02318').rows).toHaveLength(10)
    expect(bySymbol.get('HKSE:02318').rows.at(-1)).toMatchObject({ operatingCashFlowPerShare: 42.5121, capexPerShare: 0.5393, freeCashFlowPerShare: 41.9728 })
    expect(data.sourceChoice).toContain('HK-reported 购建固定资产 is validation-only')
    expect(data.hkRawComparisons).toHaveLength(8)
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
    expect(data.formula).toContain('round4(rawOcfPerShare - rawCapexPerShare) using the unrounded numerator')
    expect(data.caveats.join(' ')).toContain('Raw HK-reported 购建固定资产 differs')
    expect(data.caveats.join(' ')).toContain('derived series does NOT use HK-reported capex at all')
    expect(data.source.candidateLedgerSha256).toMatch(/^[a-f0-9]{64}$/)
    expect(data.source.candidateProtocolSha256).toMatch(/^[a-f0-9]{64}$/)
  })
})
