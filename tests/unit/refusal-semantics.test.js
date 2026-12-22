import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { policyValue } from '../../src/lib/policy.js'
import { toStock } from '../../src/lib/stockRecord.js'
import { selectOfficialBase } from '../../src/lib/valuationBase.js'

const cleanYear = (year, eps) => ({
  date: `${year}-12`,
  eps_without_nri: eps,
  quality_facts_searched: true,
  equity_securities_fv_ni_gain_loss: 0,
  net_income: 100,
  operating_income: 100,
})

describe('non-positive normalized earnings base', () => {
  it('does not call a mixed-sign EPS history NO_EPS when its weighted base is negative', () => {
    const annual = [2021, 2022, 2023, 2024, 2025].map((year, index) => cleanYear(year, [-1, -2, 1, -1, -1][index]))
    const raw = {
      exchange_: 'NASDAQ', symbol: 'TEST', currency: '$', price: '$10', quote_as_of: '2026-12-21',
      reporting_currency: 'USD', per_share_currency: 'USD', per_share_fx_to_quote: 1, unit_unreconciled: false,
      financials: { annual, ttm: [], quarter: [] },
    }
    const base = selectOfficialBase(raw)
    expect(base.earningsBase).toBeNull()
    expect(base.refusal).toBe('NON_POSITIVE_BASE')
    const value = policyValue(toStock(raw), { generatedAt: '2026-12-22' })
    expect(value.reasons).toContain('NON_POSITIVE_BASE')
    expect(value.reasons).not.toContain('NO_EPS')
  })

  it('keeps NO_EPS for a snapshot with no annual EPS and still refuses without inventing one', () => {
    const annual = [2024, 2025].map((year) => cleanYear(year, null))
    const raw = { financials: { annual }, ttm_eps: 2 }
    const base = selectOfficialBase(raw)
    expect(base.refusal).toBe('NO_EPS')
    expect(base.earningsBase).toBeNull()
  })

  it('maps the held-out mixed-sign snapshots to the new reason and not to NO_EPS', () => {
    const v4 = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
    expect(v4.entries['HKSE:00268'].reasons).toContain('NON_POSITIVE_BASE')
    expect(v4.entries['HKSE:00268'].reasons).not.toContain('NO_EPS')
  })
})
