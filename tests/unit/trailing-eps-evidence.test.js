import { describe, expect, it } from 'vitest'
import { trailingEpsEvidence } from '../../scripts/research/trailing-eps-evidence.mjs'

const dimensions = { issuer: 'sample-issuer', accountingBasis: 'local-ifrs', consolidationBasis: 'consolidated-as-filed',
  currency: 'CAD', shareUnit: 'diluted-ordinary-share' }
const annual = { ...dimensions, start: '2024-01-01', end: '2024-12-31', filedAt: '2025-02-07',
  source: 'https://example.org/annual-filing', value: 4.2 }
const priorYtd = { ...dimensions, start: '2024-01-01', end: '2024-09-30', filedAt: '2025-10-25',
  source: 'https://example.org/interim-filing', value: 3.1 }
const currentYtd = { ...priorYtd, start: '2025-01-01', end: '2025-09-30', value: 5.8 }
const evidence = { asOf: '2025-10-25', annual, priorYtd, currentYtd }

describe('trailing diluted EPS filing evidence', () => {
  it('replaces prior-period YTD on the same basis and keeps the reporting and share units', () => {
    expect(trailingEpsEvidence(evidence)).toEqual({ status: 'indicative-trailing-eps', value: 6.9,
      periodEnd: '2025-09-30', currency: 'CAD', shareUnit: 'diluted-ordinary-share', sources: [annual.source, currentYtd.source] })
  })

  it('retains a loss that follows from the disclosed figures', () => {
    expect(trailingEpsEvidence({ ...evidence, currentYtd: { ...currentYtd, value: -2 } }).value).toBe(-0.9)
  })

  it.each([
    ['issuer', 'different-issuer'], ['accountingBasis', 'iasb-ifrs'], ['consolidationBasis', 'restated-after-merger'],
    ['currency', 'USD'], ['shareUnit', 'depositary-share'], ['shareUnit', ''],
  ])('refuses to mix %s with %s', (field, value) => {
    expect(trailingEpsEvidence({ ...evidence, annual: { ...annual, [field]: value } })).toEqual({ status: 'incompatible-eps-basis' })
  })

  it.each([
    { source: 'https://example.org/different-filing' }, { filedAt: '2025-10-24' },
    { start: '2025-07-01' }, { end: '2025-06-30' },
  ])('refuses non-comparative interim periods or filings', (changes) => {
    expect(trailingEpsEvidence({ ...evidence, currentYtd: { ...currentYtd, ...changes } })).toEqual({ status: 'incompatible-fiscal-periods' })
  })

  it.each([
    { asOf: '2025-10-24' }, { currentYtd: { ...currentYtd, end: '2025-09-31' } },
    { annual: { ...annual, value: null } }, { annual: { ...annual, value: '4.2' } },
  ])('ignores information unavailable on the valuation date or without a valid reported value', (changes) => {
    expect(trailingEpsEvidence({ ...evidence, ...changes })).toEqual({ status: 'missing-disclosed-eps' })
  })
})
