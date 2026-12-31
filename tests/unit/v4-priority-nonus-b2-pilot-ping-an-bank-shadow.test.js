import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { NONUS_B2_PILOT_EVIDENCE, NONUS_B2_PILOT_OUT, SHADOW_BATCH, SHADOW_POLICY_HASH, buildNonUsB2PilotPingAnBankShadow } from '../../scripts/research/v4-priority-nonus-b2-pilot-ping-an-bank-shadow.mjs'
import { POLICY_V4_HASH } from '../../src/lib/policy-constants.js'

const ledger = buildNonUsB2PilotPingAnBankShadow()
const rawLedger = readFileSync(NONUS_B2_PILOT_OUT, 'utf8')
const evidence = JSON.parse(readFileSync(NONUS_B2_PILOT_EVIDENCE, 'utf8'))
const inventory = JSON.parse(readFileSync('docs/evidence/v4-priority-nonus24-b1-b2-gap-inventory-2026-12-31.json', 'utf8'))
const b1Evidence = JSON.parse(readFileSync('scripts/research/v4-evidence/priority-nonus-b1-issuer-route-evidence-2026-12-31.json', 'utf8'))
const artifact = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
const publish = JSON.parse(readFileSync('public/data/publish.json', 'utf8'))
const signals = JSON.parse(readFileSync('public/data/signals.json', 'utf8'))
const entry = ledger.entries[0]
const evidenceEntry = evidence.entries[0]
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')

describe('priority non-US B2 pilot: Ping An Bank', () => {
  it('reproduces the committed pilot shadow byte for byte and pins its inputs', () => {
    expect(JSON.stringify(ledger, null, 2) + '\n').toBe(rawLedger)
    expect(JSON.parse(rawLedger)).toEqual(ledger)
    for (const source of ledger.sources) expect(source.sha256, source.file).toBe(sha256(source.file))
    expect(ledger.sources.map((source) => source.file)).toEqual([
      NONUS_B2_PILOT_EVIDENCE,
      'docs/evidence/v4-priority-nonus24-b1-b2-gap-inventory-2026-12-31.json',
      'scripts/research/v4-evidence/priority-nonus-b1-issuer-route-evidence-2026-12-31.json',
      'docs/evidence/v4-priority-nonus24-b1-shadow-2026-12-31.json',
      'public/data/SZSE-000001.json',
      'public/data/intrinsic/v4.json',
      'public/data/publish.json',
    ])
  })

  it('keeps candidate results scoped to one issuer and leaves public state unchanged', () => {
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
    expect(entry.usedForPublication).toBe(false)
    expect(ledger.counts).toEqual({ names: 1, sourceReviewed: 1, complete: 1, completeWithDateDisclosure: 0, bookCompleteTangiblePending: 0, incomplete: 0, pointEstimateReady: 1 })
    expect(ledger.scope).toEqual({
      pilotIssuers: 1,
      pilotListings: 1,
      b2ApplicableListingsIn24: 21,
      b2ApplicableIssuersIn24: 13,
      baselineContractReadyListings: 0,
      candidatePointEstimateReadyListings: 1,
      candidatePointEstimateReadyIssuers: 1,
      remainingB2ApplicableListings: 20,
      remainingB2ApplicableIssuers: 12,
    })
  })

  it('pins the original CNINFO annual report and all nine page-sourced excerpts', () => {
    const filing = entry.sourceReview.filing
    expect(filing).toEqual({
      form: 'annual-report',
      announcementId: '1225022887',
      filedAt: '2026-03-21',
      url: 'https://static.cninfo.com.cn/finalpage/2026-03-21/1225022887.PDF',
      pdfSha256: '2273565ecbe1b32536631fd4a019a4f4a990f4c793cfd5b70eae90d44d3ff16c',
      periodEnd: '2025-12-31',
      pageCount: 288,
    })
    expect(entry.sourceReview).toMatchObject({ status: 'candidate-primary-source-reviewed', reviewedAt: '2026-12-31', sourceCount: 9, allSourcesValidated: true, b1RecordId: 'B1-000001-2026-12-31', b1Decision: 'verified-route', b1Route: 'residual-income' })
    expect(entry.symbol).toBe('SZSE:000001')
    expect(entry.issuerKey).toBe('SZSE:000001')
    expect(entry.listingSymbols).toEqual(['SZSE:000001'])
    expect(entry.listingRole).toBe('A-only-listing')
    const b1Record = b1Evidence.records.find((record) => record.id === 'B1-000001-2026-12-31')
    expect(b1Record.sources[0]).toMatchObject({ announcementId: filing.announcementId, url: filing.url, pdfSha256: filing.pdfSha256, filedAt: filing.filedAt })
    const sources = evidenceEntry.sources
    expect(sources.map((source) => source.page).sort((left, right) => left - right)).toEqual([17, 18, 97, 116, 117, 179, 180, 204, 220])
    for (const source of sources) {
      expect(source, 'page ' + source.page).toMatchObject({
        type: 'cninfo-annual-report', form: 'annual-report', periodEnd: '2025-12-31',
        announcementId: filing.announcementId, filedAt: filing.filedAt, url: filing.url, pdfSha256: filing.pdfSha256, documentTitle: '2025年年度报告',
      })
      expect(source.location, 'page ' + source.page).toBeTruthy()
      expect(source.excerpt.length, 'page ' + source.page).toBeGreaterThanOrEqual(20)
    }
    const excerpt = new Map(sources.map((source) => [source.page, source.excerpt]))
    expect(excerpt.get(17)).toContain('归属于本行普通股股东的股东权益 451,231')
    expect(excerpt.get(17)).toContain('23.25 21.89 20.74 6.2%')
    expect(excerpt.get(18)).toContain('均分类为其他权益工具')
    expect(excerpt.get(97)).toContain('三、股份总数 19,405,918,198 100')
    expect(excerpt.get(116)).toContain('无形资产 15 5,760 6,238')
    expect(excerpt.get(116)).toContain('商誉 16 7,568 7,568')
    expect(excerpt.get(117)).toContain('其他权益工具 32 99,953')
    expect(excerpt.get(117)).toContain('永续债 80,000')
    expect(excerpt.get(117)).toContain('股东权益合计 551,184')
    expect(excerpt.get(179)).toContain('5,760')
    expect(excerpt.get(179)).toContain('1,588 3,523 649')
    expect(excerpt.get(180)).toContain('原平安银行 7,568')
    expect(excerpt.get(204)).toContain('每股面值人民币1元')
    expect(excerpt.get(220)).toContain('归属于母公司普通股股东的本年净利润 40,114')
    expect(excerpt.get(220)).toContain('已发行在外普通股的加权平均数(百万股) 19,406')
    expect(excerpt.get(220)).toContain('稀释每股收益(人民币元) 2.07 2.15')
  })

  it('completes the candidate bridge at the reported FY2025 equity and share counts', () => {
    const bridge = entry.b2Bridge
    expect(entry.decision).toBe('candidate-point-estimate-ready')
    expect(entry.resolved).toBe(true)
    expect(entry.reasons).toEqual([])
    expect(Object.values(entry.validationChecks).every(Boolean)).toBe(true)
    expect(bridge.status).toBe('complete')
    expect(bridge.bookStatus).toBe('complete')
    expect(bridge.tangibleStatus).toBe('complete')
    expect(bridge.pointEstimateReady).toBe(true)
    expect(bridge.parentEquity).toBe(551_184_000_000)
    expect(bridge.totalEquity).toBe(551_184_000_000)
    expect(bridge.noncontrollingInterest).toBe(0)
    expect(bridge.preferredStock).toBe(99_953_000_000)
    expect(bridge.parentCommonEquity).toBe(451_231_000_000)
    expect(bridge.parentCommonBookPerShare).toBe(23.2522)
    expect(bridge.goodwillDeduction).toBe(7_568_000_000)
    expect(bridge.intangibleDeduction).toBe(5_760_000_000)
    expect(bridge.parentTangibleCommonEquity).toBe(437_903_000_000)
    expect(bridge.parentTangibleBookPerShare).toBe(22.5654)
    expect(bridge.shares).toMatchObject({ status: 'exact', basis: 'period-end-outstanding', count: 19_405_918_198, asOf: '2025-12-31', periodEnd: '2025-12-31' })
    expect(bridge.reconciliation).toEqual({ totalEquity: 551_184_000_000, parentEquity: 551_184_000_000, noncontrollingInterest: 0, difference: 0, status: 'reconciled' })
    expect(bridge.reasons).toEqual([])
    expect(Math.round(bridge.parentCommonBookPerShare * 100) / 100).toBe(23.25)
  })

  it('reconciles EPS after priority distributions and maps all other equity instruments', () => {
    const bridge = entry.b2Bridge
    expect(bridge.eps.status).toBe('reconciled')
    expect(bridge.eps.commonNetIncome).toBe(40_114_000_000)
    expect(bridge.eps.commonNetIncomeDiluted).toBe(40_114_000_000)
    expect(bridge.eps.weightedAverageBasicShares).toBe(19_406_000_000)
    expect(bridge.eps.weightedAverageDilutedShares).toBe(19_406_000_000)
    expect(bridge.eps.reportedBasicEps).toBe(2.07)
    expect(bridge.eps.reportedDilutedEps).toBe(2.07)
    expect(bridge.eps.calculatedBasicEps).toBe(2.0671)
    expect(bridge.eps.calculatedDilutedEps).toBe(2.0671)
    expect(bridge.eps.checks.basic.status).toBe('reconciled')
    expect(bridge.eps.checks.diluted.status).toBe('reconciled')
    expect(evidenceEntry.epsEvidence).toMatchObject({ grossNetIncomeAttributableToParent: 42_633_000_000, preferredDividends: 874_000_000, perpetualBondInterest: 1_645_000_000, reportedBasicEps: 2.07, reportedDilutedEps: 2.07 })
    expect(evidenceEntry.epsEvidence.source.page).toBe(220)
    const components = evidenceEntry.components
    expect(components.preferredStock.value).toBe(99_953_000_000)
    expect(components.preferredStock.composition).toEqual([{ name: '优先股', value: 19_953_000_000 }, { name: '永续债', value: 80_000_000_000 }])
    expect(components.preferredStock.source.page).toBe(117)
    expect(components.preferredStock.classificationSource.page).toBe(18)
    expect(components.noncontrollingInterest).toMatchObject({ status: 'reported-absent', value: 0 })
    expect(components.noncontrollingInterest.source.page).toBe(117)
    expect(entry.treasuryShares).toMatchObject({ status: 'reported-absent', value: 0 })
    expect(entry.treasuryShares.sources.map((source) => source.page)).toEqual([117, 97])
  })

  it('keeps the FY2025 pilot separate from later public TTM values and the B2 baseline', () => {
    expect(entry.publicComparison).toMatchObject({
      file: 'public/data/SZSE-000001.json',
      usedAsEvidence: false,
      publicTtmPeriod: '2026-09',
      publicTtmBookValuePerShare: 24.56,
      publicTtmEps: 2.14,
      publicLatestAnnualPeriod: '2025-12',
      publicLatestAnnualBookValuePerShare: 23.25,
      publicLatestAnnualEps: 2.07,
    })
    expect(ledger.relatedBaselineInventory.baselineB2).toEqual({ applicableListings: 21, applicableIssuers: 13, contractReadyListings: 0 })
    expect(inventory.summary.b2).toMatchObject({ applicableListings: 21, contractReadyListings: 0, notApplicableListings: 3 })
    expect(ledger.notes.join(' ')).toContain('US RNR remains open')
    expect(ledger.notes.join(' ')).toContain('preferredStock slot carries all CAS other equity instruments')
    expect(entry.publicComparison.note).toContain('not FY2025 B2 evidence')
  })
})