import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { NONUS_B2_STAGE8_EVIDENCE, NONUS_B2_STAGE8_OUT, SHADOW_BATCH, SHADOW_POLICY_HASH, buildNonUsB2PilotsStage8Shadow } from '../../scripts/research/v4-priority-nonus-b2-pilots-stage8-shadow.mjs'
import { POLICY_V4_HASH } from '../../src/lib/policy-constants.js'

const ledger = buildNonUsB2PilotsStage8Shadow()
const rawLedger = readFileSync(NONUS_B2_STAGE8_OUT, 'utf8')
const evidence = NONUS_B2_STAGE8_EVIDENCE.map((file) => JSON.parse(readFileSync(file, 'utf8')))
const inventory = JSON.parse(readFileSync('docs/evidence/v4-priority-nonus24-b1-b2-gap-inventory-2026-12-31.json', 'utf8'))
const artifact = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
const publish = JSON.parse(readFileSync('public/data/publish.json', 'utf8'))
const signals = JSON.parse(readFileSync('public/data/signals.json', 'utf8'))
const bySymbol = new Map(ledger.entries.map((entry) => [entry.symbol, entry]))
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')

describe('priority non-US B2 pilot batch stage 8', () => {
  it('reproduces the committed stage 8 shadow byte for byte and pins its inputs', () => {
    expect(JSON.stringify(ledger, null, 2) + '\n').toBe(rawLedger)
    expect(JSON.parse(rawLedger)).toEqual(ledger)
    for (const source of ledger.sources) expect(source.sha256, source.file).toBe(sha256(source.file))
    expect(ledger.sources.map((source) => source.file)).toEqual([
      NONUS_B2_STAGE8_EVIDENCE[0],
      NONUS_B2_STAGE8_EVIDENCE[1],
      NONUS_B2_STAGE8_EVIDENCE[2],
      NONUS_B2_STAGE8_EVIDENCE[3],
      NONUS_B2_STAGE8_EVIDENCE[4],
      NONUS_B2_STAGE8_EVIDENCE[5],
      NONUS_B2_STAGE8_EVIDENCE[6],
      NONUS_B2_STAGE8_EVIDENCE[7],
      'docs/evidence/v4-priority-nonus24-b1-b2-gap-inventory-2026-12-31.json',
      'scripts/research/v4-evidence/priority-nonus-b1-issuer-route-evidence-2026-12-31.json',
      'docs/evidence/v4-priority-nonus24-b1-shadow-2026-12-31.json',
      'docs/evidence/v4-priority-nonus-b2-pilots-stage7-shadow-2026-12-31.json',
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
      'public/data/intrinsic/v4.json',
      'public/data/publish.json',
    ])
  })

  it('keeps candidate scope at eight issuers / eleven listings and preserves public state', () => {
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
    expect(ledger.counts).toEqual({ names: 8, listings: 11, sourceReviewed: 8, complete: 1, completeWithDateDisclosure: 0, bookCompleteTangiblePending: 7, incomplete: 0, pointEstimateReady: 1 })
    expect(ledger.scope).toEqual({
      pilotIssuers: 8,
      pilotListings: 11,
      b2ApplicableListingsIn24: 21,
      b2ApplicableIssuersIn24: 13,
      baselineContractReadyListings: 0,
      candidatePointEstimateReadyListings: 1,
      candidatePointEstimateReadyIssuers: 1,
      bookCompleteTangiblePendingListings: 10,
      bookCompleteTangiblePendingIssuers: 7,
      unpilotedB2ApplicableListings: 10,
      unpilotedB2ApplicableIssuers: 5,
      b2ApplicableListingsWithoutPointEstimateReady: 20,
      b2ApplicableIssuersWithoutPointEstimateReady: 12,
    })
  })

  it('keeps the seven earlier issuer pilots unchanged in the stage 8 batch', () => {
    expect(bySymbol.get('SZSE:000001')).toMatchObject({ decision: 'candidate-point-estimate-ready', resolved: true })
    expect(bySymbol.get('SHSE:600016').b2Bridge.parentCommonBookPerShare).toBe(12.8964)
    expect(bySymbol.get('SHSE:601166').b2Bridge.parentCommonBookPerShare).toBe(38.8282)
    expect(bySymbol.get('SHSE:600000').b2Bridge.parentCommonBookPerShare).toBe(22.1281)
    expect(bySymbol.get('SHSE:600036').b2Bridge.parentCommonBookPerShare).toBe(43.4348)
    expect(bySymbol.get('SHSE:601288').b2Bridge.parentCommonBookPerShare).toBe(7.9066)
    expect(bySymbol.get('SHSE:601328').b2Bridge.parentCommonBookPerShare).toBe(12.9327)
    expect(bySymbol.get('SHSE:601328').listingSymbols).toEqual(['HKSE:03328', 'SHSE:601328'])
    expect(ledger.priorStage).toMatchObject({ file: 'docs/evidence/v4-priority-nonus-b2-pilots-stage7-shadow-2026-12-31.json', retainedAsHistoricalStage: true })
    expect(ledger.priorStage.counts).toEqual({ names: 7, listings: 9, sourceReviewed: 7, complete: 1, completeWithDateDisclosure: 0, bookCompleteTangiblePending: 6, incomplete: 0, pointEstimateReady: 1 })
  })

  it('pins ICBC report metadata and ten page-sourced excerpts for both listings', () => {
    const entry = bySymbol.get('SHSE:601398')
    const icbc = evidence[7].entries[0]
    expect(entry.listingSymbols).toEqual(['HKSE:01398', 'SHSE:601398'])
    expect(entry.listings).toEqual([
      { symbol: 'HKSE:01398', name: '工商银行', market: 'HKSE', listingRole: 'H-listing-of-A/H-issuer' },
      { symbol: 'SHSE:601398', name: '工商银行', market: 'SHSE', listingRole: 'A-listing-of-A/H-issuer' },
    ])
    expect(entry.sourceReview).toMatchObject({
      status: 'candidate-primary-source-reviewed',
      reviewedAt: '2026-12-31',
      sourceCount: 10,
      listingCount: 2,
      listingSymbols: ['HKSE:01398', 'SHSE:601398'],
      allSourcesValidated: true,
      b1RecordId: 'B1-601398-2026-12-31',
      b1Decision: 'verified-route',
      b1Route: 'residual-income',
    })
    expect(entry.sourceReview.b1ListingDecisions).toEqual({
      'HKSE:01398': { decision: 'verified-route', route: 'residual-income' },
      'SHSE:601398': { decision: 'verified-route', route: 'residual-income' },
    })
    expect(entry.sourceReview.filing).toEqual({
      form: 'annual-report',
      announcementId: '1225047240',
      filedAt: '2026-03-28',
      url: 'https://static.cninfo.com.cn/finalpage/2026-03-28/1225047240.PDF',
      pdfSha256: 'e2edab73032f143aad881f612382bc613c8b96b424bb197b125d64a0ef23c78b',
      periodEnd: '2025-12-31',
      pageCount: 408,
    })
    expect(icbc.sources.map((source) => source.page).sort((left, right) => left - right)).toEqual([15, 116, 166, 204, 207, 276, 278, 279, 293, 310])
    for (const source of icbc.sources) {
      expect(source, 'page ' + source.page).toMatchObject({
        type: 'cninfo-annual-report', form: 'annual-report', periodEnd: '2025-12-31',
        announcementId: '1225047240', filedAt: '2026-03-28', pdfSha256: 'e2edab73032f143aad881f612382bc613c8b96b424bb197b125d64a0ef23c78b', documentTitle: '工商银行2025年度报告',
      })
      expect(source.location, 'page ' + source.page).toBeTruthy()
      expect(source.excerpt.length, 'page ' + source.page).toBeGreaterThanOrEqual(20)
    }
    const excerpt = new Map(icbc.sources.map((source) => [source.page, source.excerpt]))
    expect(excerpt.get(15)).toContain('归属于母公司股东的权益 4,244,259 3,969,841 3,756,887')
    expect(excerpt.get(15)).toContain('每股净资产 （5） 10.83 10.23 9.55')
    expect(excerpt.get(116)).toContain('二、无限售条件股份 356,406,257,089')
    expect(excerpt.get(116)).toContain('人民币普通股 269,612,212,539')
    expect(excerpt.get(116)).toContain('境外上市的外资股 86,794,044,550')
    expect(excerpt.get(166)).toContain('本行及子公司并无持有库存股份。')
    expect(excerpt.get(204)).toContain('其他权益工具 25 384,657 324,344')
    expect(excerpt.get(204)).toContain('优先股 114,927 134,614')
    expect(excerpt.get(204)).toContain('永续债 269,730 189,730')
    expect(excerpt.get(204)).toContain('归属于母公司股东的权益 4,244,259 3,969,841')
    expect(excerpt.get(204)).toContain('少数股东权益 27,765 17,425')
    expect(excerpt.get(207)).toContain('368,562 368,562 2,204 370,766')
    expect(excerpt.get(207)).toContain('7,000 86,998')
    expect(excerpt.get(207)).toContain('(11,764) (11,764) (54) (11,818)')
    expect(excerpt.get(276)).toContain('无形资产 12.3 24,749 24,272')
    expect(excerpt.get(276)).toContain('商誉 12.4 18,862 19,165')
    expect(excerpt.get(278)).toContain('2025 年12 月31 日 13,381 11,216 152 24,749')
    expect(excerpt.get(279)).toContain('商誉净值 18,862 19,165')
    expect(excerpt.get(293)).toContain('募集资金合计 115,000')
    expect(excerpt.get(310)).toContain('归属于母公司普通股股东的本年净利润 356,798 350,900')
    expect(excerpt.get(310)).toContain('已发行普通股的加权平均数（百万股） 356,407 356,407')
    expect(excerpt.get(310)).toContain('基本每股收益（人民币元） 1.00 0.98')
    expect(excerpt.get(310)).toContain('稀释每股收益（人民币元） 1.00 0.98')
  })

  it('completes ICBC book equity and EPS while leaving NCI allocation pending', () => {
    const entry = bySymbol.get('SHSE:601398')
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
    expect(bridge.parentEquity).toBe(4_244_259_000_000)
    expect(bridge.totalEquity).toBe(4_272_024_000_000)
    expect(bridge.noncontrollingInterest).toBe(27_765_000_000)
    expect(bridge.preferredStock).toBe(384_657_000_000)
    expect(bridge.parentCommonEquity).toBe(3_859_602_000_000)
    expect(bridge.parentCommonBookPerShare).toBe(10.8292)
    expect(bridge.goodwillDeduction).toBeNull()
    expect(bridge.intangibleDeduction).toBeNull()
    expect(bridge.parentTangibleCommonEquity).toBeNull()
    expect(bridge.shares).toMatchObject({ status: 'exact', basis: 'period-end-outstanding', count: 356_406_257_089, asOf: '2025-12-31', periodEnd: '2025-12-31' })
    expect(bridge.reconciliation).toEqual({ totalEquity: 4_272_024_000_000, parentEquity: 4_244_259_000_000, noncontrollingInterest: 27_765_000_000, difference: 0, status: 'reconciled' })
    expect(bridge.eps.status).toBe('reconciled')
    expect(bridge.eps.commonNetIncome).toBe(356_798_000_000)
    expect(bridge.eps.commonNetIncomeDiluted).toBe(356_798_000_000)
    expect(bridge.eps.weightedAverageBasicShares).toBe(356_407_000_000)
    expect(bridge.eps.weightedAverageDilutedShares).toBe(356_407_000_000)
    expect(bridge.eps.calculatedBasicEps).toBe(1.0011)
    expect(bridge.eps.calculatedDilutedEps).toBe(1.0011)
    expect(bridge.eps.reportedBasicEps).toBe(1.00)
    expect(bridge.eps.reportedDilutedEps).toBe(1.00)
  })

  it('records ICBC other equity instruments, NCI movement and the goodwill gap', () => {
    const entry = bySymbol.get('SHSE:601398')
    const icbc = evidence[7].entries[0]
    const components = icbc.components
    expect(components.preferredStock.value).toBe(384_657_000_000)
    expect(components.preferredStock.composition).toEqual([{ name: '优先股', value: 114_927_000_000 }, { name: '永续债', value: 269_730_000_000 }])
    expect(components.preferredStock.source.page).toBe(204)
    expect(components.preferredStock.detailSource.page).toBe(293)
    expect(components.noncontrollingInterest).toMatchObject({ status: 'reported', value: 27_765_000_000 })
    expect(components.noncontrollingInterest.detailSource.page).toBe(207)
    expect(components.noncontrollingInterest.note).toContain('CNY 7,000m of other equity instruments issued by subsidiaries within NCI')
    expect(components.goodwill.value).toBe(18_862_000_000)
    expect(components.goodwill.scope).toBe('consolidated')
    expect(components.goodwill.source.page).toBe(279)
    expect(components.goodwill.balanceSheetSource.page).toBe(276)
    expect(components.intangibles.value).toBe(24_749_000_000)
    expect(components.intangibles.scope).toBe('consolidated')
    expect(components.intangibles.source.page).toBe(278)
    expect(components.intangibles.note).toContain('land-use rights 13,381')
    expect(icbc.openSourceGaps).toHaveLength(2)
    expect(icbc.openSourceGaps.join(' ')).toContain('goodwill')
    expect(icbc.openSourceGaps.join(' ')).toContain('intangible assets')
    expect(entry.treasuryShares).toMatchObject({ status: 'reported-absent', value: 0 })
    expect(entry.treasuryShares.sources.map((source) => source.page)).toEqual([166, 204])
  })

  it('keeps ICBC A-share and H-share public comparisons separate and records the remaining scope', () => {
    const entry = bySymbol.get('SHSE:601398')
    expect(entry.publicComparison).toMatchObject({
      symbol: 'SHSE:601398', file: 'public/data/SHSE-601398.json', publicCurrency: '¥', publicPerShareCurrency: 'CNY',
      publicTtmPeriod: '2026-09', publicTtmBookValuePerShare: 11.2394, publicTtmEps: 1.05,
      publicLatestAnnualPeriod: '2025-12', publicLatestAnnualBookValuePerShare: 10.83, publicLatestAnnualEps: 1.00,
    })
    expect(entry.publicComparisons.map((item) => item.symbol)).toEqual(['HKSE:01398', 'SHSE:601398'])
    expect(entry.publicComparisons[0]).toMatchObject({
      file: 'public/data/HKSE-01398.json', publicCurrency: 'HK$', publicPerShareCurrency: 'HKD',
      publicTtmBookValuePerShare: 13.1366, publicTtmEps: 1.2602,
      publicLatestAnnualBookValuePerShare: 12.6572, publicLatestAnnualEps: 1.1688,
    })
    expect(entry.publicComparisons.every((item) => item.usedAsEvidence === false)).toBe(true)
    expect(ledger.relatedBaselineInventory.baselineB2).toEqual({ applicableListings: 21, applicableIssuers: 13, contractReadyListings: 0 })
    expect(inventory.summary.b2).toMatchObject({ applicableListings: 21, contractReadyListings: 0, notApplicableListings: 3 })
    expect(ledger.gapSummary).toContain('SHSE:601398: GOODWILL_NCI_ALLOCATION_UNVERIFIED, INTANGIBLES_NCI_ALLOCATION_UNVERIFIED')
    expect(ledger.notes.join(' ')).toContain('third A/H issuer')
    expect(ledger.notes.join(' ')).toContain('US RNR remains open')
    expect(ledger.scope).toMatchObject({ unpilotedB2ApplicableListings: 10, unpilotedB2ApplicableIssuers: 5, b2ApplicableListingsWithoutPointEstimateReady: 20, b2ApplicableIssuersWithoutPointEstimateReady: 12 })
  })
})