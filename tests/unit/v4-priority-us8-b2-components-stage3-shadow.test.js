import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SHADOW_BATCH, SHADOW_POLICY_HASH, US8_B2_STAGE3_OUT, US8_REMAINING_COMPONENTS, buildUs8B2Stage3Shadow } from '../../scripts/research/v4-priority-us8-b2-components-stage3-shadow.mjs'
import { POLICY_V4_HASH } from '../../src/lib/policy-constants.js'

const ledger = buildUs8B2Stage3Shadow()
const evidence = JSON.parse(readFileSync(US8_REMAINING_COMPONENTS, 'utf8'))
const bySymbol = new Map(ledger.entries.map((entry) => [entry.symbol, entry]))
const evidenceBySymbol = new Map(evidence.entries.map((entry) => [entry.symbol, entry]))
const bridge = (symbol) => bySymbol.get(symbol).b2Bridge

describe('priority US8 B2 component stage 3 (LNC, NLY, RNR, WAL)', () => {
  it('reproduces the committed stage-3 ledger byte for byte', () => {
    expect(JSON.stringify(ledger, null, 2) + '\n').toBe(readFileSync(US8_B2_STAGE3_OUT, 'utf8'))
  })

  it('keeps the stage candidate-only and the public branch and prior stage intact', () => {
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
    expect(ledger.relatedPreviousComponentStage.counts).toEqual({ names: 8, sourceReviewed: 4, sourcePending: 4, complete: 1, completeWithDateDisclosure: 3, bookCompleteTangiblePending: 3, incomplete: 1, pointEstimateReady: 1 })
    const prior = JSON.parse(readFileSync(ledger.relatedPreviousComponentStage.file, 'utf8'))
    expect(prior.counts).toEqual(ledger.relatedPreviousComponentStage.counts)
    expect(prior.entries.find((entry) => entry.symbol === 'NYSE:LNC').b2SourceReview.status).toBe('pending-source-review')
  })

  it('records all eight US names as source-reviewed with the expected stage counts and gaps', () => {
    expect(ledger.counts).toEqual({ names: 8, sourceReviewed: 8, sourcePending: 0, complete: 4, completeWithDateDisclosure: 3, bookCompleteTangiblePending: 1, incomplete: 0, pointEstimateReady: 3 })
    expect(ledger.reasonCounts).toEqual({
      EPS_DILUTED_RECONCILIATION_MISMATCH: 1,
      GOODWILL_NCI_ALLOCATION_UNVERIFIED: 1,
      INTANGIBLES_NCI_ALLOCATION_UNVERIFIED: 1,
      PARENT_TOTAL_NCI_RECONCILIATION_MISMATCH: 1,
      REDEEMABLENONCONTROLLINGINTEREST_CLAIM_PLACEMENT_UNVERIFIED: 1,
    })
    for (const entry of ledger.entries) {
      expect(entry.usedForPublication, entry.symbol).toBe(false)
      expect(entry.b2SourceReview.status, entry.symbol).toBe('candidate-primary-source-reviewed')
      expect(entry.b1Decision, entry.symbol).toBe('verified-route')
    }
    expect(bridge('NYSE:JXN')).toMatchObject({ status: 'complete', pointEstimateReady: true, parentCommonBookPerShare: 140.9639 })
    for (const symbol of ['NASDAQ:AGNC', 'NASDAQ:ARCC', 'NYSE:SYF']) {
      expect(bridge(symbol), symbol).toMatchObject({ status: 'complete-with-date-disclosure', pointEstimateReady: false })
    }
  })

  it('makes LNC and NLY complete and point-ready under the reviewed 10-K components', () => {
    expect(bridge('NYSE:LNC')).toMatchObject({
      status: 'complete', pointEstimateReady: true, parentEquity: 10906000000, totalEquity: null, noncontrollingInterest: 0,
      preferredStock: 986000000, parentCommonEquity: 9920000000, parentCommonBookPerShare: 52.1964,
      goodwillDeduction: 1144000000, intangibleDeduction: 411000000, parentTangibleCommonEquity: 8365000000, parentTangibleBookPerShare: 44.0144,
    })
    expect(bridge('NYSE:LNC').reasons).toEqual([])
    expect(bridge('NYSE:LNC').shares).toMatchObject({ status: 'exact', count: 190051477, basis: 'period-end-outstanding', asOf: '2025-12-31', periodMatched: true, dateAfterPeriodEnd: false })
    expect(bridge('NYSE:LNC').eps.status).toBe('reconciled')
    expect(evidenceBySymbol.get('NYSE:LNC').components.preferredStock).toMatchObject({ value: 986000000, scope: 'parent', carryingValue: 986000000 })
    expect(evidenceBySymbol.get('NYSE:LNC').components.intangibles).toMatchObject({ value: 411000000, grossCarryingAmount: 712000000, accumulatedAmortization: 301000000, scope: 'parent' })
    expect(evidenceBySymbol.get('NYSE:LNC').reviewNotes.join(' ')).toContain('$411m')
    expect(evidenceBySymbol.get('NYSE:LNC').openQuestions.join(' ')).toContain('DAC, VOBA and DSI')
    expect(bridge('NYSE:NLY')).toMatchObject({
      status: 'complete', pointEstimateReady: true, parentEquity: 16090772000, totalEquity: 16159911000, noncontrollingInterest: 69139000,
      preferredStock: 1802480000, parentCommonEquity: 14288292000, parentCommonBookPerShare: 20.2105,
      goodwillDeduction: 0, intangibleDeduction: 6726000, parentTangibleCommonEquity: 14281566000, parentTangibleBookPerShare: 20.201,
    })
    expect(bridge('NYSE:NLY').reasons).toEqual([])
    expect(bridge('NYSE:NLY').reconciliation).toMatchObject({ difference: 0, status: 'reconciled' })
    expect(bridge('NYSE:NLY').shares).toMatchObject({ status: 'exact', count: 706972452, basis: 'period-end-outstanding', periodMatched: true })
    expect(bridge('NYSE:NLY').eps.status).toBe('reconciled')
    expect(evidenceBySymbol.get('NYSE:NLY').components.goodwill.status).toBe('reported-absent')
    expect(evidenceBySymbol.get('NYSE:NLY').components.intangibles).toMatchObject({ value: 6726000, scope: 'parent' })
    expect(evidenceBySymbol.get('NYSE:NLY').reviewNotes.join(' ')).toContain('assembled workforce')
  })

  it('keeps RNR tangible-pending and records the redeemable NCI, allocation and EPS gaps', () => {
    const rnr = bridge('NYSE:RNR')
    expect(rnr).toMatchObject({ status: 'book-complete-tangible-pending', pointEstimateReady: false, parentEquity: 11608657000, preferredStock: 750000000, parentCommonEquity: 10858657000, parentCommonBookPerShare: 247.0036, goodwillDeduction: null, intangibleDeduction: null, parentTangibleCommonEquity: null, otherClaimsStatus: 'unplaced' })
    expect(rnr.reasons).toEqual(['REDEEMABLENONCONTROLLINGINTEREST_CLAIM_PLACEMENT_UNVERIFIED', 'GOODWILL_NCI_ALLOCATION_UNVERIFIED', 'INTANGIBLES_NCI_ALLOCATION_UNVERIFIED', 'EPS_DILUTED_RECONCILIATION_MISMATCH'])
    expect(rnr.eps.status).toBe('mismatch')
    expect(rnr.shares).toMatchObject({ status: 'exact', count: 43961539, basis: 'period-end-outstanding', periodMatched: true })
    const review = evidenceBySymbol.get('NYSE:RNR')
    expect(review.components.goodwill).toMatchObject({ value: 300534000, scope: 'consolidated' })
    expect(review.components.intangibles).toMatchObject({ value: 332553000, scope: 'consolidated' })
    expect(review.components.redeemableNoncontrollingInterest).toMatchObject({ value: 7602092000, placement: 'outside-parent-equity' })
    expect(review.epsReview).toMatchObject({ commonNetIncome: 2646959000, participatingShareAllocation: 42424000, allocatedCommonNetIncome: 2604535000, basicWeightedAverageShares: 46316000, dilutedWeightedAverageShares: 46483000, reportedBasicEps: 56.23, reportedDilutedEps: 56.03, calculatedBasicEps: 56.234, calculatedDilutedEps: 56.032 })
    expect(review.reviewNotes.join(' ')).toContain('$332,736 thousand')
    expect(review.openQuestions.join(' ')).toContain('redeemable NCI')
    expect(bySymbol.get('NYSE:RNR').epsReview.calculatedDilutedEps).toBe(56.032)
  })

  it('uses WAL period-end shares and company TCE basis but leaves the rounding reconciliation gap', () => {
    const wal = bridge('NYSE:WAL')
    expect(wal).toMatchObject({
      status: 'complete', pointEstimateReady: false, parentEquity: 7653000000, totalEquity: 7945900000, noncontrollingInterest: 293000000,
      preferredStock: 295000000, parentCommonEquity: 7358000000, parentCommonBookPerShare: 67.1906,
      goodwillDeduction: 527000000, intangibleDeduction: 122000000, parentTangibleCommonEquity: 6709000000, parentTangibleBookPerShare: 61.2642,
      reconciliation: { totalEquity: 7945900000, parentEquity: 7653000000, noncontrollingInterest: 293000000, difference: -100000, status: 'mismatch' },
    })
    expect(wal.reasons).toEqual(['PARENT_TOTAL_NCI_RECONCILIATION_MISMATCH'])
    expect(wal.shares).toMatchObject({ status: 'exact', count: 109509381, basis: 'period-end-outstanding', asOf: '2025-12-31', periodMatched: true, dateAfterPeriodEnd: false })
    const review = evidenceBySymbol.get('NYSE:WAL')
    expect(review.shareEvidence).toMatchObject({ basis: 'period-end-outstanding', asOf: '2025-12-31', exact: true })
    expect(review.shareEvidence.classes).toEqual([{ name: 'Common stock', shares: 109509381, economicRights: 'common' }])
    expect(review.nciShares).toMatchObject({ goodwill: 0, intangibles: 0 })
    expect(review.validation.statementOfEquityBalances).toEqual({ preferredStock: 294500000, noncontrollingInterest: 293300000, totalEquity: 7945900000 })
    expect(review.validation.companyReportedBookValuePerCommonShare).toBe(67.2)
    expect(bySymbol.get('NYSE:WAL').sourceReviewNciShares).toMatchObject({ goodwill: 0, intangibles: 0 })
    expect(review.reviewNotes.join(' ')).toContain('$100 thousand')
    expect(review.openQuestions.join(' ')).toContain('source overrides')
  })

  it('binds every reviewed component and share source to the same 10-K accession and URL', () => {
    for (const review of evidence.entries) {
      const components = Object.values(review.components)
      expect(components.length, review.symbol).toBeGreaterThanOrEqual(3)
      for (const component of components) {
        expect(component.source.type, review.symbol).toBe('sec-filing')
        expect(component.source.accession, review.symbol).toBe(review.accession)
        expect(component.source.url, review.symbol).toBe(review.url)
        expect(component.source.excerpt.length, review.symbol).toBeGreaterThan(100)
      }
      expect(review.shareEvidence.source.accession, review.symbol).toBe(review.accession)
      expect(review.shareEvidence.source.url, review.symbol).toBe(review.url)
      expect(review.shareEvidence.source.excerpt.length, review.symbol).toBeGreaterThan(200)
    }
  })
})
