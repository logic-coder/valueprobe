import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CANDIDATE_POLICY_DECISIONS, CANDIDATE_POLICY_RULES, CANDIDATE_POLICY_VERSION, getCandidatePolicyGoodwillNciShare, getCandidatePolicyIntangibles, getCandidatePolicyUnresolvedItems } from '../../src/lib/equityBridgePolicyCandidate.js'
import { PRIORITY_POLICY_CANDIDATE_OUT, buildPriorityEquityBridgePolicyCandidate } from '../../scripts/research/v4-priority-equity-bridge-policy-candidate.mjs'
import { SHADOW_BATCH, SHADOW_POLICY_HASH } from '../../scripts/research/v4-b1-b2-shadow.mjs'
import { POLICY_V4_HASH } from '../../src/lib/policy-constants.js'

const scenario = buildPriorityEquityBridgePolicyCandidate()
const raw = readFileSync(PRIORITY_POLICY_CANDIDATE_OUT, 'utf8')
const artifact = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
const publish = JSON.parse(readFileSync('public/data/publish.json', 'utf8'))
const signals = JSON.parse(readFileSync('public/data/signals.json', 'utf8'))
const bySymbol = new Map(scenario.entries.map((entry) => [entry.symbol, entry]))
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')

describe('priority equity bridge candidate policy scenario', () => {
  it('reproduces the committed policy scenario byte for byte and pins its inputs', () => {
    expect(JSON.stringify(scenario, null, 2) + '\n').toBe(raw)
    expect(JSON.parse(raw)).toEqual(scenario)
    expect(scenario.role).toBe('valueprobe-v4-priority-equity-bridge-policy-candidate')
    expect(scenario.status).toBe('candidate-policy-scenario-only')
    expect(scenario.generatedAt).toBe('2026-12-31')
    expect(scenario.candidateOnly).toBe(true)
    expect(scenario.writesPublicArtifact).toBe(false)
    expect(scenario.publicValuesChanged).toBe(false)
    expect(scenario.entries).toHaveLength(21)
    expect(scenario.sources).toHaveLength(20)
    for (const source of scenario.sources) expect(source.sha256, source.file).toBe(sha256(source.file))
    expect(new Set(scenario.sources.map((source) => source.file)).size).toBe(scenario.sources.length)
    expect(scenario.sources.map((source) => source.file)).toEqual(expect.arrayContaining([
      'docs/evidence/v4-priority-us8-b2-components-stage4-shadow-2026-12-31.json',
      'docs/evidence/v4-priority-nonus-b2-pilots-stage13-shadow-2026-12-31.json',
      'docs/evidence/v4-priority-equity-gap-closure-register-2026-12-31.json',
      'src/lib/equityBridgePolicyCandidate.js',
      'public/data/intrinsic/v4.json', 'public/data/publish.json', 'public/data/signals.json',
    ]))
  })

  it('declares the candidate-only policy rules and preserves public state', () => {
    expect(scenario.policyVersion).toBe(CANDIDATE_POLICY_VERSION)
    expect(scenario.policyDecisions).toEqual([...CANDIDATE_POLICY_DECISIONS])
    expect(scenario.policyRules).toEqual(CANDIDATE_POLICY_RULES)
    expect(CANDIDATE_POLICY_RULES.goodwillNciShare).toMatchObject({ appliesTo: 'CAS', status: 'adopted' })
    expect(CANDIDATE_POLICY_RULES.goodwillNciShare.basis.join(' ')).toContain('excludes goodwill attributable to subsidiary NCI holders')
    expect(CANDIDATE_POLICY_RULES.intangiblesNciShare.status).toBe('unresolved')
    expect(CANDIDATE_POLICY_RULES.nciOtherEquityInstruments.rule).toContain('remain within total NCI')
    expect(CANDIDATE_POLICY_RULES.shareCounts.rule).toContain('period-end ordinary shares')
    expect(CANDIDATE_POLICY_RULES.separatelyPresentedLandUseRights.status).toBe('adopted')
    expect(CANDIDATE_POLICY_RULES.usGaap.status).toBe('retained-gap')
    expect(scenario.policyHashAtReview).toBe(SHADOW_POLICY_HASH)
    expect(SHADOW_POLICY_HASH).toBe(POLICY_V4_HASH)
    expect(POLICY_V4_HASH).toBe('04c9ce7719231358738ca61b12d69c196af325e1617569d114110a711d528be4')
    expect(scenario.publicBatchAtReview).toBe(SHADOW_BATCH)
    expect(SHADOW_BATCH).toBe('571bc30409ea82b41c732bbc27dc598534b3248faf6bb2a4382236b3b0960538')
    expect(publish.batch).toBe(SHADOW_BATCH)
    expect(artifact.coverage).toMatchObject({ valued: 929, refused: 190 })
    expect(artifact.coverage.reasons.KNOWN_FACT_ISSUE_WITHHELD).toBe(8)
    expect(scenario.publicFingerprintAtReview).toEqual({
      policyHash: SHADOW_POLICY_HASH,
      publishBatch: SHADOW_BATCH,
      coverage: { valued: 929, refused: 190, knownFactIssueWithheld: 8 },
      signals: { state: 'paused', currentRows: 0, referenceRows: 39, notApprovalRecord: true },
    })
    expect(signals.state).toBe('paused')
    expect(signals.rows).toHaveLength(0)
    expect(signals.lastQualified.rows).toHaveLength(39)
  })

  it('closes ten CAS goodwill gaps but produces no new point estimates', () => {
    const { base, policy, transition } = scenario.scope
    expect(policy.us8B2).toEqual({ issuers: 8, listings: 8, complete: 4, completeWithDateDisclosure: 3, bookCompleteTangiblePending: 1, incomplete: 0, pointEstimateReady: 4, withGapReasons: 1, singleGap: 0, doubleGap: 1 })
    expect(policy.nonUsB2).toEqual({ issuers: 13, listings: 21, complete: 1, completeWithDateDisclosure: 0, bookCompleteTangiblePending: 12, incomplete: 0, pointEstimateReady: 1, withGapReasons: 12, singleGap: 12, doubleGap: 0 })
    expect(policy.combinedB2).toEqual({ issuers: 21, listings: 29, complete: 5, completeWithDateDisclosure: 3, bookCompleteTangiblePending: 13, incomplete: 0, pointEstimateReady: 5, withGapReasons: 13, singleGap: 12, doubleGap: 1 })
    expect(base.gapReasonCounts).toEqual({ GOODWILL_NCI_ALLOCATION_UNVERIFIED: 11, INTANGIBLES_NCI_ALLOCATION_UNVERIFIED: 13 })
    expect(policy.gapReasonCounts).toEqual({ GOODWILL_NCI_ALLOCATION_UNVERIFIED: 1, INTANGIBLES_NCI_ALLOCATION_UNVERIFIED: 13 })
    expect(policy.openGapEntries).toBe(13)
    expect(policy.singleGapSymbols).toEqual(['SHSE:600016', 'SHSE:601166', 'SHSE:600000', 'SHSE:600036', 'SHSE:601288', 'SHSE:601328', 'SHSE:601398', 'SHSE:601988', 'SHSE:601939', 'SHSE:601628', 'SHSE:601601', 'SHSE:601318'])
    expect(policy.doubleGapSymbols).toEqual(['NYSE:RNR'])
    expect(transition.goodwillGapsClosed).toBe(10)
    expect([...transition.goodwillGapsClosedSymbols].sort()).toEqual(['SHSE:600000', 'SHSE:600036', 'SHSE:601166', 'SHSE:601288', 'SHSE:601318', 'SHSE:601328', 'SHSE:601398', 'SHSE:601601', 'SHSE:601939', 'SHSE:601988'])
    expect(transition.goodwillGapRemainingSymbols).toEqual(['NYSE:RNR'])
    expect([...transition.intangibleGapRemainingSymbols].sort()).toEqual(['NYSE:RNR', 'SHSE:600000', 'SHSE:600016', 'SHSE:600036', 'SHSE:601166', 'SHSE:601288', 'SHSE:601318', 'SHSE:601328', 'SHSE:601398', 'SHSE:601601', 'SHSE:601628', 'SHSE:601939', 'SHSE:601988'])
    expect(transition.newlyPointEstimateReadySymbols).toEqual([])
    expect(transition.policyAdjustedIntangibles).toEqual([{ symbol: 'SHSE:601939', addition: 11_548_000_000, valueBefore: 5_611_000_000, valueAfter: 17_159_000_000 }])
  })

  it('records CAS goodwill NCI zero for the ten affected issuers while leaving intangibles unresolved', () => {
    for (const symbol of ['SHSE:601166', 'SHSE:600000', 'SHSE:600036', 'SHSE:601288', 'SHSE:601328', 'SHSE:601398', 'SHSE:601988', 'SHSE:601939', 'SHSE:601601', 'SHSE:601318']) {
      const entry = bySymbol.get(symbol)
      expect(entry.baseGapReasons, symbol).toContain('GOODWILL_NCI_ALLOCATION_UNVERIFIED')
      expect(entry.policyGapReasons, symbol).toEqual(['INTANGIBLES_NCI_ALLOCATION_UNVERIFIED'])
      expect(entry.policyNciShareOfGoodwill, symbol).toBe(0)
      expect(entry.policyNciShareOfIntangibles, symbol).toBeNull()
      expect(entry.policyBridge.pointEstimateReady, symbol).toBe(false)
      expect(entry.policyBridge.parentTangibleCommonEquity, symbol).toBeNull()
      expect(entry.policyBridge.intangibleDeduction, symbol).toBeNull()
      expect(entry.policyDecisionsApplied, symbol).toContain('CAS_GOODWILL_NCI_SHARE_ZERO')
    }
    const cpic = bySymbol.get('SHSE:601601')
    expect(cpic.policyBridge).toMatchObject({ status: 'book-complete-tangible-pending', pointEstimateReady: false, preferredStock: 0, noncontrollingInterest: 32_081_000_000, goodwillDeduction: 1_357_000_000, epsStatus: 'reconciled', epsBasic: 5.5619, epsDiluted: 5.5379 })
    expect(cpic.policyNciOtherEquityInstruments).toEqual({ value: 20_134_000_000, status: null, residualAfterOtherEquityInstruments: 11_947_000_000 })
    const pingAn = bySymbol.get('SHSE:601318')
    expect(pingAn.policyBridge).toMatchObject({ status: 'book-complete-tangible-pending', pointEstimateReady: false, preferredStock: 0, noncontrollingInterest: 415_569_000_000, goodwillDeduction: 38_130_000_000, epsStatus: 'reconciled', epsBasic: 7.677, epsDiluted: 7.4434 })
    expect(pingAn.policyNciOtherEquityInstruments).toEqual({ value: null, status: 'reported-qualitative-not-quantified', residualAfterOtherEquityInstruments: null })
  })

  it('applies the land-use rule to CCB and preserves completing or absent-goodwill entries', () => {
    const ccb = bySymbol.get('SHSE:601939')
    expect(ccb.policyGapReasons).toEqual(['INTANGIBLES_NCI_ALLOCATION_UNVERIFIED'])
    expect(ccb.policyIntangibleInput).toEqual({ value: 17_159_000_000, baseValue: 5_611_000_000, addition: 11_548_000_000, basis: 'reported-consolidated-nci-allocation-not-disclosed+separately-presented-land-use-rights' })
    expect(ccb.policyBridge).toMatchObject({ status: 'book-complete-tangible-pending', pointEstimateReady: false, goodwillDeduction: 2_416_000_000, intangibleDeduction: null, parentTangibleCommonEquity: null })
    expect(ccb.policyDecisionsApplied).toContain('SEPARATELY_PRESENTED_LAND_USE_RIGHTS_ADDED_TO_INTANGIBLES')
    const chinaLife = bySymbol.get('SHSE:601628')
    expect(chinaLife.policyGapReasons).toEqual(['INTANGIBLES_NCI_ALLOCATION_UNVERIFIED'])
    expect(chinaLife.policyNciShareOfGoodwill).toBeNull()
    expect(chinaLife.policyBridge).toMatchObject({ status: 'book-complete-tangible-pending', pointEstimateReady: false, goodwillDeduction: 0, parentTangibleCommonEquity: null })
    const pingAnBank = bySymbol.get('SZSE:000001')
    expect(pingAnBank.policyGapReasons).toEqual([])
    expect(pingAnBank.policyBridge).toMatchObject({ status: 'complete', pointEstimateReady: true })
    expect(pingAnBank.policyUnresolvedItems).toEqual([])
  })

  it('leaves US RNR and the other US entries on the US GAAP path', () => {
    const rnr = bySymbol.get('NYSE:RNR')
    expect(rnr).toMatchObject({ policyApplied: false, baseBridgeStatus: 'book-complete-tangible-pending', policyBridgeStatus: 'book-complete-tangible-pending', policyPointEstimateReady: false, policyGapReasons: ['GOODWILL_NCI_ALLOCATION_UNVERIFIED', 'INTANGIBLES_NCI_ALLOCATION_UNVERIFIED'], policyNciShareOfGoodwill: null, policyNciShareOfIntangibles: null })
    expect(rnr.policyUnresolvedItems).toEqual(['INTANGIBLES_NCI_ALLOCATION_POLICY_UNRESOLVED', 'US_GAAP_REDEEMABLE_NCI_GOODWILL_ALLOCATION_UNRESOLVED', 'US_GAAP_REDEEMABLE_NCI_INTANGIBLES_ALLOCATION_UNRESOLVED'])
    expect(rnr.policyBridge).toMatchObject({ status: 'book-complete-tangible-pending', pointEstimateReady: false, goodwillDeduction: null, intangibleDeduction: null, parentTangibleCommonEquity: null })
    for (const symbol of ['NASDAQ:AGNC', 'NASDAQ:ARCC', 'NYSE:SYF']) expect(bySymbol.get(symbol)).toMatchObject({ policyApplied: false, policyGapReasons: [], policyPointEstimateReady: false })
    for (const symbol of ['NYSE:JXN', 'NYSE:LNC', 'NYSE:NLY', 'NYSE:WAL']) expect(bySymbol.get(symbol)).toMatchObject({ policyApplied: false, policyGapReasons: [], policyPointEstimateReady: true })
  })

  it('provides the candidate policy helpers for goodwill and land-use rights', () => {
    const reported = { goodwill: { status: 'reported', value: 100 }, noncontrollingInterest: { status: 'reported', value: 10 } }
    expect(getCandidatePolicyGoodwillNciShare(reported)).toBe(0)
    expect(getCandidatePolicyGoodwillNciShare({ goodwill: { status: 'reported', value: 100 }, noncontrollingInterest: { status: 'reported-zero', value: 0 } })).toBeNull()
    expect(getCandidatePolicyGoodwillNciShare({ goodwill: { status: 'reported-absent', value: 0 }, noncontrollingInterest: { status: 'reported', value: 10 } })).toBeNull()
    const baseComponents = { intangibles: { status: 'reported', value: 100, scope: 'consolidated', basis: 'reported' }, landUseRights: { status: 'reported', value: 25 } }
    expect(getCandidatePolicyIntangibles(baseComponents)).toMatchObject({ value: 125, scope: 'consolidated', policyLandUseRightsAddition: 25, policyBaseValue: 100 })
    expect(getCandidatePolicyIntangibles({ intangibles: baseComponents.intangibles })).toEqual(baseComponents.intangibles)
    expect(getCandidatePolicyUnresolvedItems('CAS', ['INTANGIBLES_NCI_ALLOCATION_UNVERIFIED'])).toEqual(['INTANGIBLES_NCI_ALLOCATION_POLICY_UNRESOLVED'])
    expect(getCandidatePolicyUnresolvedItems('US GAAP', ['GOODWILL_NCI_ALLOCATION_UNVERIFIED', 'INTANGIBLES_NCI_ALLOCATION_UNVERIFIED'])).toEqual(['INTANGIBLES_NCI_ALLOCATION_POLICY_UNRESOLVED', 'US_GAAP_REDEEMABLE_NCI_GOODWILL_ALLOCATION_UNRESOLVED', 'US_GAAP_REDEEMABLE_NCI_INTANGIBLES_ALLOCATION_UNRESOLVED'])
  })
})
