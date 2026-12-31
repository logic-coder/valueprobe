import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { NONUS_B2_STAGE12_EVIDENCE, NONUS_B2_STAGE12_OUT, SHADOW_BATCH, SHADOW_POLICY_HASH, buildNonUsB2PilotsStage12Shadow } from '../../scripts/research/v4-priority-nonus-b2-pilots-stage12-shadow.mjs'
import { POLICY_V4_HASH } from '../../src/lib/policy-constants.js'

const ledger = buildNonUsB2PilotsStage12Shadow()
const rawLedger = readFileSync(NONUS_B2_STAGE12_OUT, 'utf8')
const evidence = NONUS_B2_STAGE12_EVIDENCE.map((file) => JSON.parse(readFileSync(file, 'utf8')))
const inventory = JSON.parse(readFileSync('docs/evidence/v4-priority-nonus24-b1-b2-gap-inventory-2026-12-31.json', 'utf8'))
const artifact = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
const publish = JSON.parse(readFileSync('public/data/publish.json', 'utf8'))
const signals = JSON.parse(readFileSync('public/data/signals.json', 'utf8'))
const bySymbol = new Map(ledger.entries.map((entry) => [entry.symbol, entry]))
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')

describe('priority non-US B2 pilot batch stage 12', () => {
  it('reproduces the committed stage 12 shadow byte for byte and pins its inputs', () => {
    expect(JSON.stringify(ledger, null, 2) + '\n').toBe(rawLedger)
    expect(JSON.parse(rawLedger)).toEqual(ledger)
    for (const source of ledger.sources) expect(source.sha256, source.file).toBe(sha256(source.file))
    expect(ledger.sources.map((source) => source.file)).toEqual([
      NONUS_B2_STAGE12_EVIDENCE[0],
      NONUS_B2_STAGE12_EVIDENCE[1],
      NONUS_B2_STAGE12_EVIDENCE[2],
      NONUS_B2_STAGE12_EVIDENCE[3],
      NONUS_B2_STAGE12_EVIDENCE[4],
      NONUS_B2_STAGE12_EVIDENCE[5],
      NONUS_B2_STAGE12_EVIDENCE[6],
      NONUS_B2_STAGE12_EVIDENCE[7],
      NONUS_B2_STAGE12_EVIDENCE[8],
      NONUS_B2_STAGE12_EVIDENCE[9],
      NONUS_B2_STAGE12_EVIDENCE[10],
      NONUS_B2_STAGE12_EVIDENCE[11],
      'docs/evidence/v4-priority-nonus24-b1-b2-gap-inventory-2026-12-31.json',
      'scripts/research/v4-evidence/priority-nonus-b1-issuer-route-evidence-2026-12-31.json',
      'docs/evidence/v4-priority-nonus24-b1-shadow-2026-12-31.json',
      'docs/evidence/v4-priority-nonus-b2-pilots-stage11-shadow-2026-12-31.json',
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
      'public/data/intrinsic/v4.json',
      'public/data/publish.json',
    ])
  })

  it('keeps candidate scope at twelve issuers / nineteen listings and preserves public state', () => {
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
    expect(ledger.counts).toEqual({ names: 12, listings: 19, sourceReviewed: 12, complete: 1, completeWithDateDisclosure: 0, bookCompleteTangiblePending: 11, incomplete: 0, pointEstimateReady: 1 })
    expect(ledger.scope).toEqual({
      pilotIssuers: 12,
      pilotListings: 19,
      b2ApplicableListingsIn24: 21,
      b2ApplicableIssuersIn24: 13,
      baselineContractReadyListings: 0,
      candidatePointEstimateReadyListings: 1,
      candidatePointEstimateReadyIssuers: 1,
      bookCompleteTangiblePendingListings: 18,
      bookCompleteTangiblePendingIssuers: 11,
      unpilotedB2ApplicableListings: 2,
      unpilotedB2ApplicableIssuers: 1,
      b2ApplicableListingsWithoutPointEstimateReady: 20,
      b2ApplicableIssuersWithoutPointEstimateReady: 12,
    })
  })

  it('keeps the eleven earlier issuer pilots unchanged in the stage 12 batch', () => {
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
    expect(ledger.priorStage).toMatchObject({ file: 'docs/evidence/v4-priority-nonus-b2-pilots-stage11-shadow-2026-12-31.json', retainedAsHistoricalStage: true })
    expect(ledger.priorStage.counts).toEqual({ names: 11, listings: 17, sourceReviewed: 11, complete: 1, completeWithDateDisclosure: 0, bookCompleteTangiblePending: 10, incomplete: 0, pointEstimateReady: 1 })
  })

  it('pins CPIC report metadata and fourteen page-sourced excerpts for both listings', () => {
    const entry = bySymbol.get('SHSE:601601')
    const cpic = evidence[11].entries[0]
    expect(entry.listingSymbols).toEqual(['HKSE:02601', 'SHSE:601601'])
    expect(entry.listings).toEqual([
      { symbol: 'HKSE:02601', name: '中国太保', market: 'HKSE', listingRole: 'H-listing-of-A/H-issuer' },
      { symbol: 'SHSE:601601', name: '中国太保', market: 'SHSE', listingRole: 'A-listing-of-A/H-issuer' },
    ])
    expect(entry.sourceReview).toMatchObject({
      status: 'candidate-primary-source-reviewed',
      reviewedAt: '2026-12-31',
      sourceCount: 14,
      listingCount: 2,
      listingSymbols: ['HKSE:02601', 'SHSE:601601'],
      allSourcesValidated: true,
      b1RecordId: 'B1-601601-2026-12-31',
      b1Decision: 'verified-route',
      b1Route: 'residual-income',
    })
    expect(entry.sourceReview.b1ListingDecisions).toEqual({
      'HKSE:02601': { decision: 'verified-route', route: 'residual-income' },
      'SHSE:601601': { decision: 'verified-route', route: 'residual-income' },
    })
    expect(entry.sourceReview.filing).toEqual({
      form: 'annual-report',
      announcementId: '1225035569',
      filedAt: '2026-03-27',
      url: 'https://static.cninfo.com.cn/finalpage/2026-03-27/1225035569.PDF',
      pdfSha256: '3787b6a6ec1bf480be2092e7bae156bd0f1d1b7f9f28bd9226d038951c788dee',
      periodEnd: '2025-12-31',
      pageCount: 310,
    })
    expect(cpic.sources.map((source) => source.page).sort((left, right) => left - right)).toEqual([33, 83, 92, 95, 158, 159, 161, 162, 164, 221, 222, 240, 247, 248])
    for (const source of cpic.sources) {
      expect(source, 'page ' + source.page).toMatchObject({
        type: 'cninfo-annual-report', form: 'annual-report', periodEnd: '2025-12-31',
        announcementId: '1225035569', filedAt: '2026-03-27', pdfSha256: '3787b6a6ec1bf480be2092e7bae156bd0f1d1b7f9f28bd9226d038951c788dee', documentTitle: '中国太保2025年年度报告',
      })
      expect(source.location, 'page ' + source.page).toBeTruthy()
      expect(source.excerpt.length, 'page ' + source.page).toBeGreaterThanOrEqual(20)
    }
    const excerpt = new Map(cpic.sources.map((source) => [source.page, source.excerpt]))
    expect(excerpt.get(33)).toContain('基本每股收益注1 5.56 4.67')
    expect(excerpt.get(33)).toContain('稀释每股收益注1 5.54 4.67')
    expect(excerpt.get(33)).toContain('每股净资产注1 31.41 30.29 3.7 25.94')
    expect(excerpt.get(83)).toContain('15,556,000,000 港元')
    expect(excerpt.get(83)).toContain('39.04 港元')
    expect(excerpt.get(83)).toContain('398,463,114')
    expect(excerpt.get(83)).toContain('10,018,804,569')
    expect(excerpt.get(92)).toContain('包括出售库存股份')
    expect(excerpt.get(92)).toContain('并无持有库存股份。')
    expect(excerpt.get(95)).toContain('6,845,041,455')
    expect(excerpt.get(95)).toContain('2,775,300,000')
    expect(excerpt.get(95)).toContain('三、股份总数 9,620,341,455')
    expect(excerpt.get(158)).toContain('无形资产 15 7,257 7,347')
    expect(excerpt.get(158)).toContain('商誉 16 1,357 1,357')
    expect(excerpt.get(159)).toContain('归属于母公司股东权益合计 302,143 291,417')
    expect(excerpt.get(159)).toContain('少数股东权益 32 32,081 27,064')
    expect(excerpt.get(159)).toContain('股东权益合计 334,224 318,481')
    expect(excerpt.get(159)).not.toContain('其他权益工具')
    expect(excerpt.get(161)).toContain('归属于母公司股东的净利润 53,505 44,960')
    expect(excerpt.get(161)).toContain('少数股东损益 1,894 1,481')
    expect(excerpt.get(162)).toContain('三、本年年末余额 9,620 79,932 (17,390) 5,114 35,420 189,447 302,143 32,081 334,224')
    expect(excerpt.get(162)).toContain('其他权益工具持有者的分配')
    expect(excerpt.get(162)).toContain('(610)')
    expect(excerpt.get(164)).toContain('无形资产 274 267')
    expect(excerpt.get(164)).toContain('股东权益合计 143,120 142,106')
    expect(excerpt.get(164)).not.toContain('优先股')
    expect(excerpt.get(164)).not.toContain('永续债')
    expect(excerpt.get(221)).toContain('2025 年12 月31 日 3,369 3,241 646 1 7,257')
    expect(excerpt.get(221)).toContain('2024 年12 月31 日 3,510 3,189 646 2 7,347')
    expect(excerpt.get(222)).toContain('长江养老 149 – – 149')
    expect(excerpt.get(222)).toContain('City Island 813')
    expect(excerpt.get(222)).toContain('净额 1,357 – – 1,357')
    expect(excerpt.get(240)).toContain('太保产险 1,039 950')
    expect(excerpt.get(240)).toContain('太保寿险（注） 22,773 22,693')
    expect(excerpt.get(240)).toContain('瑞永景房产 4,558 –')
    expect(excerpt.get(240)).toContain('合计 32,081 27,064')
    expect(excerpt.get(240)).toContain('人民币201.34 亿元')
    expect(excerpt.get(247)).toContain('归属于本公司股东的当期净利润 53,505 44,960')
    expect(excerpt.get(247)).toContain('加权平均数（百万股） 9,620 9,620')
    expect(excerpt.get(247)).toContain('基本每股收益（人民币元） 5.56 4.67')
    expect(excerpt.get(248)).toContain('加：可转换公司债券的利息费用及汇兑损益净额（税后） (41) –')
    expect(excerpt.get(248)).toContain('加：可转换公司债券转股权公允价值变动损益（税后） 442 –')
    expect(excerpt.get(248)).toContain('调整后归属于本公司股东的当期净利润 53,906 44,960')
    expect(excerpt.get(248)).toContain('9,734 9,620')
    expect(excerpt.get(248)).toContain('稀释每股收益（人民币元） 5.54 4.67')
  })

  it('completes CPIC book equity and basic/diluted EPS while leaving NCI allocation pending', () => {
    const entry = bySymbol.get('SHSE:601601')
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
    expect(bridge.parentEquity).toBe(302_143_000_000)
    expect(bridge.totalEquity).toBe(334_224_000_000)
    expect(bridge.noncontrollingInterest).toBe(32_081_000_000)
    expect(bridge.preferredStock).toBe(0)
    expect(bridge.parentCommonEquity).toBe(302_143_000_000)
    expect(bridge.parentCommonBookPerShare).toBe(31.4067)
    expect(bridge.goodwillDeduction).toBeNull()
    expect(bridge.intangibleDeduction).toBeNull()
    expect(bridge.parentTangibleCommonEquity).toBeNull()
    expect(bridge.shares).toMatchObject({ status: 'exact', basis: 'period-end-outstanding', count: 9_620_341_455, asOf: '2025-12-31', periodEnd: '2025-12-31' })
    expect(bridge.reconciliation).toEqual({ totalEquity: 334_224_000_000, parentEquity: 302_143_000_000, noncontrollingInterest: 32_081_000_000, difference: 0, status: 'reconciled' })
    expect(bridge.eps.status).toBe('reconciled')
    expect(bridge.eps.commonNetIncome).toBe(53_505_000_000)
    expect(bridge.eps.commonNetIncomeDiluted).toBe(53_906_000_000)
    expect(bridge.eps.weightedAverageBasicShares).toBe(9_620_000_000)
    expect(bridge.eps.weightedAverageDilutedShares).toBe(9_734_000_000)
    expect(bridge.eps.calculatedBasicEps).toBe(5.5619)
    expect(bridge.eps.calculatedDilutedEps).toBe(5.5379)
    expect(bridge.eps.reportedBasicEps).toBe(5.56)
    expect(bridge.eps.reportedDilutedEps).toBe(5.54)
    expect(entry.componentMapping).toMatchObject({ preferredStockStatus: 'reported-absent', preferredStockComposition: [], goodwillStatus: 'reported', intangiblesStatus: 'reported', nciStatus: 'reported', nciOtherEquityInstruments: 20_134_000_000, nciResidualAfterOtherEquityInstruments: 11_947_000_000 })
    expect(entry.validationChecks.nciOtherEquityInstruments).toBe(true)
    expect(entry.validationChecks.nciResidualAfterOtherEquityInstruments).toBe(true)
  })

  it('records CPIC parent-absent preferred stock, NCI perpetual bonds and convertible features', () => {
    const entry = bySymbol.get('SHSE:601601')
    const cpic = evidence[11].entries[0]
    const components = cpic.components
    expect(components.preferredStock).toMatchObject({ status: 'reported-absent', value: 0, scope: 'parent', basis: 'reported-absent-no-parent-other-equity-instruments', composition: [] })
    expect(components.preferredStock.source.page).toBe(159)
    expect(components.preferredStock.companySource.page).toBe(164)
    expect(components.preferredStock.equityStatementSource.page).toBe(162)
    expect(components.preferredStock.note).toContain('CPIC Life')
    expect(components.preferredStock.note).toContain('within NCI, not parent equity')
    expect(components.noncontrollingInterest).toMatchObject({ status: 'reported', value: 32_081_000_000, otherEquityInstruments: 20_134_000_000, residualAfterOtherEquityInstruments: 11_947_000_000 })
    expect(components.noncontrollingInterest.detailSource.page).toBe(162)
    expect(components.noncontrollingInterest.compositionSource.page).toBe(240)
    expect(components.noncontrollingInterest.note).toContain('CPIC Life')
    expect(components.noncontrollingInterest.note).toContain('does not disclose the NCI share of goodwill or intangibles')
    expect(components.goodwill.value).toBe(1_357_000_000)
    expect(components.goodwill.scope).toBe('consolidated')
    expect(components.goodwill.source.page).toBe(222)
    expect(components.goodwill.balanceSheetSource.page).toBe(158)
    expect(components.goodwill.companySource.page).toBe(164)
    expect(components.goodwill.note).toContain('City Island')
    expect(components.goodwill.note).toContain('does not disclose the NCI share')
    expect(components.intangibles.value).toBe(7_257_000_000)
    expect(components.intangibles.companyValue).toBe(274_000_000)
    expect(components.intangibles.scope).toBe('consolidated')
    expect(components.intangibles.source.page).toBe(221)
    expect(components.intangibles.balanceSheetSource.page).toBe(158)
    expect(components.intangibles.companySource.page).toBe(164)
    expect(components.intangibles.note).toContain('land-use rights 3,369')
    expect(components.intangibles.note).toContain('does not disclose the NCI share')
    expect(cpic.shareEvidence.source.page).toBe(95)
    expect(cpic.shareEvidence.crossCheckSource.page).toBe(83)
    expect(cpic.shareEvidence.classes).toEqual([{ name: '人民币普通股（A股）', shares: 6_845_041_455, economicRights: 'common' }, { name: '境外上市外资股（H股）', shares: 2_775_300_000, economicRights: 'common' }])
    expect(cpic.shareEvidence.note).toContain('Potential 398,463,114 H shares')
    expect(cpic.shareEvidence.note).toContain('excluded from period-end shares')
    expect(cpic.treasuryShares).toMatchObject({ status: 'reported-absent', value: 0 })
    expect(cpic.treasuryShares.sources.map((source) => source.page)).toEqual([92, 159])
    expect(cpic.epsEvidence).toMatchObject({ commonNetIncome: 53_505_000_000, commonNetIncomeDiluted: 53_906_000_000, weightedAverageBasicShares: 9_620_000_000, weightedAverageDilutedShares: 9_734_000_000, reportedBasicEps: 5.56, reportedDilutedEps: 5.54, otherEquityHolderNetIncome: 0, convertibleBondPrincipalHkd: 15_556_000_000, convertibleBondConversionPriceHkd: 39.04, potentialConvertibleHShares: 398_463_114, convertibleBondStatus: 'outstanding-none-converted' })
    expect(cpic.epsEvidence.source.page).toBe(247)
    expect(cpic.epsEvidence.dilutedSource.page).toBe(248)
    expect(cpic.epsEvidence.convertibleBondSource.page).toBe(83)
    expect(entry.epsEvidence.convertibleBondPrincipalHkd).toBe(15_556_000_000)
    expect(entry.epsEvidence.potentialConvertibleHShares).toBe(398_463_114)
    expect(cpic.openSourceGaps).toHaveLength(2)
    expect(cpic.openSourceGaps.join(' ')).toContain('goodwill')
    expect(cpic.openSourceGaps.join(' ')).toContain('consolidated intangible assets')
  })

  it('keeps CPIC A-share and H-share public comparisons separate and records the remaining scope', () => {
    const entry = bySymbol.get('SHSE:601601')
    expect(entry.publicComparison).toMatchObject({
      symbol: 'SHSE:601601', file: 'public/data/SHSE-601601.json', publicCurrency: '¥', publicPerShareCurrency: 'CNY',
      publicTtmPeriod: '2026-09', publicTtmBookValuePerShare: 34.3187, publicTtmEps: 4.21,
      publicLatestAnnualPeriod: '2025-12', publicLatestAnnualBookValuePerShare: 31.41, publicLatestAnnualEps: 5.44,
    })
    expect(entry.publicComparisons.map((item) => item.symbol)).toEqual(['HKSE:02601', 'SHSE:601601'])
    expect(entry.publicComparisons[0]).toMatchObject({
      file: 'public/data/HKSE-02601.json', publicCurrency: 'HK$', publicPerShareCurrency: 'HKD',
      publicTtmBookValuePerShare: 40.1103, publicTtmEps: 5.371,
      publicLatestAnnualBookValuePerShare: 36.7082, publicLatestAnnualEps: 6.4752,
    })
    expect(entry.publicComparisons.every((item) => item.usedAsEvidence === false)).toBe(true)
    expect(ledger.relatedBaselineInventory.baselineB2).toEqual({ applicableListings: 21, applicableIssuers: 13, contractReadyListings: 0 })
    expect(inventory.summary.b2).toMatchObject({ applicableListings: 21, contractReadyListings: 0, notApplicableListings: 3 })
    expect(ledger.gapSummary).toContain('SHSE:601601: GOODWILL_NCI_ALLOCATION_UNVERIFIED, INTANGIBLES_NCI_ALLOCATION_UNVERIFIED')
    expect(ledger.notes.join(' ')).toContain('seventh A/H issuer')
    expect(ledger.notes.join(' ')).toContain('NCI of CNY 32,081m includes CNY 20,134m')
    expect(ledger.notes.join(' ')).toContain('US RNR remains open')
    expect(ledger.scope).toMatchObject({ unpilotedB2ApplicableListings: 2, unpilotedB2ApplicableIssuers: 1, b2ApplicableListingsWithoutPointEstimateReady: 20, b2ApplicableIssuersWithoutPointEstimateReady: 12 })
  })
})
