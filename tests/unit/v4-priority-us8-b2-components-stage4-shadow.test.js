import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SHADOW_BATCH, SHADOW_POLICY_HASH, US8_B2_STAGE4_OUT, US8_STAGE4_COMPONENTS, buildUs8B2Stage4Shadow } from '../../scripts/research/v4-priority-us8-b2-components-stage4-shadow.mjs'
import { POLICY_V4_HASH } from '../../src/lib/policy-constants.js'

const ledger = buildUs8B2Stage4Shadow()
const evidence = JSON.parse(readFileSync(US8_STAGE4_COMPONENTS, 'utf8'))
const prior = JSON.parse(readFileSync('docs/evidence/v4-priority-us8-b2-components-stage3-shadow-2026-12-30.json', 'utf8'))
const bySymbol = new Map(ledger.entries.map((entry) => [entry.symbol, entry]))
const priorBySymbol = new Map(prior.entries.map((entry) => [entry.symbol, entry]))
const bridge = (symbol) => bySymbol.get(symbol).b2Bridge
const reviewed = (symbol) => evidence.entries.find((entry) => entry.symbol === symbol)

describe('priority US8 B2 component stage 4 (WAL and RNR source overrides)', () => {
  it('reproduces the committed stage-4 ledger byte for byte', () => {
    expect(JSON.stringify(ledger, null, 2) + '\n').toBe(readFileSync(US8_B2_STAGE4_OUT, 'utf8'))
  })

  it('keeps the stage candidate-only, the public fingerprint fixed and the prior stage intact', () => {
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
    expect(ledger.counts).toEqual({ names: 8, sourceReviewed: 8, sourcePending: 0, complete: 4, completeWithDateDisclosure: 3, bookCompleteTangiblePending: 1, incomplete: 0, pointEstimateReady: 4 })
    expect(ledger.reasonCounts).toEqual({ GOODWILL_NCI_ALLOCATION_UNVERIFIED: 1, INTANGIBLES_NCI_ALLOCATION_UNVERIFIED: 1 })
    expect(ledger.relatedPreviousComponentStage.counts).toEqual(prior.counts)
    expect(prior.counts).toEqual({ names: 8, sourceReviewed: 8, sourcePending: 0, complete: 4, completeWithDateDisclosure: 3, bookCompleteTangiblePending: 1, incomplete: 0, pointEstimateReady: 3 })
    for (const entry of ledger.entries) {
      expect(entry.usedForPublication, entry.symbol).toBe(false)
      expect(entry.b2SourceReview.status, entry.symbol).toBe('candidate-primary-source-reviewed')
      expect(entry.b1Decision, entry.symbol).toBe('verified-route')
    }
  })

  it('makes WAL complete and point-ready from reviewed 0.1m statement-of-equity balances', () => {
    const wal = bridge('NYSE:WAL')
    expect(wal).toMatchObject({
      status: 'complete', pointEstimateReady: true, parentEquity: 7652600000, totalEquity: 7945900000, noncontrollingInterest: 293300000, preferredStock: 294500000,
      parentCommonEquity: 7358100000, parentCommonBookPerShare: 67.1915, goodwillDeduction: 527000000, intangibleDeduction: 122000000,
      parentTangibleCommonEquity: 6709100000, parentTangibleBookPerShare: 61.2651,
      reconciliation: { totalEquity: 7945900000, parentEquity: 7652600000, noncontrollingInterest: 293300000, difference: 0, status: 'reconciled' },
    })
    expect(wal.reasons).toEqual([])
    expect(wal.eps.status).toBe('reconciled')
    expect(wal.shares).toMatchObject({ status: 'exact', count: 109509381, basis: 'period-end-outstanding', asOf: '2025-12-31', periodMatched: true })
    expect(wal.facts.parentEquity.value).toBe(7653000000)
    expect(wal.facts.totalEquity.value).toBe(7945900000)
    expect(wal.facts.nci.value).toBe(293000000)
    expect(bySymbol.get('NYSE:WAL').b2SourceReview).toMatchObject({ reviewedAt: '2026-12-31', sourceOverridesApplied: true })
    expect(bySymbol.get('NYSE:WAL').gapReasons).toEqual([])
    const walEvidence = reviewed('NYSE:WAL')
    expect(walEvidence.components.parentEquity).toMatchObject({ value: 7652600000, source: { accession: '0001628280-26-010336', form: '10-K' } })
    expect(walEvidence.components.totalEquity.value).toBe(7945900000)
    expect(walEvidence.components.noncontrollingInterest.value).toBe(293300000)
    expect(walEvidence.components.preferredStock.value).toBe(294500000)
    expect(walEvidence.components.parentEquity.source.excerpt).toContain('$ 294.5')
    expect(walEvidence.components.parentEquity.source.excerpt).toContain('$ 7,945.9')
    expect(walEvidence.openQuestions).toEqual([])
  })

  it('consumes RNR redeemable NCI placement and participating-share EPS allocation but keeps the NCI allocation gaps', () => {
    const rnr = bridge('NYSE:RNR')
    expect(rnr).toMatchObject({ status: 'book-complete-tangible-pending', pointEstimateReady: false, parentEquity: 11608657000, preferredStock: 750000000, parentCommonEquity: 10858657000, parentCommonBookPerShare: 247.0036, goodwillDeduction: null, intangibleDeduction: null, parentTangibleCommonEquity: null, otherClaimsStatus: 'placed' })
    expect(rnr.eps).toMatchObject({ status: 'reconciled', participatingShareAllocation: 42424000, commonNetIncome: 2646959000, commonNetIncomeAllocated: 2604535000, commonNetIncomeDilutedAllocated: 2604535000 })
    expect(rnr.eps.checks.basic.numerator).toBe(2604535000)
    expect(rnr.eps.checks.diluted.numerator).toBe(2604535000)
    expect(rnr.reasons).toEqual(['REDEEMABLENONCONTROLLINGINTEREST_CLAIM_PLACEMENT_RECORDED', 'GOODWILL_NCI_ALLOCATION_UNVERIFIED', 'INTANGIBLES_NCI_ALLOCATION_UNVERIFIED'])
    expect(rnr.reasons).not.toContain('EPS_DILUTED_RECONCILIATION_MISMATCH')
    expect(bySymbol.get('NYSE:RNR').gapReasons).toEqual(['GOODWILL_NCI_ALLOCATION_UNVERIFIED', 'INTANGIBLES_NCI_ALLOCATION_UNVERIFIED'])
    expect(bySymbol.get('NYSE:RNR').b2SourceReview).toMatchObject({ reviewedAt: '2026-12-31', sourceOverridesApplied: true })
    expect(bySymbol.get('NYSE:RNR').epsReview).toMatchObject({ participatingShareAllocation: 42424000 })
    const rnrEvidence = reviewed('NYSE:RNR')
    expect(rnrEvidence.components.redeemableNoncontrollingInterest).toMatchObject({ value: 7602092000, placement: 'outside-parent-equity' })
    expect(rnrEvidence.epsEvidence).toEqual({ participatingShareAllocation: 42424000 })
    expect(rnrEvidence.openQuestions).toHaveLength(1)
    expect(rnrEvidence.openQuestions[0]).toContain('goodwill and intangibles')
  })

  it('leaves the other six US names byte-for-byte equal to stage 3', () => {
    for (const symbol of ['NASDAQ:AGNC', 'NASDAQ:ARCC', 'NYSE:JXN', 'NYSE:LNC', 'NYSE:NLY', 'NYSE:SYF']) {
      expect(bySymbol.get(symbol), symbol).toEqual(priorBySymbol.get(symbol))
    }
    expect(bridge('NYSE:JXN').pointEstimateReady).toBe(true)
    expect(bridge('NYSE:LNC').pointEstimateReady).toBe(true)
    expect(bridge('NYSE:NLY').pointEstimateReady).toBe(true)
    expect(bridge('NYSE:WAL').pointEstimateReady).toBe(true)
    for (const symbol of ['NASDAQ:AGNC', 'NASDAQ:ARCC', 'NYSE:SYF']) expect(bridge(symbol).status, symbol).toBe('complete-with-date-disclosure')
  })

  it('records the stage-4 override evidence on the same original filing accessions', () => {
    expect(evidence.entries.map((entry) => entry.symbol)).toEqual(['NYSE:WAL', 'NYSE:RNR'])
    for (const entry of evidence.entries) {
      expect(entry.reviewStatus).toBe('candidate-primary-source-reviewed')
      for (const component of Object.values(entry.components)) {
        expect(component.source.accession, entry.symbol).toBe(entry.accession)
        expect(component.source.url, entry.symbol).toBe(entry.url)
        expect(component.source.excerpt.length, entry.symbol).toBeGreaterThan(100)
      }
    }
    const wal = reviewed('NYSE:WAL')
    expect(Object.keys(wal.components)).toEqual(['preferredStock', 'noncontrollingInterest', 'goodwill', 'intangibles', 'parentEquity', 'totalEquity'])
    expect(wal.validation).toMatchObject({ expectedParentEquity: 7652600000, expectedParentCommonEquity: 7358100000, expectedTangibleCommonEquity: 6709100000, expectedBookPerShare: 67.1915, expectedTangibleBookPerShare: 61.2651 })
  })
})
