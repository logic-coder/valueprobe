import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BANK_COMPONENT_EVIDENCE, BANK_EVIDENCE_SHADOW_OUT, SHADOW_BATCH, SHADOW_POLICY_HASH, buildBankEvidenceShadow } from '../../scripts/research/v4-b1-b2-bank-evidence.mjs'
import { POLICY_V4_HASH } from '../../src/lib/policy-constants.js'

const ledger = buildBankEvidenceShadow()
const evidence = JSON.parse(readFileSync(BANK_COMPONENT_EVIDENCE, 'utf8'))
const bySymbol = new Map(ledger.b2.entries.map((entry) => [entry.symbol, entry]))
const evidenceBySymbol = new Map(evidence.entries.map((entry) => [entry.symbol, entry]))

describe('B2 bank equity evidence shadow', () => {
  it('reproduces the committed bank-evidence ledger byte for byte', () => {
    expect(JSON.stringify(ledger, null, 2) + '\n').toBe(readFileSync(BANK_EVIDENCE_SHADOW_OUT, 'utf8'))
  })

  it('keeps the update candidate-only and leaves policy, batch, public coverage and the prior ledger intact', () => {
    expect(ledger.candidateOnly).toBe(true)
    expect(ledger.writesPublicArtifact).toBe(false)
    expect(ledger.publicValuesChanged).toBe(false)
    expect(ledger.policyHashAtReview).toBe(SHADOW_POLICY_HASH)
    expect(SHADOW_POLICY_HASH).toBe(POLICY_V4_HASH)
    expect(POLICY_V4_HASH).toBe('04c9ce7719231358738ca61b12d69c196af325e1617569d114110a711d528be4')
    expect(SHADOW_BATCH).toBe('571bc30409ea82b41c732bbc27dc598534b3248faf6bb2a4382236b3b0960538')
    expect(JSON.parse(readFileSync('public/data/publish.json', 'utf8')).batch).toBe(SHADOW_BATCH)
    const artifact = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
    expect(artifact.coverage.valued).toBe(929)
    expect(artifact.coverage.refused).toBe(190)
    expect(artifact.coverage.reasons.KNOWN_FACT_ISSUE_WITHHELD).toBe(8)
    expect(readFileSync('public/data/signals.json', 'utf8')).toContain('"state": "paused"')
    const prior = JSON.parse(readFileSync('docs/evidence/v4-b1-b2-shadow-2026-12-30.json', 'utf8'))
    expect(prior.b2.counts).toEqual({ residualRouteCandidates: 5, bookCompleteTangiblePending: 4, incomplete: 1, pointEstimateReady: 0 })
    expect(ledger.b2.ibkrRegression).toEqual(prior.b2.ibkrRegression)
    expect(ledger.b1.counts).toEqual({ verifiedRoutes: 8, pendingModels: 3 })
    expect(ledger.b1.identityControls.map((row) => row.decision)).toEqual(['identity-conflict', 'identity-conflict', 'identity-unavailable', 'identity-unavailable'])
  })

  it('records direct 10-K components for BPOP, WTFC and UBSI without inventing NCI or preferred amounts', () => {
    const bpop = evidenceBySymbol.get('NASDAQ:BPOP')
    expect(bpop.components.preferredStock).toMatchObject({ status: 'reported', value: 22_143_000, unit: 'USD' })
    expect(bpop.components.noncontrollingInterest).toMatchObject({ status: 'reported-absent', value: 0, unit: 'USD' })
    expect(bpop.shareEvidence).toMatchObject({ basis: 'period-end-outstanding', asOf: '2025-12-31', periodEnd: '2025-12-31', exact: true })
    expect(bpop.shareEvidence.classes).toEqual([{ name: 'Common stock', shares: 65_719_385, economicRights: 'common' }])
    expect(bpop.components.preferredStock.source.accession).toBe('0001193125-26-085756')
    expect(bpop.components.noncontrollingInterest.source.excerpt).toContain('Total stockholders’ equity 6,249,079')
    const wtfc = evidenceBySymbol.get('NASDAQ:WTFC')
    expect(wtfc.components.preferredStock).toMatchObject({ status: 'reported', value: 425_000_000, unit: 'USD' })
    expect(wtfc.components.noncontrollingInterest.status).toBe('reported-absent')
    expect(wtfc.components.preferredStock.source.excerpt).toContain('17,000 shares issued and outstanding at December 31, 2025')
    expect(wtfc.shareEvidence.classes).toEqual([{ name: 'Common stock', shares: 66_974_913, economicRights: 'common' }])
    const ubsi = evidenceBySymbol.get('NASDAQ:UBSI')
    expect(ubsi.components.preferredStock).toMatchObject({ status: 'reported-zero', value: 0 })
    expect(ubsi.components.noncontrollingInterest.status).toBe('reported-absent')
    expect(ubsi.components.intangibles).toMatchObject({ status: 'reported', value: 32_267_000, scope: 'parent', unit: 'USD' })
    expect(ubsi.components.intangibles.source.excerpt).toContain('Core deposit intangible assets $ 137,929 ($ 105,662 )')
    expect(ubsi.shareEvidence).toMatchObject({ basis: 'period-end-outstanding', asOf: '2025-12-31', exact: true })
    expect(ubsi.shareEvidence.classes).toEqual([{ name: 'Common stock', shares: 139_880_247, economicRights: 'common' }])
    expect(ubsi.shareEvidence.source.excerpt).toContain('150,856,999')
  })

  it('records the unresolved NCI allocation questions for RJF and IBKR instead of treating them as zero', () => {
    const rjf = evidenceBySymbol.get('NYSE:RJF')
    expect(rjf.components).toEqual({})
    expect(rjf.openQuestions.join(' ')).toContain('GreensLedge')
    expect(rjf.sources.find((source) => source.location.includes('Acquisitions')).excerpt).toContain('$ 133 million of goodwill and $ 31 million of identifiable intangible assets')
    const ibkr = evidence.ibkrReview
    expect(ibkr.allocationReview).toMatchObject({ disclosedNciAllocationOfIntangibles: null, status: 'pending-nci-intangible-allocation' })
    expect(ibkr.openQuestions.join(' ')).toContain('52 million consolidated intangible assets')
  })

  it('updates the candidate counts to three complete banks while keeping every entry non-published', () => {
    expect(ledger.b2.counts).toEqual({ residualRouteCandidates: 5, complete: 3, bookCompleteTangiblePending: 2, incomplete: 0, pointEstimateReady: 3 })
    expect(ledger.summary.b2PointEstimateReady).toBe(3)
    for (const entry of ledger.b2.entries) expect(entry.usedForPublication, entry.symbol).toBe(false)
    for (const symbol of ['NASDAQ:BPOP', 'NASDAQ:WTFC', 'NASDAQ:UBSI']) {
      expect(bySymbol.get(symbol).bridge, symbol).toMatchObject({ status: 'complete', pointEstimateReady: true, reasons: [] })
    }
    for (const symbol of ['NYSE:RJF', 'NASDAQ:IBKR']) expect(bySymbol.get(symbol).bridge.pointEstimateReady, symbol).toBe(false)
  })

  it('matches BPOP company-reported tangible common equity and per-share values', () => {
    const entry = bySymbol.get('NASDAQ:BPOP')
    const bridge = entry.bridge
    expect(bridge).toMatchObject({ parentEquity: 6_249_079_000, preferredStock: 22_143_000, parentCommonEquity: 6_226_936_000, parentCommonBookPerShare: 94.7504, goodwillDeduction: 789_954_000, intangibleDeduction: 5_076_000, parentTangibleCommonEquity: 5_431_906_000, parentTangibleBookPerShare: 82.653 })
    expect(bridge.noncontrollingInterest).toBe(0)
    expect(bridge.reconciliation).toBeNull()
    expect(bridge.shares).toMatchObject({ count: 65_719_385, asOf: '2025-12-31', periodMatched: true, status: 'exact' })
    expect(bridge.eps.status).toBe('reconciled')
    expect(entry.validation).toMatchObject({ expectedParentCommonEquity: 6_226_936_000, expectedTangibleCommonEquity: 5_431_906_000, expectedTangibleBookPerShare: 82.65, expectedSharesOutstanding: 65_719_385 })
    expect(bridge.parentTangibleCommonEquity).toBe(entry.validation.expectedTangibleCommonEquity)
    expect(bridge.parentTangibleBookPerShare).toBeCloseTo(entry.validation.expectedTangibleBookPerShare, 2)
  })

  it('matches WTFC company-reported tangible common shareholders equity with the new preferred stock component', () => {
    const entry = bySymbol.get('NASDAQ:WTFC')
    const bridge = entry.bridge
    expect(bridge).toMatchObject({ parentEquity: 7_258_715_000, preferredStock: 425_000_000, parentCommonEquity: 6_833_715_000, parentCommonBookPerShare: 102.034, goodwillDeduction: 797_960_000, intangibleDeduction: 97_999_000, parentTangibleCommonEquity: 5_937_756_000, parentTangibleBookPerShare: 88.6564 })
    expect(bridge.noncontrollingInterest).toBe(0)
    expect(bridge.shares).toMatchObject({ count: 66_974_913, asOf: '2025-12-31', periodMatched: true, status: 'exact' })
    expect(bridge.eps.status).toBe('reconciled')
    expect(entry.validation).toMatchObject({ expectedParentCommonEquity: 6_833_715_000, expectedTangibleCommonEquity: 5_937_756_000, expectedTangibleBookPerShare: 88.66 })
    expect(bridge.parentTangibleCommonEquity).toBe(entry.validation.expectedTangibleCommonEquity)
    expect(bridge.parentTangibleBookPerShare).toBeCloseTo(entry.validation.expectedTangibleBookPerShare, 2)
  })

  it('uses UBSI period-end shares and period-end intangibles, not the later cover count', () => {
    const entry = bySymbol.get('NASDAQ:UBSI')
    const bridge = entry.bridge
    expect(bridge).toMatchObject({ parentEquity: 5_495_983_000, preferredStock: 0, parentCommonEquity: 5_495_983_000, parentCommonBookPerShare: 39.2906, goodwillDeduction: 2_018_848_000, intangibleDeduction: 32_267_000, parentTangibleCommonEquity: 3_444_868_000, parentTangibleBookPerShare: 24.6273 })
    expect(bridge.noncontrollingInterest).toBe(0)
    expect(bridge.shares).toMatchObject({ status: 'exact', count: 139_880_247, asOf: '2025-12-31', basis: 'period-end-outstanding', periodMatched: true, dateAfterPeriodEnd: false })
    expect(bridge.shares.count).not.toBe(139_419_485)
    expect(bridge.eps.status).toBe('reconciled')
    expect(entry.validation).toMatchObject({ expectedTangibleCommonEquity: 3_444_868_000, expectedTangibleBookPerShare: 24.6273, expectedSharesOutstanding: 139_880_247 })
    expect(bridge.parentTangibleCommonEquity).toBe(entry.validation.expectedTangibleCommonEquity)
  })

  it('leaves RJF and IBKR tangible book pending for the documented NCI allocation reasons', () => {
    const rjf = bySymbol.get('NYSE:RJF')
    expect(rjf.bridge).toMatchObject({ status: 'book-complete-tangible-pending', pointEstimateReady: false, parentCommonEquity: 13_128_000_000, noncontrollingInterest: 76_000_000, parentTangibleCommonEquity: null })
    expect(rjf.bridge.reasons).toEqual(expect.arrayContaining(['GOODWILL_NCI_ALLOCATION_UNVERIFIED', 'INTANGIBLES_NCI_ALLOCATION_UNVERIFIED']))
    expect(rjf.openQuestions.join(' ')).toContain('GreensLedge')
    const ibkr = bySymbol.get('NASDAQ:IBKR')
    expect(ibkr.bridge).toMatchObject({ status: 'book-complete-tangible-pending', pointEstimateReady: false, parentEquity: 5_363_000_000, noncontrollingInterest: 15_109_000_000, parentCommonEquity: 5_363_000_000, parentCommonBookPerShare: 12.0398, parentTangibleCommonEquity: null })
    expect(ibkr.bridge.reasons).toContain('INTANGIBLES_NCI_ALLOCATION_UNVERIFIED')
    expect(ibkr.nciIntangibleAllocationReview).toMatchObject({ intangibleAssetsNet: 52_000_000, disclosedNciAllocationOfIntangibles: null })
    expect(ibkr.openQuestions.join(' ')).toContain('52 million consolidated intangible assets')
  })
})
