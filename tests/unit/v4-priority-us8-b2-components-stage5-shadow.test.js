import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SHADOW_BATCH, SHADOW_POLICY_HASH, US8_B2_STAGE5_OUT, US8_STAGE5_COMPONENTS, buildUs8B2Stage5Shadow } from '../../scripts/research/v4-priority-us8-b2-components-stage5-shadow.mjs'
import { POLICY_V4_HASH } from '../../src/lib/policy-constants.js'

const ledger = buildUs8B2Stage5Shadow()
const evidence = JSON.parse(readFileSync(US8_STAGE5_COMPONENTS, 'utf8'))
const prior = JSON.parse(readFileSync('docs/evidence/v4-priority-us8-b2-components-stage4-shadow-2026-12-31.json', 'utf8'))
const bySymbol = new Map(ledger.entries.map((entry) => [entry.symbol, entry]))
const priorBySymbol = new Map(prior.entries.map((entry) => [entry.symbol, entry]))
const bridge = (symbol) => bySymbol.get(symbol).b2Bridge
const rnrEvidence = evidence.entries[0]

describe('priority US8 B2 component stage 5 (RNR tangible book value reconciliation)', () => {
  it('reproduces the committed stage 5 ledger byte for byte', () => {
    expect(JSON.stringify(ledger, null, 2) + '\n').toBe(readFileSync(US8_B2_STAGE5_OUT, 'utf8'))
  })

  it('keeps the stage candidate-only, public state fixed and stage 4 intact', () => {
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
    expect(ledger.counts).toEqual({ names: 8, sourceReviewed: 8, sourcePending: 0, complete: 5, completeWithDateDisclosure: 3, bookCompleteTangiblePending: 0, incomplete: 0, pointEstimateReady: 5 })
    expect(ledger.reasonCounts).toEqual({})
    expect(ledger.relatedPreviousComponentStage.file).toBe('docs/evidence/v4-priority-us8-b2-components-stage4-shadow-2026-12-31.json')
    expect(ledger.relatedPreviousComponentStage.counts).toEqual(prior.counts)
    expect(prior.counts).toEqual({ names: 8, sourceReviewed: 8, sourcePending: 0, complete: 4, completeWithDateDisclosure: 3, bookCompleteTangiblePending: 1, incomplete: 0, pointEstimateReady: 4 })
    for (const entry of ledger.entries) {
      expect(entry.usedForPublication, entry.symbol).toBe(false)
      expect(entry.b2SourceReview.status, entry.symbol).toBe('candidate-primary-source-reviewed')
      expect(entry.b1Decision, entry.symbol).toBe('verified-route')
    }
  })

  it('makes RNR complete and point-ready with zero NCI shares of goodwill and intangibles', () => {
    const rnr = bridge('NYSE:RNR')
    expect(rnr).toMatchObject({
      status: 'complete', pointEstimateReady: true, parentEquity: 11_608_657_000, preferredStock: 750_000_000, parentCommonEquity: 10_858_657_000,
      parentCommonBookPerShare: 247.0036, goodwillDeduction: 300_534_000, intangibleDeduction: 332_553_000,
      parentTangibleCommonEquity: 10_225_570_000, parentTangibleBookPerShare: 232.6026, otherClaimsStatus: 'placed',
    })
    expect(rnr.reasons).toEqual(['REDEEMABLENONCONTROLLINGINTEREST_CLAIM_PLACEMENT_RECORDED'])
    expect(rnr.eps).toMatchObject({ status: 'reconciled', participatingShareAllocation: 42_424_000, commonNetIncome: 2_646_959_000, commonNetIncomeAllocated: 2_604_535_000, commonNetIncomeDilutedAllocated: 2_604_535_000 })
    expect(rnr.shares).toMatchObject({ status: 'exact', count: 43_961_539, basis: 'period-end-outstanding', asOf: '2025-12-31', periodMatched: true })
    expect(bySymbol.get('NYSE:RNR').gapReasons).toEqual([])
    expect(bySymbol.get('NYSE:RNR').b2SourceReview).toMatchObject({ reviewedAt: '2026-12-31', sourceOverridesApplied: true })
    expect(bySymbol.get('NYSE:RNR').sourceReviewNciShares).toMatchObject({ goodwill: 0, intangibles: 0 })
    expect(bySymbol.get('NYSE:RNR').sourceReviewNciShares.basis).toContain('deducts the full $633.1 million')
  })

  it('pins the Q4 2025 financial supplement source and its reconciliation', () => {
    expect(evidence.reviewStatus).toBe('candidate-primary-source-reviewed')
    expect(evidence.entries.map((entry) => entry.symbol)).toEqual(['NYSE:RNR'])
    expect(rnrEvidence.sources).toHaveLength(6)
    const supplement = rnrEvidence.sources.at(-1)
    expect(supplement).toMatchObject({
      type: 'sec-filing', symbol: 'NYSE:RNR', issuer: 'RENAISSANCERE HOLDINGS LTD', cik: '0000913144', periodEnd: '2025-12-31', form: '8-K',
      accession: '0000913144-26-000003', filedAt: '2026-02-03',
      url: 'https://investor.renre.com/reports-filings/sec-filings/content/0000913144-26-000003/rnrfinancialsupplement2025.htm',
      secUrl: 'https://www.sec.gov/Archives/edgar/data/913144/000091314426000003/rnrfinancialsupplement2025.htm',
    })
    expect(rnrEvidence.nciShares.source).toEqual(supplement)
    expect(supplement.location).toContain('Tangible Book Value Per Common Share')
    expect(supplement.excerpt).toContain('Book value per common share $ 247.00 $ 195.77')
    expect(supplement.excerpt).toContain('Acquisition related goodwill and other intangible assets (1) (14.40) (14.03)')
    expect(supplement.excerpt).toContain('Tangible book value per common share 230.10 177.18')
    expect(supplement.excerpt).toContain('$633.1 million')
    expect(supplement.excerpt).toContain('$8.9 million')
    expect(supplement.excerpt).toContain('unamortized VOBA and acquisition costs')
    expect(rnrEvidence.validation).toMatchObject({
      expectedNciShareOfGoodwill: 0, expectedNciShareOfIntangibles: 0, expectedGoodwillDeduction: 300_534_000, expectedIntangibleDeduction: 332_553_000,
      expectedParentTangibleCommonEquity: 10_225_570_000, expectedParentTangibleBookPerShare: 232.6026, expectedBridgeStatus: 'complete', expectedPointEstimateReady: true, expectedGapReasons: [],
    })
    expect(rnrEvidence.openQuestions).toEqual([])
    expect(rnrEvidence.reviewNotes.join(' ')).toContain('The bridge’s parent tangible common equity is $10,225,570 thousand')
    expect(rnrEvidence.reviewNotes.join(' ')).toContain('company’s non-GAAP tangible book value per common share of $230.10')
  })

  it('leaves the other seven US names byte-for-byte unchanged from stage 4', () => {
    for (const symbol of ['NASDAQ:AGNC', 'NASDAQ:ARCC', 'NYSE:JXN', 'NYSE:LNC', 'NYSE:NLY', 'NYSE:SYF', 'NYSE:WAL']) {
      expect(bySymbol.get(symbol), symbol).toEqual(priorBySymbol.get(symbol))
    }
    for (const symbol of ['NYSE:JXN', 'NYSE:LNC', 'NYSE:NLY', 'NYSE:WAL']) expect(bridge(symbol).status, symbol).toBe('complete')
    for (const symbol of ['NASDAQ:AGNC', 'NASDAQ:ARCC', 'NYSE:SYF']) expect(bridge(symbol).status, symbol).toBe('complete-with-date-disclosure')
  })

  it('does not change the prior stage ledger or public policy hash', () => {
    expect(JSON.parse(readFileSync('public/data/publish.json', 'utf8')).batch).toBe(SHADOW_BATCH)
    expect(POLICY_V4_HASH).toBe(SHADOW_POLICY_HASH)
    expect(prior.role).toBe('valueprobe-v4-priority-us8-b2-components-stage4-shadow')
    expect(prior.counts.pointEstimateReady).toBe(4)
  })
})
