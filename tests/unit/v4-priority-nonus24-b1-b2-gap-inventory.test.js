import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { NONUS24_INVENTORY_OUT, PRIOR_21_INVENTORY, SHADOW_BATCH, SHADOW_POLICY_HASH, buildNonUs24Inventory } from '../../scripts/research/v4-priority-nonus24-b1-b2-gap-inventory.mjs'
import { POLICY_V4_HASH } from '../../src/lib/policy-constants.js'

const inventory = buildNonUs24Inventory()
const prior = JSON.parse(readFileSync(PRIOR_21_INVENTORY, 'utf8'))
const bySymbol = new Map(inventory.listings.map((listing) => [listing.symbol, listing]))
const priorBySymbol = new Map(prior.listings.map((listing) => [listing.symbol, listing]))
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')
const addedSymbols = ['SHSE:601857', 'SZSE:000568', 'SZSE:000651']

describe('priority non-US 24 B1/B2 data-contract gap inventory', () => {
  it('reproduces the committed 24-listing inventory byte for byte', () => {
    expect(JSON.stringify(inventory, null, 2) + '\n').toBe(readFileSync(NONUS24_INVENTORY_OUT, 'utf8'))
  })

  it('is inventory-only and keeps the public fingerprint fixed', () => {
    expect(inventory.inventoryOnly).toBe(true)
    expect(inventory.candidateOnly).toBe(true)
    expect(inventory.writesPublicArtifact).toBe(false)
    expect(inventory.publicValuesChanged).toBe(false)
    expect(inventory.policyHashAtReview).toBe(SHADOW_POLICY_HASH)
    expect(SHADOW_POLICY_HASH).toBe(POLICY_V4_HASH)
    expect(POLICY_V4_HASH).toBe('04c9ce7719231358738ca61b12d69c196af325e1617569d114110a711d528be4')
    expect(SHADOW_BATCH).toBe('571bc30409ea82b41c732bbc27dc598534b3248faf6bb2a4382236b3b0960538')
    expect(JSON.parse(readFileSync('public/data/publish.json', 'utf8')).batch).toBe(SHADOW_BATCH)
    expect(inventory.publicFingerprint).toMatchObject({ policyHash: POLICY_V4_HASH, publishBatch: SHADOW_BATCH, coverage: { valued: 929, refused: 190, knownFactIssueWithheld: 8 } })
    expect(inventory.sourcesScope).toContain('no valuation was rerun')
  })

  it('covers all 24 three-market priority listings and records the three added owner-model issuers', () => {
    expect(inventory.listings).toHaveLength(24)
    expect(inventory.selection).toMatchObject({
      nonUsPriorityListings: 24, selectedListings: 24, excludedNonUsListings: [],
      routeReviewClassCounts: { 'equity-bridge-pending': 21, 'no-machine-route-flag': 3 },
      previousEquityBridgeSubset: { file: PRIOR_21_INVENTORY, listings: 21 },
    })
    expect(inventory.selection.addedListings.map((listing) => listing.symbol)).toEqual(addedSymbols)
    expect(inventory.supersedes).toMatchObject({ file: PRIOR_21_INVENTORY, listings: 21, retainedAsHistoricalSubset: true })
    expect(inventory.supersedes.sha256).toBe(sha256(PRIOR_21_INVENTORY))
    expect(inventory.summary).toMatchObject({
      listings: 24, issuers: 16,
      marketCounts: { HKSE: 8, SHSE: 13, SZSE: 3 },
      modelCounts: { owner: 3, residual: 21 },
      industryFamilyCounts: { bank: 15, insurance: 6, unclassified: 3 },
      industryHintCounts: { bank: 15, insurance: 4, 'life-insurance': 2, unclassified: 3 },
      listingRoleCounts: { 'A-listing-of-A/H-issuer': 8, 'A-only-listing': 8, 'H-listing-of-A/H-issuer': 8 },
    })
    for (const symbol of addedSymbols) {
      const listing = bySymbol.get(symbol)
      expect(listing).toMatchObject({
        issuerKey: symbol, issuerListings: [symbol], pairedSymbol: null, listingRole: 'A-only-listing',
        industryHint: null, industryFamily: null, industryHintSource: null,
      })
      expect(listing.currentV4).toMatchObject({ model: 'owner', comparability: 'comparable', routeEvidencePresent: false })
      expect(listing.publicRecord).toMatchObject({ annualPeriods: 9, latestAnnualPeriod: '2025-12', tangibleBookAvailable: true, ttmEpsAvailable: true, reportingCurrencyFromPublic: 'CNY' })
      expect(listing.b1).toMatchObject({ routeEvidenceAccess: 'missing', primarySourceBusinessEvidencePresent: false })
      expect(listing.b1.gaps).toEqual(['B1_DIRECT_SYMBOL_ROUTE_EVIDENCE_MISSING', 'B1_ISSUER_ROUTE_EVIDENCE_MISSING', 'B1_OWNER_ROUTE_EVIDENCE_MISSING', 'B1_PRIMARY_SOURCE_BUSINESS_EVIDENCE_MISSING'])
      expect(listing.b2).toMatchObject({ applicable: false, contractReady: null, gaps: [] })
      expect(listing.b2.reason).toContain('owner-funding-consistent')
      expect(listing.b2.reason).toContain('B2 parent-common-equity bridge')
    }
    expect(inventory.listings.every((listing) => listing.currentV4.comparability === 'comparable')).toBe(true)
  })

  it('adds owner-model B1 gaps without turning them into B2 gaps', () => {
    expect(inventory.summary.b1).toEqual({
      routeEvidenceAccess: { direct: 8, missing: 8, 'same-issuer-HK-peer': 8 },
      routeEvidenceSourceTier: { primary: 10, secondary: 6 },
      primarySourceBusinessEvidencePresent: 0,
      routeEvidenceObjectPresentInCurrentV4: 8,
    })
    expect(inventory.summary.b1GapCounts).toEqual({
      B1_DIRECT_SYMBOL_ROUTE_EVIDENCE_MISSING: 16,
      B1_ISSUER_ROUTE_EVIDENCE_MISSING: 8,
      B1_OWNER_ROUTE_EVIDENCE_MISSING: 3,
      B1_PRIMARY_SOURCE_BUSINESS_EVIDENCE_MISSING: 24,
      B1_ROUTE_EVIDENCE_SECONDARY_SOURCE: 6,
    })
    expect(inventory.summary.b2).toMatchObject({ applicableListings: 21, notApplicableListings: 3, contractReadyListings: 0 })
    expect(inventory.summary.b2GapCounts).toEqual(prior.summary.b2GapCounts)
    expect(Object.keys(inventory.summary.b2GapCounts)).toHaveLength(23)
    for (const listing of inventory.listings.filter((entry) => entry.b2.applicable === false)) {
      expect(listing.b2.gaps).toEqual([])
      expect(listing.b2.contractReady).toBeNull()
    }
    const b1OnlyGap = inventory.globalGaps.find((gap) => gap.id === 'B1_OWNER_MODEL_ROUTE_EVIDENCE_MISSING')
    expect(b1OnlyGap).toMatchObject({ listings: 3 })
    expect(inventory.globalGaps.find((gap) => gap.id === 'B2_NOT_APPLICABLE_TO_OWNER_ROUTE')).toMatchObject({ listings: 3 })
    expect(inventory.globalGaps.map((gap) => gap.id)).toEqual([
      'B1_NO_SOURCE_REVIEWED_NON_US_BUSINESS_EVIDENCE_RECORD',
      'B1_ROUTE_EVIDENCE_KEYED_BY_SYMBOL_NOT_ISSUER',
      'B2_NO_NON_US_STATEMENT_ADAPTER',
      'B2_RAW_BANK_SOURCE_IS_WITHDRAWN_PROTOCOL_ONLY',
      'B2_SHARE_CAPITAL_AMOUNT_USED_AS_COUNT',
      'B2_CURRENT_V4_COMPARABILITY_IS_NOT_EVIDENCE',
      'B1_OWNER_MODEL_ROUTE_EVIDENCE_MISSING',
      'B2_NOT_APPLICABLE_TO_OWNER_ROUTE',
    ])
  })

  it('retains the prior 21 residual-income entries unchanged apart from the B2 applicability marker', () => {
    expect(inventory.listings.filter((listing) => listing.b2.applicable === true)).toHaveLength(21)
    for (const [symbol, oldListing] of priorBySymbol) {
      const newListing = structuredClone(bySymbol.get(symbol))
      expect(newListing.b2.applicable, symbol).toBe(true)
      delete newListing.b2.applicable
      expect(newListing, symbol).toEqual(oldListing)
    }
    expect(inventory.summary.b2).toMatchObject({ bankSourceSnapshotListings: 15, fy2025ShareCapitalListings: 21, statementCurrencyEvidenceAccess: prior.summary.b2.statementCurrencyEvidenceAccess })
  })

  it('binds every source file by SHA-256', () => {
    for (const source of inventory.sources) expect(sha256(source.file), source.file).toBe(source.sha256)
    for (const listing of inventory.listings) {
      if (listing.b2.applicable) expect(sha256(listing.b2.publicPerShareRecord.file), listing.symbol).toBe(listing.b2.publicPerShareRecord.sha256)
      else expect(sha256(listing.publicRecord.file), listing.symbol).toBe(listing.publicRecord.sha256)
    }
  })
})
