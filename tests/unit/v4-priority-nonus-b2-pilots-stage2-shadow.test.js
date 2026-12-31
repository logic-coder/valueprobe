import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { NONUS_B2_STAGE2_EVIDENCE, NONUS_B2_STAGE2_OUT, SHADOW_BATCH, SHADOW_POLICY_HASH, buildNonUsB2PilotsStage2Shadow } from '../../scripts/research/v4-priority-nonus-b2-pilots-stage2-shadow.mjs'
import { POLICY_V4_HASH } from '../../src/lib/policy-constants.js'

const ledger = buildNonUsB2PilotsStage2Shadow()
const rawLedger = readFileSync(NONUS_B2_STAGE2_OUT, 'utf8')
const evidence = NONUS_B2_STAGE2_EVIDENCE.map((file) => JSON.parse(readFileSync(file, 'utf8')))
const inventory = JSON.parse(readFileSync('docs/evidence/v4-priority-nonus24-b1-b2-gap-inventory-2026-12-31.json', 'utf8'))
const artifact = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
const publish = JSON.parse(readFileSync('public/data/publish.json', 'utf8'))
const signals = JSON.parse(readFileSync('public/data/signals.json', 'utf8'))
const bySymbol = new Map(ledger.entries.map((entry) => [entry.symbol, entry]))
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')

describe('priority non-US B2 pilot batch stage 2', () => {
  it('reproduces the committed stage 2 shadow byte for byte and pins its inputs', () => {
    expect(JSON.stringify(ledger, null, 2) + '\n').toBe(rawLedger)
    expect(JSON.parse(rawLedger)).toEqual(ledger)
    for (const source of ledger.sources) expect(source.sha256, source.file).toBe(sha256(source.file))
    expect(ledger.sources.map((source) => source.file)).toEqual([
      NONUS_B2_STAGE2_EVIDENCE[0],
      NONUS_B2_STAGE2_EVIDENCE[1],
      'docs/evidence/v4-priority-nonus24-b1-b2-gap-inventory-2026-12-31.json',
      'scripts/research/v4-evidence/priority-nonus-b1-issuer-route-evidence-2026-12-31.json',
      'docs/evidence/v4-priority-nonus24-b1-shadow-2026-12-31.json',
      'docs/evidence/v4-priority-nonus-b2-pilot-ping-an-bank-shadow-2026-12-31.json',
      'public/data/SZSE-000001.json',
      'public/data/SHSE-600016.json',
      'public/data/intrinsic/v4.json',
      'public/data/publish.json',
    ])
  })

  it('keeps candidate scope at two issuers and preserves public state', () => {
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
    expect(ledger.counts).toEqual({ names: 2, sourceReviewed: 2, complete: 1, completeWithDateDisclosure: 0, bookCompleteTangiblePending: 1, incomplete: 0, pointEstimateReady: 1 })
    expect(ledger.scope).toEqual({
      pilotIssuers: 2,
      pilotListings: 2,
      b2ApplicableListingsIn24: 21,
      b2ApplicableIssuersIn24: 13,
      baselineContractReadyListings: 0,
      candidatePointEstimateReadyListings: 1,
      candidatePointEstimateReadyIssuers: 1,
      bookCompleteTangiblePendingListings: 1,
      bookCompleteTangiblePendingIssuers: 1,
      unpilotedB2ApplicableListings: 19,
      unpilotedB2ApplicableIssuers: 11,
      b2ApplicableListingsWithoutPointEstimateReady: 20,
      b2ApplicableIssuersWithoutPointEstimateReady: 12,
    })
  })

  it('keeps the historical Ping An Bank pilot unchanged in the current batch', () => {
    const entry = bySymbol.get('SZSE:000001')
    expect(entry.decision).toBe('candidate-point-estimate-ready')
    expect(entry.resolved).toBe(true)
    expect(entry.validationFailures).toEqual([])
    expect(entry.gapReasons).toEqual([])
    expect(Object.values(entry.validationChecks).every(Boolean)).toBe(true)
    expect(entry.b2Bridge.status).toBe('complete')
    expect(entry.b2Bridge.pointEstimateReady).toBe(true)
    expect(entry.b2Bridge.parentCommonEquity).toBe(451_231_000_000)
    expect(entry.b2Bridge.parentCommonBookPerShare).toBe(23.2522)
    expect(entry.b2Bridge.parentTangibleCommonEquity).toBe(437_903_000_000)
    expect(entry.b2Bridge.eps.calculatedBasicEps).toBe(2.0671)
    expect(ledger.priorPilot).toMatchObject({ file: 'docs/evidence/v4-priority-nonus-b2-pilot-ping-an-bank-shadow-2026-12-31.json', retainedAsHistoricalTrial: true })
    expect(ledger.priorPilot.counts).toEqual({ names: 1, sourceReviewed: 1, complete: 1, completeWithDateDisclosure: 0, bookCompleteTangiblePending: 0, incomplete: 0, pointEstimateReady: 1 })
  })

  it('pins Minsheng Bank report metadata and fourteen page-sourced excerpts', () => {
    const entry = bySymbol.get('SHSE:600016')
    const minsheng = evidence[1].entries[0]
    expect(entry.sourceReview).toMatchObject({
      status: 'candidate-primary-source-reviewed',
      reviewedAt: '2026-12-31',
      sourceCount: 14,
      allSourcesValidated: true,
      b1RecordId: 'B1-600016-2026-12-31',
      b1Decision: 'verified-route',
      b1Route: 'residual-income',
    })
    expect(entry.sourceReview.filing).toEqual({
      form: 'annual-report',
      announcementId: '1225062867',
      filedAt: '2026-03-31',
      url: 'https://static.cninfo.com.cn/finalpage/2026-03-31/1225062867.PDF',
      pdfSha256: '86691c8a6c47b4b2bd918017cdf5227996a2bad71a972dd089630de192ae3e57',
      periodEnd: '2025-12-31',
      pageCount: 305,
    })
    expect(entry.listingSymbols).toEqual(['SHSE:600016'])
    expect(entry.listingRole).toBe('A-only-listing')
    expect(minsheng.sources.map((source) => source.page).sort((left, right) => left - right)).toEqual([16, 38, 54, 107, 119, 121, 156, 187, 195, 197, 212, 214, 216, 225])
    for (const source of minsheng.sources) {
      expect(source, 'page ' + source.page).toMatchObject({
        type: 'cninfo-annual-report', form: 'annual-report', periodEnd: '2025-12-31',
        announcementId: '1225062867', filedAt: '2026-03-31', pdfSha256: '86691c8a6c47b4b2bd918017cdf5227996a2bad71a972dd089630de192ae3e57', documentTitle: '中国民生银行2025年年度报告',
      })
      expect(source.location, 'page ' + source.page).toBeTruthy()
      expect(source.excerpt.length, 'page ' + source.page).toBeGreaterThanOrEqual(20)
    }
    const excerpt = new Map(minsheng.sources.map((source) => [source.page, source.excerpt]))
    expect(excerpt.get(16)).toContain('归属于本行普通股股东权益总额 564,637')
    expect(excerpt.get(16)).toContain('12.90 12.51 3.12 12.10')
    expect(excerpt.get(38)).toContain('少数股东权益 13,560 13,709')
    expect(excerpt.get(38)).toContain('合计 703,197 656,568 7.10')
    expect(excerpt.get(54)).toContain('三、普通股股份总数 43,782,418,502')
    expect(excerpt.get(54)).toContain('35,462,123,213')
    expect(excerpt.get(54)).toContain('8,320,295,289')
    expect(excerpt.get(107)).toContain('没有出售本行的任何证券，也没有购回或赎回')
    expect(excerpt.get(119)).toContain('8,811 8,029 8,154 7,317')
    expect(excerpt.get(121)).toContain('归属于本行股东权益合计 689,637 642,859')
    expect(excerpt.get(121)).toContain('股东权益合计 703,197 656,568')
    expect(excerpt.get(156)).toContain('民银国际 中国香港 港币42.07亿元 投资银行 100.00% 100.00%')
    expect(excerpt.get(187)).toContain('2,866 5,945 8,811')
    expect(excerpt.get(195)).toContain('商誉 (5) 208 213')
    expect(excerpt.get(197)).toContain('本集团商誉主要来自子公司民银国际')
    expect(excerpt.get(197)).toContain('年末余额 208 213')
    expect(excerpt.get(212)).toContain('境内优先股 200 20,000')
    expect(excerpt.get(214)).toContain('本行发行的优先股及永续债分类为权益工具')
    expect(excerpt.get(216)).toContain('人民币135.60亿元')
    expect(excerpt.get(225)).toContain('归属于本行普通股股东的净利润 27,451')
    expect(excerpt.get(225)).toContain('发行在外普通股的加权平均数（百万股） 43,782')
    expect(excerpt.get(225)).toContain('基本/ 稀释每股收益（人民币元） 0.63')
  })

  it('completes Minsheng book equity and EPS while leaving NCI allocation of intangibles pending', () => {
    const entry = bySymbol.get('SHSE:600016')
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
    expect(bridge.parentEquity).toBe(689_637_000_000)
    expect(bridge.totalEquity).toBe(703_197_000_000)
    expect(bridge.noncontrollingInterest).toBe(13_560_000_000)
    expect(bridge.preferredStock).toBe(125_000_000_000)
    expect(bridge.parentCommonEquity).toBe(564_637_000_000)
    expect(bridge.parentCommonBookPerShare).toBe(12.8964)
    expect(bridge.goodwillDeduction).toBe(208_000_000)
    expect(bridge.intangibleDeduction).toBeNull()
    expect(bridge.parentTangibleCommonEquity).toBeNull()
    expect(bridge.shares).toMatchObject({ status: 'exact', basis: 'period-end-outstanding', count: 43_782_418_502, asOf: '2025-12-31', periodEnd: '2025-12-31' })
    expect(bridge.reconciliation).toEqual({ totalEquity: 703_197_000_000, parentEquity: 689_637_000_000, noncontrollingInterest: 13_560_000_000, difference: 0, status: 'reconciled' })
    expect(bridge.eps.status).toBe('reconciled')
    expect(bridge.eps.commonNetIncome).toBe(27_451_000_000)
    expect(bridge.eps.weightedAverageBasicShares).toBe(43_782_000_000)
    expect(bridge.eps.calculatedBasicEps).toBe(0.627)
    expect(bridge.eps.calculatedDilutedEps).toBe(0.627)
    expect(bridge.eps.reportedBasicEps).toBe(0.63)
    expect(bridge.eps.reportedDilutedEps).toBe(0.63)
    expect(entry.publicComparison.note).toContain('not FY2025 B2 evidence')
  })

  it('records parent-scope goodwill and the transparent NCI intangible gap', () => {
    const entry = bySymbol.get('SHSE:600016')
    const minsheng = evidence[1].entries[0]
    const components = minsheng.components
    expect(components.preferredStock.value).toBe(125_000_000_000)
    expect(components.preferredStock.composition).toEqual([{ name: '优先股', value: 20_000_000_000 }, { name: '永续债', value: 105_000_000_000 }])
    expect(components.goodwill.value).toBe(208_000_000)
    expect(components.goodwill.scope).toBe('parent')
    expect(components.goodwill.source.page).toBe(197)
    expect(components.goodwill.ownershipSource.page).toBe(156)
    expect(components.goodwill.balanceSheetSource.page).toBe(195)
    expect(components.intangibles.value).toBe(8_811_000_000)
    expect(components.intangibles.scope).toBe('consolidated')
    expect(components.intangibles.balanceSheetSource.page).toBe(119)
    expect(components.noncontrollingInterest).toMatchObject({ status: 'reported', value: 13_560_000_000 })
    expect(components.noncontrollingInterest.detailSource.page).toBe(216)
    expect(minsheng.openSourceGaps.join(' ')).toContain('NCI share of consolidated intangible assets is not disclosed')
    expect(entry.componentMapping).toMatchObject({ goodwillScope: 'parent', intangibleScope: 'consolidated', nciStatus: 'reported' })
    expect(entry.treasuryShares).toMatchObject({ status: 'reported-absent', value: 0 })
    expect(entry.treasuryShares.sources.map((source) => source.page)).toEqual([107, 121])
    expect(entry.gapReasons).toEqual(['INTANGIBLES_NCI_ALLOCATION_UNVERIFIED'])
  })

  it('keeps public TTM values separate and records the remaining B2 scope', () => {
    expect(bySymbol.get('SHSE:600016').publicComparison).toMatchObject({
      file: 'public/data/SHSE-600016.json',
      usedAsEvidence: false,
      publicTtmPeriod: '2026-09',
      publicTtmBookValuePerShare: 13.12,
      publicTtmEps: 0.53,
      publicLatestAnnualPeriod: '2025-12',
      publicLatestAnnualBookValuePerShare: 12.9,
      publicLatestAnnualEps: 0.64,
    })
    expect(ledger.relatedBaselineInventory.baselineB2).toEqual({ applicableListings: 21, applicableIssuers: 13, contractReadyListings: 0 })
    expect(inventory.summary.b2).toMatchObject({ applicableListings: 21, contractReadyListings: 0, notApplicableListings: 3 })
    expect(ledger.gapSummary).toEqual(['SHSE:600016: INTANGIBLES_NCI_ALLOCATION_UNVERIFIED'])
    expect(ledger.notes.join(' ')).toContain('US RNR remains open')
    expect(ledger.notes.join(' ')).toContain('preferredStock slot carries all CAS other equity instruments')
    expect(ledger.scope).toMatchObject({ unpilotedB2ApplicableListings: 19, unpilotedB2ApplicableIssuers: 11, b2ApplicableListingsWithoutPointEstimateReady: 20, b2ApplicableIssuersWithoutPointEstimateReady: 12 })
  })
})