import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildShadowLedger, SHADOW_BATCH, SHADOW_OUT, SHADOW_POLICY_HASH } from '../../scripts/research/v4-b1-b2-shadow.mjs'
import { POLICY_V4_HASH } from '../../src/lib/policy-constants.js'

const ledger = buildShadowLedger()
const bySymbol = new Map(ledger.b2.entries.map((entry) => [entry.symbol, entry]))
const b1BySymbol = new Map(ledger.b1.entries.map((entry) => [entry.symbol, entry]))

describe('B1/B2 candidate shadow ledger', () => {
  it('reproduces the committed shadow ledger byte for byte', () => {
    expect(JSON.stringify(ledger, null, 2) + '\n').toBe(readFileSync(SHADOW_OUT, 'utf8'))
  })

  it('records a candidate-only layer and keeps the v4 policy, batch and public coverage frozen', () => {
    expect(ledger.candidateOnly).toBe(true)
    expect(ledger.writesPublicArtifact).toBe(false)
    expect(ledger.publicValuesChanged).toBe(false)
    expect(ledger.policyHashAtReview).toBe(SHADOW_POLICY_HASH)
    expect(SHADOW_POLICY_HASH).toBe(POLICY_V4_HASH)
    expect(POLICY_V4_HASH).toBe('04c9ce7719231358738ca61b12d69c196af325e1617569d114110a711d528be4')
    const publish = JSON.parse(readFileSync('public/data/publish.json', 'utf8'))
    expect(SHADOW_BATCH).toBe(publish.batch)
    expect(SHADOW_BATCH).toBe('571bc30409ea82b41c732bbc27dc598534b3248faf6bb2a4382236b3b0960538')
    const artifact = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
    expect(artifact.coverage.valued).toBe(929)
    expect(artifact.coverage.refused).toBe(190)
    expect(artifact.coverage.reasons.KNOWN_FACT_ISSUE_WITHHELD).toBe(8)
    expect(readFileSync('public/data/signals.json', 'utf8')).toContain('"state": "paused"')
    const policyArtifact = readFileSync('scripts/lib/policy-artifact.mjs', 'utf8')
    for (const name of ['issuerRouteEvidence', 'issuerRouteResolution', 'equityBridge']) expect(policyArtifact).not.toContain(name)
  })

  it('keeps the B1 candidate decisions and identity controls as reviewed', () => {
    expect(ledger.b1.counts).toEqual({ verifiedRoutes: 8, pendingModels: 3 })
    for (const symbol of ['NASDAQ:BPOP', 'NASDAQ:WTFC', 'NYSE:RJF', 'NASDAQ:UBSI', 'NASDAQ:IBKR']) {
      expect(b1BySymbol.get(symbol), symbol).toMatchObject({ decision: 'verified-route', route: 'residual-income', financial: true, modelApplicability: 'verified' })
    }
    expect(b1BySymbol.get('NYSE:ELV')).toMatchObject({ decision: 'pending-model', route: 'residual-income', financial: true, modelApplicability: 'pending' })
    for (const symbol of ['NYSE:VICI', 'NYSE:ELS']) expect(b1BySymbol.get(symbol), symbol).toMatchObject({ decision: 'pending-model', route: null, financial: false, modelApplicability: 'pending' })
    for (const symbol of ['NASDAQ:CME', 'NASDAQ:TW', 'NYSE:TPL']) expect(b1BySymbol.get(symbol), symbol).toMatchObject({ decision: 'verified-route', route: 'owner-funding-consistent', financial: false })
    expect(ledger.b1.identityControls.map((row) => [row.symbol, row.decision])).toEqual([
      ['NYSE:BEP', 'identity-conflict'],
      ['NYSE:SYY', 'identity-conflict'],
      ['NYSE:AES', 'identity-unavailable'],
      ['NASDAQ:TECH', 'identity-unavailable'],
    ])
  })

  it('lists all residual-route candidates as shadow-only and none as point-estimate ready', () => {
    expect(ledger.b2.counts).toEqual({ residualRouteCandidates: 5, bookCompleteTangiblePending: 4, incomplete: 1, pointEstimateReady: 0 })
    for (const entry of ledger.b2.entries) {
      expect(entry.usedForPublication, entry.symbol).toBe(false)
      expect(entry.bridge.pointEstimateReady, entry.symbol).toBe(false)
    }
    expect(bySymbol.get('NASDAQ:WTFC').bridge.status).toBe('incomplete')
    for (const symbol of ['NASDAQ:BPOP', 'NYSE:RJF', 'NASDAQ:UBSI', 'NASDAQ:IBKR']) expect(bySymbol.get(symbol).bridge.status, symbol).toBe('book-complete-tangible-pending')
  })

  it('records the bank equity bridge gaps without promoting a formal input', () => {
    const bpop = bySymbol.get('NASDAQ:BPOP').bridge
    expect(bpop).toMatchObject({ periodEnd: '2025-12-31', parentEquity: 6_249_079_000, preferredStock: 22_143_000, parentCommonEquity: 6_226_936_000, parentCommonBookPerShare: 94.7504, pointEstimateReady: false })
    expect(bpop.reasons).toEqual(expect.arrayContaining(['GOODWILL_NCI_ALLOCATION_UNVERIFIED', 'INTANGIBLES_NCI_ALLOCATION_UNVERIFIED']))
    expect(bpop.shares).toMatchObject({ status: 'exact', count: 65_719_385, asOf: '2025-12-31' })
    const wtfc = bySymbol.get('NASDAQ:WTFC').bridge
    expect(wtfc).toMatchObject({ periodEnd: '2025-12-31', parentEquity: 7_258_715_000, preferredStock: null, parentCommonEquity: null, pointEstimateReady: false })
    expect(wtfc.reasons).toContain('PREFERRED_EQUITY_EVIDENCE_MISSING')
    const rjf = bySymbol.get('NYSE:RJF').bridge
    expect(rjf).toMatchObject({ periodEnd: '2026-09-30', parentEquity: 13_128_000_000, preferredStock: 0, parentCommonEquity: 13_128_000_000, parentCommonBookPerShare: 68.3717, pointEstimateReady: false })
    expect(rjf.reconciliation).toMatchObject({ difference: 0, status: 'reconciled' })
    expect(rjf.shares).toMatchObject({ status: 'exact', count: 192_009_147, asOf: '2026-09-30' })
    expect(rjf.eps.status).toBe('reconciled')
    const ubsi = bySymbol.get('NASDAQ:UBSI').bridge
    expect(ubsi).toMatchObject({ periodEnd: '2025-12-31', parentEquity: 5_495_983_000, preferredStock: 0, parentCommonEquity: 5_495_983_000, parentCommonBookPerShare: 39.4205, pointEstimateReady: false })
    expect(ubsi.reasons).toContain('INTANGIBLES_EVIDENCE_MISSING')
    expect(ubsi.shares).toMatchObject({ asOf: '2026-01-31', basis: 'cover-date-outstanding', count: 139_419_485, dateAfterPeriodEnd: true })
  })

  it('keeps the IBKR first-filed parent-common result, unresolved tangible book and LLC evidence', () => {
    const ibkr = bySymbol.get('NASDAQ:IBKR')
    const bridge = ibkr.bridge
    expect(bridge).toMatchObject({ periodEnd: '2025-12-31', parentEquity: 5_363_000_000, totalEquity: 20_472_000_000, noncontrollingInterest: 15_109_000_000, parentCommonEquity: 5_363_000_000, parentCommonBookPerShare: 12.0398, parentTangibleCommonEquity: null, parentTangibleBookPerShare: null, pointEstimateReady: false, tangibleStatus: 'pending-source-scope' })
    expect(bridge.reconciliation).toMatchObject({ difference: 0, status: 'reconciled' })
    expect(bridge.shares).toMatchObject({ count: 445_439_858, asOf: '2026-02-23', status: 'exact', dateAfterPeriodEnd: true })
    expect(bridge.shares.split).toMatchObject({ factor: 4, applied: false })
    expect(bridge.tangibleRange).toMatchObject({ lowPerShare: 11.923, highPerShare: 12.0398 })
    expect(bridge.eps).toMatchObject({ status: 'reconciled', calculatedBasicEps: 2.2316, calculatedDilutedEps: 2.2169 })
    expect(ledger.b2.ibkrRegression).toMatchObject({ oldValue: 33.88, oldValuationPath: 'residual-income', oldTangibleBook: 46.0055, reconstructedTangibleBook: 46.0055, parentCommonBookPerShare: 12.0398, parentTangibleBookPerShare: null, pointEstimateReady: false })
    expect(ibkr.exchangeRightsAndLlc).toMatchObject({ totalMembershipInterests: 1_696_350_241, holdingsMembershipInterests: 1_250_737_416, outstandingCompanyCommonShares: 445_439_858, sameDateParentUnitAndCompanyShareReconciliation: false, notForPointEstimate: true })
    expect(ibkr.exchangeRightsAndLlc.computed.fullEconomicBookPerLlcUnitDiagnostic).toBeCloseTo(12.0683, 4)
    expect(ibkr.fullEconomicFlowPairing.pairedWeightedAverageTotalMembershipUnits).toBeNull()
  })

  it('records why the other B1 candidates or identity controls were not bridged', () => {
    const reasons = new Map(ledger.b2.notComputed.map((row) => [row.symbol, row.reason]))
    expect(reasons.get('NYSE:ELV')).toBe('B1_MODEL_APPLICABILITY_PENDING')
    expect(reasons.get('NYSE:VICI')).toBe('B1_INDUSTRY_MODEL_PENDING')
    expect(reasons.get('NYSE:ELS')).toBe('B1_INDUSTRY_MODEL_PENDING')
    for (const symbol of ['NASDAQ:CME', 'NASDAQ:TW', 'NYSE:TPL']) expect(reasons.get(symbol), symbol).toBe('B1_VERIFIED_OWNER_ROUTE_NOT_RESIDUAL_INCOME')
    for (const symbol of ['NYSE:BEP', 'NYSE:SYY', 'NYSE:AES', 'NASDAQ:TECH']) expect(reasons.get(symbol), symbol).toBe('B1_IDENTITY_NOT_VERIFIED')
  })
})
