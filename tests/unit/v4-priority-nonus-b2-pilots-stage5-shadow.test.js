import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { NONUS_B2_STAGE5_EVIDENCE, NONUS_B2_STAGE5_OUT, SHADOW_BATCH, SHADOW_POLICY_HASH, buildNonUsB2PilotsStage5Shadow } from '../../scripts/research/v4-priority-nonus-b2-pilots-stage5-shadow.mjs'
import { POLICY_V4_HASH } from '../../src/lib/policy-constants.js'

const ledger = buildNonUsB2PilotsStage5Shadow()
const rawLedger = readFileSync(NONUS_B2_STAGE5_OUT, 'utf8')
const evidence = NONUS_B2_STAGE5_EVIDENCE.map((file) => JSON.parse(readFileSync(file, 'utf8')))
const inventory = JSON.parse(readFileSync('docs/evidence/v4-priority-nonus24-b1-b2-gap-inventory-2026-12-31.json', 'utf8'))
const artifact = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
const publish = JSON.parse(readFileSync('public/data/publish.json', 'utf8'))
const signals = JSON.parse(readFileSync('public/data/signals.json', 'utf8'))
const bySymbol = new Map(ledger.entries.map((entry) => [entry.symbol, entry]))
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')

describe('priority non-US B2 pilot batch stage 5', () => {
  it('reproduces the committed stage 5 shadow byte for byte and pins its inputs', () => {
    expect(JSON.stringify(ledger, null, 2) + '\n').toBe(rawLedger)
    expect(JSON.parse(rawLedger)).toEqual(ledger)
    for (const source of ledger.sources) expect(source.sha256, source.file).toBe(sha256(source.file))
    expect(ledger.sources.map((source) => source.file)).toEqual([
      NONUS_B2_STAGE5_EVIDENCE[0],
      NONUS_B2_STAGE5_EVIDENCE[1],
      NONUS_B2_STAGE5_EVIDENCE[2],
      NONUS_B2_STAGE5_EVIDENCE[3],
      NONUS_B2_STAGE5_EVIDENCE[4],
      'docs/evidence/v4-priority-nonus24-b1-b2-gap-inventory-2026-12-31.json',
      'scripts/research/v4-evidence/priority-nonus-b1-issuer-route-evidence-2026-12-31.json',
      'docs/evidence/v4-priority-nonus24-b1-shadow-2026-12-31.json',
      'docs/evidence/v4-priority-nonus-b2-pilots-stage4-shadow-2026-12-31.json',
      'public/data/SZSE-000001.json',
      'public/data/SHSE-600016.json',
      'public/data/SHSE-601166.json',
      'public/data/SHSE-600000.json',
      'public/data/SHSE-600036.json',
      'public/data/intrinsic/v4.json',
      'public/data/publish.json',
    ])
  })

  it('keeps candidate scope at five issuers and preserves public state', () => {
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
    expect(ledger.counts).toEqual({ names: 5, sourceReviewed: 5, complete: 1, completeWithDateDisclosure: 0, bookCompleteTangiblePending: 4, incomplete: 0, pointEstimateReady: 1 })
    expect(ledger.scope).toEqual({
      pilotIssuers: 5,
      pilotListings: 5,
      b2ApplicableListingsIn24: 21,
      b2ApplicableIssuersIn24: 13,
      baselineContractReadyListings: 0,
      candidatePointEstimateReadyListings: 1,
      candidatePointEstimateReadyIssuers: 1,
      bookCompleteTangiblePendingListings: 4,
      bookCompleteTangiblePendingIssuers: 4,
      unpilotedB2ApplicableListings: 16,
      unpilotedB2ApplicableIssuers: 8,
      b2ApplicableListingsWithoutPointEstimateReady: 20,
      b2ApplicableIssuersWithoutPointEstimateReady: 12,
    })
  })

  it('keeps the Ping An, Minsheng, Xingye and Pudong pilots unchanged', () => {
    expect(bySymbol.get('SZSE:000001')).toMatchObject({ decision: 'candidate-point-estimate-ready', resolved: true })
    expect(bySymbol.get('SHSE:600016').gapReasons).toEqual(['INTANGIBLES_NCI_ALLOCATION_UNVERIFIED'])
    expect(bySymbol.get('SHSE:601166').gapReasons).toEqual(['GOODWILL_NCI_ALLOCATION_UNVERIFIED', 'INTANGIBLES_NCI_ALLOCATION_UNVERIFIED'])
    expect(bySymbol.get('SHSE:600000').gapReasons).toEqual(['GOODWILL_NCI_ALLOCATION_UNVERIFIED', 'INTANGIBLES_NCI_ALLOCATION_UNVERIFIED'])
    expect(bySymbol.get('SHSE:600016').b2Bridge.parentCommonBookPerShare).toBe(12.8964)
    expect(bySymbol.get('SHSE:601166').b2Bridge.parentCommonBookPerShare).toBe(38.8282)
    expect(bySymbol.get('SHSE:600000').b2Bridge.parentCommonBookPerShare).toBe(22.1281)
    expect(ledger.priorStage).toMatchObject({ file: 'docs/evidence/v4-priority-nonus-b2-pilots-stage4-shadow-2026-12-31.json', retainedAsHistoricalStage: true })
    expect(ledger.priorStage.counts).toEqual({ names: 4, sourceReviewed: 4, complete: 1, completeWithDateDisclosure: 0, bookCompleteTangiblePending: 3, incomplete: 0, pointEstimateReady: 1 })
  })

  it('pins the CMB report metadata and eleven page-sourced excerpts', () => {
    const entry = bySymbol.get('SHSE:600036')
    const cmb = evidence[4].entries[0]
    expect(entry.sourceReview).toMatchObject({
      status: 'candidate-primary-source-reviewed',
      reviewedAt: '2026-12-31',
      sourceCount: 11,
      allSourcesValidated: true,
      b1RecordId: 'B1-600036-2026-12-31',
      b1Decision: 'verified-route',
      b1Route: 'residual-income',
    })
    expect(entry.sourceReview.filing).toEqual({
      form: 'annual-report',
      announcementId: '1225047590',
      filedAt: '2026-03-28',
      url: 'https://static.cninfo.com.cn/finalpage/2026-03-28/1225047590.PDF',
      pdfSha256: 'abe612a273468072b176dd51ea460c1e1596f8ca729cbc6db3fa28ba9a57ea79',
      periodEnd: '2025-12-31',
      pageCount: 350,
    })
    expect(entry.listingSymbols).toEqual(['SHSE:600036'])
    expect(entry.listingRole).toBe('A-only-listing')
    expect(cmb.sources.map((source) => source.page).sort((left, right) => left - right)).toEqual([15, 108, 114, 127, 128, 209, 210, 211, 238, 249, 331])
    for (const source of cmb.sources) {
      expect(source, 'page ' + source.page).toMatchObject({
        type: 'cninfo-annual-report', form: 'annual-report', periodEnd: '2025-12-31',
        announcementId: '1225047590', filedAt: '2026-03-28', pdfSha256: 'abe612a273468072b176dd51ea460c1e1596f8ca729cbc6db3fa28ba9a57ea79', documentTitle: '招商银行股份有限公司2025年度报告',
      })
      expect(source.location, 'page ' + source.page).toBeTruthy()
      expect(source.excerpt.length, 'page ' + source.page).toBeGreaterThanOrEqual(20)
    }
    const excerpt = new Map(cmb.sources.map((source) => [source.page, source.excerpt]))
    expect(excerpt.get(15)).toContain('归属于本行股东权益 1,272,875')
    expect(excerpt.get(15)).toContain('43.43 41.46 4.75 36.71')
    expect(excerpt.get(108)).toContain('截至报告期末，本公司无库存股份。')
    expect(excerpt.get(114)).toContain('人民币普通股（A股） 20,628,944,429')
    expect(excerpt.get(114)).toContain('境外上市外资股（H股） 4,590,901,172')
    expect(excerpt.get(114)).toContain('股份总数 25,219,845,601')
    expect(excerpt.get(127)).toContain('无形资产 19 6,000 6,406')
    expect(excerpt.get(127)).toContain('商誉 20 9,954 9,954')
    expect(excerpt.get(128)).toContain('其他权益工具 177,457 180,446')
    expect(excerpt.get(128)).toContain('优先股 36(a) 27,468 27,468')
    expect(excerpt.get(128)).toContain('永续债 36(b) 149,989 152,978')
    expect(excerpt.get(128)).toContain('少数股东权益 8,024 7,461')
    expect(excerpt.get(209)).toContain('账面净值： 2025年12月31日 4,078 1,462 460 6,000')
    expect(excerpt.get(210)).toContain('账面净值： 2025年12月31日 3,964 1,079 5,043')
    expect(excerpt.get(211)).toContain('招商永隆银行（注(i)） 10,177')
    expect(excerpt.get(211)).toContain('招商基金（注(ii)） 355')
    expect(excerpt.get(211)).toContain('净额 9,954')
    expect(excerpt.get(211)).toContain('53.12%')
    expect(excerpt.get(211)).toContain('55.00%')
    expect(excerpt.get(238)).toContain('归属于本行普通股持有者的权益 1,095,418')
    expect(excerpt.get(238)).toContain('归属于本行其他权益持有者的权益 177,457')
    expect(excerpt.get(238)).toContain('归属于少数股东的权益 8,024 7,461')
    expect(excerpt.get(249)).toContain('归属于本行普通股股东的净利润 143,874')
    expect(excerpt.get(249)).toContain('加权平均普通股股本数（百万股） 25,220')
    expect(excerpt.get(249)).toContain('基本和稀释每股收益（人民币元） 5.70 5.66')
    expect(excerpt.get(331)).toContain('没有拥有重要少数股东权益的')
  })

  it('completes CMB book equity and EPS while leaving NCI allocation pending', () => {
    const entry = bySymbol.get('SHSE:600036')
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
    expect(bridge.parentEquity).toBe(1_272_875_000_000)
    expect(bridge.totalEquity).toBe(1_280_899_000_000)
    expect(bridge.noncontrollingInterest).toBe(8_024_000_000)
    expect(bridge.preferredStock).toBe(177_457_000_000)
    expect(bridge.parentCommonEquity).toBe(1_095_418_000_000)
    expect(bridge.parentCommonBookPerShare).toBe(43.4348)
    expect(bridge.goodwillDeduction).toBeNull()
    expect(bridge.intangibleDeduction).toBeNull()
    expect(bridge.parentTangibleCommonEquity).toBeNull()
    expect(bridge.shares).toMatchObject({ status: 'exact', basis: 'period-end-outstanding', count: 25_219_845_601, asOf: '2025-12-31', periodEnd: '2025-12-31' })
    expect(bridge.reconciliation).toEqual({ totalEquity: 1_280_899_000_000, parentEquity: 1_272_875_000_000, noncontrollingInterest: 8_024_000_000, difference: 0, status: 'reconciled' })
    expect(bridge.eps.status).toBe('reconciled')
    expect(bridge.eps.commonNetIncome).toBe(143_874_000_000)
    expect(bridge.eps.commonNetIncomeDiluted).toBe(143_874_000_000)
    expect(bridge.eps.weightedAverageBasicShares).toBe(25_220_000_000)
    expect(bridge.eps.weightedAverageDilutedShares).toBe(25_220_000_000)
    expect(bridge.eps.calculatedBasicEps).toBe(5.7048)
    expect(bridge.eps.calculatedDilutedEps).toBe(5.7048)
    expect(bridge.eps.reportedBasicEps).toBe(5.70)
    expect(bridge.eps.reportedDilutedEps).toBe(5.70)
    expect(bridge.eps.checks.basic.status).toBe('reconciled')
    expect(bridge.eps.checks.diluted.status).toBe('reconciled')
  })

  it('records CMB other equity instruments and the transparent NCI gaps', () => {
    const entry = bySymbol.get('SHSE:600036')
    const cmb = evidence[4].entries[0]
    const components = cmb.components
    expect(components.preferredStock.value).toBe(177_457_000_000)
    expect(components.preferredStock.basis).toBe('other-equity-instruments')
    expect(components.preferredStock.composition).toEqual([{ name: '优先股', value: 27_468_000_000 }, { name: '永续债', value: 149_989_000_000 }])
    expect(components.preferredStock.source.page).toBe(128)
    expect(components.preferredStock.detailSource.page).toBe(238)
    expect(components.goodwill.value).toBe(9_954_000_000)
    expect(components.goodwill.scope).toBe('consolidated')
    expect(components.goodwill.source.page).toBe(211)
    expect(components.goodwill.note).toContain('53.12%')
    expect(components.goodwill.note).toContain('55%')
    expect(components.intangibles.value).toBe(6_000_000_000)
    expect(components.intangibles.scope).toBe('consolidated')
    expect(components.intangibles.source.page).toBe(209)
    expect(components.intangibles.parentSource.page).toBe(210)
    expect(components.intangibles.balanceSheetSource.page).toBe(127)
    expect(components.noncontrollingInterest).toMatchObject({ status: 'reported', value: 8_024_000_000 })
    expect(components.noncontrollingInterest.detailSource.page).toBe(331)
    expect(cmb.openSourceGaps).toHaveLength(2)
    expect(cmb.openSourceGaps.join(' ')).toContain('NCI share of goodwill')
    expect(cmb.openSourceGaps.join(' ')).toContain('NCI share of consolidated intangible assets')
    expect(entry.treasuryShares).toMatchObject({ status: 'reported-absent', value: 0 })
    expect(entry.treasuryShares.sources.map((source) => source.page)).toEqual([108, 128])
  })

  it('separates public TTM fields and records the remaining B2 scope', () => {
    expect(bySymbol.get('SHSE:600036').publicComparison).toMatchObject({
      file: 'public/data/SHSE-600036.json',
      usedAsEvidence: false,
      publicTtmPeriod: '2026-09',
      publicTtmBookValuePerShare: 46.87,
      publicTtmEps: 5.84,
      publicLatestAnnualPeriod: '2025-12',
      publicLatestAnnualBookValuePerShare: 43.43,
      publicLatestAnnualEps: 5.70,
    })
    expect(bySymbol.get('SHSE:600036').publicComparison.note).toContain('not FY2025 B2 evidence')
    expect(ledger.relatedBaselineInventory.baselineB2).toEqual({ applicableListings: 21, applicableIssuers: 13, contractReadyListings: 0 })
    expect(inventory.summary.b2).toMatchObject({ applicableListings: 21, contractReadyListings: 0, notApplicableListings: 3 })
    expect(ledger.gapSummary).toEqual(['SHSE:600016: INTANGIBLES_NCI_ALLOCATION_UNVERIFIED', 'SHSE:601166: GOODWILL_NCI_ALLOCATION_UNVERIFIED, INTANGIBLES_NCI_ALLOCATION_UNVERIFIED', 'SHSE:600000: GOODWILL_NCI_ALLOCATION_UNVERIFIED, INTANGIBLES_NCI_ALLOCATION_UNVERIFIED', 'SHSE:600036: GOODWILL_NCI_ALLOCATION_UNVERIFIED, INTANGIBLES_NCI_ALLOCATION_UNVERIFIED'])
    expect(ledger.notes.join(' ')).toContain('US RNR remains open')
    expect(ledger.notes.join(' ')).toContain('preferredStock slot carries prior claims only')
    expect(ledger.scope).toMatchObject({ unpilotedB2ApplicableListings: 16, unpilotedB2ApplicableIssuers: 8, b2ApplicableListingsWithoutPointEstimateReady: 20, b2ApplicableIssuersWithoutPointEstimateReady: 12 })
  })
})