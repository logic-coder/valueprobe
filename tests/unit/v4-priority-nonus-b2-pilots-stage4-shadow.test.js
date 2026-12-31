import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { NONUS_B2_STAGE4_EVIDENCE, NONUS_B2_STAGE4_OUT, SHADOW_BATCH, SHADOW_POLICY_HASH, buildNonUsB2PilotsStage4Shadow } from '../../scripts/research/v4-priority-nonus-b2-pilots-stage4-shadow.mjs'
import { POLICY_V4_HASH } from '../../src/lib/policy-constants.js'

const ledger = buildNonUsB2PilotsStage4Shadow()
const rawLedger = readFileSync(NONUS_B2_STAGE4_OUT, 'utf8')
const evidence = NONUS_B2_STAGE4_EVIDENCE.map((file) => JSON.parse(readFileSync(file, 'utf8')))
const inventory = JSON.parse(readFileSync('docs/evidence/v4-priority-nonus24-b1-b2-gap-inventory-2026-12-31.json', 'utf8'))
const artifact = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
const publish = JSON.parse(readFileSync('public/data/publish.json', 'utf8'))
const signals = JSON.parse(readFileSync('public/data/signals.json', 'utf8'))
const bySymbol = new Map(ledger.entries.map((entry) => [entry.symbol, entry]))
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')

describe('priority non-US B2 pilot batch stage 4', () => {
  it('reproduces the committed stage 4 shadow byte for byte and pins its inputs', () => {
    expect(JSON.stringify(ledger, null, 2) + '\n').toBe(rawLedger)
    expect(JSON.parse(rawLedger)).toEqual(ledger)
    for (const source of ledger.sources) expect(source.sha256, source.file).toBe(sha256(source.file))
    expect(ledger.sources.map((source) => source.file)).toEqual([
      NONUS_B2_STAGE4_EVIDENCE[0],
      NONUS_B2_STAGE4_EVIDENCE[1],
      NONUS_B2_STAGE4_EVIDENCE[2],
      NONUS_B2_STAGE4_EVIDENCE[3],
      'docs/evidence/v4-priority-nonus24-b1-b2-gap-inventory-2026-12-31.json',
      'scripts/research/v4-evidence/priority-nonus-b1-issuer-route-evidence-2026-12-31.json',
      'docs/evidence/v4-priority-nonus24-b1-shadow-2026-12-31.json',
      'docs/evidence/v4-priority-nonus-b2-pilots-stage3-shadow-2026-12-31.json',
      'public/data/SZSE-000001.json',
      'public/data/SHSE-600016.json',
      'public/data/SHSE-601166.json',
      'public/data/SHSE-600000.json',
      'public/data/intrinsic/v4.json',
      'public/data/publish.json',
    ])
  })

  it('keeps candidate scope at four issuers and preserves public state', () => {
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
    expect(ledger.counts).toEqual({ names: 4, sourceReviewed: 4, complete: 1, completeWithDateDisclosure: 0, bookCompleteTangiblePending: 3, incomplete: 0, pointEstimateReady: 1 })
    expect(ledger.scope).toEqual({
      pilotIssuers: 4,
      pilotListings: 4,
      b2ApplicableListingsIn24: 21,
      b2ApplicableIssuersIn24: 13,
      baselineContractReadyListings: 0,
      candidatePointEstimateReadyListings: 1,
      candidatePointEstimateReadyIssuers: 1,
      bookCompleteTangiblePendingListings: 3,
      bookCompleteTangiblePendingIssuers: 3,
      unpilotedB2ApplicableListings: 17,
      unpilotedB2ApplicableIssuers: 9,
      b2ApplicableListingsWithoutPointEstimateReady: 20,
      b2ApplicableIssuersWithoutPointEstimateReady: 12,
    })
  })

  it('keeps Ping An, Minsheng and Xingye unchanged in the stage 4 batch', () => {
    expect(bySymbol.get('SZSE:000001')).toMatchObject({ decision: 'candidate-point-estimate-ready', resolved: true })
    expect(bySymbol.get('SZSE:000001').b2Bridge.parentCommonBookPerShare).toBe(23.2522)
    expect(bySymbol.get('SHSE:600016')).toMatchObject({ decision: 'candidate-book-complete-tangible-pending', resolved: false })
    expect(bySymbol.get('SHSE:600016').gapReasons).toEqual(['INTANGIBLES_NCI_ALLOCATION_UNVERIFIED'])
    expect(bySymbol.get('SHSE:601166')).toMatchObject({ decision: 'candidate-book-complete-tangible-pending', resolved: false })
    expect(bySymbol.get('SHSE:601166').gapReasons).toEqual(['GOODWILL_NCI_ALLOCATION_UNVERIFIED', 'INTANGIBLES_NCI_ALLOCATION_UNVERIFIED'])
    expect(ledger.priorStage).toMatchObject({ file: 'docs/evidence/v4-priority-nonus-b2-pilots-stage3-shadow-2026-12-31.json', retainedAsHistoricalStage: true })
    expect(ledger.priorStage.counts).toEqual({ names: 3, sourceReviewed: 3, complete: 1, completeWithDateDisclosure: 0, bookCompleteTangiblePending: 2, incomplete: 0, pointEstimateReady: 1 })
  })

  it('pins the Pudong Bank report metadata and eleven page-sourced excerpts', () => {
    const entry = bySymbol.get('SHSE:600000')
    const pudong = evidence[3].entries[0]
    expect(entry.sourceReview).toMatchObject({
      status: 'candidate-primary-source-reviewed',
      reviewedAt: '2026-12-31',
      sourceCount: 11,
      allSourcesValidated: true,
      b1RecordId: 'B1-600000-2026-12-31',
      b1Decision: 'verified-route',
      b1Route: 'residual-income',
    })
    expect(entry.sourceReview.filing).toEqual({
      form: 'annual-report',
      announcementId: '1225062336',
      filedAt: '2026-03-31',
      url: 'https://static.cninfo.com.cn/finalpage/2026-03-31/1225062336.PDF',
      pdfSha256: 'e4d1cff0461c0ef24d26551ca68e31ad323a1b3eadd8a3c03f00feada364de22',
      periodEnd: '2025-12-31',
      pageCount: 454,
    })
    expect(entry.listingSymbols).toEqual(['SHSE:600000'])
    expect(entry.listingRole).toBe('A-only-listing')
    expect(pudong.sources.map((source) => source.page).sort((left, right) => left - right)).toEqual([29, 80, 133, 157, 159, 225, 226, 227, 242, 256, 261])
    for (const source of pudong.sources) {
      expect(source, 'page ' + source.page).toMatchObject({
        type: 'cninfo-annual-report', form: 'annual-report', periodEnd: '2025-12-31',
        announcementId: '1225062336', filedAt: '2026-03-31', pdfSha256: 'e4d1cff0461c0ef24d26551ca68e31ad323a1b3eadd8a3c03f00feada364de22', documentTitle: '上海浦东发展银行股份有限公司2025年年度报告',
      })
      expect(source.location, 'page ' + source.page).toBeTruthy()
      expect(source.excerpt.length, 'page ' + source.page).toBeGreaterThanOrEqual(20)
    }
    const excerpt = new Map(pudong.sources.map((source) => [source.page, source.excerpt]))
    expect(excerpt.get(29)).toContain('归属于母公司普通股股东的净资产 736,995')
    expect(excerpt.get(29)).toContain('22.13 22.36 -1.03 20.95')
    expect(excerpt.get(80)).toContain('其他权益工具 79,919 82,701')
    expect(excerpt.get(80)).toContain('少数股东权益 7,516 8,452')
    expect(excerpt.get(80)).toContain('33,305,838,300')
    expect(excerpt.get(133)).toContain('普通股股份总数 29,352,178,302')
    expect(excerpt.get(133)).toContain('3,953,659,998')
    expect(excerpt.get(157)).toContain('无形资产 五、11 9,217 9,584 6,737 7,117')
    expect(excerpt.get(157)).toContain('商誉 五、12 5,351 5,351 - -')
    expect(excerpt.get(159)).toContain('归属于母公司股东 权益合计 816,914 736,329')
    expect(excerpt.get(159)).toContain('少数股东权益 7,516 8,452')
    expect(excerpt.get(225)).toContain('账面价值 2025 年12 月31 日 5,314 1,667 2,236 9,217')
    expect(excerpt.get(226)).toContain('商誉 - 上海信托 5,351 5,351')
    expect(excerpt.get(226)).toContain('97.33%')
    expect(excerpt.get(227)).toContain('上海信托 4,739 4,739')
    expect(excerpt.get(227)).toContain('上海信托子公司 612 612')
    expect(excerpt.get(242)).toContain('账面价值 79,919 - 79,919')
    expect(excerpt.get(242)).toContain('299.20')
    expect(excerpt.get(256)).toContain('归属于母公司普通股股东的当年净利润 46,280')
    expect(excerpt.get(256)).toContain('本行发行在外普通股股本的加权平均数 (百万股) 30,422')
    expect(excerpt.get(256)).toContain('稀释每股收益 (人民币元) 1.42 1.25')
    expect(excerpt.get(261)).toContain('均不重大')
  })

  it('completes Pudong book equity and basic/diluted EPS while leaving NCI allocation pending', () => {
    const entry = bySymbol.get('SHSE:600000')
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
    expect(bridge.parentEquity).toBe(816_914_000_000)
    expect(bridge.totalEquity).toBe(824_430_000_000)
    expect(bridge.noncontrollingInterest).toBe(7_516_000_000)
    expect(bridge.preferredStock).toBe(79_919_000_000)
    expect(bridge.parentCommonEquity).toBe(736_995_000_000)
    expect(bridge.parentCommonBookPerShare).toBe(22.1281)
    expect(bridge.goodwillDeduction).toBeNull()
    expect(bridge.intangibleDeduction).toBeNull()
    expect(bridge.parentTangibleCommonEquity).toBeNull()
    expect(bridge.shares).toMatchObject({ status: 'exact', basis: 'period-end-outstanding', count: 33_305_838_300, asOf: '2025-12-31', periodEnd: '2025-12-31' })
    expect(bridge.reconciliation).toEqual({ totalEquity: 824_430_000_000, parentEquity: 816_914_000_000, noncontrollingInterest: 7_516_000_000, difference: 0, status: 'reconciled' })
    expect(bridge.eps.status).toBe('reconciled')
    expect(bridge.eps.commonNetIncome).toBe(46_280_000_000)
    expect(bridge.eps.commonNetIncomeDiluted).toBe(47_369_000_000)
    expect(bridge.eps.weightedAverageBasicShares).toBe(30_422_000_000)
    expect(bridge.eps.weightedAverageDilutedShares).toBe(33_316_000_000)
    expect(bridge.eps.calculatedBasicEps).toBe(1.5213)
    expect(bridge.eps.calculatedDilutedEps).toBe(1.4218)
    expect(bridge.eps.reportedBasicEps).toBe(1.52)
    expect(bridge.eps.reportedDilutedEps).toBe(1.42)
    expect(bridge.eps.checks.basic.status).toBe('reconciled')
    expect(bridge.eps.checks.diluted.status).toBe('reconciled')
  })

  it('records all Pudong other equity instruments as prior claims and its NCI gaps', () => {
    const entry = bySymbol.get('SHSE:600000')
    const pudong = evidence[3].entries[0]
    const components = pudong.components
    expect(components.preferredStock.value).toBe(79_919_000_000)
    expect(components.preferredStock.basis).toBe('other-equity-instruments')
    expect(components.preferredStock.composition).toEqual([{ name: '优先股', value: 29_920_000_000 }, { name: '永续债', value: 49_999_000_000 }])
    expect(components.preferredStock.source.page).toBe(159)
    expect(components.preferredStock.detailSource.page).toBe(242)
    expect(components.preferredStock.note).toContain('No convertible bond equity component remains')
    expect(components.goodwill.value).toBe(5_351_000_000)
    expect(components.goodwill.scope).toBe('consolidated')
    expect(components.goodwill.source.page).toBe(226)
    expect(components.goodwill.allocationSource.page).toBe(227)
    expect(components.intangibles.value).toBe(9_217_000_000)
    expect(components.intangibles.scope).toBe('consolidated')
    expect(components.intangibles.source.page).toBe(225)
    expect(components.intangibles.parentSource.page).toBe(226)
    expect(components.intangibles.balanceSheetSource.page).toBe(157)
    expect(components.noncontrollingInterest).toMatchObject({ status: 'reported', value: 7_516_000_000 })
    expect(components.noncontrollingInterest.detailSource.page).toBe(261)
    expect(pudong.openSourceGaps).toHaveLength(2)
    expect(pudong.openSourceGaps.join(' ')).toContain('NCI share of goodwill')
    expect(pudong.openSourceGaps.join(' ')).toContain('NCI share of consolidated intangible assets')
    expect(entry.treasuryShares).toMatchObject({ status: 'reported-absent', value: 0 })
    expect(entry.treasuryShares.sources.map((source) => source.page)).toEqual([133, 159])
  })

  it('separates public TTM fields and records the remaining B2 scope', () => {
    expect(bySymbol.get('SHSE:600000').publicComparison).toMatchObject({
      file: 'public/data/SHSE-600000.json',
      usedAsEvidence: false,
      publicTtmPeriod: '2026-09',
      publicTtmBookValuePerShare: 22.8,
      publicTtmEps: 1.41,
      publicLatestAnnualPeriod: '2025-12',
      publicLatestAnnualBookValuePerShare: 22.13,
      publicLatestAnnualEps: 1.53,
    })
    expect(bySymbol.get('SHSE:600000').publicComparison.note).toContain('not FY2025 B2 evidence')
    expect(ledger.relatedBaselineInventory.baselineB2).toEqual({ applicableListings: 21, applicableIssuers: 13, contractReadyListings: 0 })
    expect(inventory.summary.b2).toMatchObject({ applicableListings: 21, contractReadyListings: 0, notApplicableListings: 3 })
    expect(ledger.gapSummary).toEqual(['SHSE:600016: INTANGIBLES_NCI_ALLOCATION_UNVERIFIED', 'SHSE:601166: GOODWILL_NCI_ALLOCATION_UNVERIFIED, INTANGIBLES_NCI_ALLOCATION_UNVERIFIED', 'SHSE:600000: GOODWILL_NCI_ALLOCATION_UNVERIFIED, INTANGIBLES_NCI_ALLOCATION_UNVERIFIED'])
    expect(ledger.notes.join(' ')).toContain('US RNR remains open')
    expect(ledger.notes.join(' ')).toContain('preferredStock slot carries prior claims only')
    expect(ledger.scope).toMatchObject({ unpilotedB2ApplicableListings: 17, unpilotedB2ApplicableIssuers: 9, b2ApplicableListingsWithoutPointEstimateReady: 20, b2ApplicableIssuersWithoutPointEstimateReady: 12 })
  })
})