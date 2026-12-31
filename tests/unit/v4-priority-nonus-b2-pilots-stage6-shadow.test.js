import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { NONUS_B2_STAGE6_EVIDENCE, NONUS_B2_STAGE6_OUT, SHADOW_BATCH, SHADOW_POLICY_HASH, buildNonUsB2PilotsStage6Shadow } from '../../scripts/research/v4-priority-nonus-b2-pilots-stage6-shadow.mjs'
import { POLICY_V4_HASH } from '../../src/lib/policy-constants.js'

const ledger = buildNonUsB2PilotsStage6Shadow()
const rawLedger = readFileSync(NONUS_B2_STAGE6_OUT, 'utf8')
const evidence = NONUS_B2_STAGE6_EVIDENCE.map((file) => JSON.parse(readFileSync(file, 'utf8')))
const inventory = JSON.parse(readFileSync('docs/evidence/v4-priority-nonus24-b1-b2-gap-inventory-2026-12-31.json', 'utf8'))
const artifact = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
const publish = JSON.parse(readFileSync('public/data/publish.json', 'utf8'))
const signals = JSON.parse(readFileSync('public/data/signals.json', 'utf8'))
const bySymbol = new Map(ledger.entries.map((entry) => [entry.symbol, entry]))
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')

describe('priority non-US B2 pilot batch stage 6', () => {
  it('reproduces the committed stage 6 shadow byte for byte and pins its inputs', () => {
    expect(JSON.stringify(ledger, null, 2) + '\n').toBe(rawLedger)
    expect(JSON.parse(rawLedger)).toEqual(ledger)
    for (const source of ledger.sources) expect(source.sha256, source.file).toBe(sha256(source.file))
    expect(ledger.sources.map((source) => source.file)).toEqual([
      NONUS_B2_STAGE6_EVIDENCE[0],
      NONUS_B2_STAGE6_EVIDENCE[1],
      NONUS_B2_STAGE6_EVIDENCE[2],
      NONUS_B2_STAGE6_EVIDENCE[3],
      NONUS_B2_STAGE6_EVIDENCE[4],
      NONUS_B2_STAGE6_EVIDENCE[5],
      'docs/evidence/v4-priority-nonus24-b1-b2-gap-inventory-2026-12-31.json',
      'scripts/research/v4-evidence/priority-nonus-b1-issuer-route-evidence-2026-12-31.json',
      'docs/evidence/v4-priority-nonus24-b1-shadow-2026-12-31.json',
      'docs/evidence/v4-priority-nonus-b2-pilots-stage5-shadow-2026-12-31.json',
      'public/data/SZSE-000001.json',
      'public/data/SHSE-600016.json',
      'public/data/SHSE-601166.json',
      'public/data/SHSE-600000.json',
      'public/data/SHSE-600036.json',
      'public/data/HKSE-01288.json',
      'public/data/SHSE-601288.json',
      'public/data/intrinsic/v4.json',
      'public/data/publish.json',
    ])
  })

  it('keeps candidate scope at six issuers and preserves public state', () => {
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
    expect(ledger.counts).toEqual({ names: 6, listings: 7, sourceReviewed: 6, complete: 1, completeWithDateDisclosure: 0, bookCompleteTangiblePending: 5, incomplete: 0, pointEstimateReady: 1 })
    expect(ledger.scope).toEqual({
      pilotIssuers: 6,
      pilotListings: 7,
      b2ApplicableListingsIn24: 21,
      b2ApplicableIssuersIn24: 13,
      baselineContractReadyListings: 0,
      candidatePointEstimateReadyListings: 1,
      candidatePointEstimateReadyIssuers: 1,
      bookCompleteTangiblePendingListings: 6,
      bookCompleteTangiblePendingIssuers: 5,
      unpilotedB2ApplicableListings: 14,
      unpilotedB2ApplicableIssuers: 7,
      b2ApplicableListingsWithoutPointEstimateReady: 20,
      b2ApplicableIssuersWithoutPointEstimateReady: 12,
    })
  })

  it('keeps the five A-share-only issuers unchanged in the stage 6 batch', () => {
    expect(bySymbol.get('SZSE:000001')).toMatchObject({ decision: 'candidate-point-estimate-ready', resolved: true })
    expect(bySymbol.get('SZSE:000001').b2Bridge.parentCommonBookPerShare).toBe(23.2522)
    expect(bySymbol.get('SHSE:600016')).toMatchObject({ decision: 'candidate-book-complete-tangible-pending', resolved: false })
    expect(bySymbol.get('SHSE:600016').gapReasons).toEqual(['INTANGIBLES_NCI_ALLOCATION_UNVERIFIED'])
    expect(bySymbol.get('SHSE:601166').gapReasons).toEqual(['GOODWILL_NCI_ALLOCATION_UNVERIFIED', 'INTANGIBLES_NCI_ALLOCATION_UNVERIFIED'])
    expect(bySymbol.get('SHSE:600000').gapReasons).toEqual(['GOODWILL_NCI_ALLOCATION_UNVERIFIED', 'INTANGIBLES_NCI_ALLOCATION_UNVERIFIED'])
    expect(bySymbol.get('SHSE:600036').gapReasons).toEqual(['GOODWILL_NCI_ALLOCATION_UNVERIFIED', 'INTANGIBLES_NCI_ALLOCATION_UNVERIFIED'])
    for (const symbol of ['SZSE:000001', 'SHSE:600016', 'SHSE:601166', 'SHSE:600000', 'SHSE:600036']) {
      expect(bySymbol.get(symbol).listingSymbols, symbol).toEqual([symbol])
      expect(bySymbol.get(symbol).publicComparisons, symbol).toHaveLength(1)
    }
    expect(ledger.priorStage).toMatchObject({ file: 'docs/evidence/v4-priority-nonus-b2-pilots-stage5-shadow-2026-12-31.json', retainedAsHistoricalStage: true })
    expect(ledger.priorStage.counts).toEqual({ names: 5, sourceReviewed: 5, complete: 1, completeWithDateDisclosure: 0, bookCompleteTangiblePending: 4, incomplete: 0, pointEstimateReady: 1 })
  })

  it('pins Agricultural Bank report metadata and seven page-sourced excerpts for both listings', () => {
    const entry = bySymbol.get('SHSE:601288')
    const abc = evidence[5].entries[0]
    expect(entry.listingSymbols).toEqual(['HKSE:01288', 'SHSE:601288'])
    expect(entry.listings).toEqual([
      { symbol: 'HKSE:01288', name: '农业银行', market: 'HKSE', listingRole: 'H-listing-of-A/H-issuer' },
      { symbol: 'SHSE:601288', name: '农业银行', market: 'SHSE', listingRole: 'A-listing-of-A/H-issuer' },
    ])
    expect(entry.sourceReview).toMatchObject({
      status: 'candidate-primary-source-reviewed',
      reviewedAt: '2026-12-31',
      sourceCount: 7,
      listingCount: 2,
      listingSymbols: ['HKSE:01288', 'SHSE:601288'],
      allSourcesValidated: true,
      b1RecordId: 'B1-601288-2026-12-31',
      b1Decision: 'verified-route',
      b1Route: 'residual-income',
    })
    expect(entry.sourceReview.b1ListingDecisions).toEqual({
      'HKSE:01288': { decision: 'verified-route', route: 'residual-income' },
      'SHSE:601288': { decision: 'verified-route', route: 'residual-income' },
    })
    expect(entry.sourceReview.filing).toEqual({
      form: 'annual-report',
      announcementId: '1225056196',
      filedAt: '2026-03-31',
      url: 'https://static.cninfo.com.cn/finalpage/2026-03-31/1225056196.PDF',
      pdfSha256: '9353f9a05d9cdf19cabef785e4c633fbd29ab63e7933dcd3c472ca02bc691d83',
      periodEnd: '2025-12-31',
      pageCount: 418,
    })
    expect(abc.sources.map((source) => source.page).sort((left, right) => left - right)).toEqual([11, 91, 127, 158, 160, 276, 294])
    for (const source of abc.sources) {
      expect(source, 'page ' + source.page).toMatchObject({
        type: 'cninfo-annual-report', form: 'annual-report', periodEnd: '2025-12-31',
        announcementId: '1225056196', filedAt: '2026-03-31', pdfSha256: '9353f9a05d9cdf19cabef785e4c633fbd29ab63e7933dcd3c472ca02bc691d83', documentTitle: '农业银行2025年度报告',
      })
      expect(source.location, 'page ' + source.page).toBeTruthy()
      expect(source.excerpt.length, 'page ' + source.page).toBeGreaterThanOrEqual(20)
    }
    const excerpt = new Map(abc.sources.map((source) => [source.page, source.excerpt]))
    expect(excerpt.get(11)).toContain('基本每股收益3 0.78 0.75 0.72')
    expect(excerpt.get(11)).toContain('每股净资产11 7.91 7.40 6.88')
    expect(excerpt.get(91)).toContain('二、无限售条件股份 349,983,033,873')
    expect(excerpt.get(91)).toContain('人民币普通股 319,244,210,777')
    expect(excerpt.get(91)).toContain('境外上市的外资股3 30,738,823,096')
    expect(excerpt.get(127)).toContain('截至报告期末，本行及子公司并无持有库存股份')
    expect(excerpt.get(158)).toContain('无形资产 11 28,853 29,105 27,992 27,885')
    expect(excerpt.get(158)).toContain('商誉 10,921 1,381 9,540 -')
    expect(excerpt.get(160)).toContain('其他权益工具 27 470,000 500,000')
    expect(excerpt.get(160)).toContain('优先股 80,000 80,000')
    expect(excerpt.get(160)).toContain('永续债 390,000 420,000')
    expect(excerpt.get(160)).toContain('归属于母公司股东权益合计 3,237,182 3,090,808')
    expect(excerpt.get(160)).toContain('少数股东权益 6,189 6,465')
    expect(excerpt.get(276)).toContain('归属于母公司普通股持有者的权益 2,767,182 2,590,808')
    expect(excerpt.get(276)).toContain('归属于少数股东的权益 6,189 6,465')
    expect(excerpt.get(276)).toContain('归属于少数股东普通股持有者的权益 4,189 4,465')
    expect(excerpt.get(276)).toContain('归属于少数股东其他权益工具持有者的权益 2,000 2,000')
    expect(excerpt.get(294)).toContain('归属于母公司普通股股东的当年净利润 273,956 262,800')
    expect(excerpt.get(294)).toContain('当年发行在外普通股股数的加权平均数 (百万股) 349,983 349,983')
    expect(excerpt.get(294)).toContain('基本及稀释每股收益 (人民币元) 0.78 0.75')
  })

  it('completes ABC book equity and EPS while leaving NCI allocation pending', () => {
    const entry = bySymbol.get('SHSE:601288')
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
    expect(bridge.parentEquity).toBe(3_237_182_000_000)
    expect(bridge.totalEquity).toBe(3_243_371_000_000)
    expect(bridge.noncontrollingInterest).toBe(6_189_000_000)
    expect(bridge.preferredStock).toBe(470_000_000_000)
    expect(bridge.parentCommonEquity).toBe(2_767_182_000_000)
    expect(bridge.parentCommonBookPerShare).toBe(7.9066)
    expect(bridge.goodwillDeduction).toBeNull()
    expect(bridge.intangibleDeduction).toBeNull()
    expect(bridge.parentTangibleCommonEquity).toBeNull()
    expect(bridge.shares).toMatchObject({ status: 'exact', basis: 'period-end-outstanding', count: 349_983_033_873, asOf: '2025-12-31', periodEnd: '2025-12-31' })
    expect(bridge.reconciliation).toEqual({ totalEquity: 3_243_371_000_000, parentEquity: 3_237_182_000_000, noncontrollingInterest: 6_189_000_000, difference: 0, status: 'reconciled' })
    expect(bridge.eps.status).toBe('reconciled')
    expect(bridge.eps.commonNetIncome).toBe(273_956_000_000)
    expect(bridge.eps.commonNetIncomeDiluted).toBe(273_956_000_000)
    expect(bridge.eps.weightedAverageBasicShares).toBe(349_983_000_000)
    expect(bridge.eps.weightedAverageDilutedShares).toBe(349_983_000_000)
    expect(bridge.eps.calculatedBasicEps).toBe(0.7828)
    expect(bridge.eps.calculatedDilutedEps).toBe(0.7828)
    expect(bridge.eps.reportedBasicEps).toBe(0.78)
    expect(bridge.eps.reportedDilutedEps).toBe(0.78)
  })

  it('records ABC other equity instruments, NCI composition and the goodwill gap', () => {
    const entry = bySymbol.get('SHSE:601288')
    const abc = evidence[5].entries[0]
    const components = abc.components
    expect(components.preferredStock.value).toBe(470_000_000_000)
    expect(components.preferredStock.composition).toEqual([{ name: '优先股', value: 80_000_000_000 }, { name: '永续债', value: 390_000_000_000 }])
    expect(components.preferredStock.source.page).toBe(160)
    expect(components.preferredStock.detailSource.page).toBe(276)
    expect(components.noncontrollingInterest).toMatchObject({ status: 'reported', value: 6_189_000_000 })
    expect(components.noncontrollingInterest.detailSource.page).toBe(276)
    expect(components.noncontrollingInterest.note).toContain('ordinary-share NCI 4,189m plus NCI other equity instruments 2,000m')
    expect(components.goodwill.value).toBe(10_921_000_000)
    expect(components.goodwill.scope).toBe('consolidated')
    expect(components.goodwill.source.page).toBe(158)
    expect(components.goodwill.note).toContain('10,921')
    expect(components.goodwill.note).toContain('1,381')
    expect(components.intangibles.value).toBe(28_853_000_000)
    expect(components.intangibles.scope).toBe('consolidated')
    expect(components.intangibles.source.page).toBe(158)
    expect(abc.openSourceGaps).toHaveLength(2)
    expect(abc.openSourceGaps.join(' ')).toContain('goodwill')
    expect(abc.openSourceGaps.join(' ')).toContain('intangible assets')
    expect(entry.treasuryShares).toMatchObject({ status: 'reported-absent', value: 0 })
    expect(entry.treasuryShares.sources.map((source) => source.page)).toEqual([127, 160])
  })

  it('keeps A-share and H-share public comparisons separate and records the remaining scope', () => {
    const entry = bySymbol.get('SHSE:601288')
    expect(entry.publicComparison).toMatchObject({
      symbol: 'SHSE:601288', file: 'public/data/SHSE-601288.json', publicCurrency: '¥', publicPerShareCurrency: 'CNY',
      publicTtmPeriod: '2026-09', publicTtmBookValuePerShare: 8.2765, publicTtmEps: 0.84,
      publicLatestAnnualPeriod: '2025-12', publicLatestAnnualBookValuePerShare: 7.91, publicLatestAnnualEps: 0.78,
    })
    expect(entry.publicComparisons.map((item) => item.symbol)).toEqual(['HKSE:01288', 'SHSE:601288'])
    expect(entry.publicComparisons[0]).toMatchObject({
      file: 'public/data/HKSE-01288.json', publicCurrency: 'HK$', publicPerShareCurrency: 'HKD',
      publicTtmBookValuePerShare: 9.6736, publicTtmEps: 1.0243,
      publicLatestAnnualBookValuePerShare: 9.2412, publicLatestAnnualEps: 0.9117,
    })
    expect(entry.publicComparisons.every((item) => item.usedAsEvidence === false)).toBe(true)
    expect(entry.publicComparisons.every((item) => item.note.includes('not FY2025 B2 evidence'))).toBe(true)
    expect(ledger.relatedBaselineInventory.baselineB2).toEqual({ applicableListings: 21, applicableIssuers: 13, contractReadyListings: 0 })
    expect(inventory.summary.b2).toMatchObject({ applicableListings: 21, contractReadyListings: 0, notApplicableListings: 3 })
    expect(ledger.gapSummary).toContain('SHSE:601288: GOODWILL_NCI_ALLOCATION_UNVERIFIED, INTANGIBLES_NCI_ALLOCATION_UNVERIFIED')
    expect(ledger.notes.join(' ')).toContain('first A/H issuer')
    expect(ledger.notes.join(' ')).toContain('Public A-share CNY and H-share HKD per-share fields are read-only comparisons')
    expect(ledger.notes.join(' ')).toContain('US RNR remains open')
    expect(ledger.scope).toMatchObject({ unpilotedB2ApplicableListings: 14, unpilotedB2ApplicableIssuers: 7, b2ApplicableListingsWithoutPointEstimateReady: 20, b2ApplicableIssuersWithoutPointEstimateReady: 12 })
  })
})