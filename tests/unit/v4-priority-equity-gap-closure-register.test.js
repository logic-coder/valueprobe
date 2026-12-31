import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { GAP_REGISTER_OUT, buildPriorityEquityGapClosureRegister } from '../../scripts/research/v4-priority-equity-gap-closure-register.mjs'
import { SHADOW_BATCH, SHADOW_POLICY_HASH } from '../../scripts/research/v4-b1-b2-shadow.mjs'
import { POLICY_V4_HASH } from '../../src/lib/policy-constants.js'

const register = buildPriorityEquityGapClosureRegister()
const raw = readFileSync(GAP_REGISTER_OUT, 'utf8')
const artifact = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
const publish = JSON.parse(readFileSync('public/data/publish.json', 'utf8'))
const signals = JSON.parse(readFileSync('public/data/signals.json', 'utf8'))
const audit = JSON.parse(readFileSync('docs/evidence/v4-priority-equity-gap-search-audit-2026-12-31.json', 'utf8'))
const bySymbol = new Map(register.entries.map((entry) => [entry.symbol, entry]))
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')

describe('priority equity bridge gap-closure register', () => {
  it('reproduces the committed register byte for byte and pins its inputs', () => {
    expect(JSON.stringify(register, null, 2) + '\n').toBe(raw)
    expect(JSON.parse(raw)).toEqual(register)
    expect(register.registerVersion).toBe(2)
    expect(register.role).toBe('valueprobe-v4-priority-equity-gap-closure-register')
    expect(register.status).toBe('candidate-register-only')
    expect(register.generatedAt).toBe('2026-12-31')
    expect(register.candidateOnly).toBe(true)
    expect(register.writesPublicArtifact).toBe(false)
    expect(register.publicValuesChanged).toBe(false)
    expect(register.entries).toHaveLength(21)
    expect(register.sources).toHaveLength(21)
    for (const source of register.sources) expect(source.sha256, source.file).toBe(sha256(source.file))
    expect(new Set(register.sources.map((source) => source.file)).size).toBe(register.sources.length)
    expect(register.sources.map((source) => source.file)).toEqual(expect.arrayContaining([
      'docs/evidence/v4-priority-us8-b2-components-stage5-shadow-2026-12-31.json',
      'docs/evidence/v4-priority-nonus-b2-pilots-stage13-shadow-2026-12-31.json',
      'docs/evidence/v4-priority-equity-gap-search-audit-2026-12-31.json',
      'docs/evidence/v4-priority-nonus24-b1-b2-gap-inventory-2026-12-31.json',
      'scripts/research/v4-evidence/priority-us8-stage5-equity-components-2026-12-31.json',
      'public/data/intrinsic/v4.json', 'public/data/publish.json', 'public/data/signals.json',
    ]))
  })

  it('keeps the public policy, values, withholding and signal state unchanged', () => {
    expect(register.policyHashAtReview).toBe(SHADOW_POLICY_HASH)
    expect(SHADOW_POLICY_HASH).toBe(POLICY_V4_HASH)
    expect(POLICY_V4_HASH).toBe('04c9ce7719231358738ca61b12d69c196af325e1617569d114110a711d528be4')
    expect(register.publicBatchAtReview).toBe(SHADOW_BATCH)
    expect(SHADOW_BATCH).toBe('571bc30409ea82b41c732bbc27dc598534b3248faf6bb2a4382236b3b0960538')
    expect(publish.batch).toBe(SHADOW_BATCH)
    expect(artifact.coverage).toMatchObject({ valued: 929, refused: 190 })
    expect(artifact.coverage.reasons.KNOWN_FACT_ISSUE_WITHHELD).toBe(8)
    expect(register.publicFingerprintAtReview).toEqual({
      policyHash: SHADOW_POLICY_HASH,
      publishBatch: SHADOW_BATCH,
      coverage: { valued: 929, refused: 190, knownFactIssueWithheld: 8 },
      signals: { state: 'paused', currentRows: 0, referenceRows: 39, notApprovalRecord: true },
    })
    expect(signals.state).toBe('paused')
    expect(signals.rows).toHaveLength(0)
    expect(signals.lastQualified.rows).toHaveLength(39)
  })

  it('summarizes the eight US and thirteen non-US B2 issuers without closing any gap', () => {
    expect(register.scope.priorityQueue).toEqual({ nonUsListings: 24, us8Listings: 8, totalListings: 32, nonUsB2ApplicableListings: 21, nonUsOwnerB2NotApplicableListings: 3 })
    expect(register.scope.us8B2).toEqual({
      issuers: 8, listings: 8, sourceReviewed: 8, complete: 5, completeWithDateDisclosure: 3, bookCompleteTangiblePending: 0, incomplete: 0, pointEstimateReady: 5, withGapReasons: 0, singleGap: 0, doubleGap: 0, withoutGapReasonsButNotPointReady: 3,
    })
    expect(register.scope.nonUsB2).toEqual({
      issuers: 13, listings: 21, sourceReviewed: 13, complete: 1, completeWithDateDisclosure: 0, bookCompleteTangiblePending: 12, incomplete: 0, pointEstimateReady: 1, withGapReasons: 12, singleGap: 2, doubleGap: 10, withoutGapReasonsButNotPointReady: 0,
    })
    expect(register.scope.combinedB2).toEqual({
      issuers: 21, listings: 29, sourceReviewed: 21, complete: 6, completeWithDateDisclosure: 3, bookCompleteTangiblePending: 12, incomplete: 0, pointEstimateReady: 6, withGapReasons: 12, singleGap: 2, doubleGap: 10, withoutGapReasonsButNotPointReady: 3,
    })
    expect(register.scope.openGapEntries).toBe(12)
    expect(register.scope.singleGapSymbols).toEqual(['SHSE:600016', 'SHSE:601628'])
    expect(register.scope.doubleGapSymbols).toEqual(['SHSE:601166', 'SHSE:600000', 'SHSE:600036', 'SHSE:601288', 'SHSE:601328', 'SHSE:601398', 'SHSE:601988', 'SHSE:601939', 'SHSE:601601', 'SHSE:601318'])
    expect(register.scope.noGapButNotPointReadySymbols).toEqual(['NASDAQ:AGNC', 'NASDAQ:ARCC', 'NYSE:SYF'])
    expect(register.scope.gapReasonCounts).toEqual({ GOODWILL_NCI_ALLOCATION_UNVERIFIED: 10, INTANGIBLES_NCI_ALLOCATION_UNVERIFIED: 12 })
    expect(register.scope.ownerListingsB2NotApplicable.map((item) => item.symbol)).toEqual(['SHSE:601857', 'SZSE:000568', 'SZSE:000651'])
    expect(register.scope.ownerListingsB2NotApplicable.every((item) => item.b2Applicable === false && item.baselineValuationPath === 'owner-funding-consistent')).toBe(true)
  })

  it('records RNR closed by US8 stage 5 while date-only US entries have no allocation gap', () => {
    expect(register.gapRequirements).toHaveLength(2)
    const goodwillGap = register.gapRequirements.find((item) => item.code === 'GOODWILL_NCI_ALLOCATION_UNVERIFIED')
    const intangibleGap = register.gapRequirements.find((item) => item.code === 'INTANGIBLES_NCI_ALLOCATION_UNVERIFIED')
    expect(goodwillGap).toMatchObject({ missingInput: 'nciShareOfGoodwill', status: 'open', affectedCount: 10 })
    expect(goodwillGap.affectedSymbols).not.toContain('NYSE:RNR')
    expect(goodwillGap.affectedSymbols).toContain('SHSE:601318')
    expect(intangibleGap).toMatchObject({ missingInput: 'nciShareOfIntangibles', status: 'open', affectedCount: 12 })
    expect(intangibleGap.affectedSymbols).not.toContain('NYSE:RNR')
    expect(intangibleGap.affectedSymbols).toContain('SHSE:600016')
    expect(intangibleGap.affectedSymbols).toContain('SHSE:601628')
    expect(intangibleGap.affectedSymbols).not.toContain('NASDAQ:AGNC')
    const rnr = bySymbol.get('NYSE:RNR')
    expect(rnr).toMatchObject({
      queue: 'us8', bridgeStatus: 'complete', pointEstimateReady: true,
      gapReasons: [], pointReadinessBlockers: [], missingInputs: [], bookPerShare: 247.0036, otherClaimsStatus: 'placed',
    })
    expect(rnr.nciShares).toMatchObject({ goodwill: 0, intangibles: 0 })
    expect(rnr.nciShares.sourceLocation).toContain('Tangible Book Value Per Common Share')
    expect(rnr.amounts).toEqual({
      parentEquity: 11_608_657_000, totalEquity: null, noncontrollingInterest: null, redeemableNoncontrollingInterest: 7_602_092_000, preferredStock: 750_000_000, parentCommonEquity: 10_858_657_000,
      expectedGoodwill: 300_534_000, expectedIntangibles: 332_553_000, goodwillDeduction: 300_534_000, intangibleDeduction: 332_553_000, parentTangibleCommonEquity: 10_225_570_000,
    })
    expect(rnr.bridgeReasons).toEqual(['REDEEMABLENONCONTROLLINGINTEREST_CLAIM_PLACEMENT_RECORDED'])
    const wal = bySymbol.get('NYSE:WAL')
    expect(wal).toMatchObject({ bridgeStatus: 'complete', pointEstimateReady: true, gapReasons: [], pointReadinessBlockers: [] })
    expect(wal.nciShares).toMatchObject({ goodwill: 0, intangibles: 0 })
    for (const symbol of ['NASDAQ:AGNC', 'NASDAQ:ARCC', 'NYSE:SYF']) {
      const entry = bySymbol.get(symbol)
      expect(entry).toMatchObject({ bridgeStatus: 'complete-with-date-disclosure', pointEstimateReady: false, gapReasons: [], pointReadinessBlockers: ['SHARE_DATE_AFTER_PERIOD_END'] })
    }
  })

  it('keeps the twelve non-US allocation gaps open and records their source status', () => {
    const minsheng = bySymbol.get('SHSE:600016')
    expect(minsheng).toMatchObject({ bridgeStatus: 'book-complete-tangible-pending', pointEstimateReady: false, gapReasons: ['INTANGIBLES_NCI_ALLOCATION_UNVERIFIED'], missingInputs: ['nciShareOfIntangibles'], listingCount: 1 })
    expect(minsheng.amounts).toMatchObject({ goodwill: 208_000_000, intangibles: 8_811_000_000, goodwillDeduction: 208_000_000, intangibleDeduction: null })
    const chinaLife = bySymbol.get('SHSE:601628')
    expect(chinaLife).toMatchObject({ bridgeStatus: 'book-complete-tangible-pending', pointEstimateReady: false, gapReasons: ['INTANGIBLES_NCI_ALLOCATION_UNVERIFIED'], missingInputs: ['nciShareOfIntangibles'], listingCount: 2 })
    expect(chinaLife.amounts).toMatchObject({ goodwill: 0, goodwillStatus: 'reported-absent', intangibles: 8_090_000_000, preferredStock: 0, preferredStockStatus: 'reported-absent', goodwillDeduction: 0, intangibleDeduction: null })
    const ccb = bySymbol.get('SHSE:601939')
    expect(ccb.gapReasons).toEqual(['GOODWILL_NCI_ALLOCATION_UNVERIFIED', 'INTANGIBLES_NCI_ALLOCATION_UNVERIFIED'])
    expect(ccb.amounts).toMatchObject({ goodwill: 2_416_000_000, intangibles: 5_611_000_000, goodwillDeduction: null, intangibleDeduction: null })
    const cpic = bySymbol.get('SHSE:601601')
    expect(cpic.gapReasons).toEqual(['GOODWILL_NCI_ALLOCATION_UNVERIFIED', 'INTANGIBLES_NCI_ALLOCATION_UNVERIFIED'])
    expect(cpic.nciComposition).toEqual({ otherEquityInstruments: 20_134_000_000, otherEquityInstrumentsStatus: null, residualAfterOtherEquityInstruments: 11_947_000_000 })
    const pingAn = bySymbol.get('SHSE:601318')
    expect(pingAn.nciComposition).toEqual({ otherEquityInstruments: null, otherEquityInstrumentsStatus: 'reported-qualitative-not-quantified', residualAfterOtherEquityInstruments: null })
    const pending = register.entries.filter((entry) => entry.queue === 'nonUsB2' && entry.gapReasons.length > 0)
    expect(pending).toHaveLength(12)
    expect(pending.every((entry) => entry.sourceReviewed === true)).toBe(true)
    expect(pending.every((entry) => entry.negativeSearch?.explicitNciAllocationFound === false)).toBe(true)
    expect(pending.every((entry) => entry.sourceReviewed && entry.bridgeStatus === 'book-complete-tangible-pending' && entry.pointEstimateReady === false)).toBe(true)
  })

  it('pins the negative-search audit and policy memo items separately from bridge gaps', () => {
    expect(register.negativeSearchAudit.file).toBe('docs/evidence/v4-priority-equity-gap-search-audit-2026-12-31.json')
    expect(register.negativeSearchAudit.sha256).toBe(sha256(register.negativeSearchAudit.file))
    expect(register.negativeSearchAudit.summary).toEqual({
      issuersSearched: 12, cooccurrencePages: 11, explicitNciAllocationsFound: 0, gapReasonOccurrences: 22,
      classificationCounts: { 'accounting-policy-only': 3, 'prudential-capital-deduction-only': 4, 'capital-management-narrative-only': 1, 'business-combination-note-with-no-goodwill-allocation': 1, 'non-recurring-measurement-note-unrelated': 1, 'cash-flow-minority-investment-note-unrelated': 1 },
    })
    expect(register.negativeSearchAudit.method).toMatchObject({ terms: ['商誉', '无形资产'], proximityTerms: ['少数股东', '非控股'], window: { beforeChars: 180, afterChars: 320 } })
    expect(audit.issuers).toHaveLength(12)
    expect(audit.issuers.every((item) => item.explicitNciAllocationFound === false)).toBe(true)
    expect(audit.issuers.find((item) => item.symbol === 'SHSE:600016').cooccurrencePages).toEqual([])
    expect(audit.issuers.find((item) => item.symbol === 'SHSE:601601').cooccurrencePages.map((item) => item.page)).toEqual([207, 309])
    expect(audit.issuers.find((item) => item.symbol === 'SHSE:601318').cooccurrencePages.map((item) => item.page)).toEqual([195])
    expect(register.policyMemoItems).toHaveLength(6)
    const landUse = register.policyMemoItems.find((item) => item.symbol === 'SHSE:601939' && item.item === 'separately-presented-land-use-rights')
    expect(landUse).toMatchObject({ value: 11_548_000_000, bankValue: 11_036_000_000, bridgeMapped: false })
    expect(register.policyMemoItems.find((item) => item.symbol === 'SHSE:601628')).toMatchObject({ item: 'share-class-split-rounded-only', classes: [{ name: '普通股（A股及H股合计）', shares: 28_264_705_000, economicRights: 'common' }] })
    const cpicNci = register.policyMemoItems.find((item) => item.symbol === 'SHSE:601601' && item.item === 'nci-other-equity-instruments')
    expect(cpicNci).toMatchObject({ value: 20_134_000_000, residualAfterOtherEquityInstruments: 11_947_000_000 })
    expect(register.policyMemoItems.find((item) => item.symbol === 'SHSE:601601' && item.item === 'convertible-instruments')).toMatchObject({ combinedPotentialHShares: 398_463_114, status: 'outstanding-none-converted' })
    expect(register.policyMemoItems.find((item) => item.symbol === 'SHSE:601318' && item.item === 'nci-other-equity-instruments')).toMatchObject({ value: null, status: 'reported-qualitative-not-quantified' })
    expect(register.policyMemoItems.find((item) => item.symbol === 'SHSE:601318' && item.item === 'convertible-instruments')).toMatchObject({ combinedPotentialHShares: 892_793_807, antiDilutive: true, status: 'outstanding-none-converted' })
  })
})
