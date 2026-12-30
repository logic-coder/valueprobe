import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SHADOW_BATCH, SHADOW_POLICY_HASH, US8_AGNC_COMPONENTS, US8_B2_STAGE2_OUT, buildUs8B2Stage2Shadow } from '../../scripts/research/v4-priority-us8-b2-components-stage2-shadow.mjs'
import { POLICY_V4_HASH } from '../../src/lib/policy-constants.js'

const ledger = buildUs8B2Stage2Shadow()
const agncEvidence = JSON.parse(readFileSync(US8_AGNC_COMPONENTS, 'utf8'))
const bySymbol = new Map(ledger.entries.map((entry) => [entry.symbol, entry]))
const bridge = (symbol) => bySymbol.get(symbol).b2Bridge

describe('priority US8 B2 component stage 2 (AGNC)', () => {
  it('reproduces the committed stage-2 ledger byte for byte', () => {
    expect(JSON.stringify(ledger, null, 2) + '\n').toBe(readFileSync(US8_B2_STAGE2_OUT, 'utf8'))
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
    expect(ledger.relatedPreviousComponentStage.counts).toEqual({ names: 8, sourceReviewed: 3, sourcePending: 5, complete: 1, completeWithDateDisclosure: 2, bookCompleteTangiblePending: 4, incomplete: 1, pointEstimateReady: 1 })
    const prior = JSON.parse(readFileSync(ledger.relatedPreviousComponentStage.file, 'utf8'))
    expect(prior.counts).toEqual(ledger.relatedPreviousComponentStage.counts)
    expect(prior.entries.find((entry) => entry.symbol === 'NASDAQ:AGNC').b2SourceReview.status).toBe('pending-source-review')
  })

  it('makes AGNC source-reviewed and complete-with-date-disclosure without making it point-ready', () => {
    expect(ledger.counts).toEqual({ names: 8, sourceReviewed: 4, sourcePending: 4, complete: 1, completeWithDateDisclosure: 3, bookCompleteTangiblePending: 3, incomplete: 1, pointEstimateReady: 1 })
    const agnc = bridge('NASDAQ:AGNC')
    expect(agnc).toMatchObject({ status: 'complete-with-date-disclosure', pointEstimateReady: false, parentEquity: 12393000000, preferredStock: 1968000000, noncontrollingInterest: 0, parentCommonEquity: 10425000000, parentCommonBookPerShare: 9.4023, goodwillDeduction: 526000000, intangibleDeduction: 0, parentTangibleCommonEquity: 9899000000, parentTangibleBookPerShare: 8.9279 })
    expect(agnc.reasons).toEqual([])
    expect(agnc.shares).toMatchObject({ status: 'exact', count: 1108770670, asOf: '2026-01-31', basis: 'cover-date-outstanding', periodMatched: false, dateAfterPeriodEnd: true })
    expect(agnc.eps.status).toBe('reconciled')
    expect(bySymbol.get('NASDAQ:AGNC').b2SourceReview.status).toBe('candidate-primary-source-reviewed')
    expect(bySymbol.get('NASDAQ:AGNC').openQuestions.join(' ')).toContain('preferred stock')
    expect(bySymbol.get('NASDAQ:AGNC').priorIndustryEvidence ?? null).toBeNull()
  })

  it('leaves the four other pending names unchanged and recomputes the remaining gaps', () => {
    expect(ledger.reasonCounts).toEqual({
      EPS_DILUTED_RECONCILIATION_MISMATCH: 1,
      GOODWILL_EVIDENCE_MISSING: 2,
      GOODWILL_NCI_ALLOCATION_UNVERIFIED: 2,
      INTANGIBLES_EVIDENCE_MISSING: 1,
      INTANGIBLES_NCI_ALLOCATION_UNVERIFIED: 3,
      PARENT_TOTAL_NCI_RECONCILIATION_MISMATCH: 1,
      PREFERRED_EQUITY_EVIDENCE_MISSING: 1,
      REDEEMABLENONCONTROLLINGINTEREST_CLAIM_PLACEMENT_UNVERIFIED: 1,
    })
    for (const symbol of ['NYSE:LNC', 'NYSE:NLY', 'NYSE:RNR', 'NYSE:WAL']) {
      expect(bySymbol.get(symbol).b2SourceReview.status, symbol).toBe('pending-source-review')
      expect(bySymbol.get(symbol).b2Bridge.pointEstimateReady, symbol).toBe(false)
    }
    expect(bridge('NYSE:JXN')).toMatchObject({ status: 'complete', pointEstimateReady: true, parentCommonBookPerShare: 140.9639 })
    for (const symbol of ['NASDAQ:ARCC', 'NYSE:SYF']) {
      expect(bridge(symbol), symbol).toMatchObject({ status: 'complete-with-date-disclosure', pointEstimateReady: false })
    }
    expect(bridge('NYSE:LNC').status).toBe('incomplete')
    expect(bridge('NYSE:NLY').status).toBe('book-complete-tangible-pending')
    expect(bridge('NYSE:RNR').status).toBe('book-complete-tangible-pending')
    expect(bridge('NYSE:WAL').status).toBe('book-complete-tangible-pending')
  })

  it('records the AGNC preferred carrying/liquidation difference and the exact cover-share basis', () => {
    const agnc = agncEvidence.entries[0]
    expect(agnc.components.preferredStock).toMatchObject({ status: 'reported', value: 1968000000, carryingValue: 1968000000, aggregateLiquidationPreference: 2033000000, basis: 'carrying-value' })
    expect(agnc.components.noncontrollingInterest.status).toBe('reported-absent')
    expect(agnc.components.goodwill).toMatchObject({ status: 'reported', value: 526000000 })
    expect(agnc.components.intangibles.status).toBe('reported-absent')
    expect(agnc.shareEvidence).toMatchObject({ basis: 'cover-date-outstanding', asOf: '2026-01-31', exact: true })
    expect(agnc.shareEvidence.classes).toEqual([{ name: 'Common stock', shares: 1108770670, economicRights: 'common' }])
    expect(agnc.validation.companyReportedNetBookValuePerShare).toBe(9.35)
    expect(agnc.validation.companyReportedTangibleNetBookValuePerShare).toBe(8.88)
    expect(agnc.validation.expectedParentCommonEquityCarryingBasis).toBe(10425000000)
    expect(agnc.validation.expectedTangibleCommonEquityCarryingBasis).toBe(9899000000)
    expect(agnc.reviewNotes.join(' ')).toContain('liquidation preference')
    expect(agnc.openQuestions.join(' ')).toContain('carrying value')
    expect(ledger.entries.find((entry) => entry.symbol === 'NASDAQ:AGNC').b1Decision).toBe('verified-route')
  })
})
