// Current three-market non-US priority inventory: all 24 listings, retaining
// the prior 21-listing ledger as the residual-income equity-bridge subset.
import fs from 'node:fs'
import crypto from 'node:crypto'
import { SHADOW_BATCH, SHADOW_POLICY_HASH } from './v4-b1-b2-shadow.mjs'

export const NONUS24_INVENTORY_OUT = 'docs/evidence/v4-priority-nonus24-b1-b2-gap-inventory-2026-12-31.json'
export const PRIOR_21_INVENTORY = 'docs/evidence/v4-priority-nonus21-b1-b2-gap-inventory-2026-12-30.json'
export const PRIORITY_QUEUE_24 = 'docs/evidence/v4-priority-review-60-2026-12-30.json'
const PUBLIC_V4_24 = 'public/data/intrinsic/v4.json'
const PUBLIC_PUBLISH_24 = 'public/data/publish.json'
const GENERATED_AT = '2026-12-31'
const SELECTION_MARKETS = new Set(['HKSE', 'SHSE', 'SZSE'])
const MARKET_ORDER = { HKSE: 0, SHSE: 1, SZSE: 2 }

export { SHADOW_BATCH, SHADOW_POLICY_HASH }

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const countBy = (items, selector) => {
  const out = {}
  for (const item of items) {
    const key = selector(item)
    out[key] = (out[key] || 0) + 1
  }
  return Object.fromEntries(Object.entries(out).sort(([left], [right]) => left.localeCompare(right)))
}
const gapCounts = (items) => {
  const out = {}
  for (const item of items) for (const gap of item.gaps || []) out[gap] = (out[gap] || 0) + 1
  return Object.fromEntries(Object.entries(out).sort(([left], [right]) => left.localeCompare(right)))
}
const publicRecordFor = (symbol) => {
  const file = 'public/data/' + symbol.replace(':', '-') + '.json'
  const record = readJson(file)
  const annual = record.financials?.annual || []
  return {
    file, sha256: sha256(file), annualPeriods: annual.length, latestAnnualPeriod: annual.at(-1)?.date || null,
    tangibleBookAvailable: record.tangible_book != null,
    annualBookValuePerShareAvailable: annual.some((row) => row.book_value_per_share != null),
    ttmEpsAvailable: record.ttm_eps != null,
    perShareCurrency: record.per_share_currency || null,
    reportingCurrencyFromPublic: record.statement_currency || record.reporting_currency || null,
  }
}

export function buildNonUs24Inventory () {
  const prior = readJson(PRIOR_21_INVENTORY)
  const priority = readJson(PRIORITY_QUEUE_24)
  const publicV4 = readJson(PUBLIC_V4_24)
  const publish = readJson(PUBLIC_PUBLISH_24)
  if (publish.batch !== SHADOW_BATCH) throw new Error('public publish batch differs from SHADOW_BATCH')
  if (prior.listings.length !== 21) throw new Error('prior inventory must contain 21 listings')
  const nonUsRows = priority.rows.filter((row) => SELECTION_MARKETS.has(row.market))
  if (nonUsRows.length !== 24) throw new Error('expected 24 non-US priority listings, got ' + nonUsRows.length)
  const priorSymbols = new Set(prior.listings.map((listing) => listing.symbol))
  const nonUsSymbols = new Set(nonUsRows.map((row) => row.symbol))
  for (const symbol of priorSymbols) if (!nonUsSymbols.has(symbol)) throw new Error('prior listing outside current non-US scope: ' + symbol)
  const addedRows = nonUsRows.filter((row) => !priorSymbols.has(row.symbol))
  if (addedRows.length !== 3) throw new Error('expected 3 added non-US listings, got ' + addedRows.length)
  for (const row of addedRows) if (row.queueSource !== 'baseline-positive-margin-58' || row.routeReviewClass !== 'no-machine-route-flag') throw new Error('unexpected added listing shape: ' + row.symbol)

  const priorEntries = prior.listings.map((listing) => ({ ...listing, b2: { ...listing.b2, applicable: true } }))
  const addedEntries = addedRows.map((row) => {
    const current = publicV4.entries?.[row.symbol]
    if (!current) throw new Error('v4 entry missing for ' + row.symbol)
    if (current.inputs?.model !== 'owner' || current.inputs?.valuationPath !== 'owner-funding-consistent') throw new Error('added listing is not owner-funding-consistent: ' + row.symbol)
    const routeEvidencePresent = Boolean(current.inputs?.v4FinancialRouteEvidence)
    if (routeEvidencePresent || row.industryEvidence) throw new Error('added listing already has route evidence: ' + row.symbol)
    return {
      symbol: row.symbol, name: row.name, market: row.market, issuerKey: row.symbol, issuerListings: [row.symbol], pairedSymbol: null, listingRole: 'A-only-listing',
      industryHint: null, industryFamily: null, industryHintSource: null,
      baseline: { status: row.baseline?.status || null, valuationPath: row.baseline?.valuationPath || null, model: row.baseline?.model || null, comparability: row.baseline?.comparability || null, pointEstimateAllowed: row.baseline?.pointEstimateAllowed ?? null, warnings: row.baseline?.warnings || [] },
      flags: row.flags || [], snapshotDataGaps: row.dataGaps || [], queueSource: row.queueSource || null, referenceMember: row.referenceMember ?? null,
      currentV4: { status: current.status, comparability: current.inputs?.comparability || null, model: current.inputs?.model || null, routeEvidencePresent, warnings: current.warnings || [] },
      publicRecord: publicRecordFor(row.symbol),
      b1: {
        routeEvidenceAccess: 'missing', routeEvidenceSymbol: null, routeEvidence: null, routeEvidenceSourceTier: null,
        primarySourceBusinessEvidencePresent: false,
        gaps: ['B1_DIRECT_SYMBOL_ROUTE_EVIDENCE_MISSING', 'B1_ISSUER_ROUTE_EVIDENCE_MISSING', 'B1_OWNER_ROUTE_EVIDENCE_MISSING', 'B1_PRIMARY_SOURCE_BUSINESS_EVIDENCE_MISSING'].sort(),
      },
      b2: {
        applicable: false, contractReady: null, gaps: [],
        reason: 'Current v4 route is owner-funding-consistent. The B2 parent-common-equity bridge is a residual-income candidate contract; this listing is in scope for B1 business/model-route evidence only.',
      },
    }
  })
  const listings = [...priorEntries, ...addedEntries].sort((left, right) => (MARKET_ORDER[left.market] - MARKET_ORDER[right.market]) || left.symbol.localeCompare(right.symbol))
  if (listings.length !== 24) throw new Error('24-listing inventory assembly failed')

  const b2Applicable = listings.filter((listing) => listing.b2.applicable === true)
  const daysGapCounts = gapCounts(listings.map((listing) => ({ gaps: listing.b1.gaps })))
  const b2GapCounts = gapCounts(b2Applicable.map((listing) => ({ gaps: listing.b2.gaps })))
  const industryFamilyCounts = { ...countBy(listings.filter((listing) => listing.industryFamily), (listing) => listing.industryFamily), unclassified: listings.filter((listing) => !listing.industryFamily).length }
  const industryHintCounts = { ...countBy(listings.filter((listing) => listing.industryHint), (listing) => listing.industryHint), unclassified: listings.filter((listing) => !listing.industryHint).length }
  const modelCounts = countBy(listings, (listing) => listing.currentV4.model)

  const summary = {
    listings: listings.length,
    issuers: new Set(listings.map((listing) => listing.issuerKey)).size,
    marketCounts: countBy(listings, (listing) => listing.market),
    modelCounts,
    industryFamilyCounts,
    industryHintCounts,
    listingRoleCounts: countBy(listings, (listing) => listing.listingRole),
    b1: {
      routeEvidenceAccess: countBy(listings, (listing) => listing.b1.routeEvidenceAccess),
      routeEvidenceSourceTier: { primary: listings.filter((listing) => listing.b1.routeEvidenceSourceTier === 'primary').length, secondary: listings.filter((listing) => listing.b1.routeEvidenceSourceTier === 'secondary').length },
      primarySourceBusinessEvidencePresent: listings.filter((listing) => listing.b1.primarySourceBusinessEvidencePresent).length,
      routeEvidenceObjectPresentInCurrentV4: listings.filter((listing) => listing.currentV4.routeEvidencePresent).length,
    },
    b2: {
      applicableListings: b2Applicable.length,
      notApplicableListings: listings.filter((listing) => listing.b2.applicable === false).length,
      contractReadyListings: b2Applicable.filter((listing) => listing.b2.contractReady).length,
      publicPerShareAvailability: prior.summary.b2.publicPerShareAvailability,
      fy2025ShareCapitalListings: prior.summary.b2.fy2025ShareCapitalListings,
      fy2025PreferredSharesAmountListings: prior.summary.b2.fy2025PreferredSharesAmountListings,
      fy2025TreasurySharesNonnullListings: prior.summary.b2.fy2025TreasurySharesNonnullListings,
      latestCoveragePreferredSharesListings: prior.summary.b2.latestCoveragePreferredSharesListings,
      ordinaryShareCapitalEqualsLatestCoverageListings: prior.summary.b2.ordinaryShareCapitalEqualsLatestCoverageListings,
      bankSourceSnapshotListings: prior.summary.b2.bankSourceSnapshotListings,
      bankSourceSnapshotIssuers: prior.summary.b2.bankSourceSnapshotIssuers,
      insuranceWithoutBankSourceSnapshotListings: prior.summary.b2.insuranceWithoutBankSourceSnapshotListings,
      bankRawBalanceFieldsAvailableListings: prior.summary.b2.bankRawBalanceFieldsAvailableListings,
      bankRawProfitFieldsAvailableListings: prior.summary.b2.bankRawProfitFieldsAvailableListings,
      statementCurrencyEvidenceAccess: prior.summary.b2.statementCurrencyEvidenceAccess,
      statementCurrencyEvidenceSourceTier: prior.summary.b2.statementCurrencyEvidenceSourceTier,
    },
    currentV4Comparability: countBy(listings, (listing) => listing.currentV4.comparability),
    b1GapCounts: daysGapCounts,
    b2GapCounts,
  }

  const globalGaps = prior.globalGaps.map((gap) => {
    if (gap.id === 'B1_NO_SOURCE_REVIEWED_NON_US_BUSINESS_EVIDENCE_RECORD') return { ...gap, listings: 24, note: 'The B1 US8-style primary-source business/model evidence record is absent for all 24 three-market priority listings; V4 route evidence is a separate industry-level source map.' }
    if (gap.id === 'B1_ROUTE_EVIDENCE_KEYED_BY_SYMBOL_NOT_ISSUER') return { ...gap, listings: 16, note: 'Eight A-share listings can reach their issuer route evidence only through the HK peer and the frozen v4.crossListing mapping; the other eight A-only listings have no route evidence (five banks plus three owner-model issuers).' }
    if (gap.id === 'B2_NO_NON_US_STATEMENT_ADAPTER') return { ...gap, listings: 21, note: 'Applies to the 21 residual-income listings; the B2 candidate equity bridge only reads SEC companyfacts / US-GAAP tags and has no CAS/IFRS non-US source adapter.' }
    if (gap.id === 'B2_CURRENT_V4_COMPARABILITY_IS_NOT_EVIDENCE') return { ...gap, listings: 24, note: 'Current v4 marks all 24 non-US priority listings comparable and route-classified, but only the eight HK listings carry v4FinancialRouteEvidence; the 21 residual-income listings still lack B2 evidence and the three owner-model listings lack B1 business evidence.' }
    return gap
  })
  globalGaps.push({ id: 'B1_OWNER_MODEL_ROUTE_EVIDENCE_MISSING', listings: 3, note: 'SHSE:601857, SZSE:000568 and SZSE:000651 currently route as owner-funding-consistent but have no V4 industry route evidence or source-reviewed B1 business record.' })
  globalGaps.push({ id: 'B2_NOT_APPLICABLE_TO_OWNER_ROUTE', listings: 3, note: 'B2 parent-common-equity bridge coverage is scoped to residual-income candidates; the three owner-route listings are inventoried for B1 only and are not counted as B2 gaps.' })

  return {
    schemaVersion: 2,
    role: 'valueprobe-v4-priority-nonus24-b1-b2-gap-inventory',
    generatedAt: GENERATED_AT,
    decisionDate: GENERATED_AT,
    status: 'inventory-only',
    inventoryOnly: true,
    candidateOnly: true,
    writesPublicArtifact: false,
    publicValuesChanged: false,
    policyHashAtReview: SHADOW_POLICY_HASH,
    publicBatchAtReview: SHADOW_BATCH,
    selection: {
      predicate: 'all non-US priority listings in HKSE/SHSE/SZSE',
      nonUsPriorityListings: nonUsRows.length,
      selectedListings: listings.length,
      excludedNonUsListings: [],
      routeReviewClassCounts: countBy(nonUsRows, (row) => row.routeReviewClass),
      previousEquityBridgeSubset: { file: PRIOR_21_INVENTORY, listings: prior.listings.length, selection: 'routeReviewClass === equity-bridge-pending' },
      addedListings: addedRows.map((row) => ({ symbol: row.symbol, name: row.name, market: row.market, model: publicV4.entries[row.symbol].inputs?.model, valuationPath: publicV4.entries[row.symbol].inputs?.valuationPath, routeReviewClass: row.routeReviewClass })),
    },
    supersedes: { file: PRIOR_21_INVENTORY, sha256: sha256(PRIOR_21_INVENTORY), listings: 21, retainedAsHistoricalSubset: true },
    publicFingerprint: {
      policyHash: SHADOW_POLICY_HASH,
      publishBatch: SHADOW_BATCH,
      coverage: { valued: publicV4.coverage?.valued, refused: publicV4.coverage?.refused, knownFactIssueWithheld: publicV4.coverage?.reasons?.KNOWN_FACT_ISSUE_WITHHELD },
    },
    sources: [
      { file: PRIOR_21_INVENTORY, role: 'historical 21-listing residual-income inventory; its listings are retained and copied into this 24-listing scope', sha256: sha256(PRIOR_21_INVENTORY) },
      { file: PRIORITY_QUEUE_24, role: 'priority-queue input; selects all 24 non-US listings in the three markets', sha256: sha256(PRIORITY_QUEUE_24) },
      { file: PUBLIC_V4_24, role: 'current public v4 artifact, read-only context', sha256: sha256(PUBLIC_V4_24) },
      { file: PUBLIC_PUBLISH_24, role: 'current public batch, read-only' , sha256: sha256(PUBLIC_PUBLISH_24) },
    ],
    summary,
    globalGaps,
    notes: [
      'Current scope covers all 24 non-US priority listings in the HKSE, SHSE and SZSE markets. The prior 21-listing ledger remains unchanged as the historical residual-income equity-bridge subset.',
      'SHSE:601857, SZSE:000568 and SZSE:000651 are added. Current v4 routes them as owner-funding-consistent, so B1 business/model evidence is required and B2 equity-bridge evidence is not applicable under the current candidate contract.',
      'The 21 prior residual-income listings retain their B1/B2 gap records and source references. Their B2 counts in this file are explicitly scoped to those 21 applicable listings.',
      'No new filings were fetched, no valuation was rerun, and no public policy, value, withholding or signal state was changed.',
    ],
    sourcesScope: 'Current repository evidence only; no new first-filed annual reports were fetched for this scope expansion and no valuation was rerun.',
    listings,
  }
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('scripts/research/v4-priority-nonus24-b1-b2-gap-inventory.mjs')) {
  const check = process.argv.includes('--check')
  const output = JSON.stringify(buildNonUs24Inventory(), null, 2) + '\n'
  if (check) {
    const existing = fs.readFileSync(NONUS24_INVENTORY_OUT, 'utf8')
    if (existing !== output) {
      console.error('non-US 24 gap inventory is out of date: ' + NONUS24_INVENTORY_OUT)
      process.exit(1)
    }
    console.log('non-US 24 gap inventory matches ' + NONUS24_INVENTORY_OUT)
  } else {
    fs.writeFileSync(NONUS24_INVENTORY_OUT, output)
    console.log('wrote ' + NONUS24_INVENTORY_OUT)
  }
}
