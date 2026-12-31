import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { NONUS_B2_STAGE10_EVIDENCE, NONUS_B2_STAGE10_OUT, SHADOW_BATCH, SHADOW_POLICY_HASH, buildNonUsB2PilotsStage10Shadow } from '../../scripts/research/v4-priority-nonus-b2-pilots-stage10-shadow.mjs'
import { POLICY_V4_HASH } from '../../src/lib/policy-constants.js'

const ledger = buildNonUsB2PilotsStage10Shadow()
const rawLedger = readFileSync(NONUS_B2_STAGE10_OUT, 'utf8')
const evidence = NONUS_B2_STAGE10_EVIDENCE.map((file) => JSON.parse(readFileSync(file, 'utf8')))
const inventory = JSON.parse(readFileSync('docs/evidence/v4-priority-nonus24-b1-b2-gap-inventory-2026-12-31.json', 'utf8'))
const artifact = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
const publish = JSON.parse(readFileSync('public/data/publish.json', 'utf8'))
const signals = JSON.parse(readFileSync('public/data/signals.json', 'utf8'))
const bySymbol = new Map(ledger.entries.map((entry) => [entry.symbol, entry]))
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')

describe('priority non-US B2 pilot batch stage 10', () => {
  it('reproduces the committed stage 10 shadow byte for byte and pins its inputs', () => {
    expect(JSON.stringify(ledger, null, 2) + '\n').toBe(rawLedger)
    expect(JSON.parse(rawLedger)).toEqual(ledger)
    for (const source of ledger.sources) expect(source.sha256, source.file).toBe(sha256(source.file))
    expect(ledger.sources.map((source) => source.file)).toEqual([
      NONUS_B2_STAGE10_EVIDENCE[0],
      NONUS_B2_STAGE10_EVIDENCE[1],
      NONUS_B2_STAGE10_EVIDENCE[2],
      NONUS_B2_STAGE10_EVIDENCE[3],
      NONUS_B2_STAGE10_EVIDENCE[4],
      NONUS_B2_STAGE10_EVIDENCE[5],
      NONUS_B2_STAGE10_EVIDENCE[6],
      NONUS_B2_STAGE10_EVIDENCE[7],
      NONUS_B2_STAGE10_EVIDENCE[8],
      NONUS_B2_STAGE10_EVIDENCE[9],
      'docs/evidence/v4-priority-nonus24-b1-b2-gap-inventory-2026-12-31.json',
      'scripts/research/v4-evidence/priority-nonus-b1-issuer-route-evidence-2026-12-31.json',
      'docs/evidence/v4-priority-nonus24-b1-shadow-2026-12-31.json',
      'docs/evidence/v4-priority-nonus-b2-pilots-stage9-shadow-2026-12-31.json',
      'public/data/SZSE-000001.json',
      'public/data/SHSE-600016.json',
      'public/data/SHSE-601166.json',
      'public/data/SHSE-600000.json',
      'public/data/SHSE-600036.json',
      'public/data/HKSE-01288.json',
      'public/data/SHSE-601288.json',
      'public/data/HKSE-03328.json',
      'public/data/SHSE-601328.json',
      'public/data/HKSE-01398.json',
      'public/data/SHSE-601398.json',
      'public/data/HKSE-03988.json',
      'public/data/SHSE-601988.json',
      'public/data/HKSE-00939.json',
      'public/data/SHSE-601939.json',
      'public/data/intrinsic/v4.json',
      'public/data/publish.json',
    ])
  })

  it('keeps candidate scope at ten issuers / fifteen listings and preserves public state', () => {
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
    expect(ledger.counts).toEqual({ names: 10, listings: 15, sourceReviewed: 10, complete: 1, completeWithDateDisclosure: 0, bookCompleteTangiblePending: 9, incomplete: 0, pointEstimateReady: 1 })
    expect(ledger.scope).toEqual({
      pilotIssuers: 10,
      pilotListings: 15,
      b2ApplicableListingsIn24: 21,
      b2ApplicableIssuersIn24: 13,
      baselineContractReadyListings: 0,
      candidatePointEstimateReadyListings: 1,
      candidatePointEstimateReadyIssuers: 1,
      bookCompleteTangiblePendingListings: 14,
      bookCompleteTangiblePendingIssuers: 9,
      unpilotedB2ApplicableListings: 6,
      unpilotedB2ApplicableIssuers: 3,
      b2ApplicableListingsWithoutPointEstimateReady: 20,
      b2ApplicableIssuersWithoutPointEstimateReady: 12,
    })
  })

  it('keeps the nine earlier issuer pilots unchanged in the stage 10 batch', () => {
    expect(bySymbol.get('SZSE:000001')).toMatchObject({ decision: 'candidate-point-estimate-ready', resolved: true })
    expect(bySymbol.get('SHSE:600016').b2Bridge.parentCommonBookPerShare).toBe(12.8964)
    expect(bySymbol.get('SHSE:601166').b2Bridge.parentCommonBookPerShare).toBe(38.8282)
    expect(bySymbol.get('SHSE:600000').b2Bridge.parentCommonBookPerShare).toBe(22.1281)
    expect(bySymbol.get('SHSE:600036').b2Bridge.parentCommonBookPerShare).toBe(43.4348)
    expect(bySymbol.get('SHSE:601288').b2Bridge.parentCommonBookPerShare).toBe(7.9066)
    expect(bySymbol.get('SHSE:601328').b2Bridge.parentCommonBookPerShare).toBe(12.9327)
    expect(bySymbol.get('SHSE:601328').listingSymbols).toEqual(['HKSE:03328', 'SHSE:601328'])
    expect(bySymbol.get('SHSE:601398').b2Bridge.parentCommonBookPerShare).toBe(10.8292)
    expect(bySymbol.get('SHSE:601398').listingSymbols).toEqual(['HKSE:01398', 'SHSE:601398'])
    expect(bySymbol.get('SHSE:601988').b2Bridge.parentCommonBookPerShare).toBe(8.3612)
    expect(bySymbol.get('SHSE:601988').listingSymbols).toEqual(['HKSE:03988', 'SHSE:601988'])
    expect(ledger.priorStage).toMatchObject({ file: 'docs/evidence/v4-priority-nonus-b2-pilots-stage9-shadow-2026-12-31.json', retainedAsHistoricalStage: true })
    expect(ledger.priorStage.counts).toEqual({ names: 9, listings: 13, sourceReviewed: 9, complete: 1, completeWithDateDisclosure: 0, bookCompleteTangiblePending: 8, incomplete: 0, pointEstimateReady: 1 })
  })

  it('pins CCB report metadata and fourteen page-sourced excerpts for both listings', () => {
    const entry = bySymbol.get('SHSE:601939')
    const ccb = evidence[9].entries[0]
    expect(entry.listingSymbols).toEqual(['HKSE:00939', 'SHSE:601939'])
    expect(entry.listings).toEqual([
      { symbol: 'HKSE:00939', name: '建设银行', market: 'HKSE', listingRole: 'H-listing-of-A/H-issuer' },
      { symbol: 'SHSE:601939', name: '建设银行', market: 'SHSE', listingRole: 'A-listing-of-A/H-issuer' },
    ])
    expect(entry.sourceReview).toMatchObject({
      status: 'candidate-primary-source-reviewed',
      reviewedAt: '2026-12-31',
      sourceCount: 14,
      listingCount: 2,
      listingSymbols: ['HKSE:00939', 'SHSE:601939'],
      allSourcesValidated: true,
      b1RecordId: 'B1-601939-2026-12-31',
      b1Decision: 'verified-route',
      b1Route: 'residual-income',
    })
    expect(entry.sourceReview.b1ListingDecisions).toEqual({
      'HKSE:00939': { decision: 'verified-route', route: 'residual-income' },
      'SHSE:601939': { decision: 'verified-route', route: 'residual-income' },
    })
    expect(entry.sourceReview.filing).toEqual({
      form: 'annual-report',
      announcementId: '1225046718',
      filedAt: '2026-03-28',
      url: 'https://static.cninfo.com.cn/finalpage/2026-03-28/1225046718.PDF',
      pdfSha256: 'a3192d55b8bfe822458244f888fa89ef168750f7de3e60b8f04688178fbeac54',
      periodEnd: '2025-12-31',
      pageCount: 368,
    })
    expect(ccb.sources.map((source) => source.page).sort((left, right) => left - right)).toEqual([14, 41, 159, 167, 185, 186, 189, 238, 243, 244, 245, 246, 276, 290])
    for (const source of ccb.sources) {
      expect(source, 'page ' + source.page).toMatchObject({
        type: 'cninfo-annual-report', form: 'annual-report', periodEnd: '2025-12-31',
        announcementId: '1225046718', filedAt: '2026-03-28', pdfSha256: 'a3192d55b8bfe822458244f888fa89ef168750f7de3e60b8f04688178fbeac54', documentTitle: '建设银行2025年度报告',
      })
      expect(source.location, 'page ' + source.page).toBeTruthy()
      expect(source.excerpt.length, 'page ' + source.page).toBeGreaterThanOrEqual(20)
    }
    const excerpt = new Map(ccb.sources.map((source) => [source.page, source.excerpt]))
    expect(excerpt.get(14)).toContain('归属于本行股东的净利润 338,906 335,577')
    expect(excerpt.get(14)).toContain('归属于本行普通股股东的净利润 333,486 328,469')
    expect(excerpt.get(14)).toContain('归属于本行股东权益 3,663,411 3,322,127')
    expect(excerpt.get(14)).toContain('基本和稀释每股收益4 1.30 1.31')
    expect(excerpt.get(14)).toContain('归属于本行普通股股东的每股净资产 13.24 12.65')
    expect(excerpt.get(41)).toContain('其他权益工具 199,977 159,977 优先股 59,977 59,977 永续债 140,000 100,000')
    expect(excerpt.get(41)).toContain('少数股东权益 22,666 21,838 股东权益总额 3,686,077 3,343,965')
    expect(excerpt.get(159)).toContain('三、 股份总数 250,010,977,486')
    expect(excerpt.get(159)).toContain('+11,589,403,973')
    expect(excerpt.get(159)).toContain('261,600,381,459')
    expect(excerpt.get(159)).toContain('9.06元／股')
    expect(excerpt.get(159)).toContain('105,000,000,000元')
    expect(excerpt.get(159)).toContain('104,968,973,850.49元')
    expect(excerpt.get(167)).toContain('H股240,417,319,880股')
    expect(excerpt.get(167)).toContain('21,183,061,579股')
    expect(excerpt.get(167)).toContain('包括出售库存股份')
    expect(excerpt.get(167)).toContain('本行及其子公司并未持有本行的库存股份。')
    expect(excerpt.get(185)).toContain('土地使用权 17 11,548 12,417 11,036 11,552')
    expect(excerpt.get(185)).toContain('无形资产 18 5,611 5,830 4,565 4,610')
    expect(excerpt.get(185)).toContain('商誉 19 2,416 2,522 – –')
    expect(excerpt.get(186)).toContain('其他权益工具 35 优先股 59,977 59,977')
    expect(excerpt.get(186)).toContain('永续债 140,000 100,000')
    expect(excerpt.get(186)).toContain('归属于本行股东权益合计 3,663,411 3,322,127')
    expect(excerpt.get(186)).toContain('少数股东权益 22,666 21,838 – –')
    expect(excerpt.get(186)).toContain('股东权益合计 3,686,077 3,343,965')
    expect(excerpt.get(189)).toContain('2025年1月1日 250,011 59,977 100,000 135,736')
    expect(excerpt.get(189)).toContain('2025年12月31日 261,600 59,977 140,000 229,113')
    expect(excerpt.get(189)).toContain('338,906 884 339,790')
    expect(excerpt.get(189)).toContain('22,666 3,686,077')
    expect(excerpt.get(238)).toContain('建信信托 中国安徽 人民币105亿元 有限责任公司 信托 67% – 67% 投资并购')
    expect(excerpt.get(238)).toContain('本集团子公司少数股东权益金额不重大。')
    expect(excerpt.get(243)).toContain('17 土地使用权 本集团 本行')
    expect(excerpt.get(243)).toContain('年末余额 11,548 12,417 11,036 11,552')
    expect(excerpt.get(244)).toContain('18 无形资产 本集团 软件 其他 合计')
    expect(excerpt.get(244)).toContain('2025年12月31日 5,374 237 5,611')
    expect(excerpt.get(245)).toContain('18 无形资产（续） 本行 软件 其他 合计')
    expect(excerpt.get(245)).toContain('2025年12月31日 4,531 34 4,565')
    expect(excerpt.get(246)).toContain('商誉主要来自于收购建行亚洲、建行印尼带来的协同效应')
    expect(excerpt.get(246)).toContain('年末余额 2,416 2,522')
    expect(excerpt.get(246)).toContain('商誉减值准备余额为人民币0.40亿元')
    expect(excerpt.get(276)).toContain('2017年境内优先股 600 59,977 – – 600 59,977')
    expect(excerpt.get(276)).toContain('账面价值 140,000')
    expect(excerpt.get(290)).toContain('归属于本行股东的净利润 338,906 335,577')
    expect(excerpt.get(290)).toContain('减：归属于本行其他权益工具持有者的净利润 (5,420) (7,108)')
    expect(excerpt.get(290)).toContain('归属于本行普通股股东的净利润 333,486 328,469')
    expect(excerpt.get(290)).toContain('加权平均普通股股数（百万股） 256,107 250,011')
    expect(excerpt.get(290)).toContain('归属于本行普通股股东的基本和稀释每股收益（人民币元） 1.30 1.31')
  })

  it('completes CCB book equity and EPS while leaving NCI allocation pending', () => {
    const entry = bySymbol.get('SHSE:601939')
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
    expect(bridge.parentEquity).toBe(3_663_411_000_000)
    expect(bridge.totalEquity).toBe(3_686_077_000_000)
    expect(bridge.noncontrollingInterest).toBe(22_666_000_000)
    expect(bridge.preferredStock).toBe(199_977_000_000)
    expect(bridge.parentCommonEquity).toBe(3_463_434_000_000)
    expect(bridge.parentCommonBookPerShare).toBe(13.2394)
    expect(bridge.goodwillDeduction).toBeNull()
    expect(bridge.intangibleDeduction).toBeNull()
    expect(bridge.parentTangibleCommonEquity).toBeNull()
    expect(bridge.shares).toMatchObject({ status: 'exact', basis: 'period-end-outstanding', count: 261_600_381_459, asOf: '2025-12-31', periodEnd: '2025-12-31' })
    expect(bridge.reconciliation).toEqual({ totalEquity: 3_686_077_000_000, parentEquity: 3_663_411_000_000, noncontrollingInterest: 22_666_000_000, difference: 0, status: 'reconciled' })
    expect(bridge.eps.status).toBe('reconciled')
    expect(bridge.eps.commonNetIncome).toBe(333_486_000_000)
    expect(bridge.eps.commonNetIncomeDiluted).toBe(333_486_000_000)
    expect(bridge.eps.weightedAverageBasicShares).toBe(256_107_000_000)
    expect(bridge.eps.weightedAverageDilutedShares).toBe(256_107_000_000)
    expect(bridge.eps.calculatedBasicEps).toBe(1.3021)
    expect(bridge.eps.calculatedDilutedEps).toBe(1.3021)
    expect(bridge.eps.reportedBasicEps).toBe(1.30)
    expect(bridge.eps.reportedDilutedEps).toBe(1.30)
    expect(entry.componentMapping.landUseRightsScope).toBe('consolidated')
    expect(entry.separatelyPresentedLandUseRights).toMatchObject({ status: 'reported', value: 11_548_000_000, bankValue: 11_036_000_000, scope: 'consolidated', basis: 'separately-presented-land-use-rights-not-mapped-to-intangibles' })
    expect(entry.validationChecks.landUseRightsComponent).toBe(true)
    expect(entry.validationChecks.landUseRightsBank).toBe(true)
  })

  it('records CCB other equity instruments, separate land-use rights and the goodwill gap', () => {
    const entry = bySymbol.get('SHSE:601939')
    const ccb = evidence[9].entries[0]
    const components = ccb.components
    expect(components.preferredStock.value).toBe(199_977_000_000)
    expect(components.preferredStock.composition).toEqual([{ name: '优先股', value: 59_977_000_000 }, { name: '永续债', value: 140_000_000_000 }])
    expect(components.preferredStock.source.page).toBe(186)
    expect(components.preferredStock.detailSource.page).toBe(276)
    expect(components.preferredStock.summarySource.page).toBe(41)
    expect(components.preferredStock.note).toContain('600m domestic preference shares carrying 59,977')
    expect(components.noncontrollingInterest).toMatchObject({ status: 'reported', value: 22_666_000_000 })
    expect(components.noncontrollingInterest.detailSource.page).toBe(189)
    expect(components.noncontrollingInterest.subsidiarySource.page).toBe(238)
    expect(components.noncontrollingInterest.note).toContain('Note 13 states subsidiary NCI is not material')
    expect(components.goodwill.value).toBe(2_416_000_000)
    expect(components.goodwill.scope).toBe('consolidated')
    expect(components.goodwill.source.page).toBe(246)
    expect(components.goodwill.balanceSheetSource.page).toBe(185)
    expect(components.goodwill.note).toContain('CCB Asia')
    expect(components.goodwill.note).toContain('does not disclose the NCI share')
    expect(components.intangibles.value).toBe(5_611_000_000)
    expect(components.intangibles.scope).toBe('consolidated')
    expect(components.intangibles.source.page).toBe(244)
    expect(components.intangibles.bankSource.page).toBe(245)
    expect(components.intangibles.balanceSheetSource.page).toBe(185)
    expect(components.intangibles.note).toContain('CNY 4,565m at the bank')
    expect(components.intangibles.note).toContain('Land-use rights are presented separately')
    expect(components.intangibles.note).toContain('not included in this intangible-assets component')
    expect(components.landUseRights).toMatchObject({ status: 'reported', value: 11_548_000_000, bankValue: 11_036_000_000, scope: 'consolidated', basis: 'separately-presented-land-use-rights-not-mapped-to-intangibles' })
    expect(components.landUseRights.source.page).toBe(185)
    expect(components.landUseRights.detailSource.page).toBe(243)
    expect(components.landUseRights.note).toContain('The bridge does not consume this component.')
    expect(components.landUseRights.note).toContain('open policy question')
    expect(ccb.shareEvidence.source.page).toBe(167)
    expect(ccb.shareEvidence.crossCheckSource.page).toBe(159)
    expect(ccb.shareEvidence.classes.map((item) => item.shares)).toEqual([21_183_061_579, 240_417_319_880])
    expect(ccb.shareEvidence.note).toContain('11,589,403,973 restricted shares')
    expect(ccb.openSourceGaps).toHaveLength(3)
    expect(ccb.openSourceGaps.join(' ')).toContain('goodwill')
    expect(ccb.openSourceGaps.join(' ')).toContain('consolidated intangible assets')
    expect(ccb.openSourceGaps.join(' ')).toContain('land-use rights')
    expect(entry.treasuryShares).toMatchObject({ status: 'reported-absent', value: 0 })
    expect(entry.treasuryShares.sources.map((source) => source.page)).toEqual([167, 186])
  })

  it('keeps CCB A-share and H-share public comparisons separate and records the remaining scope', () => {
    const entry = bySymbol.get('SHSE:601939')
    expect(entry.publicComparison).toMatchObject({
      symbol: 'SHSE:601939', file: 'public/data/SHSE-601939.json', publicCurrency: '¥', publicPerShareCurrency: 'CNY',
      publicTtmPeriod: '2026-09', publicTtmBookValuePerShare: 14.051, publicTtmEps: 1.33,
      publicLatestAnnualPeriod: '2025-12', publicLatestAnnualBookValuePerShare: 13.24, publicLatestAnnualEps: 1.30,
    })
    expect(entry.publicComparisons.map((item) => item.symbol)).toEqual(['HKSE:00939', 'SHSE:601939'])
    expect(entry.publicComparisons[0]).toMatchObject({
      file: 'public/data/HKSE-00939.json', publicCurrency: 'HK$', publicPerShareCurrency: 'HKD',
      publicTtmBookValuePerShare: 16.4228, publicTtmEps: 1.5896,
      publicLatestAnnualBookValuePerShare: 15.4742, publicLatestAnnualEps: 1.5194,
    })
    expect(entry.publicComparisons.every((item) => item.usedAsEvidence === false)).toBe(true)
    expect(ledger.relatedBaselineInventory.baselineB2).toEqual({ applicableListings: 21, applicableIssuers: 13, contractReadyListings: 0 })
    expect(inventory.summary.b2).toMatchObject({ applicableListings: 21, contractReadyListings: 0, notApplicableListings: 3 })
    expect(ledger.gapSummary).toContain('SHSE:601939: GOODWILL_NCI_ALLOCATION_UNVERIFIED, INTANGIBLES_NCI_ALLOCATION_UNVERIFIED')
    expect(ledger.notes.join(' ')).toContain('fifth A/H issuer')
    expect(ledger.notes.join(' ')).toContain('Separately presented land-use rights')
    expect(ledger.notes.join(' ')).toContain('US RNR remains open')
    expect(ledger.scope).toMatchObject({ unpilotedB2ApplicableListings: 6, unpilotedB2ApplicableIssuers: 3, b2ApplicableListingsWithoutPointEstimateReady: 20, b2ApplicableIssuersWithoutPointEstimateReady: 12 })
  })
})
