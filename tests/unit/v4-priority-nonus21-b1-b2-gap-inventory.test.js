import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  NONUS21_INVENTORY_OUT, SHADOW_BATCH, SHADOW_POLICY_HASH, buildNonUs21Inventory,
} from '../../scripts/research/v4-priority-nonus21-b1-b2-gap-inventory.mjs'
import { POLICY_V4_HASH } from '../../src/lib/policy-constants.js'

const inventory = buildNonUs21Inventory()
const bySymbol = new Map(inventory.listings.map((listing) => [listing.symbol, listing]))
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')
const commonB2Gaps = [
  'B2_ACCOUNTING_STANDARD_MAPPING_MISSING',
  'B2_EPS_NUMERATOR_AND_WEIGHTED_SHARES_MISSING',
  'B2_FIRST_FILED_ANNUAL_REPORT_COMPONENT_EVIDENCE_MISSING',
  'B2_GOODWILL_COMPONENT_MISSING',
  'B2_INTANGIBLES_COMPONENT_MISSING',
  'B2_NCI_ALLOCATION_OF_GOODWILL_INTANGIBLES_MISSING',
  'B2_NON_US_COMPONENT_ADAPTER_MISSING',
  'B2_NONCONTROLLING_INTEREST_COMPONENT_MISSING',
  'B2_PARENT_EQUITY_COMPONENT_MISSING',
  'B2_PERIOD_END_COMMON_SHARE_COUNT_MISSING',
  'B2_PREFERRED_STOCK_COMPONENT_MISSING',
  'B2_REDEEMABLE_NCI_OR_TEMPORARY_EQUITY_MISSING',
  'B2_SHARE_CAPITAL_AMOUNT_UNIT_UNVERIFIED',
  'B2_TOTAL_EQUITY_COMPONENT_MISSING',
  'B2_TREASURY_SHARE_TREATMENT_MISSING',
]

describe('priority non-US 21 B1/B2 data-contract gap inventory', () => {
  it('reproduces the committed inventory byte for byte', () => {
    expect(JSON.stringify(inventory, null, 2) + '\n').toBe(readFileSync(NONUS21_INVENTORY_OUT, 'utf8'))
  })

  it('is inventory-only and keeps the public fingerprint unchanged', () => {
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

  it('selects exactly the 21 non-US equity-bridge-pending listings and records the excluded three', () => {
    expect(inventory.selection.nonUsPriorityListings).toBe(24)
    expect(inventory.selection.selectedListings).toBe(21)
    expect(inventory.selection.excludedNonUsListings.map((row) => row.symbol)).toEqual(['SHSE:601857', 'SZSE:000568', 'SZSE:000651'])
    expect(inventory.listings.map((listing) => listing.symbol)).toEqual([
      'HKSE:00939', 'HKSE:01288', 'HKSE:01398', 'HKSE:02318', 'HKSE:02601', 'HKSE:02628', 'HKSE:03328', 'HKSE:03988',
      'SHSE:600000', 'SHSE:600016', 'SHSE:600036', 'SHSE:601166', 'SHSE:601288', 'SHSE:601318', 'SHSE:601328', 'SHSE:601398', 'SHSE:601601', 'SHSE:601628', 'SHSE:601939', 'SHSE:601988', 'SZSE:000001',
    ])
    expect(inventory.summary.listings).toBe(21)
    expect(inventory.summary.issuers).toBe(13)
    expect(inventory.summary.marketCounts).toEqual({ HKSE: 8, SHSE: 12, SZSE: 1 })
    expect(inventory.summary.industryFamilyCounts).toEqual({ bank: 15, insurance: 6 })
    expect(inventory.summary.industryHintCounts).toEqual({ bank: 15, insurance: 4, 'life-insurance': 2 })
    expect(inventory.summary.listingRoleCounts).toEqual({ 'A-listing-of-A/H-issuer': 8, 'A-only-listing': 5, 'H-listing-of-A/H-issuer': 8 })
    expect(inventory.summary.currentV4Comparability).toEqual({ comparable: 21 })
    for (const listing of inventory.listings) {
      expect(listing.flags, listing.symbol).toContain('EQUITY_BRIDGE_NOT_VERIFIED')
      expect(listing.currentV4.comparability, listing.symbol).toBe('comparable')
      expect(listing.baseline.valuationPath, listing.symbol).toBe('residual-income')
    }
  })

  it('maps B1 route evidence across A/H issuer pairs and records the five A-only gaps', () => {
    expect(inventory.summary.b1).toMatchObject({
      routeEvidenceAccess: { direct: 8, 'same-issuer-HK-peer': 8, missing: 5 },
      routeEvidenceSourceTier: { primary: 10, secondary: 6 },
      primarySourceBusinessEvidencePresent: 0,
      routeEvidenceObjectPresentInCurrentV4: 8,
    })
    const direct = inventory.listings.filter((listing) => listing.b1.routeEvidenceAccess === 'direct').map((listing) => listing.symbol)
    expect(direct).toEqual(['HKSE:00939', 'HKSE:01288', 'HKSE:01398', 'HKSE:02318', 'HKSE:02601', 'HKSE:02628', 'HKSE:03328', 'HKSE:03988'])
    const missing = inventory.listings.filter((listing) => listing.b1.routeEvidenceAccess === 'missing').map((listing) => listing.symbol)
    expect(missing).toEqual(['SHSE:600000', 'SHSE:600016', 'SHSE:600036', 'SHSE:601166', 'SZSE:000001'])
    expect(bySymbol.get('SHSE:601398')).toMatchObject({ issuerKey: 'XL:ICBC', pairedSymbol: 'HKSE:01398', industryHint: 'bank' })
    expect(bySymbol.get('SHSE:601398').b1).toMatchObject({ routeEvidenceAccess: 'same-issuer-HK-peer', routeEvidenceSymbol: 'HKSE:01398', routeEvidenceSourceTier: 'primary' })
    expect(bySymbol.get('SHSE:601398').b1.routeEvidence.source).toContain('icbc.com.cn')
    expect(bySymbol.get('SHSE:601398').b1.gaps).toEqual(['B1_DIRECT_SYMBOL_ROUTE_EVIDENCE_MISSING', 'B1_PRIMARY_SOURCE_BUSINESS_EVIDENCE_MISSING'])
    expect(bySymbol.get('SHSE:600000').industryHintSource).toBe('withdrawn-bank-source-snapshot-ORG_TYPE')
    expect(bySymbol.get('SHSE:600000').b1.gaps).toEqual(['B1_DIRECT_SYMBOL_ROUTE_EVIDENCE_MISSING', 'B1_ISSUER_ROUTE_EVIDENCE_MISSING', 'B1_PRIMARY_SOURCE_BUSINESS_EVIDENCE_MISSING'])
    expect(inventory.listings.filter((listing) => listing.b1.routeEvidenceSourceTier === 'secondary').map((listing) => listing.symbol)).toEqual(['HKSE:02318', 'HKSE:02601', 'HKSE:02628', 'SHSE:601318', 'SHSE:601601', 'SHSE:601628'])
    for (const listing of inventory.listings) {
      expect(listing.b1.primarySourceBusinessEvidencePresent, listing.symbol).toBe(false)
      expect(listing.b1.gaps, listing.symbol).toContain('B1_PRIMARY_SOURCE_BUSINESS_EVIDENCE_MISSING')
    }
    expect(inventory.summary.b1GapCounts).toEqual({
      B1_DIRECT_SYMBOL_ROUTE_EVIDENCE_MISSING: 13,
      B1_ISSUER_ROUTE_EVIDENCE_MISSING: 5,
      B1_PRIMARY_SOURCE_BUSINESS_EVIDENCE_MISSING: 21,
      B1_ROUTE_EVIDENCE_SECONDARY_SOURCE: 6,
    })
    for (const listing of inventory.listings) expect(listing.currentV4.routeEvidencePresent, listing.symbol).toBe(listing.market === 'HKSE')
  })

  it('keeps every listing short of contract-ready B2 and counts the raw-field distinctions', () => {
    expect(inventory.summary.b2.contractReadyListings).toBe(0)
    expect(inventory.summary.b2.publicPerShareAvailability).toEqual({ tangibleBook: 21, annualBookValuePerShare: 21, ttmEps: 21, annualHistory: 21 })
    for (const listing of inventory.listings) {
      expect(listing.b2.contractReady, listing.symbol).toBe(false)
      for (const gap of commonB2Gaps) expect(listing.b2.gaps, listing.symbol).toContain(gap)
      expect(listing.b2.existingRawEvidence.shareCapitalCoverage.reportDate).toBe('2026-09-30')
      expect(listing.b2.existingRawEvidence.fy2025ShareCapital.reportDate).toBe('2025-12-31')
      expect(listing.b2.existingRawEvidence.fy2025ShareCapital.usableForB2).toBe(false)
    }
    expect(inventory.summary.b2GapCounts).toEqual({
      B2_ACCOUNTING_STANDARD_MAPPING_MISSING: 21,
      B2_BANK_RAW_BALANCE_ONLY: 15,
      B2_EPS_NUMERATOR_AND_WEIGHTED_SHARES_MISSING: 21,
      B2_FIRST_FILED_ANNUAL_REPORT_COMPONENT_EVIDENCE_MISSING: 21,
      B2_GOODWILL_COMPONENT_MISSING: 21,
      B2_HK_SHARE_COUNT_REQUIRES_H_FILING_CROSSCHECK: 8,
      B2_INSURANCE_NO_RAW_BALANCE_SNAPSHOT: 6,
      B2_INTANGIBLES_COMPONENT_MISSING: 21,
      B2_NCI_ALLOCATION_OF_GOODWILL_INTANGIBLES_MISSING: 21,
      B2_NON_US_COMPONENT_ADAPTER_MISSING: 21,
      B2_NONCONTROLLING_INTEREST_COMPONENT_MISSING: 21,
      B2_OTHER_EQUITY_INSTRUMENTS_SCOPE_POLICY_MISSING: 15,
      B2_PARENT_EQUITY_COMPONENT_MISSING: 21,
      B2_PERIOD_END_COMMON_SHARE_COUNT_MISSING: 21,
      B2_PREFERRED_SHARES_AMOUNT_UNIT_UNVERIFIED: 13,
      B2_PREFERRED_STOCK_COMPONENT_MISSING: 21,
      B2_REDEEMABLE_NCI_OR_TEMPORARY_EQUITY_MISSING: 21,
      B2_SHARE_CAPITAL_AMOUNT_UNIT_UNVERIFIED: 21,
      B2_STATEMENT_CURRENCY_EVIDENCE_DIRECT_SYMBOL_MISSING: 13,
      B2_STATEMENT_CURRENCY_EVIDENCE_ISSUER_MISSING: 5,
      B2_STATEMENT_CURRENCY_EVIDENCE_SECONDARY: 6,
      B2_TOTAL_EQUITY_COMPONENT_MISSING: 21,
      B2_TREASURY_SHARE_TREATMENT_MISSING: 21,
    })
  })

  it('separates raw bank fields from B2 evidence and records source gaps without filling them', () => {
    expect(inventory.summary.b2).toMatchObject({
      bankSourceSnapshotListings: 15,
      bankSourceSnapshotIssuers: 10,
      insuranceWithoutBankSourceSnapshotListings: 6,
      fy2025ShareCapitalListings: 21,
      fy2025PreferredSharesAmountListings: 13,
      fy2025TreasurySharesNonnullListings: 0,
      latestCoveragePreferredSharesListings: 11,
      ordinaryShareCapitalEqualsLatestCoverageListings: 21,
      bankRawBalanceFieldsAvailableListings: { parentEquity: 15, totalEquity: 15, noncontrollingInterest: 14, shareCapital: 15, otherEquityTool: 15, preferredShares: 13, perpetualBond: 14, treasuryShares: 0, goodwill: 10, intangibles: 13 },
      bankRawProfitFieldsAvailableListings: { parentNetProfit: 15, basicEps: 15, dilutedEps: 15, weightedAverageShares: 0 },
      statementCurrencyEvidenceAccess: { direct: 8, 'same-issuer-HK-peer': 8, missing: 5 },
      statementCurrencyEvidenceSourceTier: { primary: 10, secondary: 6 },
    })
    const icbcH = bySymbol.get('HKSE:01398')
    const icbcA = bySymbol.get('SHSE:601398')
    expect(icbcH.b2.existingRawEvidence.bankSourceSnapshot).toMatchObject({
      present: true, sourceSymbol: 'SHSE:601398', mapping: 'same-issuer-A/H-crossListing-peer', usableForB2: false,
      balanceFields: { parentEquity: 4244259000000, totalEquity: 4272024000000, noncontrollingInterest: 27765000000, shareCapital: 356407000000, otherEquityTool: 384657000000, preferredShares: 114927000000, perpetualBond: 269730000000, treasuryShares: null, goodwill: null, intangibles: null },
      nullBalanceFields: ['treasuryShares', 'goodwill', 'intangibles'],
      profitFields: { parentNetProfit: 368562000000, basicEps: 1, dilutedEps: 1, weightedAverageShares: null, weightedAverageSharesFieldPresent: false },
    })
    expect(icbcA.b2.existingRawEvidence.bankSourceSnapshot.sourceSymbol).toBe('SHSE:601398')
    expect(icbcH.b2.existingRawEvidence.bankSourceSnapshot.reason).toContain('withdrawn')
    expect(icbcH.b2.existingRawEvidence.fy2025ShareCapital).toMatchObject({ sourceSymbol: 'SHSE:601398', mapping: 'same-issuer-A/H-crossListing-peer', shareCapitalAmount: 356407000000, preferredSharesAmount: 114927000000, treasuryShares: null, shareCapitalEqualsCoverage: true })
    expect(icbcH.b2.gaps).toContain('B2_HK_SHARE_COUNT_REQUIRES_H_FILING_CROSSCHECK')
    expect(icbcA.b2.gaps).not.toContain('B2_HK_SHARE_COUNT_REQUIRES_H_FILING_CROSSCHECK')
    expect(icbcA.b2.gaps).toContain('B2_STATEMENT_CURRENCY_EVIDENCE_DIRECT_SYMBOL_MISSING')
    expect(icbcH.b2.gaps).not.toContain('B2_STATEMENT_CURRENCY_EVIDENCE_DIRECT_SYMBOL_MISSING')
    const pingAnBank = bySymbol.get('SZSE:000001')
    expect(pingAnBank.b2.existingRawEvidence.bankSourceSnapshot.nullBalanceFields).toEqual(['noncontrollingInterest', 'treasuryShares'])
    expect(pingAnBank.b2.existingRawEvidence.bankSourceSnapshot.balanceFields.noncontrollingInterest).toBeNull()
    expect(pingAnBank.b2.existingRawEvidence.bankSourceSnapshot.balanceFields.parentEquity).toBe(551184000000)
    expect(pingAnBank.b2.existingRawEvidence.bankSourceSnapshot.balanceFields.totalEquity).toBe(551184000000)
    const cmb = bySymbol.get('SHSE:600036')
    expect(cmb.b2.existingRawEvidence.shareCapitalCoverage.preferredSharesSeparate).toBeNull()
    expect(cmb.b2.existingRawEvidence.fy2025ShareCapital.preferredSharesAmount).toBe(27468000000)
    expect(cmb.b2.gaps).toContain('B2_PREFERRED_SHARES_AMOUNT_UNIT_UNVERIFIED')
    const pingAn = bySymbol.get('HKSE:02318')
    expect(pingAn.b2.existingRawEvidence.bankSourceSnapshot).toBeNull()
    expect(pingAn.b2.gaps).toContain('B2_INSURANCE_NO_RAW_BALANCE_SNAPSHOT')
    expect(pingAn.b2.gaps).toContain('B2_STATEMENT_CURRENCY_EVIDENCE_SECONDARY')
    expect(pingAn.b1.gaps).toContain('B1_ROUTE_EVIDENCE_SECONDARY_SOURCE')
    expect(bySymbol.get('SHSE:600000').b2.currencyEvidence.access).toBe('missing')
    expect(bySymbol.get('SHSE:600000').b2.gaps).toContain('B2_STATEMENT_CURRENCY_EVIDENCE_ISSUER_MISSING')
  })

  it('binds every source file and public per-share record by hash', () => {
    for (const source of inventory.sources) expect(sha256(source.file), source.file).toBe(source.sha256)
    for (const listing of inventory.listings) expect(sha256(listing.b2.publicPerShareRecord.file), listing.symbol).toBe(listing.b2.publicPerShareRecord.sha256)
    expect(inventory.globalGaps.map((gap) => gap.id)).toEqual([
      'B1_NO_SOURCE_REVIEWED_NON_US_BUSINESS_EVIDENCE_RECORD',
      'B1_ROUTE_EVIDENCE_KEYED_BY_SYMBOL_NOT_ISSUER',
      'B2_NO_NON_US_STATEMENT_ADAPTER',
      'B2_RAW_BANK_SOURCE_IS_WITHDRAWN_PROTOCOL_ONLY',
      'B2_SHARE_CAPITAL_AMOUNT_USED_AS_COUNT',
      'B2_CURRENT_V4_COMPARABILITY_IS_NOT_EVIDENCE',
    ])
    expect(inventory.notes.join(' ')).toContain('withdrawn-protocol')
    expect(inventory.notes.join(' ')).toContain('SHARE_CAPITAL')
  })
})
