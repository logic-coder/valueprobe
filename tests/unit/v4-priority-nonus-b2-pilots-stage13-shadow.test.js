import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { NONUS_B2_STAGE13_EVIDENCE, NONUS_B2_STAGE13_OUT, SHADOW_BATCH, SHADOW_POLICY_HASH, buildNonUsB2PilotsStage13Shadow } from '../../scripts/research/v4-priority-nonus-b2-pilots-stage13-shadow.mjs'
import { POLICY_V4_HASH } from '../../src/lib/policy-constants.js'

const ledger = buildNonUsB2PilotsStage13Shadow()
const rawLedger = readFileSync(NONUS_B2_STAGE13_OUT, 'utf8')
const evidence = NONUS_B2_STAGE13_EVIDENCE.map((file) => JSON.parse(readFileSync(file, 'utf8')))
const inventory = JSON.parse(readFileSync('docs/evidence/v4-priority-nonus24-b1-b2-gap-inventory-2026-12-31.json', 'utf8'))
const artifact = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
const publish = JSON.parse(readFileSync('public/data/publish.json', 'utf8'))
const signals = JSON.parse(readFileSync('public/data/signals.json', 'utf8'))
const bySymbol = new Map(ledger.entries.map((entry) => [entry.symbol, entry]))
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')

describe('priority non-US B2 pilot batch stage 13', () => {
  it('reproduces the committed stage 13 shadow byte for byte and pins its inputs', () => {
    expect(JSON.stringify(ledger, null, 2) + '\n').toBe(rawLedger)
    expect(JSON.parse(rawLedger)).toEqual(ledger)
    for (const source of ledger.sources) expect(source.sha256, source.file).toBe(sha256(source.file))
    expect(ledger.sources.map((source) => source.file)).toEqual([
      NONUS_B2_STAGE13_EVIDENCE[0],
      NONUS_B2_STAGE13_EVIDENCE[1],
      NONUS_B2_STAGE13_EVIDENCE[2],
      NONUS_B2_STAGE13_EVIDENCE[3],
      NONUS_B2_STAGE13_EVIDENCE[4],
      NONUS_B2_STAGE13_EVIDENCE[5],
      NONUS_B2_STAGE13_EVIDENCE[6],
      NONUS_B2_STAGE13_EVIDENCE[7],
      NONUS_B2_STAGE13_EVIDENCE[8],
      NONUS_B2_STAGE13_EVIDENCE[9],
      NONUS_B2_STAGE13_EVIDENCE[10],
      NONUS_B2_STAGE13_EVIDENCE[11],
      NONUS_B2_STAGE13_EVIDENCE[12],
      'docs/evidence/v4-priority-nonus24-b1-b2-gap-inventory-2026-12-31.json',
      'scripts/research/v4-evidence/priority-nonus-b1-issuer-route-evidence-2026-12-31.json',
      'docs/evidence/v4-priority-nonus24-b1-shadow-2026-12-31.json',
      'docs/evidence/v4-priority-nonus-b2-pilots-stage12-shadow-2026-12-31.json',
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
      'public/data/HKSE-02628.json',
      'public/data/SHSE-601628.json',
      'public/data/HKSE-02601.json',
      'public/data/SHSE-601601.json',
      'public/data/HKSE-02318.json',
      'public/data/SHSE-601318.json',
      'public/data/intrinsic/v4.json',
      'public/data/publish.json',
    ])
  })

  it('covers all thirteen B2-applicable issuers / twenty-one listings and preserves public state', () => {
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
    expect(ledger.counts).toEqual({ names: 13, listings: 21, sourceReviewed: 13, complete: 1, completeWithDateDisclosure: 0, bookCompleteTangiblePending: 12, incomplete: 0, pointEstimateReady: 1 })
    expect(ledger.scope).toEqual({
      pilotIssuers: 13,
      pilotListings: 21,
      b2ApplicableListingsIn24: 21,
      b2ApplicableIssuersIn24: 13,
      baselineContractReadyListings: 0,
      candidatePointEstimateReadyListings: 1,
      candidatePointEstimateReadyIssuers: 1,
      bookCompleteTangiblePendingListings: 20,
      bookCompleteTangiblePendingIssuers: 12,
      unpilotedB2ApplicableListings: 0,
      unpilotedB2ApplicableIssuers: 0,
      b2ApplicableListingsWithoutPointEstimateReady: 20,
      b2ApplicableIssuersWithoutPointEstimateReady: 12,
    })
  })

  it('keeps the twelve earlier issuer pilots unchanged in the stage 13 batch', () => {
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
    expect(bySymbol.get('SHSE:601939').b2Bridge.parentCommonBookPerShare).toBe(13.2394)
    expect(bySymbol.get('SHSE:601939').listingSymbols).toEqual(['HKSE:00939', 'SHSE:601939'])
    expect(bySymbol.get('SHSE:601628').b2Bridge.parentCommonBookPerShare).toBe(21.0582)
    expect(bySymbol.get('SHSE:601628').listingSymbols).toEqual(['HKSE:02628', 'SHSE:601628'])
    expect(bySymbol.get('SHSE:601601').b2Bridge.parentCommonBookPerShare).toBe(31.4067)
    expect(bySymbol.get('SHSE:601601').listingSymbols).toEqual(['HKSE:02601', 'SHSE:601601'])
    expect(ledger.priorStage).toMatchObject({ file: 'docs/evidence/v4-priority-nonus-b2-pilots-stage12-shadow-2026-12-31.json', retainedAsHistoricalStage: true })
    expect(ledger.priorStage.counts).toEqual({ names: 12, listings: 19, sourceReviewed: 12, complete: 1, completeWithDateDisclosure: 0, bookCompleteTangiblePending: 11, incomplete: 0, pointEstimateReady: 1 })
  })

  it('pins Ping An report metadata and fifteen page-sourced excerpts for both listings', () => {
    const entry = bySymbol.get('SHSE:601318')
    const pingAn = evidence[12].entries[0]
    expect(entry.listingSymbols).toEqual(['HKSE:02318', 'SHSE:601318'])
    expect(entry.listings).toEqual([
      { symbol: 'HKSE:02318', name: '中国平安', market: 'HKSE', listingRole: 'H-listing-of-A/H-issuer' },
      { symbol: 'SHSE:601318', name: '中国平安', market: 'SHSE', listingRole: 'A-listing-of-A/H-issuer' },
    ])
    expect(entry.sourceReview).toMatchObject({
      status: 'candidate-primary-source-reviewed',
      reviewedAt: '2026-12-31',
      sourceCount: 15,
      listingCount: 2,
      listingSymbols: ['HKSE:02318', 'SHSE:601318'],
      allSourcesValidated: true,
      b1RecordId: 'B1-601318-2026-12-31',
      b1Decision: 'verified-route',
      b1Route: 'residual-income',
    })
    expect(entry.sourceReview.b1ListingDecisions).toEqual({
      'HKSE:02318': { decision: 'verified-route', route: 'residual-income' },
      'SHSE:601318': { decision: 'verified-route', route: 'residual-income' },
    })
    expect(entry.sourceReview.filing).toEqual({
      form: 'annual-report',
      announcementId: '1225038263',
      filedAt: '2026-03-27',
      url: 'https://static.cninfo.com.cn/finalpage/2026-03-27/1225038263.PDF',
      pdfSha256: '860c455bbad9be59d3d1bf64bf683733feb79157212532df44b91d49a0b03c2a',
      periodEnd: '2025-12-31',
      pageCount: 370,
    })
    expect(pingAn.sources.map((source) => source.page).sort((left, right) => left - right)).toEqual([14, 133, 161, 162, 163, 187, 189, 191, 192, 196, 267, 274, 305, 306, 313])
    for (const source of pingAn.sources) {
      expect(source, 'page ' + source.page).toMatchObject({
        type: 'cninfo-annual-report', form: 'annual-report', periodEnd: '2025-12-31',
        announcementId: '1225038263', filedAt: '2026-03-27', pdfSha256: '860c455bbad9be59d3d1bf64bf683733feb79157212532df44b91d49a0b03c2a', documentTitle: '中国平安2025年年度报告',
      })
      expect(source.location, 'page ' + source.page).toBeTruthy()
      expect(source.excerpt.length, 'page ' + source.page).toBeGreaterThanOrEqual(20)
    }
    const excerpt = new Map(pingAn.sources.map((source) => [source.page, source.excerpt]))
    expect(excerpt.get(14)).toContain('归属于母公司股东的每股净资产 55.25 50.99')
    expect(excerpt.get(14)).toContain('基本每股收益 7.68 7.16')
    expect(excerpt.get(14)).toContain('稀释每股收益 7.44 6.99')
    expect(excerpt.get(133)).toContain('10,762,657,695')
    expect(excerpt.get(133)).toContain('10,660,065,083')
    expect(excerpt.get(133)).toContain('7,447,576,912')
    expect(excerpt.get(133)).toContain('18,107,641,995')
    expect(excerpt.get(133)).toContain('102,592,612股A股因回购股份注销引起')
    expect(excerpt.get(161)).toContain('概无购买、出售或赎回本公司任何上市证券')
    expect(excerpt.get(161)).toContain('概无出售任何')
    expect(excerpt.get(162)).toContain('35亿美元0.875%利率')
    expect(excerpt.get(162)).toContain('117.65亿港元零息')
    expect(excerpt.get(162)).toContain('40.49港元')
    expect(excerpt.get(162)).toContain('54.00港元')
    expect(excerpt.get(162)).toContain('概无任何可转换债券之转换权获行使')
    expect(excerpt.get(163)).toContain('674,923,437')
    expect(excerpt.get(163)).toContain('217,870,370')
    expect(excerpt.get(163)).toContain('19,000,435,802')
    expect(excerpt.get(187)).toContain('商誉 14 38,130 43,539')
    expect(excerpt.get(187)).toContain('无形资产 18 22,196 31,387')
    expect(excerpt.get(189)).toContain('归属于母公司股东权益合计 1,000,419 928,600')
    expect(excerpt.get(189)).toContain('少数股东权益 41 415,569 376,112')
    expect(excerpt.get(189)).toContain('股东权益合计 1,415,988 1,304,712')
    expect(excerpt.get(189)).toContain('减：库存股 37 – (5,001)')
    expect(excerpt.get(189)).not.toContain('其他权益工具')
    expect(excerpt.get(191)).toContain('归属于母公司股东的净利润 134,778 126,607')
    expect(excerpt.get(191)).toContain('少数股东损益 23,523 20,126')
    expect(excerpt.get(192)).toContain('三、 年末余额 18,108 102,528 – (59,972) 12,164 160,677 766,914 415,569 1,415,988')
    expect(excerpt.get(192)).toContain('子公司发行/赎回')
    expect(excerpt.get(192)).toContain('39,816')
    expect(excerpt.get(196)).toContain('无形资产 6 7')
    expect(excerpt.get(196)).toContain('股东权益合计 278,521 302,183')
    expect(excerpt.get(196)).not.toContain('优先股')
    expect(excerpt.get(196)).not.toContain('永续债')
    expect(excerpt.get(267)).toContain('平安银行 8,761 – – 8,761')
    expect(excerpt.get(267)).toContain('Autohome Inc. 5,265 – (5,265) –')
    expect(excerpt.get(267)).toContain('平安健康 – 2,269 – 2,269')
    expect(excerpt.get(267)).toContain('净额 43,539 2,297 (7,706) 38,130')
    expect(excerpt.get(274)).toContain('高速公路 收费经营权 土地使用权 核心存款')
    expect(excerpt.get(274)).toContain('净额 年末余额 1,230 11,804 4,196 1,888 3,078 22,196')
    expect(excerpt.get(274)).toContain('年初余额 1,416 12,264 4,952 9,015 3,740 31,387')
    expect(excerpt.get(305)).toContain('库存股 5,001 – (5,001) –')
    expect(excerpt.get(306)).toContain('平安银行 278,091 237,016')
    expect(excerpt.get(306)).toContain('平安寿险(i) 32,835 19,084')
    expect(excerpt.get(306)).toContain('Autohome Inc. – 17,937')
    expect(excerpt.get(306)).toContain('415,569 376,112')
    expect(excerpt.get(306)).toContain('(i) 主要为发行的永续债。')
    expect(excerpt.get(313)).toContain('归属于母公司普通股股东的合并净利润（人民币百万元） 134,778 126,607')
    expect(excerpt.get(313)).toContain('当期发行在外普通股的加权平均数（百万股） 17,556 17,693')
    expect(excerpt.get(313)).toContain('基本每股收益（人民币元） 7.68 7.16')
    expect(excerpt.get(313)).toContain('加：假定核心人员持股计划所持股份全部转换为普通股的股数（百万股） 28 27')
    expect(excerpt.get(313)).toContain('加：假定长期服务计划的公司股份数全部转换为普通股的股数（百万股） 523 387')
    expect(excerpt.get(313)).toContain('用以计算稀释每股收益的当期发行在外普通股的加权平均数（百万股） 18,107 18,107')
    expect(excerpt.get(313)).toContain('稀释每股收益（人民币元） 7.44 6.99')
    expect(excerpt.get(313)).toContain('可转换债券的潜在普通股具有反稀释作用')
  })

  it('completes Ping An book equity and basic/diluted EPS while leaving NCI allocation pending', () => {
    const entry = bySymbol.get('SHSE:601318')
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
    expect(bridge.parentEquity).toBe(1_000_419_000_000)
    expect(bridge.totalEquity).toBe(1_415_988_000_000)
    expect(bridge.noncontrollingInterest).toBe(415_569_000_000)
    expect(bridge.preferredStock).toBe(0)
    expect(bridge.parentCommonEquity).toBe(1_000_419_000_000)
    expect(bridge.parentCommonBookPerShare).toBe(55.2484)
    expect(bridge.goodwillDeduction).toBeNull()
    expect(bridge.intangibleDeduction).toBeNull()
    expect(bridge.parentTangibleCommonEquity).toBeNull()
    expect(bridge.shares).toMatchObject({ status: 'exact', basis: 'period-end-outstanding', count: 18_107_641_995, asOf: '2025-12-31', periodEnd: '2025-12-31' })
    expect(bridge.reconciliation).toEqual({ totalEquity: 1_415_988_000_000, parentEquity: 1_000_419_000_000, noncontrollingInterest: 415_569_000_000, difference: 0, status: 'reconciled' })
    expect(bridge.eps.status).toBe('reconciled')
    expect(bridge.eps.commonNetIncome).toBe(134_778_000_000)
    expect(bridge.eps.commonNetIncomeDiluted).toBe(134_778_000_000)
    expect(bridge.eps.weightedAverageBasicShares).toBe(17_556_000_000)
    expect(bridge.eps.weightedAverageDilutedShares).toBe(18_107_000_000)
    expect(bridge.eps.calculatedBasicEps).toBe(7.677)
    expect(bridge.eps.calculatedDilutedEps).toBe(7.4434)
    expect(bridge.eps.reportedBasicEps).toBe(7.68)
    expect(bridge.eps.reportedDilutedEps).toBe(7.44)
    expect(entry.componentMapping).toMatchObject({ preferredStockStatus: 'reported-absent', preferredStockComposition: [], goodwillStatus: 'reported', intangiblesStatus: 'reported', nciStatus: 'reported', nciOtherEquityInstruments: null, nciOtherEquityInstrumentsStatus: 'reported-qualitative-not-quantified', nciResidualAfterOtherEquityInstruments: null })
    expect(entry.validationChecks.nciOtherEquityInstrumentsStatus).toBe(true)
  })

  it('records Ping An parent-absent preferred stock, qualitative NCI perpetual bonds and convertible exclusions', () => {
    const entry = bySymbol.get('SHSE:601318')
    const pingAn = evidence[12].entries[0]
    const components = pingAn.components
    expect(components.preferredStock).toMatchObject({ status: 'reported-absent', value: 0, scope: 'parent', basis: 'reported-absent-no-parent-other-equity-instruments', composition: [] })
    expect(components.preferredStock.source.page).toBe(189)
    expect(components.preferredStock.companySource.page).toBe(196)
    expect(components.preferredStock.equityStatementSource.page).toBe(192)
    expect(components.preferredStock.note).toContain('no other equity instruments or preference shares')
    expect(components.preferredStock.note).toContain('convertible bonds do not appear as parent equity instruments')
    expect(components.noncontrollingInterest).toMatchObject({ status: 'reported', value: 415_569_000_000, otherEquityInstrumentsStatus: 'reported-qualitative-not-quantified' })
    expect(components.noncontrollingInterest.detailSource.page).toBe(192)
    expect(components.noncontrollingInterest.compositionSource.page).toBe(306)
    expect(components.noncontrollingInterest.otherEquityInstruments).toBeUndefined()
    expect(components.noncontrollingInterest.residualAfterOtherEquityInstruments).toBeUndefined()
    expect(components.noncontrollingInterest.note).toContain('mainly comprises perpetual bonds')
    expect(components.noncontrollingInterest.note).toContain('not presented')
    expect(components.noncontrollingInterest.note).toContain('does not disclose the NCI share of goodwill or intangibles')
    expect(components.goodwill.value).toBe(38_130_000_000)
    expect(components.goodwill.scope).toBe('consolidated')
    expect(components.goodwill.source.page).toBe(267)
    expect(components.goodwill.balanceSheetSource.page).toBe(187)
    expect(components.goodwill.companySource.page).toBe(196)
    expect(components.goodwill.note).toContain('Autohome')
    expect(components.goodwill.note).toContain('does not disclose the NCI share')
    expect(components.intangibles.value).toBe(22_196_000_000)
    expect(components.intangibles.companyValue).toBe(6_000_000)
    expect(components.intangibles.scope).toBe('consolidated')
    expect(components.intangibles.source.page).toBe(274)
    expect(components.intangibles.balanceSheetSource.page).toBe(187)
    expect(components.intangibles.companySource.page).toBe(196)
    expect(components.intangibles.note).toContain('land-use rights 11,804')
    expect(components.intangibles.note).toContain('does not disclose the NCI share')
    expect(pingAn.shareEvidence.source.page).toBe(133)
    expect(pingAn.shareEvidence.crossCheckSource.page).toBe(189)
    expect(pingAn.shareEvidence.classes).toEqual([{ name: '人民币普通股（A股）', shares: 10_660_065_083, economicRights: 'common' }, { name: '境外上市外资股（H股）', shares: 7_447_576_912, economicRights: 'common' }])
    expect(pingAn.shareEvidence.note).toContain('102,592,612 A shares')
    expect(pingAn.shareEvidence.note).toContain('cancelled')
    expect(pingAn.treasuryShares).toMatchObject({ status: 'reported-absent', value: 0 })
    expect(pingAn.treasuryShares.sources.map((source) => source.page)).toEqual([133, 161, 189, 305])
    expect(pingAn.treasuryShares.note).toContain('CNY 5,001m')
    expect(pingAn.epsEvidence).toMatchObject({ commonNetIncome: 134_778_000_000, commonNetIncomeDiluted: 134_778_000_000, weightedAverageBasicShares: 17_556_000_000, weightedAverageDilutedShares: 18_107_000_000, reportedBasicEps: 7.68, reportedDilutedEps: 7.44, otherEquityHolderNetIncome: 0, employeePlanDilutiveShares: 551_000_000, convertibleBondsTreatedAsAntiDilutive: true, combinedPotentialConvertibleHShares: 892_793_807, potentialSharesIfAllConvertedTotal: 19_000_435_802, convertibleBondStatus: 'outstanding-none-converted' })
    expect(pingAn.epsEvidence.convertibleBonds).toEqual([
      { series: '2024', principalUsd: 3_500_000_000, coupon: '0.875%', dueYear: 2029, initialConversionPriceHkd: 43.71, adjustedConversionPriceHkd: 40.49, adjustedFrom: '2025-09-19', potentialHShares: 674_923_437 },
      { series: '2025', principalHkd: 11_765_000_000, coupon: 'zero', dueYear: 2030, initialConversionPriceHkd: 55.02, adjustedConversionPriceHkd: 54.00, adjustedFrom: '2025-09-19', potentialHShares: 217_870_370 },
    ])
    expect(pingAn.epsEvidence.source.page).toBe(313)
    expect(pingAn.epsEvidence.grossSource.page).toBe(191)
    expect(pingAn.epsEvidence.convertibleBondSource.page).toBe(162)
    expect(pingAn.epsEvidence.convertiblePotentialSharesSource.page).toBe(163)
    expect(entry.epsEvidence.combinedPotentialConvertibleHShares).toBe(892_793_807)
    expect(entry.epsEvidence.convertibleBonds).toHaveLength(2)
    expect(pingAn.openSourceGaps).toHaveLength(3)
    expect(pingAn.openSourceGaps.join(' ')).toContain('goodwill')
    expect(pingAn.openSourceGaps.join(' ')).toContain('consolidated intangible assets')
    expect(pingAn.openSourceGaps.join(' ')).toContain('perpetual bonds within NCI')
  })

  it('keeps Ping An A-share and H-share public comparisons separate and records full scope coverage', () => {
    const entry = bySymbol.get('SHSE:601318')
    expect(entry.publicComparison).toMatchObject({
      symbol: 'SHSE:601318', file: 'public/data/SHSE-601318.json', publicCurrency: '¥', publicPerShareCurrency: 'CNY',
      publicTtmPeriod: '2026-09', publicTtmBookValuePerShare: 57.6743, publicTtmEps: 5.74,
      publicLatestAnnualPeriod: '2025-12', publicLatestAnnualBookValuePerShare: 55.25, publicLatestAnnualEps: 8.19,
    })
    expect(entry.publicComparisons.map((item) => item.symbol)).toEqual(['HKSE:02318', 'SHSE:601318'])
    expect(entry.publicComparisons[0]).toMatchObject({
      file: 'public/data/HKSE-02318.json', publicCurrency: 'HK$', publicPerShareCurrency: 'HKD',
      publicTtmBookValuePerShare: 67.411, publicTtmEps: 6.3622,
      publicLatestAnnualBookValuePerShare: 64.5743, publicLatestAnnualEps: 8.6959,
    })
    expect(entry.publicComparisons.every((item) => item.usedAsEvidence === false)).toBe(true)
    expect(ledger.relatedBaselineInventory.baselineB2).toEqual({ applicableListings: 21, applicableIssuers: 13, contractReadyListings: 0 })
    expect(inventory.summary.b2).toMatchObject({ applicableListings: 21, contractReadyListings: 0, notApplicableListings: 3 })
    expect(ledger.gapSummary).toContain('SHSE:601318: GOODWILL_NCI_ALLOCATION_UNVERIFIED, INTANGIBLES_NCI_ALLOCATION_UNVERIFIED')
    expect(ledger.notes.join(' ')).toContain('Ping An presents no parent other equity instruments')
    expect(ledger.notes.join(' ')).toContain('combined potential H shares of 892,793,807')
    expect(ledger.notes.join(' ')).toContain('US RNR remains open')
    expect(ledger.scope).toMatchObject({ pilotIssuers: 13, pilotListings: 21, unpilotedB2ApplicableListings: 0, unpilotedB2ApplicableIssuers: 0, b2ApplicableListingsWithoutPointEstimateReady: 20, b2ApplicableIssuersWithoutPointEstimateReady: 12 })
  })
})
