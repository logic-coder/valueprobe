import { describe, expect, it } from 'vitest'
import { statementRouteProof } from '../../scripts/research/v4-route-proof.mjs'

const fact = (val, extra = {}) => ({ val, start: '2014-01-01', end: '2014-12-31', filed: '2015-02-01', accn: '0000000000-15-000001', form: '10-K', ...extra })
const entry = (sic, extra = {}) => ({
  sic, form: '10-K', filing: { accession: '0000000000-15-000001', filed: '2015-02-01', periodEnd: '2014-12-31' }, ...extra,
})
const pack = (concepts) => ({ facts: { 'us-gaap': concepts } })

describe('statement route proof', () => {
  it('proves an operating route only from the same filing period', () => {
    const raw = pack({ OperatingIncomeLoss: { units: { USD: [fact(100)] } } })
    expect(statementRouteProof(entry(2834), raw, '2015-12-31')).toMatchObject({ kind: 'operating-company', sic: 2834 })
    expect(statementRouteProof(entry(8093), raw, '2015-12-31')).toMatchObject({ kind: 'operating-company', sic: 8093 })
    expect(statementRouteProof(entry(2834), raw, '2015-01-31')).toBeNull()
    const restated = pack({ OperatingIncomeLoss: { units: { USD: [fact(100), fact(200, { accn: 'other' })] } } })
    expect(statementRouteProof(entry(2834), restated, '2015-12-31')).toMatchObject({ kind: 'operating-company' })
  })
  it('proves bank and insurance routes with their own statement evidence', () => {
    expect(statementRouteProof(entry(6022), pack({ Deposits: { units: { USD: [fact(500, { start: null })] } } }), '2015-12-31'))
      .toMatchObject({ kind: 'depository-bank' })
    expect(statementRouteProof(entry(6331), pack({ LiabilityForClaimsAndClaimsAdjustmentExpense: { units: { USD: [fact(300, { start: null })] } } }), '2015-12-31'))
      .toMatchObject({ kind: 'insurance-carrier' })
    expect(statementRouteProof(entry(6022), pack({ Deposits: { units: { USD: [fact(0, { start: null })] } } }), '2015-12-31')).toBeNull()
    expect(statementRouteProof(entry(6035), pack({ DepositsDomestic: { units: { USD: [fact(500, { start: null })] } } }), '2015-12-31'))
      .toMatchObject({ kind: 'depository-bank' })
    expect(statementRouteProof(entry(6211), pack({ BrokerageCommissionsRevenue: { units: { USD: [fact(50)] } } }), '2015-12-31'))
      .toMatchObject({ kind: 'broker-dealer' })
  })
  it('leaves unproved SIC groups unverified', () => {
    expect(statementRouteProof(entry(6411), pack({ Revenues: { units: { USD: [fact(100)] } } }), '2015-12-31')).toBeNull()
    expect(statementRouteProof(entry(2834), pack({}), '2015-12-31')).toBeNull()
  })
  it('accepts the latest annual comparative in the same filing', () => {
    const raw = pack({ OperatingIncomeLoss: { units: { USD: [fact(100, { start: '2013-01-01', end: '2013-12-31' })] } } })
    expect(statementRouteProof(entry(2834), raw, '2015-12-31')).toMatchObject({ kind: 'operating-company' })
  })
  it('routes equity and mortgage REITs from their own statement evidence', () => {
    expect(statementRouteProof(entry(6798), pack({ OperatingIncomeLoss: { units: { USD: [fact(100)] } } }), '2015-12-31'))
      .toMatchObject({ kind: 'reit-equity', financial: false })
    expect(statementRouteProof(entry(6798), pack({ MortgageBackedSecuritiesAvailableForSaleFairValueDisclosure: { units: { USD: [fact(900, { start: null })] } } }), '2015-12-31'))
      .toMatchObject({ kind: 'mortgage-reit', financial: true })
  })
})
