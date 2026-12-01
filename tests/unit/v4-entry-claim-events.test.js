import { describe, expect, it } from 'vitest'
import { traceEntryClaim } from '../../scripts/research/v4-entry-claim-events.mjs'

const source = 'https://www.sec.gov/Archives/edgar/data/1/sample/statement.htm'
const entry = { cik: 1, entryAt: '2015-03-03', through: '2025-03-03', discountRatePct: 10 }
const split = { id: 'distribution', cik: 1, effectiveAt: '2015-06-01', recordAt: '2015-05-20', kind: 'spin-off', source,
  terms: [{ id: 'ordinary', cashUSD: 0, successors: [{ cik: 2, shares: 0.125 }] }] }
const sale = { id: 'buyout', cik: 2, effectiveAt: '2016-12-06', kind: 'exchange', source,
  terms: [{ id: 'ordinary', cashUSD: 14, successors: [] }] }

describe('replaying terms of reviewed entry-share transactions', () => {
  it('continues the parent claim and pays once when the distributed claim is extinguished', () => {
    const [path] = traceEntryClaim({ ...entry, events: [split, sale] })
    expect(path.sharesAfterReviewedEvents).toEqual([{ cik: 1, shares: 1 }])
    expect(path.cashEvents).toMatchObject([{ event: sale.id, amountUSD: 1.75 }])
    expect(path.cashEntitlementsPresentValueUSD).toBeLessThan(1.75)
  })

  it('traces each consideration election independently', () => {
    const exchange = { ...sale, id: 'election', cik: 1, terms: [
      { id: 'default', cashUSD: 100, successors: [{ cik: 3, shares: 0.48908178 }] },
      { id: 'elected', cashUSD: 115, successors: [{ cik: 3, shares: 0.41249604 }] },
    ] }
    const [a, b] = traceEntryClaim({ ...entry, events: [exchange] })
    expect(a.choices).toEqual({ election: 'default' })
    expect(b.choices).toEqual({ election: 'elected' })
    expect(a.sharesAfterReviewedEvents).toEqual([{ cik: 3, shares: 0.48908178 }])
    expect(b.sharesAfterReviewedEvents).toEqual([{ cik: 3, shares: 0.41249604 }])
    expect(a.cashEvents[0].amountUSD).toBe(100)
    expect(b.cashEvents[0].amountUSD).toBe(115)
  })

  it('keeps a declared cash entitlement pending until payment even after the stock is cancelled', () => {
    const closing = { ...sale, cik: 1, effectiveAt: '2025-05-20' }
    const dividend = { ...sale, cik: 1, id: 'cash-dividend', kind: 'distribution', effectiveAt: '2025-05-19', cashAt: '2025-05-27' }
    const events = [dividend, closing]
    const [atDecade] = traceEntryClaim({ ...entry, events })
    expect(atDecade.cashEvents).toEqual([])
    expect(atDecade.sharesAfterReviewedEvents).toEqual([{ cik: 1, shares: 1 }])
    const [afterClosing] = traceEntryClaim({ ...entry, through: '2025-05-20', events })
    expect(afterClosing.sharesAfterReviewedEvents).toEqual([])
    expect(afterClosing.cashEvents).toMatchObject([{ event: closing.id, amountUSD: 14 }])
    expect(afterClosing.outstandingCashEntitlements).toMatchObject([{ event: dividend.id, amountUSD: 14 }])
  })

  it('rejects unexplained ownership and repeated events', () => {
    expect(() => traceEntryClaim({ ...entry, events: [sale] })).toThrow(/No continuing claim/)
    expect(() => traceEntryClaim({ ...entry, events: [split, sale, sale] })).toThrow()
    expect(() => traceEntryClaim({ ...entry, events: [{ ...split, recordAt: '2015-03-02' }] })).toThrow(/record date/)
  })
})
