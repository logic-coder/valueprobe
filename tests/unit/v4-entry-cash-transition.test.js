import { describe, expect, it } from 'vitest'
import { bridgeOneForOneAnnualCash } from '../../scripts/research/v4-entry-cash-transition.mjs'

const financialSource = 'https://example.org/annual-filing'
const effectiveAt = '2018-12-20'
const event = { kind: 'exchange', cik: 1, effectiveAt, terms: [{ cashUSD: 0, successors: [{ cik: 2, shares: 1 }] }] }
const basis = { fromCik: 1, toCik: 2, accountingPredecessorCik: 1, effectiveAt, acquireeIncludedFrom: effectiveAt,
  financialSource, accountingSource: 'https://example.org/merger-filing', transitionPeriodEnd: '2018-12-31' }
const statements = Array.from({ length: 11 }, (_, i) => {
  const year = 2015 + i
  return { periodStart: `${year}-01-01`, periodEnd: `${year}-12-31`, availableAt: `${year + 1}-02-15`,
    source: financialSource, reportingCik: year < 2018 ? 1 : 2 }
})
const evidence = { entryAt: '2015-03-03', event, basis, statements }

describe('cash periods across a security succession', () => {
  it('selects one transition statement on the documented accounting basis', () => {
    expect(bridgeOneForOneAnnualCash(evidence)).toEqual({ status: 'continuous-reported-periods', rows: statements.slice(0, 10) })
  })

  it('requires the timing evidence even for a one-for-one exchange', () => {
    expect(bridgeOneForOneAnnualCash({ ...evidence, basis: { ...basis, accountingPredecessorCik: 2 } }).status)
      .toBe('accounting-continuity-unverified')
    const successorChange = { ...event, terms: [{ cashUSD: 0, successors: [{ cik: 2, shares: 0.8101 }] }] }
    expect(bridgeOneForOneAnnualCash({ ...evidence, event: successorChange }).status).toBe('separate-transition-periods-required')
  })

  it('refuses duplicate, overlapping and missing fiscal periods', () => {
    expect(bridgeOneForOneAnnualCash({ ...evidence, statements: [...statements, statements[3]] }).status).toBe('fiscal-gap-or-overlap')
    expect(bridgeOneForOneAnnualCash({ ...evidence, statements: statements.filter((_, index) => index !== 3) }).status).toBe('fiscal-gap-or-overlap')
  })

  it('rejects a same-year filing with the wrong issuer or accounting source', () => {
    const changed = statements.map((row, index) => index === 3 ? { ...row, reportingCik: 1 } : row)
    expect(bridgeOneForOneAnnualCash({ ...evidence, statements: changed }).status).toBe('transition-statement-unverified')
  })
})
