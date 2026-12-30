import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ISSUER_ROUTE_EVIDENCE_SYMBOLS, issuerRouteEvidence } from '../../src/config/issuerRouteEvidence.js'
import { resolveAllCandidateRoutes, resolveIssuerRoute, ROUTE_DECISION, screeningCategory } from '../../src/lib/issuerRouteResolution.js'
import { POLICY_V4_HASH } from '../../src/lib/policy-constants.js'

const scan = JSON.parse(readFileSync('docs/evidence/v4-semantic-risk-scan-1119-2026-12-30.json', 'utf8'))
const scanBySymbol = new Map(scan.rows.map((row) => [row.symbol, row]))
const identityFor = (symbol) => {
  const row = scanBySymbol.get(symbol)
  if (!row) return { currentCik: '0000000001', snapshotCik: '0000000001', currentTicker: symbol.split(':')[1], currentName: symbol, snapshotName: symbol }
  return {
    currentCik: row.sec.cik, snapshotCik: row.sec.snapshotIssuerCik,
    currentTicker: row.sec.cik ? symbol.split(':')[1] : null,
    currentName: row.sec.secName, snapshotName: row.name,
  }
}
const resolveFor = (symbol, extra = {}) => resolveIssuerRoute({
  symbol, identity: identityFor(symbol), decisionDate: '2026-12-30',
  screening: { sic: scanBySymbol.get(symbol)?.sec?.sic ?? null, sicDescription: scanBySymbol.get(symbol)?.sec?.sicDescription ?? null },
  ...extra,
})
const dateBefore = (date) => new Date(Date.parse(date + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10)
const base = issuerRouteEvidence('NASDAQ:BPOP')
const baseIdentity = identityFor('NASDAQ:BPOP')
const filingOnly = (record) => ({ ...record, sources: record.sources.filter((source) => source.type === 'sec-filing') })

describe('B1 issuer route evidence and resolver (candidate/shadow layer)', () => {
  it('keeps the current v4 policy hash and does not include the candidate modules in the hashed policy set', () => {
    expect(POLICY_V4_HASH).toBe('04c9ce7719231358738ca61b12d69c196af325e1617569d114110a711d528be4')
    const policyArtifact = readFileSync('scripts/lib/policy-artifact.mjs', 'utf8')
    expect(policyArtifact).not.toContain('issuerRouteEvidence')
    expect(policyArtifact).not.toContain('equityBridge')
  })

  it('contains eleven direct primary-source records with separate identity, business, model and source fields', () => {
    expect(ISSUER_ROUTE_EVIDENCE_SYMBOLS).toEqual([
      'NASDAQ:BPOP', 'NASDAQ:WTFC', 'NYSE:RJF', 'NASDAQ:UBSI', 'NASDAQ:IBKR',
      'NYSE:ELV', 'NYSE:VICI', 'NYSE:ELS', 'NASDAQ:CME', 'NASDAQ:TW', 'NYSE:TPL',
    ])
    for (const symbol of ISSUER_ROUTE_EVIDENCE_SYMBOLS) {
      const record = issuerRouteEvidence(symbol)
      expect(record.symbol, symbol).toBe(symbol)
      expect(record.id, symbol).toMatch(/^B1-/)
      expect(record.issuer.length, symbol).toBeGreaterThan(3)
      expect(record.cik, symbol).toMatch(/^\d{10}$/)
      expect(record.ticker, symbol).toBe(symbol.split(':')[1])
      expect(record.availableAt, symbol).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(typeof record.business.financial, symbol).toBe('boolean')
      expect(record.business.category.length, symbol).toBeGreaterThan(3)
      expect(record.business.description.length, symbol).toBeGreaterThan(30)
      expect(['residual-income', 'owner-funding-consistent', 'industry-model-pending'], symbol).toContain(record.model.route)
      expect(['verified', 'pending'], symbol).toContain(record.model.applicability)
      expect(record.model.rationale.length, symbol).toBeGreaterThan(20)
      const filings = record.sources.filter((source) => source.type === 'sec-filing')
      const submissions = record.sources.filter((source) => source.type === 'sec-submissions')
      expect(filings.length, symbol).toBeGreaterThan(0)
      expect(submissions.length, symbol).toBe(1)
      const cikNumber = String(Number(record.cik))
      expect(submissions[0].url, symbol).toBe('https://data.sec.gov/submissions/CIK' + record.cik + '.json')
      for (const source of filings) {
        expect(source.url, symbol).toMatch(/^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\//)
        expect(source.url, symbol).toContain('/' + cikNumber + '/')
        expect(source.url, symbol).toContain(source.accession.replace(/-/g, ''))
        expect(source.filedAt, symbol).toMatch(/^\d{4}-\d{2}-\d{2}$/)
        expect(source.periodEnd, symbol).toMatch(/^\d{4}-\d{2}-\d{2}$/)
        expect(source.excerpt.length, symbol).toBeGreaterThan(80)
      }
      expect(filings.map((source) => source.filedAt).sort().at(-1), symbol).toBe(record.availableAt)
    }
  })

  it('uses the original IBKR 10-K for first-filed evidence, not the controls-only 10-K/A', () => {
    const record = issuerRouteEvidence('NASDAQ:IBKR')
    const filings = record.sources.filter((source) => source.type === 'sec-filing')
    expect(filings).toHaveLength(1)
    expect(filings[0]).toMatchObject({ form: '10-K', accession: '0001381197-26-000062', filedAt: '2026-02-27', periodEnd: '2025-12-31' })
    expect(record.availableAt).toBe('2026-02-27')
    const later = resolveIssuerRoute({ symbol: 'NASDAQ:IBKR', identity: identityFor('NASDAQ:IBKR'), decisionDate: '2026-03-31' })
    expect(later.decision).toBe(ROUTE_DECISION.VERIFIED)
    expect(later.evidence.sources.map((source) => source.accession)).not.toContain('0001381197-26-000072')
  })

  it('resolves the five banks/brokers to residual-income and CME/TW/TPL to owner routes, while ELV/VICI/ELS stay pending', () => {
    const identities = Object.fromEntries(ISSUER_ROUTE_EVIDENCE_SYMBOLS.map((symbol) => [symbol, identityFor(symbol)]))
    const screening = Object.fromEntries(ISSUER_ROUTE_EVIDENCE_SYMBOLS.map((symbol) => [symbol, { sic: scanBySymbol.get(symbol).sec.sic, sicDescription: scanBySymbol.get(symbol).sec.sicDescription }]))
    const results = resolveAllCandidateRoutes(identities, '2026-12-30', screening)
    const bySymbol = new Map(results.map((row) => [row.symbol, row]))
    for (const symbol of ['NASDAQ:BPOP', 'NASDAQ:WTFC', 'NYSE:RJF', 'NASDAQ:UBSI', 'NASDAQ:IBKR']) {
      expect(bySymbol.get(symbol), symbol).toMatchObject({ decision: ROUTE_DECISION.VERIFIED, resolved: true, pointEstimateAllowed: true, route: 'residual-income', financial: true, modelApplicability: 'verified' })
    }
    expect(bySymbol.get('NYSE:ELV')).toMatchObject({ decision: ROUTE_DECISION.PENDING, resolved: false, pointEstimateAllowed: false, route: 'residual-income', financial: true, modelApplicability: 'pending' })
    for (const symbol of ['NYSE:VICI', 'NYSE:ELS']) {
      expect(bySymbol.get(symbol), symbol).toMatchObject({ decision: ROUTE_DECISION.PENDING, resolved: false, pointEstimateAllowed: false, route: null, financial: false, modelApplicability: 'pending' })
    }
    for (const symbol of ['NASDAQ:CME', 'NASDAQ:TW', 'NYSE:TPL']) {
      expect(bySymbol.get(symbol), symbol).toMatchObject({ decision: ROUTE_DECISION.VERIFIED, resolved: true, pointEstimateAllowed: true, route: 'owner-funding-consistent', financial: false, modelApplicability: 'verified' })
    }
    expect(results.filter((row) => row.decision === ROUTE_DECISION.VERIFIED)).toHaveLength(8)
    expect(results.filter((row) => row.decision === ROUTE_DECISION.PENDING)).toHaveLength(3)
    for (const row of results) expect(row.screening.usedForDecision, row.symbol).toBe(false)
  })

  it('does not verify a route before its primary evidence is available and uses the available date inclusively', () => {
    for (const symbol of ['NASDAQ:BPOP', 'NASDAQ:IBKR', 'NYSE:ELV']) {
      const record = issuerRouteEvidence(symbol)
      const before = resolveFor(symbol, { decisionDate: dateBefore(record.availableAt) })
      expect(before.decision, symbol).toBe(ROUTE_DECISION.UNRESOLVED)
      expect(before.reasons, symbol).toContain('NO_AVAILABLE_PRIMARY_EVIDENCE')
      expect(before.pointEstimateAllowed, symbol).toBe(false)
      const at = resolveFor(symbol, { decisionDate: record.availableAt })
      expect(at.decision, symbol).toBe(symbol === 'NYSE:ELV' ? ROUTE_DECISION.PENDING : ROUTE_DECISION.VERIFIED)
    }
  })

  it('marks changed or missing SEC issuers as identity conflicts and does not verify them', () => {
    for (const symbol of ['NYSE:BEP', 'NYSE:SYY']) {
      const row = resolveFor(symbol)
      expect(row.decision, symbol).toBe(ROUTE_DECISION.IDENTITY_CONFLICT)
      expect(row.pointEstimateAllowed, symbol).toBe(false)
      expect(row.reasons, symbol).toContain('SEC_ISSUER_CIK_CHANGED')
    }
    for (const symbol of ['NYSE:AES', 'NASDAQ:TECH']) {
      const row = resolveFor(symbol)
      expect(row.decision, symbol).toBe(ROUTE_DECISION.IDENTITY_UNAVAILABLE)
      expect(row.pointEstimateAllowed, symbol).toBe(false)
      expect(row.reasons, symbol).toContain('CURRENT_SEC_TICKER_UNMAPPED')
    }
    expect(issuerRouteEvidence('NYSE:BEP')).toBeNull()
    expect(resolveFor('NASDAQ:BPOP', { identity: { currentCik: '0000000001', currentTicker: 'BPOP' } }).decision).toBe(ROUTE_DECISION.IDENTITY_CONFLICT)
    expect(resolveFor('NASDAQ:BPOP', { identity: {} }).decision).toBe(ROUTE_DECISION.IDENTITY_UNAVAILABLE)
  })

  it('does not let a different ticker or security class inherit the common-stock route', () => {
    const row = resolveFor('NASDAQ:BPOP', { identity: { ...baseIdentity, currentTicker: 'BPOPO' } })
    expect(row.decision).toBe(ROUTE_DECISION.SECURITY_UNVERIFIED)
    expect(row.pointEstimateAllowed).toBe(false)
    expect(row.reasons).toContain('CURRENT_TICKER_NOT_COVERED_BY_PRIMARY_EVIDENCE')
  })

  it('flags same-date evidence conflicts and records earlier superseded routes without using them as current', () => {
    const duplicate = { ...base, id: 'B1-BPOP-same-date-other-model', business: { ...base.business, financial: false }, model: { ...base.model, route: 'owner-funding-consistent', applicability: 'verified' } }
    const conflict = resolveFor('NASDAQ:BPOP', { records: [base, duplicate] })
    expect(conflict.decision).toBe(ROUTE_DECISION.EVIDENCE_CONFLICT)
    expect(conflict.pointEstimateAllowed).toBe(false)
    expect(conflict.reasons).toContain('PRIMARY_EVIDENCE_CONFLICT')
    expect(new Set(conflict.conflicts)).toEqual(new Set([base.id, duplicate.id]))
    const earlier = { ...base, id: 'B1-BPOP-earlier-owner-route', availableAt: '2025-01-01', model: { ...base.model, route: 'owner-funding-consistent', applicability: 'verified' }, sources: base.sources.map((source) => ({ ...source, filedAt: '2025-01-01' })) }
    const superseded = resolveFor('NASDAQ:BPOP', { records: [earlier, base] })
    expect(superseded.decision).toBe(ROUTE_DECISION.VERIFIED)
    expect(superseded.route).toBe('residual-income')
    expect(superseded.conflicts).toEqual(['B1-BPOP-earlier-owner-route'])
  })

  it('treats screening fields and third-party evidence as leads only', () => {
    expect(screeningCategory(6022)).toBe('bank-credit')
    expect(screeningCategory(6211)).toBe('broker-dealer-asset-manager')
    expect(screeningCategory(6324)).toBe('insurance-carrier')
    expect(screeningCategory(6411)).toBe('insurance-agency')
    expect(screeningCategory(6798)).toBe('reit')
    expect(screeningCategory(6500)).toBeNull()
    expect(screeningCategory(undefined)).toBeNull()
    for (const [symbol, sic, category] of [['NYSE:AON', '6411', 'insurance-agency'], ['NYSE:MRSH', '6411', 'insurance-agency'], ['NYSE:L', '6311', 'insurance-carrier'], ['NYSE:MTG', '6798', 'reit'], ['NYSE:EQIX', '6798', 'reit']]) {
      const row = resolveFor(symbol, { screening: { sic } })
      expect(row.decision, symbol).toBe(ROUTE_DECISION.UNRESOLVED)
      expect(row.pointEstimateAllowed, symbol).toBe(false)
      expect(row.reasons, symbol).toEqual(expect.arrayContaining(['NO_AVAILABLE_PRIMARY_EVIDENCE', 'FINANCIAL_SIC_SCREENING_ONLY']))
      expect(row.screening.usedForDecision, symbol).toBe(false)
      expect(screeningCategory(sic), symbol).toBe(category)
    }
    const submissionsOnly = resolveFor('NASDAQ:BPOP', { records: [{ ...base, sources: base.sources.filter((source) => source.type === 'sec-submissions') }] })
    expect(submissionsOnly.decision).toBe(ROUTE_DECISION.SCREENING_ONLY)
    expect(submissionsOnly.pointEstimateAllowed).toBe(false)
    const thirdParty = resolveFor('NASDAQ:BPOP', { records: [{ ...base, sources: [{ type: 'third-party', excerpt: 'A data vendor describes the company as a bank.' }] }] })
    expect(thirdParty.decision).toBe(ROUTE_DECISION.SCREENING_ONLY)
    expect(thirdParty.evidence.tier).toBe('third-party')
  })

  it('requires business evidence and rejects a financial business on the owner route as a high-confidence conflict', () => {
    const noBusiness = resolveFor('NASDAQ:BPOP', { records: [{ ...filingOnly(base), business: undefined }] })
    expect(noBusiness.decision).toBe(ROUTE_DECISION.UNRESOLVED)
    expect(noBusiness.reasons).toContain('BUSINESS_EVIDENCE_INCOMPLETE')
    const misclassified = resolveFor('NASDAQ:BPOP', { records: [filingOnly({ ...base, business: { ...base.business, financial: true }, model: { ...base.model, route: 'owner-funding-consistent', applicability: 'verified' } })] })
    expect(misclassified.decision).toBe(ROUTE_DECISION.UNRESOLVED)
    expect(misclassified.pointEstimateAllowed).toBe(false)
    expect(misclassified.reasons).toContain('FINANCIAL_BUSINESS_OWNER_MODEL_CONFLICT')
  })
})
