import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { NONUS_B2_STAGE3_EVIDENCE, NONUS_B2_STAGE3_OUT, SHADOW_BATCH, SHADOW_POLICY_HASH, buildNonUsB2PilotsStage3Shadow } from '../../scripts/research/v4-priority-nonus-b2-pilots-stage3-shadow.mjs'
import { POLICY_V4_HASH } from '../../src/lib/policy-constants.js'

const ledger = buildNonUsB2PilotsStage3Shadow()
const rawLedger = readFileSync(NONUS_B2_STAGE3_OUT, 'utf8')
const evidence = NONUS_B2_STAGE3_EVIDENCE.map((file) => JSON.parse(readFileSync(file, 'utf8')))
const inventory = JSON.parse(readFileSync('docs/evidence/v4-priority-nonus24-b1-b2-gap-inventory-2026-12-31.json', 'utf8'))
const artifact = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
const publish = JSON.parse(readFileSync('public/data/publish.json', 'utf8'))
const signals = JSON.parse(readFileSync('public/data/signals.json', 'utf8'))
const bySymbol = new Map(ledger.entries.map((entry) => [entry.symbol, entry]))
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')

describe('priority non-US B2 pilot batch stage 3', () => {
  it('reproduces the committed stage 3 shadow byte for byte and pins its inputs', () => {
    expect(JSON.stringify(ledger, null, 2) + '\n').toBe(rawLedger)
    expect(JSON.parse(rawLedger)).toEqual(ledger)
    for (const source of ledger.sources) expect(source.sha256, source.file).toBe(sha256(source.file))
    expect(ledger.sources.map((source) => source.file)).toEqual([
      NONUS_B2_STAGE3_EVIDENCE[0],
      NONUS_B2_STAGE3_EVIDENCE[1],
      NONUS_B2_STAGE3_EVIDENCE[2],
      'docs/evidence/v4-priority-nonus24-b1-b2-gap-inventory-2026-12-31.json',
      'scripts/research/v4-evidence/priority-nonus-b1-issuer-route-evidence-2026-12-31.json',
      'docs/evidence/v4-priority-nonus24-b1-shadow-2026-12-31.json',
      'docs/evidence/v4-priority-nonus-b2-pilots-stage2-shadow-2026-12-31.json',
      'public/data/SZSE-000001.json',
      'public/data/SHSE-600016.json',
      'public/data/SHSE-601166.json',
      'public/data/intrinsic/v4.json',
      'public/data/publish.json',
    ])
  })

  it('keeps candidate scope at three issuers and preserves public state', () => {
    expect(ledger.status).toBe('candidate-shadow-only')
    expect(ledger.candidateOnly).toBe(true)
    expect(ledger.writesPublicArtifact).toBe(false)
    expect(ledger.publicValuesChanged).toBe(false)
    expect(ledger.policyHashAtReview).toBe(SHADOW_POLICY_HASH)
    expect(SHADOW_POLICY_HASH).toBe(POLICY_V4_HASH)
    expect(POLICY_V4_HASH).toBe('04c9ce7719231358738ca61b12d69c196af325e1617569d114110a711d528be4')
    expect(SHADOW_BATCH).toBe('571bc30409ea82b41c732bbc27dc598534b3248faf6bb2a4382236b3b0960538')
    expect(publish.batch).toBe(SHADOW_BATCH)
    expect(artifact.coverage).toMatchObject({ valued: 929, refused: 190 })
    expect(artifact.coverage.reasons.KNOWN_FACT_ISSUE_WITHHELD).toBe(8)
    expect(ledger.publicFingerprintAtReview).toEqual({ publishBatch: SHADOW_BATCH, coverage: { valued: 929, refused: 190, knownFactIssueWithheld: 8 } })
    expect(signals.state).toBe('paused')
    expect(signals.rows).toHaveLength(0)
    expect(signals.lastQualified.rows).toHaveLength(39)
    expect(signals.reference.notApprovalRecord).toBe(true)
    expect(ledger.entries.every((entry) => entry.usedForPublication === false)).toBe(true)
    expect(ledger.counts).toEqual({ names: 3, sourceReviewed: 3, complete: 1, completeWithDateDisclosure: 0, bookCompleteTangiblePending: 2, incomplete: 0, pointEstimateReady: 1 })
    expect(ledger.scope).toEqual({
      pilotIssuers: 3,
      pilotListings: 3,
      b2ApplicableListingsIn24: 21,
      b2ApplicableIssuersIn24: 13,
      baselineContractReadyListings: 0,
      candidatePointEstimateReadyListings: 1,
      candidatePointEstimateReadyIssuers: 1,
      bookCompleteTangiblePendingListings: 2,
      bookCompleteTangiblePendingIssuers: 2,
      unpilotedB2ApplicableListings: 18,
      unpilotedB2ApplicableIssuers: 10,
      b2ApplicableListingsWithoutPointEstimateReady: 20,
      b2ApplicableIssuersWithoutPointEstimateReady: 12,
    })
  })

  it('keeps the earlier Ping An and Minsheng pilots unchanged in the stage 3 batch', () => {
    const pingAn = bySymbol.get('SZSE:000001')
    expect(pingAn.decision).toBe('candidate-point-estimate-ready')
    expect(pingAn.b2Bridge.status).toBe('complete')
    expect(pingAn.b2Bridge.parentCommonBookPerShare).toBe(23.2522)
    expect(pingAn.gapReasons).toEqual([])
    const minsheng = bySymbol.get('SHSE:600016')
    expect(minsheng.decision).toBe('candidate-book-complete-tangible-pending')
    expect(minsheng.b2Bridge.parentCommonBookPerShare).toBe(12.8964)
    expect(minsheng.b2Bridge.goodwillDeduction).toBe(208_000_000)
    expect(minsheng.gapReasons).toEqual(['INTANGIBLES_NCI_ALLOCATION_UNVERIFIED'])
    expect(ledger.priorStage).toMatchObject({ file: 'docs/evidence/v4-priority-nonus-b2-pilots-stage2-shadow-2026-12-31.json', retainedAsHistoricalStage: true })
    expect(ledger.priorStage.counts).toEqual({ names: 2, sourceReviewed: 2, complete: 1, completeWithDateDisclosure: 0, bookCompleteTangiblePending: 1, incomplete: 0, pointEstimateReady: 1 })
  })

  it('pins the Xingye Bank report metadata and nine page-sourced excerpts', () => {
    const entry = bySymbol.get('SHSE:601166')
    const xingye = evidence[2].entries[0]
    expect(entry.sourceReview).toMatchObject({
      status: 'candidate-primary-source-reviewed',
      reviewedAt: '2026-12-31',
      sourceCount: 9,
      allSourcesValidated: true,
      b1RecordId: 'B1-601166-2026-12-31',
      b1Decision: 'verified-route',
      b1Route: 'residual-income',
    })
    expect(entry.sourceReview.filing).toEqual({
      form: 'annual-report',
      announcementId: '1225039240',
      filedAt: '2026-03-27',
      url: 'https://static.cninfo.com.cn/finalpage/2026-03-27/1225039240.PDF',
      pdfSha256: '8ad7c2264a38441715cafd485a9214f0c180bc1eb037837bb0403013fadd586c',
      periodEnd: '2025-12-31',
      pageCount: 348,
    })
    expect(entry.listingSymbols).toEqual(['SHSE:601166'])
    expect(entry.listingRole).toBe('A-only-listing')
    expect(xingye.sources.map((source) => source.page).sort((left, right) => left - right)).toEqual([30, 169, 188, 190, 197, 222, 253, 270, 281])
    for (const source of xingye.sources) {
      expect(source, 'page ' + source.page).toMatchObject({
        type: 'cninfo-annual-report', form: 'annual-report', periodEnd: '2025-12-31',
        announcementId: '1225039240', filedAt: '2026-03-27', pdfSha256: '8ad7c2264a38441715cafd485a9214f0c180bc1eb037837bb0403013fadd586c', documentTitle: '兴业银行2025年年度报告',
      })
      expect(source.location, 'page ' + source.page).toBeTruthy()
      expect(source.excerpt.length, 'page ' + source.page).toBeGreaterThanOrEqual(20)
    }
    const excerpt = new Map(xingye.sources.map((source) => [source.page, source.excerpt]))
    expect(excerpt.get(30)).toContain('821,716 766,106 7.26 710,422')
    expect(excerpt.get(30)).toContain('38.83 36.88 5.29 34.20')
    expect(excerpt.get(169)).toContain('21,162,855,196')
    expect(excerpt.get(188)).toContain('无形资产 1,059 1,122 927 1,006')
    expect(excerpt.get(188)).toContain('商誉 13 532 532 – –')
    expect(excerpt.get(190)).toContain('其他权益工具 28 82,612')
    expect(excerpt.get(190)).toContain('永续债 80,000')
    expect(excerpt.get(190)).toContain('可转换债券权益成分 2,612')
    expect(excerpt.get(190)).toContain('归属于母公司股东权益合计 901,716')
    expect(excerpt.get(190)).toContain('少数股东权益 11,930')
    expect(excerpt.get(197)).toContain('三、 2025年12月31日余额')
    expect(excerpt.get(222)).toContain('兴业国际信托有限公司 福州 信托业务 10,000 73 73')
    expect(excerpt.get(253)).toContain('13. 商誉 兴业国际信托有限公司')
    expect(excerpt.get(253)).toContain('账面价值 532 – – 532')
    expect(excerpt.get(270)).toContain('可转换公司债券权益成分 28.1 2,612')
    expect(excerpt.get(270)).toContain('优先股 28.2 – 55,842')
    expect(excerpt.get(270)).toContain('永续债 28.3 80,000')
    expect(excerpt.get(281)).toContain('归属于普通股股东的当期净利润 72,736')
    expect(excerpt.get(281)).toContain('本年度用于计算稀释每股收益的净利润 73,924')
    expect(excerpt.get(281)).toContain('稀释每股收益（人民币元） 3.21 3.23')
  })

  it('completes Xingye book equity and basic/diluted EPS while leaving NCI allocation pending', () => {
    const entry = bySymbol.get('SHSE:601166')
    const bridge = entry.b2Bridge
    expect(entry.decision).toBe('candidate-book-complete-tangible-pending')
    expect(entry.resolved).toBe(false)
    expect(entry.validationFailures).toEqual([])
    expect(entry.gapReasons).toEqual(['GOODWILL_NCI_ALLOCATION_UNVERIFIED', 'INTANGIBLES_NCI_ALLOCATION_UNVERIFIED'])
    expect(Object.values(entry.validationChecks).every(Boolean)).toBe(true)
    expect(bridge.status).toBe('book-complete-tangible-pending')
    expect(bridge.bookStatus).toBe('complete')
    expect(bridge.tangibleStatus).toBe('pending-source-scope')
    expect(bridge.pointEstimateReady).toBe(false)
    expect(bridge.parentEquity).toBe(901_716_000_000)
    expect(bridge.totalEquity).toBe(913_646_000_000)
    expect(bridge.noncontrollingInterest).toBe(11_930_000_000)
    expect(bridge.preferredStock).toBe(80_000_000_000)
    expect(bridge.parentCommonEquity).toBe(821_716_000_000)
    expect(bridge.parentCommonBookPerShare).toBe(38.8282)
    expect(bridge.goodwillDeduction).toBeNull()
    expect(bridge.intangibleDeduction).toBeNull()
    expect(bridge.parentTangibleCommonEquity).toBeNull()
    expect(bridge.shares).toMatchObject({ status: 'exact', basis: 'period-end-outstanding', count: 21_162_855_196, asOf: '2025-12-31', periodEnd: '2025-12-31' })
    expect(bridge.reconciliation).toEqual({ totalEquity: 913_646_000_000, parentEquity: 901_716_000_000, noncontrollingInterest: 11_930_000_000, difference: 0, status: 'reconciled' })
    expect(bridge.eps.status).toBe('reconciled')
    expect(bridge.eps.commonNetIncome).toBe(72_736_000_000)
    expect(bridge.eps.commonNetIncomeDiluted).toBe(73_924_000_000)
    expect(bridge.eps.weightedAverageBasicShares).toBe(21_001_000_000)
    expect(bridge.eps.weightedAverageDilutedShares).toBe(23_021_000_000)
    expect(bridge.eps.calculatedBasicEps).toBe(3.4635)
    expect(bridge.eps.calculatedDilutedEps).toBe(3.2112)
    expect(bridge.eps.reportedBasicEps).toBe(3.46)
    expect(bridge.eps.reportedDilutedEps).toBe(3.21)
    expect(bridge.eps.checks.basic.status).toBe('reconciled')
    expect(bridge.eps.checks.diluted.status).toBe('reconciled')
  })

  it('keeps perpetual bonds as prior claims but not the convertible equity component', () => {
    const entry = bySymbol.get('SHSE:601166')
    const xingye = evidence[2].entries[0]
    const components = xingye.components
    expect(components.preferredStock.value).toBe(80_000_000_000)
    expect(components.preferredStock.basis).toBe('perpetual-only-prior-claim')
    expect(components.preferredStock.composition).toEqual([{ name: '优先股', value: 0 }, { name: '永续债', value: 80_000_000_000 }])
    expect(components.preferredStock.excludedFromPreferredClaim).toEqual([{ name: '可转换债券权益成分', value: 2_612_000_000 }])
    expect(components.preferredStock.source.page).toBe(190)
    expect(components.preferredStock.detailSource.page).toBe(270)
    expect(components.goodwill.value).toBe(532_000_000)
    expect(components.goodwill.scope).toBe('consolidated')
    expect(components.goodwill.source.page).toBe(253)
    expect(components.goodwill.ownershipSource.page).toBe(222)
    expect(components.intangibles.value).toBe(1_059_000_000)
    expect(components.intangibles.scope).toBe('consolidated')
    expect(components.intangibles.source.page).toBe(188)
    expect(components.noncontrollingInterest).toMatchObject({ status: 'reported', value: 11_930_000_000 })
    expect(xingye.openSourceGaps).toHaveLength(2)
    expect(xingye.openSourceGaps.join(' ')).toContain('NCI share of goodwill')
    expect(xingye.openSourceGaps.join(' ')).toContain('NCI share of consolidated intangible assets')
    expect(entry.treasuryShares).toMatchObject({ status: 'reported-absent', value: 0 })
    expect(entry.treasuryShares.sources.map((source) => source.page)).toEqual([169, 190])
  })

  it('separates public TTM fields and records the remaining B2 scope', () => {
    const xingye = bySymbol.get('SHSE:601166').publicComparison
    expect(xingye).toMatchObject({
      file: 'public/data/SHSE-601166.json',
      usedAsEvidence: false,
      publicTtmPeriod: '2026-09',
      publicTtmBookValuePerShare: 40.33,
      publicTtmEps: 3.36,
      publicLatestAnnualPeriod: '2025-12',
      publicLatestAnnualBookValuePerShare: 38.83,
      publicLatestAnnualEps: 3.44,
    })
    expect(xingye.note).toContain('not FY2025 B2 evidence')
    expect(bySymbol.get('SHSE:600016').publicComparison).toMatchObject({ publicTtmBookValuePerShare: 13.12, publicTtmEps: 0.53, publicLatestAnnualBookValuePerShare: 12.9, publicLatestAnnualEps: 0.64 })
    expect(bySymbol.get('SZSE:000001').publicComparison).toMatchObject({ publicTtmBookValuePerShare: 24.56, publicTtmEps: 2.14, publicLatestAnnualBookValuePerShare: 23.25, publicLatestAnnualEps: 2.07 })
    expect(ledger.relatedBaselineInventory.baselineB2).toEqual({ applicableListings: 21, applicableIssuers: 13, contractReadyListings: 0 })
    expect(inventory.summary.b2).toMatchObject({ applicableListings: 21, contractReadyListings: 0, notApplicableListings: 3 })
    expect(ledger.gapSummary).toEqual(['SHSE:600016: INTANGIBLES_NCI_ALLOCATION_UNVERIFIED', 'SHSE:601166: GOODWILL_NCI_ALLOCATION_UNVERIFIED, INTANGIBLES_NCI_ALLOCATION_UNVERIFIED'])
    expect(ledger.notes.join(' ')).toContain('US RNR remains open')
    expect(ledger.notes.join(' ')).toContain('convertible-bond equity component is not treated as a prior claim')
    expect(ledger.scope).toMatchObject({ unpilotedB2ApplicableListings: 18, unpilotedB2ApplicableIssuers: 10, b2ApplicableListingsWithoutPointEstimateReady: 20, b2ApplicableIssuersWithoutPointEstimateReady: 12 })
  })
})