import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { NONUS_B2_STAGE9_EVIDENCE, NONUS_B2_STAGE9_OUT, SHADOW_BATCH, SHADOW_POLICY_HASH, buildNonUsB2PilotsStage9Shadow } from '../../scripts/research/v4-priority-nonus-b2-pilots-stage9-shadow.mjs'
import { POLICY_V4_HASH } from '../../src/lib/policy-constants.js'

const ledger = buildNonUsB2PilotsStage9Shadow()
const rawLedger = readFileSync(NONUS_B2_STAGE9_OUT, 'utf8')
const evidence = NONUS_B2_STAGE9_EVIDENCE.map((file) => JSON.parse(readFileSync(file, 'utf8')))
const inventory = JSON.parse(readFileSync('docs/evidence/v4-priority-nonus24-b1-b2-gap-inventory-2026-12-31.json', 'utf8'))
const artifact = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
const publish = JSON.parse(readFileSync('public/data/publish.json', 'utf8'))
const signals = JSON.parse(readFileSync('public/data/signals.json', 'utf8'))
const bySymbol = new Map(ledger.entries.map((entry) => [entry.symbol, entry]))
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')

describe('priority non-US B2 pilot batch stage 9', () => {
  it('reproduces the committed stage 9 shadow byte for byte and pins its inputs', () => {
    expect(JSON.stringify(ledger, null, 2) + '\n').toBe(rawLedger)
    expect(JSON.parse(rawLedger)).toEqual(ledger)
    for (const source of ledger.sources) expect(source.sha256, source.file).toBe(sha256(source.file))
    expect(ledger.sources.map((source) => source.file)).toEqual([
      NONUS_B2_STAGE9_EVIDENCE[0],
      NONUS_B2_STAGE9_EVIDENCE[1],
      NONUS_B2_STAGE9_EVIDENCE[2],
      NONUS_B2_STAGE9_EVIDENCE[3],
      NONUS_B2_STAGE9_EVIDENCE[4],
      NONUS_B2_STAGE9_EVIDENCE[5],
      NONUS_B2_STAGE9_EVIDENCE[6],
      NONUS_B2_STAGE9_EVIDENCE[7],
      NONUS_B2_STAGE9_EVIDENCE[8],
      'docs/evidence/v4-priority-nonus24-b1-b2-gap-inventory-2026-12-31.json',
      'scripts/research/v4-evidence/priority-nonus-b1-issuer-route-evidence-2026-12-31.json',
      'docs/evidence/v4-priority-nonus24-b1-shadow-2026-12-31.json',
      'docs/evidence/v4-priority-nonus-b2-pilots-stage8-shadow-2026-12-31.json',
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
      'public/data/intrinsic/v4.json',
      'public/data/publish.json',
    ])
  })

  it('keeps candidate scope at nine issuers / thirteen listings and preserves public state', () => {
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
    expect(ledger.counts).toEqual({ names: 9, listings: 13, sourceReviewed: 9, complete: 1, completeWithDateDisclosure: 0, bookCompleteTangiblePending: 8, incomplete: 0, pointEstimateReady: 1 })
    expect(ledger.scope).toEqual({
      pilotIssuers: 9,
      pilotListings: 13,
      b2ApplicableListingsIn24: 21,
      b2ApplicableIssuersIn24: 13,
      baselineContractReadyListings: 0,
      candidatePointEstimateReadyListings: 1,
      candidatePointEstimateReadyIssuers: 1,
      bookCompleteTangiblePendingListings: 12,
      bookCompleteTangiblePendingIssuers: 8,
      unpilotedB2ApplicableListings: 8,
      unpilotedB2ApplicableIssuers: 4,
      b2ApplicableListingsWithoutPointEstimateReady: 20,
      b2ApplicableIssuersWithoutPointEstimateReady: 12,
    })
  })

  it('keeps the eight earlier issuer pilots unchanged in the stage 9 batch', () => {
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
    expect(ledger.priorStage).toMatchObject({ file: 'docs/evidence/v4-priority-nonus-b2-pilots-stage8-shadow-2026-12-31.json', retainedAsHistoricalStage: true })
    expect(ledger.priorStage.counts).toEqual({ names: 8, listings: 11, sourceReviewed: 8, complete: 1, completeWithDateDisclosure: 0, bookCompleteTangiblePending: 7, incomplete: 0, pointEstimateReady: 1 })
  })

  it('pins BOC report metadata and thirteen page-sourced excerpts for both listings', () => {
    const entry = bySymbol.get('SHSE:601988')
    const boc = evidence[8].entries[0]
    expect(entry.listingSymbols).toEqual(['HKSE:03988', 'SHSE:601988'])
    expect(entry.listings).toEqual([
      { symbol: 'HKSE:03988', name: '中国银行', market: 'HKSE', listingRole: 'H-listing-of-A/H-issuer' },
      { symbol: 'SHSE:601988', name: '中国银行', market: 'SHSE', listingRole: 'A-listing-of-A/H-issuer' },
    ])
    expect(entry.sourceReview).toMatchObject({
      status: 'candidate-primary-source-reviewed',
      reviewedAt: '2026-12-31',
      sourceCount: 13,
      listingCount: 2,
      listingSymbols: ['HKSE:03988', 'SHSE:601988'],
      allSourcesValidated: true,
      b1RecordId: 'B1-601988-2026-12-31',
      b1Decision: 'verified-route',
      b1Route: 'residual-income',
    })
    expect(entry.sourceReview.b1ListingDecisions).toEqual({
      'HKSE:03988': { decision: 'verified-route', route: 'residual-income' },
      'SHSE:601988': { decision: 'verified-route', route: 'residual-income' },
    })
    expect(entry.sourceReview.filing).toEqual({
      form: 'annual-report',
      announcementId: '1225058470',
      filedAt: '2026-03-31',
      url: 'https://static.cninfo.com.cn/finalpage/2026-03-31/1225058470.PDF',
      pdfSha256: 'e29e520cdbc46aa3e9502506bfe8d085bbe98fc5a2aaa5ce22fe73a92f5455ae',
      periodEnd: '2025-12-31',
      pageCount: 360,
    })
    expect(boc.sources.map((source) => source.page).sort((left, right) => left - right)).toEqual([8, 9, 73, 106, 121, 122, 207, 208, 209, 234, 235, 242, 253])
    for (const source of boc.sources) {
      expect(source, 'page ' + source.page).toMatchObject({
        type: 'cninfo-annual-report', form: 'annual-report', periodEnd: '2025-12-31',
        announcementId: '1225058470', filedAt: '2026-03-31', pdfSha256: 'e29e520cdbc46aa3e9502506bfe8d085bbe98fc5a2aaa5ce22fe73a92f5455ae', documentTitle: '中国银行股份有限公司2025年年度报告',
      })
      expect(source.location, 'page ' + source.page).toBeTruthy()
      expect(source.excerpt.length, 'page ' + source.page).toBeGreaterThanOrEqual(20)
    }
    const excerpt = new Map(boc.sources.map((source) => [source.page, source.excerpt]))
    expect(excerpt.get(8)).toContain('归属于母公司所有者权益合计 3,064,044 2,816,231 2,629,510')
    expect(excerpt.get(8)).toContain('基本每股收益（元） 0.74 0.75 0.74')
    expect(excerpt.get(8)).toContain('每股净资产（元） 9 8.36 8.18 7.58')
    expect(excerpt.get(9)).toContain('每股净资产＝（期末归属于母公司所有者权益合计－其他权益工具）÷期末普通股股本总数')
    expect(excerpt.get(73)).toContain('三、普通股股份总数 294,387,791,241')
    expect(excerpt.get(73)).toContain('27,824,620,573')
    expect(excerpt.get(73)).toContain('其中包括238,590,135,419股A股和83,622,276,395股H股')
    expect(excerpt.get(73)).toContain('向特定对象财政部发行27,824,620,573 股A 股')
    expect(excerpt.get(106)).toContain('报告期内，本行及其子公司均未购买或出售本行的任何股份。')
    expect(excerpt.get(121)).toContain('无形资产 七、13 32,352 29,181 28,364 25,145')
    expect(excerpt.get(121)).toContain('商誉 七、14 2,757 2,828 - -')
    expect(excerpt.get(122)).toContain('其他权益工具 七、31.2 369,953 409,513 369,953 409,513')
    expect(excerpt.get(122)).toContain('—优先股 99,969 119,550')
    expect(excerpt.get(122)).toContain('—永续债 269,984 289,963')
    expect(excerpt.get(122)).toContain('归属于母公司所有者权益合计 3,064,044 2,816,231')
    expect(excerpt.get(122)).toContain('少数股东权益 七、33 144,080 136,733')
    expect(excerpt.get(122)).toContain('所有者权益合计 3,208,124 2,952,964')
    expect(excerpt.get(207)).toContain('年末余额 5,935 26,417 32,352 6,185 22,996 29,181')
    expect(excerpt.get(208)).toContain('年末余额 4,162 24,202 28,364 4,472 20,673 25,145')
    expect(excerpt.get(209)).toContain('年末余额(1) 2,757 2,828')
    expect(excerpt.get(209)).toContain('中银航空租赁有限公司进行收购产生的')
    expect(excerpt.get(234)).toContain('境内上市 (A股)，每股面值人民币1元 238,590,135,419 210,765,514,846')
    expect(excerpt.get(234)).toContain('境外上市 (H股)，每股面值人民币1元 83,622,276,395 83,622,276,395')
    expect(excerpt.get(234)).toContain('该等股份的限售期为五年')
    expect(excerpt.get(235)).toContain('小计 11.979 119,787 (1.979) (19,787 ) 10.000 100,000')
    expect(excerpt.get(235)).toContain('合计 409,787 (39,787 ) 370,000')
    expect(excerpt.get(235)).toContain('人民币0.69亿元')
    expect(excerpt.get(242)).toContain('中银香港 (集团) 有限公司 105,010 100,071')
    expect(excerpt.get(242)).toContain('中银集团投资有限公司 16,294 12,997')
    expect(excerpt.get(242)).toContain('澳门大丰银行有限公司 11,092 12,136')
    expect(excerpt.get(242)).toContain('合计 144,080 136,733')
    expect(excerpt.get(253)).toContain('归属于母公司股东的当期净利润 243,021 237,841')
    expect(excerpt.get(253)).toContain('母公司优先股/永续债当期宣告股息/利息 (13,834) (16,300 )')
    expect(excerpt.get(253)).toContain('归属于母公司普通股股东的当期净利润 229,187 221,541')
    expect(excerpt.get(253)).toContain('当期发行在外普通股的加权平均数 (百万股) 309,482 294,388')
    expect(excerpt.get(253)).toContain('基本及稀释每股收益 (人民币元) 0.74 0.75')
  })

  it('completes BOC book equity and EPS while leaving NCI allocation pending', () => {
    const entry = bySymbol.get('SHSE:601988')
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
    expect(bridge.parentEquity).toBe(3_064_044_000_000)
    expect(bridge.totalEquity).toBe(3_208_124_000_000)
    expect(bridge.noncontrollingInterest).toBe(144_080_000_000)
    expect(bridge.preferredStock).toBe(369_953_000_000)
    expect(bridge.parentCommonEquity).toBe(2_694_091_000_000)
    expect(bridge.parentCommonBookPerShare).toBe(8.3612)
    expect(bridge.goodwillDeduction).toBeNull()
    expect(bridge.intangibleDeduction).toBeNull()
    expect(bridge.parentTangibleCommonEquity).toBeNull()
    expect(bridge.shares).toMatchObject({ status: 'exact', basis: 'period-end-outstanding', count: 322_212_411_814, asOf: '2025-12-31', periodEnd: '2025-12-31' })
    expect(bridge.reconciliation).toEqual({ totalEquity: 3_208_124_000_000, parentEquity: 3_064_044_000_000, noncontrollingInterest: 144_080_000_000, difference: 0, status: 'reconciled' })
    expect(bridge.eps.status).toBe('reconciled')
    expect(bridge.eps.commonNetIncome).toBe(229_187_000_000)
    expect(bridge.eps.commonNetIncomeDiluted).toBe(229_187_000_000)
    expect(bridge.eps.weightedAverageBasicShares).toBe(309_482_000_000)
    expect(bridge.eps.weightedAverageDilutedShares).toBe(309_482_000_000)
    expect(bridge.eps.calculatedBasicEps).toBe(0.7406)
    expect(bridge.eps.calculatedDilutedEps).toBe(0.7406)
    expect(bridge.eps.reportedBasicEps).toBe(0.74)
    expect(bridge.eps.reportedDilutedEps).toBe(0.74)
  })

  it('records BOC other equity instruments, NCI breakdown and the goodwill gap', () => {
    const entry = bySymbol.get('SHSE:601988')
    const boc = evidence[8].entries[0]
    const components = boc.components
    expect(components.preferredStock.value).toBe(369_953_000_000)
    expect(components.preferredStock.composition).toEqual([{ name: '优先股', value: 99_969_000_000 }, { name: '永续债', value: 269_984_000_000 }])
    expect(components.preferredStock.source.page).toBe(122)
    expect(components.preferredStock.detailSource.page).toBe(235)
    expect(components.preferredStock.note).toContain('gross instruments of 370,000m less issuance fees of 69m')
    expect(components.noncontrollingInterest).toMatchObject({ status: 'reported', value: 144_080_000_000 })
    expect(components.noncontrollingInterest.detailSource.page).toBe(242)
    expect(components.noncontrollingInterest.note).toContain('BOC Hong Kong (Group) 105,010m')
    expect(components.noncontrollingInterest.note).toContain('does not present an ordinary/other split')
    expect(components.goodwill.value).toBe(2_757_000_000)
    expect(components.goodwill.scope).toBe('consolidated')
    expect(components.goodwill.source.page).toBe(209)
    expect(components.goodwill.balanceSheetSource.page).toBe(121)
    expect(components.goodwill.note).toContain('BOC Aviation')
    expect(components.goodwill.note).toContain('does not disclose the NCI share')
    expect(components.intangibles.value).toBe(32_352_000_000)
    expect(components.intangibles.scope).toBe('consolidated')
    expect(components.intangibles.source.page).toBe(207)
    expect(components.intangibles.bankSource.page).toBe(208)
    expect(components.intangibles.note).toContain('CNY 28,364m at the bank')
    expect(components.intangibles.note).toContain('does not disclose the NCI share')
    expect(boc.shareEvidence.source.page).toBe(73)
    expect(boc.shareEvidence.crossCheckSource.page).toBe(234)
    expect(boc.shareEvidence.note).toContain('27,824,620,573 new A shares')
    expect(boc.openSourceGaps).toHaveLength(2)
    expect(boc.openSourceGaps.join(' ')).toContain('goodwill')
    expect(boc.openSourceGaps.join(' ')).toContain('intangible assets')
    expect(entry.treasuryShares).toMatchObject({ status: 'reported-absent', value: 0 })
    expect(entry.treasuryShares.sources.map((source) => source.page)).toEqual([106, 122])
  })

  it('keeps BOC A-share and H-share public comparisons separate and records the remaining scope', () => {
    const entry = bySymbol.get('SHSE:601988')
    expect(entry.publicComparison).toMatchObject({
      symbol: 'SHSE:601988', file: 'public/data/SHSE-601988.json', publicCurrency: '¥', publicPerShareCurrency: 'CNY',
      publicTtmPeriod: '2026-09', publicTtmBookValuePerShare: 8.6615, publicTtmEps: 0.74,
      publicLatestAnnualPeriod: '2025-12', publicLatestAnnualBookValuePerShare: 8.36, publicLatestAnnualEps: 0.74,
    })
    expect(entry.publicComparisons.map((item) => item.symbol)).toEqual(['HKSE:03988', 'SHSE:601988'])
    expect(entry.publicComparisons[0]).toMatchObject({
      file: 'public/data/HKSE-03988.json', publicCurrency: 'HK$', publicPerShareCurrency: 'HKD',
      publicTtmBookValuePerShare: 10.1236, publicTtmEps: 0.9172,
      publicLatestAnnualBookValuePerShare: 9.7726, publicLatestAnnualEps: 0.8649,
    })
    expect(entry.publicComparisons.every((item) => item.usedAsEvidence === false)).toBe(true)
    expect(ledger.relatedBaselineInventory.baselineB2).toEqual({ applicableListings: 21, applicableIssuers: 13, contractReadyListings: 0 })
    expect(inventory.summary.b2).toMatchObject({ applicableListings: 21, contractReadyListings: 0, notApplicableListings: 3 })
    expect(ledger.gapSummary).toContain('SHSE:601988: GOODWILL_NCI_ALLOCATION_UNVERIFIED, INTANGIBLES_NCI_ALLOCATION_UNVERIFIED')
    expect(ledger.notes.join(' ')).toContain('fourth A/H issuer')
    expect(ledger.notes.join(' ')).toContain('US RNR remains open')
    expect(ledger.scope).toMatchObject({ unpilotedB2ApplicableListings: 8, unpilotedB2ApplicableIssuers: 4, b2ApplicableListingsWithoutPointEstimateReady: 20, b2ApplicableIssuersWithoutPointEstimateReady: 12 })
  })
})
