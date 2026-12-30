import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SHADOW_BATCH, SHADOW_POLICY_HASH, US8_B2_SHADOW_OUT, buildUs8B2Shadow } from '../../scripts/research/v4-priority-us8-b2-shadow.mjs'
import { POLICY_V4_HASH } from '../../src/lib/policy-constants.js'

const ledger = buildUs8B2Shadow()
const bySymbol = new Map(ledger.entries.map((entry) => [entry.symbol, entry]))
const bridge = (symbol) => bySymbol.get(symbol).b2MachineBridge

describe('priority US8 B2 machine shadow', () => {
  it('reproduces the committed machine ledger byte for byte', () => {
    expect(JSON.stringify(ledger, null, 2) + '\n').toBe(readFileSync(US8_B2_SHADOW_OUT, 'utf8'))
  })

  it('covers eight names as candidate-only and keeps the public branch and policy unchanged', () => {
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
  })

  it('records all eight names as B1-pending and with no candidate point-estimate readiness', () => {
    expect(ledger.counts).toEqual({ names: 8, pointEstimateReady: 0, complete: 0, bookCompleteTangiblePending: 6, incomplete: 2 })
    expect(ledger.entries.map((entry) => entry.symbol)).toEqual(['NASDAQ:AGNC', 'NASDAQ:ARCC', 'NYSE:JXN', 'NYSE:LNC', 'NYSE:NLY', 'NYSE:RNR', 'NYSE:SYF', 'NYSE:WAL'])
    for (const entry of ledger.entries) {
      expect(entry.b1ReviewStatus, entry.symbol).toBe('pending-primary-source-review')
      expect(entry.usedForPublication, entry.symbol).toBe(false)
      expect(entry.b2MachineBridge.pointEstimateReady, entry.symbol).toBe(false)
    }
    expect(ledger.entries.filter((entry) => entry.b2MachineBridge.status === 'incomplete').map((entry) => entry.symbol)).toEqual(['NASDAQ:ARCC', 'NYSE:LNC'])
  })

  it('classifies the B2 machine gaps without inferring zero for missing facts', () => {
    expect(ledger.reasonCounts).toEqual({
      EPS_DILUTED_RECONCILIATION_MISMATCH: 1,
      GOODWILL_EVIDENCE_MISSING: 4,
      GOODWILL_NCI_ALLOCATION_UNVERIFIED: 4,
      INTANGIBLES_EVIDENCE_MISSING: 4,
      INTANGIBLES_NCI_ALLOCATION_UNVERIFIED: 4,
      PARENT_TOTAL_NCI_RECONCILIATION_MISMATCH: 1,
      PREFERRED_EQUITY_EVIDENCE_MISSING: 2,
      REDEEMABLENONCONTROLLINGINTEREST_CLAIM_PLACEMENT_UNVERIFIED: 1,
    })
    expect(bridge('NASDAQ:AGNC').reasons).toEqual(expect.arrayContaining(['GOODWILL_NCI_ALLOCATION_UNVERIFIED', 'INTANGIBLES_EVIDENCE_MISSING']))
    expect(bridge('NASDAQ:ARCC').reasons).toEqual(expect.arrayContaining(['PREFERRED_EQUITY_EVIDENCE_MISSING', 'GOODWILL_EVIDENCE_MISSING', 'INTANGIBLES_EVIDENCE_MISSING']))
    expect(bridge('NYSE:LNC').reasons).toEqual(expect.arrayContaining(['PREFERRED_EQUITY_EVIDENCE_MISSING', 'GOODWILL_NCI_ALLOCATION_UNVERIFIED', 'INTANGIBLES_EVIDENCE_MISSING']))
    expect(bridge('NYSE:RNR').reasons).toEqual(expect.arrayContaining(['REDEEMABLENONCONTROLLINGINTEREST_CLAIM_PLACEMENT_UNVERIFIED', 'EPS_DILUTED_RECONCILIATION_MISMATCH']))
    expect(bridge('NYSE:WAL').reconciliation).toMatchObject({ difference: -100000, status: 'mismatch' })
  })

  it('records the key machine-readable parent-common and share results for the six book-complete names', () => {
    expect(bridge('NASDAQ:AGNC')).toMatchObject({ periodEnd: '2025-12-31', parentEquity: 12393000000, preferredStock: 1968000000, parentCommonEquity: 10425000000, parentCommonBookPerShare: 9.4122, parentTangibleCommonEquity: null })
    expect(bridge('NASDAQ:AGNC').shares).toMatchObject({ status: 'exact', count: 1107600000, asOf: '2025-12-31', basis: 'period-end-outstanding' })
    expect(bridge('NYSE:JXN')).toMatchObject({ periodEnd: '2025-12-31', parentEquity: 9953000000, totalEquity: 10342000000, noncontrollingInterest: 389000000, preferredStock: 533000000, parentCommonEquity: 9420000000, parentCommonBookPerShare: 140.9639, pointEstimateReady: false })
    expect(bridge('NYSE:JXN').reconciliation).toMatchObject({ difference: 0, status: 'reconciled' })
    expect(bridge('NYSE:NLY')).toMatchObject({ parentEquity: 16090772000, totalEquity: 16159911000, noncontrollingInterest: 69139000, preferredStock: 1802480000, parentCommonEquity: 14288292000, parentCommonBookPerShare: 20.2105, pointEstimateReady: false })
    expect(bridge('NYSE:RNR')).toMatchObject({ parentEquity: 11608657000, preferredStock: 750000000, parentCommonEquity: 10858657000, parentCommonBookPerShare: 247.0036, pointEstimateReady: false })
    expect(bridge('NYSE:RNR').eps.status).toBe('mismatch')
    expect(bridge('NYSE:SYF')).toMatchObject({ parentEquity: 16766000000, preferredStock: 1222000000, parentCommonEquity: 15544000000, parentCommonBookPerShare: 44.7954, pointEstimateReady: false })
    expect(bridge('NYSE:SYF').shares).toMatchObject({ count: 347000000, asOf: '2025-12-31', status: 'exact' })
    expect(bridge('NYSE:WAL')).toMatchObject({ parentEquity: 7653000000, totalEquity: 7945900000, noncontrollingInterest: 293000000, preferredStock: 295000000, parentCommonEquity: 7358000000, parentCommonBookPerShare: 66.9645, pointEstimateReady: false })
    expect(bridge('NYSE:WAL').shares).toMatchObject({ status: 'exact', count: 109879137, asOf: '2026-02-18', basis: 'cover-date-outstanding', dateAfterPeriodEnd: true })
  })

  it('does not treat the missing-common-equity names as complete', () => {
    expect(bridge('NASDAQ:ARCC')).toMatchObject({ status: 'incomplete', parentEquity: 14318000000, parentCommonEquity: null, parentCommonBookPerShare: null, pointEstimateReady: false })
    expect(bridge('NASDAQ:ARCC').shares.count).toBe(718000000)
    expect(bridge('NYSE:LNC')).toMatchObject({ status: 'incomplete', parentEquity: 10906000000, preferredStock: null, parentCommonEquity: null, parentCommonBookPerShare: null, pointEstimateReady: false })
    expect(bridge('NYSE:LNC').shares.count).toBe(190051477)
  })
})
