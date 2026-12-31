import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { NONUS_B2_STAGE11_EVIDENCE, NONUS_B2_STAGE11_OUT, SHADOW_BATCH, SHADOW_POLICY_HASH, buildNonUsB2PilotsStage11Shadow } from '../../scripts/research/v4-priority-nonus-b2-pilots-stage11-shadow.mjs'
import { POLICY_V4_HASH } from '../../src/lib/policy-constants.js'

const ledger = buildNonUsB2PilotsStage11Shadow()
const rawLedger = readFileSync(NONUS_B2_STAGE11_OUT, 'utf8')
const evidence = NONUS_B2_STAGE11_EVIDENCE.map((file) => JSON.parse(readFileSync(file, 'utf8')))
const inventory = JSON.parse(readFileSync('docs/evidence/v4-priority-nonus24-b1-b2-gap-inventory-2026-12-31.json', 'utf8'))
const artifact = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
const publish = JSON.parse(readFileSync('public/data/publish.json', 'utf8'))
const signals = JSON.parse(readFileSync('public/data/signals.json', 'utf8'))
const bySymbol = new Map(ledger.entries.map((entry) => [entry.symbol, entry]))
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')

describe('priority non-US B2 pilot batch stage 11', () => {
  it('reproduces the committed stage 11 shadow byte for byte and pins its inputs', () => {
    expect(JSON.stringify(ledger, null, 2) + '\n').toBe(rawLedger)
    expect(JSON.parse(rawLedger)).toEqual(ledger)
    for (const source of ledger.sources) expect(source.sha256, source.file).toBe(sha256(source.file))
    expect(ledger.sources.map((source) => source.file)).toEqual([
      NONUS_B2_STAGE11_EVIDENCE[0],
      NONUS_B2_STAGE11_EVIDENCE[1],
      NONUS_B2_STAGE11_EVIDENCE[2],
      NONUS_B2_STAGE11_EVIDENCE[3],
      NONUS_B2_STAGE11_EVIDENCE[4],
      NONUS_B2_STAGE11_EVIDENCE[5],
      NONUS_B2_STAGE11_EVIDENCE[6],
      NONUS_B2_STAGE11_EVIDENCE[7],
      NONUS_B2_STAGE11_EVIDENCE[8],
      NONUS_B2_STAGE11_EVIDENCE[9],
      NONUS_B2_STAGE11_EVIDENCE[10],
      'docs/evidence/v4-priority-nonus24-b1-b2-gap-inventory-2026-12-31.json',
      'scripts/research/v4-evidence/priority-nonus-b1-issuer-route-evidence-2026-12-31.json',
      'docs/evidence/v4-priority-nonus24-b1-shadow-2026-12-31.json',
      'docs/evidence/v4-priority-nonus-b2-pilots-stage10-shadow-2026-12-31.json',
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
      'public/data/intrinsic/v4.json',
      'public/data/publish.json',
    ])
  })

  it('keeps candidate scope at eleven issuers / seventeen listings and preserves public state', () => {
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
    expect(ledger.counts).toEqual({ names: 11, listings: 17, sourceReviewed: 11, complete: 1, completeWithDateDisclosure: 0, bookCompleteTangiblePending: 10, incomplete: 0, pointEstimateReady: 1 })
    expect(ledger.scope).toEqual({
      pilotIssuers: 11,
      pilotListings: 17,
      b2ApplicableListingsIn24: 21,
      b2ApplicableIssuersIn24: 13,
      baselineContractReadyListings: 0,
      candidatePointEstimateReadyListings: 1,
      candidatePointEstimateReadyIssuers: 1,
      bookCompleteTangiblePendingListings: 16,
      bookCompleteTangiblePendingIssuers: 10,
      unpilotedB2ApplicableListings: 4,
      unpilotedB2ApplicableIssuers: 2,
      b2ApplicableListingsWithoutPointEstimateReady: 20,
      b2ApplicableIssuersWithoutPointEstimateReady: 12,
    })
  })

  it('keeps the ten earlier issuer pilots unchanged in the stage 11 batch', () => {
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
    expect(ledger.priorStage).toMatchObject({ file: 'docs/evidence/v4-priority-nonus-b2-pilots-stage10-shadow-2026-12-31.json', retainedAsHistoricalStage: true })
    expect(ledger.priorStage.counts).toEqual({ names: 10, listings: 15, sourceReviewed: 10, complete: 1, completeWithDateDisclosure: 0, bookCompleteTangiblePending: 9, incomplete: 0, pointEstimateReady: 1 })
  })

  it('pins China Life report metadata and fifteen page-sourced excerpts for both listings', () => {
    const entry = bySymbol.get('SHSE:601628')
    const life = evidence[10].entries[0]
    expect(entry.listingSymbols).toEqual(['HKSE:02628', 'SHSE:601628'])
    expect(entry.listings).toEqual([
      { symbol: 'HKSE:02628', name: '中国人寿', market: 'HKSE', listingRole: 'H-listing-of-A/H-issuer' },
      { symbol: 'SHSE:601628', name: '中国人寿', market: 'SHSE', listingRole: 'A-listing-of-A/H-issuer' },
    ])
    expect(entry.sourceReview).toMatchObject({
      status: 'candidate-primary-source-reviewed',
      reviewedAt: '2026-12-31',
      sourceCount: 15,
      listingCount: 2,
      listingSymbols: ['HKSE:02628', 'SHSE:601628'],
      allSourcesValidated: true,
      b1RecordId: 'B1-601628-2026-12-31',
      b1Decision: 'verified-route',
      b1Route: 'residual-income',
    })
    expect(entry.sourceReview.b1ListingDecisions).toEqual({
      'HKSE:02628': { decision: 'verified-route', route: 'residual-income' },
      'SHSE:601628': { decision: 'verified-route', route: 'residual-income' },
    })
    expect(entry.sourceReview.filing).toEqual({
      form: 'annual-report',
      announcementId: '1225030448',
      filedAt: '2026-03-26',
      url: 'https://static.cninfo.com.cn/finalpage/2026-03-26/1225030448.PDF',
      pdfSha256: '575a833fd7b83ad3568483273645236eddb751a92ab89f7e1c09105d92cedb27',
      periodEnd: '2025-12-31',
      pageCount: 228,
    })
    expect(life.sources.map((source) => source.page).sort((left, right) => left - right)).toEqual([8, 43, 44, 89, 90, 91, 92, 93, 97, 103, 113, 161, 177, 199, 208])
    for (const source of life.sources) {
      expect(source, 'page ' + source.page).toMatchObject({
        type: 'cninfo-annual-report', form: 'annual-report', periodEnd: '2025-12-31',
        announcementId: '1225030448', filedAt: '2026-03-26', pdfSha256: '575a833fd7b83ad3568483273645236eddb751a92ab89f7e1c09105d92cedb27', documentTitle: '中国人寿2025年年度报告',
      })
      expect(source.location, 'page ' + source.page).toBeTruthy()
      expect(source.excerpt.length, 'page ' + source.page).toBeGreaterThanOrEqual(20)
    }
    const excerpt = new Map(life.sources.map((source) => [source.page, source.excerpt]))
    expect(excerpt.get(8)).toContain('归属于母公司股东的净利润 154,078 106,935')
    expect(excerpt.get(8)).toContain('归属于母公司普通股股东的净利润 154,078 106,935')
    expect(excerpt.get(8)).toContain('归属于母公司股东的股东权益 595,205 509,675')
    expect(excerpt.get(8)).toContain('每股收益（基本与稀释） 3 5.45 3.78')
    expect(excerpt.get(8)).toContain('21.06 18.03 16.8% 11.60')
    expect(excerpt.get(43)).toContain('28,264,705,000股')
    expect(excerpt.get(43)).toContain('67.27亿元')
    expect(excerpt.get(44)).toContain('包括出售库存股份')
    expect(excerpt.get(44)).toContain('本公司并无持有库存股份。')
    expect(excerpt.get(89)).toContain('无形资产 15 8,090 8,262')
    expect(excerpt.get(89)).toContain('资产总计 7,591,004 6,769,546')
    expect(excerpt.get(89)).not.toContain('商誉')
    expect(excerpt.get(90)).toContain('归属于母公司股东的股东权益合计 595,205 509,675')
    expect(excerpt.get(90)).toContain('少数股东权益 13,188 11,573')
    expect(excerpt.get(90)).toContain('股东权益合计 608,393 521,248')
    expect(excerpt.get(90)).not.toContain('其他权益工具')
    expect(excerpt.get(91)).toContain('无形资产 6,768 7,021')
    expect(excerpt.get(91)).not.toContain('商誉')
    expect(excerpt.get(92)).toContain('股东权益合计 587,471 507,467')
    expect(excerpt.get(92)).not.toContain('其他权益工具')
    expect(excerpt.get(93)).toContain('归属于母公司股东的净利润 154,078 106,935')
    expect(excerpt.get(93)).toContain('少数股东损益 2,474 2,005')
    expect(excerpt.get(97)).toContain('2025年12月31日 28,265 54,528 (185,335) 122,479 89,665 485,603 13,188 608,393')
    expect(excerpt.get(97)).not.toContain('其他权益工具')
    expect(excerpt.get(103)).toContain('注册资本为人民币28,264,705,000')
    expect(excerpt.get(103)).toContain('在上海证券交易所和香港联合交易所上市')
    expect(excerpt.get(113)).toContain('差额确认为商誉。')
    expect(excerpt.get(161)).toContain('资产管理子公司 中国北京 金融 人民币4,000百万元 直接持股60%')
    expect(excerpt.get(161)).toContain('养老保险子公司 中国北京 金融 人民币3,400百万元 直接持股70.74%')
    expect(excerpt.get(161)).toContain('间接持股32.61% 100.00%')
    expect(excerpt.get(177)).toContain('原价 土地使用权 11,040 29 (11) 11,058')
    expect(excerpt.get(177)).toContain('账面价值 土地使用权 7,619 (239) (4) 7,376')
    expect(excerpt.get(177)).toContain('账面价值合计 8,262 (154) (18) 8,090')
    expect(excerpt.get(199)).toContain('境内上市的人民币普通股 20,824')
    expect(excerpt.get(199)).toContain('境外上市的外资股 7,441')
    expect(excerpt.get(199)).toContain('本公司普通股股票每股面值为人民币1元。')
    expect(excerpt.get(208)).toContain('归属于母公司普通股股东的当期净利润 154,078 106,935')
    expect(excerpt.get(208)).toContain('本公司发行在外普通股的加权平均数（百万股） 28,265 28,265')
    expect(excerpt.get(208)).toContain('基本每股收益 人民币5.45元 人民币3.78元')
    expect(excerpt.get(208)).toContain('2025年度，稀释每股收益等于基本每股收益（2024年度：同）。')
  })

  it('completes China Life book equity and EPS with only intangibles NCI allocation pending', () => {
    const entry = bySymbol.get('SHSE:601628')
    const bridge = entry.b2Bridge
    expect(entry.decision).toBe('candidate-book-complete-tangible-pending')
    expect(entry.resolved).toBe(false)
    expect(entry.validationFailures).toEqual([])
    expect(entry.gapReasons).toEqual(['INTANGIBLES_NCI_ALLOCATION_UNVERIFIED'])
    expect(Object.values(entry.validationChecks).every(Boolean)).toBe(true)
    expect(bridge.status).toBe('book-complete-tangible-pending')
    expect(bridge.bookStatus).toBe('complete')
    expect(bridge.tangibleStatus).toBe('pending-source-scope')
    expect(bridge.pointEstimateReady).toBe(false)
    expect(bridge.parentEquity).toBe(595_205_000_000)
    expect(bridge.totalEquity).toBe(608_393_000_000)
    expect(bridge.noncontrollingInterest).toBe(13_188_000_000)
    expect(bridge.preferredStock).toBe(0)
    expect(bridge.parentCommonEquity).toBe(595_205_000_000)
    expect(bridge.parentCommonBookPerShare).toBe(21.0582)
    expect(bridge.goodwillDeduction).toBe(0)
    expect(bridge.intangibleDeduction).toBeNull()
    expect(bridge.parentTangibleCommonEquity).toBeNull()
    expect(bridge.tangibleRange).toMatchObject({ lowPerShare: 20.772, highPerShare: 21.0582, basis: 'parent share of consolidated intangibles lies between zero and the disclosed total; diagnostic bound only' })
    expect(bridge.shares).toMatchObject({ status: 'exact', basis: 'period-end-outstanding', count: 28_264_705_000, asOf: '2025-12-31', periodEnd: '2025-12-31' })
    expect(bridge.reconciliation).toEqual({ totalEquity: 608_393_000_000, parentEquity: 595_205_000_000, noncontrollingInterest: 13_188_000_000, difference: 0, status: 'reconciled' })
    expect(bridge.eps.status).toBe('reconciled')
    expect(bridge.eps.commonNetIncome).toBe(154_078_000_000)
    expect(bridge.eps.commonNetIncomeDiluted).toBe(154_078_000_000)
    expect(bridge.eps.weightedAverageBasicShares).toBe(28_265_000_000)
    expect(bridge.eps.weightedAverageDilutedShares).toBe(28_265_000_000)
    expect(bridge.eps.calculatedBasicEps).toBe(5.4512)
    expect(bridge.eps.calculatedDilutedEps).toBe(5.4512)
    expect(bridge.eps.reportedBasicEps).toBe(5.45)
    expect(bridge.eps.reportedDilutedEps).toBe(5.45)
    expect(entry.componentMapping).toMatchObject({ preferredStockStatus: 'reported-absent', preferredStockComposition: [], goodwillStatus: 'reported-absent', intangiblesStatus: 'reported', nciStatus: 'reported' })
    expect(entry.componentMapping.landUseRightsScope).toBeNull()
    expect(entry.separatelyPresentedLandUseRights).toBeNull()
    expect(entry.validationChecks.preferredStockStatus).toBe(true)
    expect(entry.validationChecks.goodwillStatus).toBe(true)
    expect(entry.validationChecks.intangiblesStatus).toBe(true)
  })

  it('records China Life absent goodwill and preferred stock, NCI and the intangibles gap', () => {
    const entry = bySymbol.get('SHSE:601628')
    const life = evidence[10].entries[0]
    const components = life.components
    expect(components.preferredStock).toMatchObject({ status: 'reported-absent', value: 0, scope: 'parent', basis: 'reported-absent-no-other-equity-instruments', composition: [] })
    expect(components.preferredStock.source.page).toBe(90)
    expect(components.preferredStock.companySource.page).toBe(92)
    expect(components.preferredStock.equityStatementSource.page).toBe(97)
    expect(components.preferredStock.note).toContain('No other equity instruments')
    expect(components.goodwill).toMatchObject({ status: 'reported-absent', value: 0, scope: 'consolidated', basis: 'reported-absent-no-goodwill-balance-sheet-line' })
    expect(components.goodwill.source.page).toBe(89)
    expect(components.goodwill.companySource.page).toBe(91)
    expect(components.goodwill.policySource.page).toBe(113)
    expect(components.goodwill.note).toContain('only accounting policy')
    expect(components.goodwill.note).toContain('reported-absent')
    expect(components.intangibles).toMatchObject({ status: 'reported', value: 8_090_000_000, companyValue: 6_768_000_000, scope: 'consolidated' })
    expect(components.intangibles.source.page).toBe(177)
    expect(components.intangibles.balanceSheetSource.page).toBe(89)
    expect(components.intangibles.companySource.page).toBe(91)
    expect(components.intangibles.note).toContain('land-use rights 7,376')
    expect(components.intangibles.note).toContain('does not disclose the NCI share')
    expect(components.noncontrollingInterest).toMatchObject({ status: 'reported', value: 13_188_000_000 })
    expect(components.noncontrollingInterest.detailSource.page).toBe(97)
    expect(components.noncontrollingInterest.subsidiarySource.page).toBe(161)
    expect(components.noncontrollingInterest.note).toContain('asset-management subsidiary (60% direct)')
    expect(components.noncontrollingInterest.note).toContain('does not disclose the NCI share of intangible assets')
    expect(components.redeemableNoncontrollingInterest).toMatchObject({ status: 'reported-absent', value: 0 })
    expect(life.shareEvidence.source.page).toBe(43)
    expect(life.shareEvidence.crossCheckSource.page).toBe(103)
    expect(life.shareEvidence.shareCapitalNoteSource.page).toBe(199)
    expect(life.shareEvidence.classes).toEqual([{ name: '普通股（A股及H股合计）', shares: 28_264_705_000, economicRights: 'common' }])
    expect(life.shareEvidence.note).toContain('20,824 million')
    expect(life.shareEvidence.note).toContain('7,441 million')
    expect(life.shareEvidence.note).toContain('no unrounded A/H split is inferred')
    expect(life.epsEvidence).toMatchObject({ commonNetIncome: 154_078_000_000, commonNetIncomeDiluted: 154_078_000_000, weightedAverageBasicShares: 28_265_000_000, weightedAverageDilutedShares: 28_265_000_000, otherEquityHolderNetIncome: 0, reportedBasicEps: 5.45, reportedDilutedEps: 5.45 })
    expect(life.openSourceGaps).toHaveLength(1)
    expect(life.openSourceGaps[0]).toContain('NCI share of consolidated intangible assets')
    expect(entry.treasuryShares).toMatchObject({ status: 'reported-absent', value: 0 })
    expect(entry.treasuryShares.sources.map((source) => source.page)).toEqual([44, 90])
  })

  it('keeps China Life A-share and H-share public comparisons separate and records the remaining scope', () => {
    const entry = bySymbol.get('SHSE:601628')
    expect(entry.publicComparison).toMatchObject({
      symbol: 'SHSE:601628', file: 'public/data/SHSE-601628.json', publicCurrency: '¥', publicPerShareCurrency: 'CNY',
      publicTtmPeriod: '2026-09', publicTtmBookValuePerShare: 23.0605, publicTtmEps: 2.68,
      publicLatestAnnualPeriod: '2025-12', publicLatestAnnualBookValuePerShare: 21.06, publicLatestAnnualEps: 5.46,
    })
    expect(entry.publicComparisons.map((item) => item.symbol)).toEqual(['HKSE:02628', 'SHSE:601628'])
    expect(entry.publicComparisons[0]).toMatchObject({
      file: 'public/data/HKSE-02628.json', publicCurrency: 'HK$', publicPerShareCurrency: 'HKD',
      publicTtmBookValuePerShare: 26.9533, publicTtmEps: 3.1305,
      publicLatestAnnualBookValuePerShare: 24.6128, publicLatestAnnualEps: 6.37,
    })
    expect(entry.publicComparisons.every((item) => item.usedAsEvidence === false)).toBe(true)
    expect(ledger.relatedBaselineInventory.baselineB2).toEqual({ applicableListings: 21, applicableIssuers: 13, contractReadyListings: 0 })
    expect(inventory.summary.b2).toMatchObject({ applicableListings: 21, contractReadyListings: 0, notApplicableListings: 3 })
    expect(ledger.gapSummary).toContain('SHSE:601628: INTANGIBLES_NCI_ALLOCATION_UNVERIFIED')
    expect(ledger.gapSummary.some((item) => item.startsWith('SHSE:601628:') && item.includes('GOODWILL'))).toBe(false)
    expect(ledger.notes.join(' ')).toContain('sixth A/H issuer')
    expect(ledger.notes.join(' ')).toContain('China Life presents no goodwill')
    expect(ledger.notes.join(' ')).toContain('US RNR remains open')
    expect(ledger.scope).toMatchObject({ unpilotedB2ApplicableListings: 4, unpilotedB2ApplicableIssuers: 2, b2ApplicableListingsWithoutPointEstimateReady: 20, b2ApplicableIssuersWithoutPointEstimateReady: 12 })
  })
})
