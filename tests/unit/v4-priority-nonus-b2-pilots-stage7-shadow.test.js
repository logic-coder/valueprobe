import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { NONUS_B2_STAGE7_EVIDENCE, NONUS_B2_STAGE7_OUT, SHADOW_BATCH, SHADOW_POLICY_HASH, buildNonUsB2PilotsStage7Shadow } from '../../scripts/research/v4-priority-nonus-b2-pilots-stage7-shadow.mjs'
import { POLICY_V4_HASH } from '../../src/lib/policy-constants.js'

const ledger = buildNonUsB2PilotsStage7Shadow()
const rawLedger = readFileSync(NONUS_B2_STAGE7_OUT, 'utf8')
const evidence = NONUS_B2_STAGE7_EVIDENCE.map((file) => JSON.parse(readFileSync(file, 'utf8')))
const inventory = JSON.parse(readFileSync('docs/evidence/v4-priority-nonus24-b1-b2-gap-inventory-2026-12-31.json', 'utf8'))
const artifact = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
const publish = JSON.parse(readFileSync('public/data/publish.json', 'utf8'))
const signals = JSON.parse(readFileSync('public/data/signals.json', 'utf8'))
const bySymbol = new Map(ledger.entries.map((entry) => [entry.symbol, entry]))
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')

describe('priority non-US B2 pilot batch stage 7', () => {
  it('reproduces the committed stage 7 shadow byte for byte and pins its inputs', () => {
    expect(JSON.stringify(ledger, null, 2) + '\n').toBe(rawLedger)
    expect(JSON.parse(rawLedger)).toEqual(ledger)
    for (const source of ledger.sources) expect(source.sha256, source.file).toBe(sha256(source.file))
    expect(ledger.sources.map((source) => source.file)).toEqual([
      NONUS_B2_STAGE7_EVIDENCE[0],
      NONUS_B2_STAGE7_EVIDENCE[1],
      NONUS_B2_STAGE7_EVIDENCE[2],
      NONUS_B2_STAGE7_EVIDENCE[3],
      NONUS_B2_STAGE7_EVIDENCE[4],
      NONUS_B2_STAGE7_EVIDENCE[5],
      NONUS_B2_STAGE7_EVIDENCE[6],
      'docs/evidence/v4-priority-nonus24-b1-b2-gap-inventory-2026-12-31.json',
      'scripts/research/v4-evidence/priority-nonus-b1-issuer-route-evidence-2026-12-31.json',
      'docs/evidence/v4-priority-nonus24-b1-shadow-2026-12-31.json',
      'docs/evidence/v4-priority-nonus-b2-pilots-stage6-shadow-2026-12-31.json',
      'public/data/SZSE-000001.json',
      'public/data/SHSE-600016.json',
      'public/data/SHSE-601166.json',
      'public/data/SHSE-600000.json',
      'public/data/SHSE-600036.json',
      'public/data/HKSE-01288.json',
      'public/data/SHSE-601288.json',
      'public/data/HKSE-03328.json',
      'public/data/SHSE-601328.json',
      'public/data/intrinsic/v4.json',
      'public/data/publish.json',
    ])
  })

  it('keeps candidate scope at seven issuers / nine listings and preserves public state', () => {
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
    expect(ledger.counts).toEqual({ names: 7, listings: 9, sourceReviewed: 7, complete: 1, completeWithDateDisclosure: 0, bookCompleteTangiblePending: 6, incomplete: 0, pointEstimateReady: 1 })
    expect(ledger.scope).toEqual({
      pilotIssuers: 7,
      pilotListings: 9,
      b2ApplicableListingsIn24: 21,
      b2ApplicableIssuersIn24: 13,
      baselineContractReadyListings: 0,
      candidatePointEstimateReadyListings: 1,
      candidatePointEstimateReadyIssuers: 1,
      bookCompleteTangiblePendingListings: 8,
      bookCompleteTangiblePendingIssuers: 6,
      unpilotedB2ApplicableListings: 12,
      unpilotedB2ApplicableIssuers: 6,
      b2ApplicableListingsWithoutPointEstimateReady: 20,
      b2ApplicableIssuersWithoutPointEstimateReady: 12,
    })
  })

  it('keeps the six earlier issuer pilots unchanged in the stage 7 batch', () => {
    expect(bySymbol.get('SZSE:000001')).toMatchObject({ decision: 'candidate-point-estimate-ready', resolved: true })
    expect(bySymbol.get('SZSE:000001').b2Bridge.parentCommonBookPerShare).toBe(23.2522)
    expect(bySymbol.get('SHSE:600016').b2Bridge.parentCommonBookPerShare).toBe(12.8964)
    expect(bySymbol.get('SHSE:601166').b2Bridge.parentCommonBookPerShare).toBe(38.8282)
    expect(bySymbol.get('SHSE:600000').b2Bridge.parentCommonBookPerShare).toBe(22.1281)
    expect(bySymbol.get('SHSE:600036').b2Bridge.parentCommonBookPerShare).toBe(43.4348)
    expect(bySymbol.get('SHSE:601288').b2Bridge.parentCommonBookPerShare).toBe(7.9066)
    expect(bySymbol.get('SHSE:601288').listingSymbols).toEqual(['HKSE:01288', 'SHSE:601288'])
    expect(ledger.priorStage).toMatchObject({ file: 'docs/evidence/v4-priority-nonus-b2-pilots-stage6-shadow-2026-12-31.json', retainedAsHistoricalStage: true })
    expect(ledger.priorStage.counts).toEqual({ names: 6, listings: 7, sourceReviewed: 6, complete: 1, completeWithDateDisclosure: 0, bookCompleteTangiblePending: 5, incomplete: 0, pointEstimateReady: 1 })
  })

  it('pins BOCOM report metadata and twelve page-sourced excerpts for both listings', () => {
    const entry = bySymbol.get('SHSE:601328')
    const bocom = evidence[6].entries[0]
    expect(entry.listingSymbols).toEqual(['HKSE:03328', 'SHSE:601328'])
    expect(entry.listings).toEqual([
      { symbol: 'HKSE:03328', name: '交通银行', market: 'HKSE', listingRole: 'H-listing-of-A/H-issuer' },
      { symbol: 'SHSE:601328', name: '交通银行', market: 'SHSE', listingRole: 'A-listing-of-A/H-issuer' },
    ])
    expect(entry.sourceReview).toMatchObject({
      status: 'candidate-primary-source-reviewed',
      reviewedAt: '2026-12-31',
      sourceCount: 12,
      listingCount: 2,
      listingSymbols: ['HKSE:03328', 'SHSE:601328'],
      allSourcesValidated: true,
      b1RecordId: 'B1-601328-2026-12-31',
      b1Decision: 'verified-route',
      b1Route: 'residual-income',
    })
    expect(entry.sourceReview.b1ListingDecisions).toEqual({
      'HKSE:03328': { decision: 'verified-route', route: 'residual-income' },
      'SHSE:601328': { decision: 'verified-route', route: 'residual-income' },
    })
    expect(entry.sourceReview.filing).toEqual({
      form: 'annual-report',
      announcementId: '1225047367',
      filedAt: '2026-03-28',
      url: 'https://static.cninfo.com.cn/finalpage/2026-03-28/1225047367.PDF',
      pdfSha256: 'df52361e0a40791e9a37634437700b168eb2f76a2db41fe70b6d17099a549963',
      periodEnd: '2025-12-31',
      pageCount: 362,
    })
    expect(bocom.sources.map((source) => source.page).sort((left, right) => left - right)).toEqual([12, 65, 72, 142, 144, 216, 223, 232, 233, 257, 266, 278])
    for (const source of bocom.sources) {
      expect(source, 'page ' + source.page).toMatchObject({
        type: 'cninfo-annual-report', form: 'annual-report', periodEnd: '2025-12-31',
        announcementId: '1225047367', filedAt: '2026-03-28', pdfSha256: 'df52361e0a40791e9a37634437700b168eb2f76a2db41fe70b6d17099a549963', documentTitle: '交通银行2025年度报告',
      })
      expect(source.location, 'page ' + source.page).toBeTruthy()
      expect(source.excerpt.length, 'page ' + source.page).toBeGreaterThanOrEqual(20)
    }
    const excerpt = new Map(bocom.sources.map((source) => [source.page, source.excerpt]))
    expect(excerpt.get(12)).toContain('基本及稀释每股收益 4 1.08 1.16')
    expect(excerpt.get(12)).toContain('每股净资产（归属于母公司普通股股东） 5 12.93 13.06')
    expect(excerpt.get(65)).toContain('报告期末，本行普通股股份总数88,363,784,223股')
    expect(excerpt.get(65)).toContain('A股股份53,351,921,593股')
    expect(excerpt.get(65)).toContain('H股股份35,011,862,630股')
    expect(excerpt.get(72)).toContain('本行未持有任何 库存股份')
    expect(excerpt.get(142)).toContain('无形资产 六、14 4,820 4,841 4,379 4,441')
    expect(excerpt.get(144)).toContain('其他权益工具 六、30 126,450 174,796')
    expect(excerpt.get(144)).toContain('优先股 44,952 44,952')
    expect(excerpt.get(144)).toContain('永续债 81,498 129,844')
    expect(excerpt.get(144)).toContain('归属于母公司股东权益合计 1,269,232 1,144,306')
    expect(excerpt.get(144)).toContain('归属于普通股少数股东的 权益 8,350 7,706')
    expect(excerpt.get(144)).toContain('归属于少数股东其他权益 工具持有者的权益 2,700 3,585')
    expect(excerpt.get(144)).toContain('归属于少数股东权益合计 六、34 11,050 11,291')
    expect(excerpt.get(216)).toContain('交银国际信托有限公司')
    expect(excerpt.get(216)).toContain('85.00')
    expect(excerpt.get(216)).toContain('交银人寿保险有限公司')
    expect(excerpt.get(216)).toContain('62.50')
    expect(excerpt.get(216)).toContain('均不重大。')
    expect(excerpt.get(223)).toContain('2025 年12 月31 日 2,960 1,860 4,820')
    expect(excerpt.get(232)).toContain('交银国际信托有限公司 200')
    expect(excerpt.get(232)).toContain('交银人寿保险有限公司 122')
    expect(excerpt.get(232)).toContain('交通银行 (巴西) 股份有限公司 77 - - 8 85')
    expect(excerpt.get(232)).toContain('合计 399 - - 8 407')
    expect(excerpt.get(233)).toContain('85%的股权')
    expect(excerpt.get(233)).toContain('51%的股权')
    expect(excerpt.get(233)).toContain('80%的股权')
    expect(excerpt.get(257)).toContain('账面价值 44,952')
    expect(excerpt.get(266)).toContain('2,700 百万元')
    expect(excerpt.get(266)).toContain('交银人寿保险有限公司')
    expect(excerpt.get(278)).toContain('归属于母公司普通股股东的净利润 88,920 86,122')
    expect(excerpt.get(278)).toContain('年末发行在外的普通股加权平均数 (百万股) 82,028 74,263')
    expect(excerpt.get(278)).toContain('基本每股收益 1.08 1.16')
    expect(excerpt.get(278)).toContain('稀释每股收益 1.08 1.16')
  })

  it('completes BOCOM book equity and EPS while leaving NCI allocation pending', () => {
    const entry = bySymbol.get('SHSE:601328')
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
    expect(bridge.parentEquity).toBe(1_269_232_000_000)
    expect(bridge.totalEquity).toBe(1_280_282_000_000)
    expect(bridge.noncontrollingInterest).toBe(11_050_000_000)
    expect(bridge.preferredStock).toBe(126_450_000_000)
    expect(bridge.parentCommonEquity).toBe(1_142_782_000_000)
    expect(bridge.parentCommonBookPerShare).toBe(12.9327)
    expect(bridge.goodwillDeduction).toBeNull()
    expect(bridge.intangibleDeduction).toBeNull()
    expect(bridge.parentTangibleCommonEquity).toBeNull()
    expect(bridge.shares).toMatchObject({ status: 'exact', basis: 'period-end-outstanding', count: 88_363_784_223, asOf: '2025-12-31', periodEnd: '2025-12-31' })
    expect(bridge.reconciliation).toEqual({ totalEquity: 1_280_282_000_000, parentEquity: 1_269_232_000_000, noncontrollingInterest: 11_050_000_000, difference: 0, status: 'reconciled' })
    expect(bridge.eps.status).toBe('reconciled')
    expect(bridge.eps.commonNetIncome).toBe(88_920_000_000)
    expect(bridge.eps.commonNetIncomeDiluted).toBe(88_920_000_000)
    expect(bridge.eps.weightedAverageBasicShares).toBe(82_028_000_000)
    expect(bridge.eps.weightedAverageDilutedShares).toBe(82_028_000_000)
    expect(bridge.eps.calculatedBasicEps).toBe(1.084)
    expect(bridge.eps.calculatedDilutedEps).toBe(1.084)
    expect(bridge.eps.reportedBasicEps).toBe(1.08)
    expect(bridge.eps.reportedDilutedEps).toBe(1.08)
  })

  it('records BOCOM other equity instruments, NCI composition and the goodwill gap', () => {
    const entry = bySymbol.get('SHSE:601328')
    const bocom = evidence[6].entries[0]
    const components = bocom.components
    expect(components.preferredStock.value).toBe(126_450_000_000)
    expect(components.preferredStock.composition).toEqual([{ name: '优先股', value: 44_952_000_000 }, { name: '永续债', value: 81_498_000_000 }])
    expect(components.preferredStock.source.page).toBe(144)
    expect(components.preferredStock.detailSource.page).toBe(257)
    expect(components.noncontrollingInterest).toMatchObject({ status: 'reported', value: 11_050_000_000 })
    expect(components.noncontrollingInterest.detailSource.page).toBe(266)
    expect(components.noncontrollingInterest.note).toContain('ordinary-share NCI 8,350m plus NCI other equity instruments 2,700m')
    expect(components.goodwill.value).toBe(407_000_000)
    expect(components.goodwill.scope).toBe('consolidated')
    expect(components.goodwill.source.page).toBe(232)
    expect(components.goodwill.ownershipSource.page).toBe(233)
    expect(components.goodwill.note).toContain('85% held')
    expect(components.intangibles.value).toBe(4_820_000_000)
    expect(components.intangibles.scope).toBe('consolidated')
    expect(components.intangibles.source.page).toBe(223)
    expect(components.intangibles.balanceSheetSource.page).toBe(142)
    expect(bocom.openSourceGaps).toHaveLength(2)
    expect(bocom.openSourceGaps.join(' ')).toContain('goodwill')
    expect(bocom.openSourceGaps.join(' ')).toContain('intangible assets')
    expect(entry.treasuryShares).toMatchObject({ status: 'reported-absent', value: 0 })
    expect(entry.treasuryShares.sources.map((source) => source.page)).toEqual([72, 144])
  })

  it('keeps BOCOM A-share and H-share public comparisons separate and records the remaining scope', () => {
    const entry = bySymbol.get('SHSE:601328')
    expect(entry.publicComparison).toMatchObject({
      symbol: 'SHSE:601328', file: 'public/data/SHSE-601328.json', publicCurrency: '¥', publicPerShareCurrency: 'CNY',
      publicTtmPeriod: '2026-09', publicTtmBookValuePerShare: 13.4385, publicTtmEps: 1.07,
      publicLatestAnnualPeriod: '2025-12', publicLatestAnnualBookValuePerShare: 12.93, publicLatestAnnualEps: 1.08,
    })
    expect(entry.publicComparisons.map((item) => item.symbol)).toEqual(['HKSE:03328', 'SHSE:601328'])
    expect(entry.publicComparisons[0]).toMatchObject({
      file: 'public/data/HKSE-03328.json', publicCurrency: 'HK$', publicPerShareCurrency: 'HKD',
      publicTtmBookValuePerShare: 15.7069, publicTtmEps: 1.3212,
      publicLatestAnnualBookValuePerShare: 15.1157, publicLatestAnnualEps: 1.2623,
    })
    expect(entry.publicComparisons.every((item) => item.usedAsEvidence === false)).toBe(true)
    expect(ledger.relatedBaselineInventory.baselineB2).toEqual({ applicableListings: 21, applicableIssuers: 13, contractReadyListings: 0 })
    expect(inventory.summary.b2).toMatchObject({ applicableListings: 21, contractReadyListings: 0, notApplicableListings: 3 })
    expect(ledger.gapSummary).toContain('SHSE:601328: GOODWILL_NCI_ALLOCATION_UNVERIFIED, INTANGIBLES_NCI_ALLOCATION_UNVERIFIED')
    expect(ledger.notes.join(' ')).toContain('second A/H issuer')
    expect(ledger.notes.join(' ')).toContain('US RNR remains open')
    expect(ledger.scope).toMatchObject({ unpilotedB2ApplicableListings: 12, unpilotedB2ApplicableIssuers: 6, b2ApplicableListingsWithoutPointEstimateReady: 20, b2ApplicableIssuersWithoutPointEstimateReady: 12 })
  })
})