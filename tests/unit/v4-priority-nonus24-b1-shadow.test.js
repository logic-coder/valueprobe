import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { NONUS24_B1_EVIDENCE, NONUS24_B1_SHADOW_OUT, NONUS24_INVENTORY, SHADOW_BATCH, SHADOW_POLICY_HASH, buildNonUs24B1Shadow } from '../../scripts/research/v4-priority-nonus24-b1-shadow.mjs'
import { POLICY_V4_HASH } from '../../src/lib/policy-constants.js'

const ledger = buildNonUs24B1Shadow()
const rawLedger = readFileSync(NONUS24_B1_SHADOW_OUT, 'utf8')
const evidence = JSON.parse(readFileSync(NONUS24_B1_EVIDENCE, 'utf8'))
const inventory = JSON.parse(readFileSync(NONUS24_INVENTORY, 'utf8'))
const artifact = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
const publish = JSON.parse(readFileSync('public/data/publish.json', 'utf8'))
const signals = JSON.parse(readFileSync('public/data/signals.json', 'utf8'))
const bySymbol = new Map(ledger.entries.map((entry) => [entry.symbol, entry]))
const recordByCode = new Map(evidence.records.map((record) => [record.aShareCode, record]))
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')

describe('priority non-US 24 B1 candidate shadow', () => {
  it('reproduces the committed shadow ledger byte for byte and pins its inputs', () => {
    expect(JSON.stringify(ledger, null, 2) + '\n').toBe(rawLedger)
    expect(JSON.parse(rawLedger)).toEqual(ledger)
    for (const source of ledger.sources) expect(source.sha256, source.file).toBe(sha256(source.file))
    expect(ledger.sources.map((source) => source.file)).toEqual([
      NONUS24_B1_EVIDENCE, NONUS24_INVENTORY, 'public/data/intrinsic/v4.json', 'public/data/publish.json',
    ])
  })

  it('limits the candidate result to the 24-listing scope and preserves public state', () => {
    expect(ledger.counts).toEqual({
      issuerRecords: 16,
      listings: 24,
      verifiedRouteListings: 24,
      pendingModels: 0,
      unresolved: 0,
      residualIncomeListings: 21,
      ownerListings: 3,
      financialBusinessListings: 21,
      nonFinancialBusinessListings: 3,
      existingPublicRouteEvidenceObjects: 8,
    })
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
    expect(ledger.publicFingerprintAtReview).toEqual({
      publishBatch: SHADOW_BATCH,
      coverage: { valued: 929, refused: 190, knownFactIssueWithheld: 8 },
    })
    expect(signals.state).toBe('paused')
    expect(signals.rows).toHaveLength(0)
    expect(signals.lastQualified.rows).toHaveLength(39)
    expect(signals.reference.notApprovalRecord).toBe(true)
    expect(ledger.entries.every((entry) => entry.usedForPublication === false)).toBe(true)
  })

  it('maps every listing to one issuer-level record and preserves the eight A/H pairs', () => {
    const expectedPairs = {
      'HKSE:00939': 'SHSE:601939',
      'HKSE:01288': 'SHSE:601288',
      'HKSE:01398': 'SHSE:601398',
      'HKSE:02318': 'SHSE:601318',
      'HKSE:02601': 'SHSE:601601',
      'HKSE:02628': 'SHSE:601628',
      'HKSE:03328': 'SHSE:601328',
      'HKSE:03988': 'SHSE:601988',
    }
    expect(evidence.records).toHaveLength(16)
    expect(new Set(ledger.entries.map((entry) => entry.symbol)).size).toBe(24)
    expect(ledger.entries.map((entry) => entry.symbol)).toEqual(inventory.listings.map((listing) => listing.symbol))
    expect(new Set(ledger.entries.map((entry) => entry.evidence.recordId)).size).toBe(16)
    for (const [hSymbol, aSymbol] of Object.entries(expectedPairs)) {
      const h = bySymbol.get(hSymbol)
      const a = bySymbol.get(aSymbol)
      expect(h.listingRole, hSymbol).toBe('H-listing-of-A/H-issuer')
      expect(a.listingRole, aSymbol).toBe('A-listing-of-A/H-issuer')
      expect(h.pairedSymbol, hSymbol).toBe(aSymbol)
      expect(a.pairedSymbol, aSymbol).toBe(hSymbol)
      expect(h.evidence.recordId, hSymbol).toBe(a.evidence.recordId)
      expect(h.issuerKey, hSymbol).toBe(a.issuerKey)
      expect([...h.issuerListings].sort(), hSymbol).toEqual([aSymbol, hSymbol].sort())
      expect(a.identity.evidenceSymbols, aSymbol).toEqual(h.identity.evidenceSymbols)
      expect(h.identity.hShareCode, hSymbol).toBe(hSymbol.split(':')[1])
      expect(a.identity.aShareCode, aSymbol).toBe(aSymbol.split(':')[1])
    }
    const aOnly = ledger.entries.filter((entry) => entry.listingRole === 'A-only-listing')
    expect(aOnly).toHaveLength(8)
    for (const entry of aOnly) {
      expect(entry.pairedSymbol, entry.symbol).toBeNull()
      expect(entry.issuerListings, entry.symbol).toEqual([entry.symbol])
      expect(entry.identity.evidenceSymbols, entry.symbol).toEqual([entry.symbol])
      expect(entry.identity.hShareCode, entry.symbol).toBeNull()
    }
  })

  it('pins original CNINFO FY2025 annual-report sources and corrected CNINFO dates', () => {
    const expected = {
      '601857': { id: '1225049376', page: 4, marker: '油气行业占主导地位' },
      '000568': { id: '1225240660', page: 10, marker: '白酒细分行业' },
      '000651': { id: '1225250396', page: 99, marker: '消费电器及其配件' },
      '600000': { id: '1225062336', page: 22, marker: '银行业务' },
      '600016': { id: '1225062867', page: 13, marker: '全国性股份制商业银行' },
      '600036': { id: '1225047590', page: 108, marker: '银行业及相关金融服务' },
      '601166': { id: '1225039240', page: 201, marker: '吸收公众存款' },
      '000001': { id: '1225022887', page: 11, marker: '全国性股份制商业银行' },
      '601288': { id: '1225056196', page: 127, marker: '银行及相关金融服务' },
      '601328': { id: '1225047367', page: 103, marker: '银行及相关金融服务' },
      '601398': { id: '1225047240', page: 213, marker: '公司金融业务' },
      '601939': { id: '1225046718', page: 46, marker: '公司金融业务' },
      '601988': { id: '1225058470', page: 2, marker: '商业银行业务' },
      '601318': { id: '1225038263', page: 159, marker: '保险、银行、资产管理' },
      '601601': { id: '1225035569', page: 35, marker: '太保寿险' },
      '601628': { id: '1225030448', page: 41, marker: '人寿保险公司' },
    }
    expect(Object.keys(expected).sort()).toEqual([...recordByCode.keys()].sort())
    for (const [code, anchor] of Object.entries(expected)) {
      const record = recordByCode.get(code)
      expect(record.sources, code).toHaveLength(1)
      const source = record.sources[0]
      expect(source, code).toMatchObject({
        type: 'cninfo-annual-report', form: 'annual-report', periodEnd: '2025-12-31',
        announcementId: anchor.id, page: anchor.page, filedAt: record.availableAt,
      })
      expect(source.url, code).toBe('https://static.cninfo.com.cn/finalpage/' + source.filedAt + '/' + anchor.id + '.PDF')
      expect(source.pdfSha256, code).toMatch(/^[a-f0-9]{64}$/)
      expect(source.documentTitle, code).not.toMatch(/摘要|英文/)
      expect(source.location, code).toBeTruthy()
      expect(source.excerpt.length, code).toBeGreaterThanOrEqual(20)
      expect(source.excerpt, code).toContain(anchor.marker)
      expect(record.availableAt, code).toBe(source.filedAt)
      expect(record.reviewedAt, code).toBe('2026-12-31')
      expect(record.reviewStatus, code).toBe('candidate-primary-source-reviewed')
      expect(record.filingSelectionNote, code).toContain('First-filed full Chinese FY2025 annual report')
    }
    expect(recordByCode.get('601988').sources[0].excerpt).toContain('公司金融、个人金融和金融市场等商业银行业务为主体')
    expect(recordByCode.get('601857').sources[0].excerpt).toContain('天然气的输送及销售业务')
    expect(recordByCode.get('000568').sources[0].excerpt).toContain('国窖1573')
  })

  it('resolves financial businesses to residual-income and the three owners to B1-only routes', () => {
    for (const entry of ledger.entries) {
      expect(entry.decision, entry.symbol).toBe('verified-route')
      expect(entry.resolved, entry.symbol).toBe(true)
      expect(entry.modelApplicability, entry.symbol).toBe('verified')
      expect(entry.model.route, entry.symbol).toBe(entry.route)
      expect(entry.reasons, entry.symbol).toEqual([])
      expect(entry.conflicts, entry.symbol).toEqual([])
      expect(entry.evidence.tier, entry.symbol).toBe('primary')
      expect(entry.publicV4.valuationPath, entry.symbol).toBe(entry.route)
      expect(entry.publicV4.routeEvidencePresent, entry.symbol).toBe(entry.publicV4.routeEvidence !== null)
      if (entry.financial) {
        expect(entry.route, entry.symbol).toBe('residual-income')
        expect(entry.publicV4.model, entry.symbol).toBe('residual')
        expect(['bank', 'insurance', 'life-insurance'], entry.symbol).toContain(entry.business.category)
      } else {
        expect(entry.route, entry.symbol).toBe('owner-funding-consistent')
        expect(entry.publicV4.model, entry.symbol).toBe('owner')
      }
    }
    const owners = ledger.entries.filter((entry) => entry.route === 'owner-funding-consistent')
    expect(owners.map((entry) => entry.symbol)).toEqual(['SHSE:601857', 'SZSE:000568', 'SZSE:000651'])
    expect(owners.map((entry) => entry.business.category)).toEqual(['oil-gas-integration', 'distilled-liquor', 'home-appliances'])
    expect(owners.every((entry) => entry.financial === false)).toBe(true)
    expect(bySymbol.get('HKSE:02628').business.category).toBe('life-insurance')
    expect(bySymbol.get('HKSE:02318').business.category).toBe('insurance')
    expect(bySymbol.get('HKSE:02601').business.category).toBe('insurance')
    expect(ledger.entries.filter((entry) => entry.business.category === 'bank')).toHaveLength(15)
  })

  it('keeps the existing public route-evidence objects at eight H listings without rewriting them', () => {
    const withRouteEvidence = ledger.entries.filter((entry) => entry.publicV4.routeEvidencePresent)
    expect(withRouteEvidence.map((entry) => entry.symbol)).toEqual([
      'HKSE:00939', 'HKSE:01288', 'HKSE:01398', 'HKSE:02318',
      'HKSE:02601', 'HKSE:02628', 'HKSE:03328', 'HKSE:03988',
    ])
    expect(withRouteEvidence.every((entry) => entry.market === 'HKSE')).toBe(true)
    expect(withRouteEvidence.every((entry) => entry.priorIndustryEvidence !== null)).toBe(true)
    expect(withRouteEvidence.filter((entry) => entry.priorIndustryEvidence.sourceTier === 'primary')).toHaveLength(5)
    expect(withRouteEvidence.filter((entry) => entry.priorIndustryEvidence.sourceTier === 'secondary')).toHaveLength(3)
    for (const entry of withRouteEvidence) {
      const publicRoute = entry.publicV4.routeEvidence
      expect(entry.priorIndustryEvidence, entry.symbol).toMatchObject({
        industry: publicRoute.industry, financial: publicRoute.financial, source: publicRoute.source,
      })
      expect(publicRoute.financial, entry.symbol).toBe(entry.financial)
      expect(publicRoute.industry, entry.symbol).toBe(entry.business.category)
    }
    const aSharePeers = ledger.entries.filter((entry) => entry.listingRole === 'A-listing-of-A/H-issuer')
    expect(aSharePeers.every((entry) => entry.publicV4.routeEvidence === null && entry.priorIndustryEvidence !== null)).toBe(true)
    const aOnly = ledger.entries.filter((entry) => entry.listingRole === 'A-only-listing')
    expect(aOnly.every((entry) => entry.publicV4.routeEvidence === null && entry.priorIndustryEvidence === null)).toBe(true)
  })

  it('leaves every B2 gap and applicability decision untouched', () => {
    expect(ledger.relatedInventory.b2).toEqual({ applicableListings: 21, contractReadyListings: 0, notApplicableListings: 3 })
    expect(inventory.summary.b2).toMatchObject({ applicableListings: 21, contractReadyListings: 0, notApplicableListings: 3 })
    expect(ledger.relatedInventory.baselineB1GapCounts.B1_PRIMARY_SOURCE_BUSINESS_EVIDENCE_MISSING).toBe(24)
    expect(ledger.relatedInventory.baselineB1GapCounts.B1_OWNER_ROUTE_EVIDENCE_MISSING).toBe(3)
    expect(ledger.entries.every((entry) => !('b2' in entry))).toBe(true)
    expect(ledger.notes.join(' ')).toContain('does not resolve any B2 gap')
    for (const symbol of ['SHSE:601857', 'SZSE:000568', 'SZSE:000651']) {
      const listing = inventory.listings.find((item) => item.symbol === symbol)
      expect(listing.b1.gaps, symbol).toContain('B1_OWNER_ROUTE_EVIDENCE_MISSING')
      expect(listing.b2, symbol).toMatchObject({ applicable: false, contractReady: null, gaps: [] })
      expect(bySymbol.get(symbol).business.financial, symbol).toBe(false)
    }
  })
})