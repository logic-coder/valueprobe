import { describe, expect, it } from 'vitest'
import { buildCashGapLedger } from '../../scripts/research/v4-residual-income-cash-gap.mjs'

describe('global residual-income cash-flow gap ledger', () => {
  it('documents the missing outcome cash evidence without changing eligibility', () => {
    const audit = buildCashGapLedger()
    expect(audit.summary).toMatchObject({
      rows: 95, candidateSignals: 30, hasOcf: 71, hasCapexPerShare: 37,
      hasFreeCashFlowPerShare: 35, hasDividendsPerShare: 0, hasBookValuePerShare: 95,
    })
    expect(audit.candidateSignalSummary).toMatchObject({
      candidateSignalsWithOcf: 9, candidateSignalsWithCapex: 0,
      candidateSignalsWithFcf: 0, candidateSignalsWithBook: 30,
    })
  })

  it('shows that only US candidates have OCF and none has the capex/free-cash series the frozen outcome needs', () => {
    const audit = buildCashGapLedger()
    for (const exchange of ['HKSE', 'SHSE', 'SZSE']) {
      expect(audit.byExchange[exchange].hasOcf).toBe(0)
      expect(audit.byExchange[exchange].hasFreeCashFlowPerShare).toBe(0)
    }
    expect(audit.byExchange.NASDAQ.candidateSignalsWithOcf).toBe(2)
    expect(audit.byExchange.NYSE.candidateSignalsWithOcf).toBe(7)
    expect(audit.rows.every((row) => row.hasBookValuePerShare)).toBe(true)
  })
})
