import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SHADOW_BATCH, SHADOW_POLICY_HASH, US8_B2_COMPONENTS_OUT, US8_EQUITY_COMPONENTS, buildUs8B2ComponentsShadow } from '../../scripts/research/v4-priority-us8-b2-components-shadow.mjs'
import { POLICY_V4_HASH } from '../../src/lib/policy-constants.js'

const ledger = buildUs8B2ComponentsShadow()
const evidence = JSON.parse(readFileSync(US8_EQUITY_COMPONENTS, 'utf8'))
const bySymbol = new Map(ledger.entries.map((entry) => [entry.symbol, entry]))
const evidenceBySymbol = new Map(evidence.entries.map((entry) => [entry.symbol, entry]))
const bridge = (symbol) => bySymbol.get(symbol).b2Bridge

describe('priority US8 B2 source-component shadow', () => {
  it('reproduces the committed B2 component ledger byte for byte', () => {
    expect(JSON.stringify(ledger, null, 2) + '\n').toBe(readFileSync(US8_B2_COMPONENTS_OUT, 'utf8'))
  })

  it('keeps the update candidate-only and the public branch, policy and prior ledgers intact', () => {
    expect(ledger.candidateOnly).toBe(true)
    expect(ledger.writesPublicArtifact).toBe(false)
    expect(ledger.publicValuesChanged).toBe(false)
    expect(ledger.policyHashAtReview).toBe(SHADOW_POLICY_HASH)
    expect(SHADOW_POLICY_HASH).toBe(POLICY_V4_HASH)
    expect(POLICY_V4_HASH).toBe('04c9ce7719231358738ca61b12d69c196af325e1617569d114110a711d528be4')
    expect(SHADOW_BATCH).toBe('571bc30409ea82b41c732bbc27dc598534b3248faf6bb2a4382236b3b0960538')
    expect(JSON.parse(readFileSync('public/data/publish.json', 'utf8')).batch).toBe(SHADOW_BATCH)
    const artifact = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
    expect(artifact.coverage).toMatchObject({ valued: 929, refused: 190 })
    expect(artifact.coverage.reasons.KNOWN_FACT_ISSUE_WITHHELD).toBe(8)
    expect(readFileSync('public/data/signals.json', 'utf8')).toContain('"state": "paused"')
    expect(ledger.relatedMachinePass.counts).toEqual({ names: 8, pointEstimateReady: 0, complete: 0, bookCompleteTangiblePending: 6, incomplete: 2 })
    expect(ledger.relatedB1Shadow.counts).toEqual({ records: 8, verifiedRoutes: 8, pendingModels: 0, unresolved: 0 })
    const prior = JSON.parse(readFileSync(ledger.relatedMachinePass.file, 'utf8'))
    expect(prior.counts).toEqual(ledger.relatedMachinePass.counts)
  })

  it('applies reviewed components to three names while leaving five for the next source pass', () => {
    expect(ledger.counts).toEqual({ names: 8, sourceReviewed: 3, sourcePending: 5, complete: 1, completeWithDateDisclosure: 2, bookCompleteTangiblePending: 4, incomplete: 1, pointEstimateReady: 1 })
    expect(ledger.entries.map((entry) => entry.symbol)).toEqual(['NASDAQ:AGNC', 'NASDAQ:ARCC', 'NYSE:JXN', 'NYSE:LNC', 'NYSE:NLY', 'NYSE:RNR', 'NYSE:SYF', 'NYSE:WAL'])
    for (const entry of ledger.entries) {
      expect(entry.usedForPublication, entry.symbol).toBe(false)
      expect(entry.b1Decision, entry.symbol).toBe('verified-route')
    }
    for (const symbol of ['NASDAQ:ARCC', 'NYSE:JXN', 'NYSE:SYF']) expect(bySymbol.get(symbol).b2SourceReview.status, symbol).toBe('candidate-primary-source-reviewed')
    for (const symbol of ['NASDAQ:AGNC', 'NYSE:LNC', 'NYSE:NLY', 'NYSE:RNR', 'NYSE:WAL']) expect(bySymbol.get(symbol).b2SourceReview.status, symbol).toBe('pending-source-review')
  })

  it('recomputes the remaining gap counts faithfully', () => {
    expect(ledger.reasonCounts).toEqual({
      EPS_DILUTED_RECONCILIATION_MISMATCH: 1,
      GOODWILL_EVIDENCE_MISSING: 2,
      GOODWILL_NCI_ALLOCATION_UNVERIFIED: 3,
      INTANGIBLES_EVIDENCE_MISSING: 2,
      INTANGIBLES_NCI_ALLOCATION_UNVERIFIED: 3,
      PARENT_TOTAL_NCI_RECONCILIATION_MISMATCH: 1,
      PREFERRED_EQUITY_EVIDENCE_MISSING: 1,
      REDEEMABLENONCONTROLLINGINTEREST_CLAIM_PLACEMENT_UNVERIFIED: 1,
    })
    for (const symbol of ['NASDAQ:AGNC', 'NYSE:LNC', 'NYSE:NLY', 'NYSE:RNR', 'NYSE:WAL']) {
      expect(bridge(symbol).reasons.length, symbol).toBeGreaterThan(0)
      expect(bridge(symbol).pointEstimateReady, symbol).toBe(false)
    }
    expect(bridge('NASDAQ:AGNC')).toMatchObject({ status: 'book-complete-tangible-pending', parentCommonBookPerShare: 9.4122, parentTangibleCommonEquity: null })
    expect(bridge('NYSE:LNC')).toMatchObject({ status: 'incomplete', parentCommonEquity: null })
    expect(bridge('NYSE:NLY')).toMatchObject({ status: 'book-complete-tangible-pending', parentCommonBookPerShare: 20.2105, parentTangibleCommonEquity: null })
    expect(bridge('NYSE:RNR')).toMatchObject({ status: 'book-complete-tangible-pending', parentCommonBookPerShare: 247.0036, parentTangibleCommonEquity: null })
    expect(bridge('NYSE:WAL')).toMatchObject({ status: 'book-complete-tangible-pending', parentCommonBookPerShare: 66.9645, parentTangibleCommonEquity: null })
  })

  it('makes JXN the one candidate-complete name and leaves ARCC and SYF cover-date gated', () => {
    const jxn = bridge('NYSE:JXN')
    expect(jxn).toMatchObject({ status: 'complete', pointEstimateReady: true, parentEquity: 9953000000, preferredStock: 533000000, parentCommonEquity: 9420000000, parentCommonBookPerShare: 140.9639, parentTangibleCommonEquity: 9420000000, parentTangibleBookPerShare: 140.9639, noncontrollingInterest: 389000000 })
    expect(jxn.reasons).toEqual([])
    expect(jxn.shares).toMatchObject({ status: 'exact', count: 66825632, asOf: '2025-12-31', periodMatched: true, dateAfterPeriodEnd: false })
    expect(jxn.eps.status).toBe('reconciled')
    const arcc = bridge('NASDAQ:ARCC')
    expect(arcc).toMatchObject({ status: 'complete-with-date-disclosure', pointEstimateReady: false, parentEquity: 14318000000, preferredStock: 0, noncontrollingInterest: 0, parentCommonEquity: 14318000000, parentCommonBookPerShare: 19.9409, parentTangibleCommonEquity: 14318000000, parentTangibleBookPerShare: 19.9409, goodwillDeduction: 0, intangibleDeduction: 0 })
    expect(arcc.reasons).toEqual([])
    expect(arcc.shares).toMatchObject({ status: 'exact', count: 718022845, asOf: '2026-01-29', basis: 'cover-date-outstanding', periodMatched: false, dateAfterPeriodEnd: true })
    expect(arcc.eps.status).toBe('reconciled')
    const syf = bridge('NYSE:SYF')
    expect(syf).toMatchObject({ status: 'complete-with-date-disclosure', pointEstimateReady: false, parentEquity: 16766000000, preferredStock: 1222000000, noncontrollingInterest: 0, parentCommonEquity: 15544000000, parentCommonBookPerShare: 44.7185, goodwillDeduction: 1363000000, intangibleDeduction: 1255000000, parentTangibleCommonEquity: 12926000000, parentTangibleBookPerShare: 37.1868 })
    expect(syf.reasons).toEqual([])
    expect(syf.shares).toMatchObject({ status: 'exact', count: 347596279, asOf: '2026-01-30', basis: 'cover-date-outstanding', periodMatched: false, dateAfterPeriodEnd: true })
    expect(syf.eps.status).toBe('reconciled')
  })

  it('records the reviewed source facts without promoting the remaining names', () => {
    const arcc = evidenceBySymbol.get('NASDAQ:ARCC')
    expect(arcc.components.preferredStock.status).toBe('reported-absent')
    expect(arcc.components.noncontrollingInterest.status).toBe('reported-absent')
    expect(arcc.components.goodwill.status).toBe('reported-absent')
    expect(arcc.components.intangibles.status).toBe('reported-absent')
    expect(arcc.shareEvidence).toMatchObject({ basis: 'cover-date-outstanding', asOf: '2026-01-29', exact: true })
    const jxn = evidenceBySymbol.get('NYSE:JXN')
    expect(jxn.components.preferredStock).toMatchObject({ status: 'reported', value: 533000000 })
    expect(jxn.components.noncontrollingInterest).toMatchObject({ status: 'reported', value: 389000000 })
    expect(jxn.components.goodwill.status).toBe('reported-absent')
    expect(jxn.components.intangibles.status).toBe('reported-absent')
    expect(jxn.shareEvidence).toMatchObject({ basis: 'period-end-outstanding', asOf: '2025-12-31', exact: true })
    const syf = evidenceBySymbol.get('NYSE:SYF')
    expect(syf.components.preferredStock).toMatchObject({ status: 'reported', value: 1222000000 })
    expect(syf.components.noncontrollingInterest.status).toBe('reported-absent')
    expect(syf.shareEvidence).toMatchObject({ basis: 'cover-date-outstanding', asOf: '2026-01-30', exact: true })
    expect(evidence.pendingSymbols).toEqual(['NASDAQ:AGNC', 'NYSE:LNC', 'NYSE:NLY', 'NYSE:RNR', 'NYSE:WAL'])
    expect(bySymbol.get('NYSE:JXN').b2SourceReview.validation.expectedParentCommonEquity).toBe(9420000000)
    expect(bySymbol.get('NASDAQ:ARCC').b2SourceReview.validation.expectedNetAssetValuePerShare).toBe(19.94)
    expect(bySymbol.get('NYSE:SYF').b2SourceReview.validation.expectedTangibleCommonEquity).toBe(12926000000)
  })
})
