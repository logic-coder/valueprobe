// Inventory of B1/B2 data-contract gaps for the 21 non-US priority listings.
// Read-only over existing artifacts: writes only the committed inventory JSON.
import fs from 'node:fs'
import crypto from 'node:crypto'
import zlib from 'node:zlib'
import { SHADOW_BATCH, SHADOW_POLICY_HASH } from './v4-b1-b2-shadow.mjs'

export const NONUS21_INVENTORY_OUT = 'docs/evidence/v4-priority-nonus21-b1-b2-gap-inventory-2026-12-30.json'
export const PRIORITY_QUEUE = 'docs/evidence/v4-priority-review-60-2026-12-30.json'
export const SHARE_COVERAGE = 'docs/evidence/v4-residual-income-share-capital-coverage-2026-12-26.json'
export const SHARE_CAPITAL_RAW = 'scripts/research/v4-evidence/v4-residual-income-akshare-share-capital-2026-12-26.json'
export const BANK_SOURCE_SNAPSHOT = 'scripts/research/v4-evidence/v4-bank-residual-income-source-snapshot-2025.json.gz'
export const HK_CURRENCY_EVIDENCE = 'docs/evidence/v4-product-consistency-2026-12-24/hk-reporting-currency-evidence.json'
export const PUBLIC_V4 = 'public/data/intrinsic/v4.json'
export const PUBLIC_PUBLISH = 'public/data/publish.json'
const GENERATED_AT = '2026-12-30'
const SELECTION_MARKETS = new Set(['HKSE', 'SHSE', 'SZSE'])
const MARKET_ORDER = { HKSE: 0, SHSE: 1, SZSE: 2 }
const AS_OF = '2025-12-31'

export { SHADOW_BATCH, SHADOW_POLICY_HASH }

const COMMON_B2_GAPS = [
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
const BANK_BALANCE_FIELDS = ['parentEquity', 'totalEquity', 'noncontrollingInterest', 'shareCapital', 'otherEquityTool', 'preferredShares', 'perpetualBond', 'treasuryShares', 'goodwill', 'intangibles']
const BANK_BALANCE_SOURCE_FIELDS = { parentEquity: 'TOTAL_PARENT_EQUITY', totalEquity: 'TOTAL_EQUITY', noncontrollingInterest: 'MINORITY_EQUITY', shareCapital: 'SHARE_CAPITAL', otherEquityTool: 'OTHER_EQUITY_TOOL', preferredShares: 'PREFERRED_SHARES', perpetualBond: 'PERPETUAL_BOND', treasuryShares: 'TREASURY_SHARES', goodwill: 'GOODWILL', intangibles: 'INTANGIBLE_ASSET' }

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const annual2025 = (rows) => {
  const list = Array.isArray(rows) ? rows : []
  return list.find((row) => String(row.REPORT_DATE || '').startsWith(AS_OF) && row.REPORT_TYPE === '年报') || list.find((row) => String(row.REPORT_DATE || '').startsWith(AS_OF)) || null
}
const countBy = (items, selector) => {
  const out = {}
  for (const item of items) {
    const key = selector(item)
    if (key === null || key === undefined) continue
    out[key] = (out[key] || 0) + 1
  }
  return Object.fromEntries(Object.entries(out).sort(([left], [right]) => left.localeCompare(right)))
}
const gapCounts = (listings, field) => {
  const out = {}
  for (const listing of listings) for (const gap of listing[field]) out[gap] = (out[gap] || 0) + 1
  return Object.fromEntries(Object.entries(out).sort(([left], [right]) => left.localeCompare(right)))
}
const clean = (value) => value === undefined ? null : value

export function buildNonUs21Inventory () {
  const priority = readJson(PRIORITY_QUEUE)
  const coverage = readJson(SHARE_COVERAGE)
  const rawShare = readJson(SHARE_CAPITAL_RAW)
  const bankSnapshot = JSON.parse(zlib.gunzipSync(fs.readFileSync(BANK_SOURCE_SNAPSHOT)))
  const hkCurrency = readJson(HK_CURRENCY_EVIDENCE)
  const publicV4 = readJson(PUBLIC_V4)
  const publish = readJson(PUBLIC_PUBLISH)
  if (publish.batch !== SHADOW_BATCH) throw new Error('public publish batch differs from SHADOW_BATCH')
  const nonUsRows = priority.rows.filter((row) => SELECTION_MARKETS.has(row.market))
  const selectedRows = nonUsRows.filter((row) => row.routeReviewClass === 'equity-bridge-pending')
  const excludedRows = nonUsRows.filter((row) => row.routeReviewClass !== 'equity-bridge-pending')
  if (selectedRows.length !== 21) throw new Error('expected 21 non-US equity-bridge-pending listings, got ' + selectedRows.length)
  if (nonUsRows.length !== 24) throw new Error('expected 24 non-US priority listings, got ' + nonUsRows.length)
  const coverageBySymbol = new Map(coverage.details.map((item) => [item.symbol, item]))
  if (coverage.details.length !== 21) throw new Error('share coverage must contain 21 rows')
  for (const row of selectedRows) if (!coverageBySymbol.has(row.symbol)) throw new Error('share coverage missing ' + row.symbol)
  const hkCurrencyBySymbol = new Map(hkCurrency.entries.map((entry) => [entry.symbol, entry]))
  const groups = new Map()
  for (const row of selectedRows) {
    const detail = coverageBySymbol.get(row.symbol)
    if (!groups.has(detail.issuerKey)) groups.set(detail.issuerKey, [])
    groups.get(detail.issuerKey).push(row)
  }
  const orderedRows = [...selectedRows].sort((left, right) => (MARKET_ORDER[left.market] - MARKET_ORDER[right.market]) || left.symbol.localeCompare(right.symbol))

  const listings = orderedRows.map((row) => {
    const detail = coverageBySymbol.get(row.symbol)
    const issuerRows = groups.get(detail.issuerKey)
    const pairedRow = issuerRows.find((item) => item.symbol !== row.symbol) || null
    const pairedSymbol = pairedRow?.symbol || null
    const issuerListings = issuerRows.map((item) => item.symbol).sort()
    const listingRole = pairedSymbol ? (row.market === 'HKSE' ? 'H-listing-of-A/H-issuer' : 'A-listing-of-A/H-issuer') : 'A-only-listing'
    const directRouteEvidence = row.industryEvidence || null
    const peerRouteRow = directRouteEvidence ? null : issuerRows.find((item) => item.symbol !== row.symbol && item.industryEvidence)
    const routeEvidence = directRouteEvidence || peerRouteRow?.industryEvidence || null
    const routeEvidenceSymbol = directRouteEvidence ? row.symbol : peerRouteRow?.symbol || null
    const routeEvidenceAccess = directRouteEvidence ? 'direct' : routeEvidence ? 'same-issuer-HK-peer' : 'missing'
    const routeEvidenceSourceTier = routeEvidenceSymbol ? hkCurrencyBySymbol.get(routeEvidenceSymbol)?.sourceTier || null : null
    const routeEvidenceOut = routeEvidence ? { ...routeEvidence, sourceSymbol: routeEvidenceSymbol, sourceTier: routeEvidenceSourceTier } : null

    const shareSourceSymbol = detail.shareCapitalSourceSymbol
    const shareMapping = detail.mapping
    const rawShareRecord = annual2025(rawShare.rows?.[shareSourceSymbol]?.records)
    if (!rawShareRecord) throw new Error('FY2025 raw share capital missing for ' + shareSourceSymbol)
    const shareCoverage = {
      sourceSymbol: shareSourceSymbol, mapping: shareMapping, issuerKey: detail.issuerKey,
      reportDate: detail.reportDate, noticeDate: detail.noticeDate,
      shareCapital: detail.shareCapital, preferredSharesSeparate: detail.preferredSharesSeparate, treasuryShares: detail.treasuryShares,
      shareCapitalUnitNote: 'Existing coverage treats the CNY SHARE_CAPITAL amount as the issuer common share count; this inventory records that treatment but does not independently verify it.',
      preferredSharesUnitNote: 'When present the value matches the CNY PREFERRED_SHARES balance-sheet amount; it is not a verified share count.',
    }
    const fy2025ShareCapital = {
      sourceSymbol: shareSourceSymbol, mapping: shareMapping, reportDate: String(rawShareRecord.REPORT_DATE).slice(0, 10), noticeDate: String(rawShareRecord.NOTICE_DATE).slice(0, 10), reportType: rawShareRecord.REPORT_TYPE,
      shareCapitalAmount: clean(rawShareRecord.SHARE_CAPITAL), preferredSharesAmount: clean(rawShareRecord.PREFERRED_SHARES), preferredSharesPayable: clean(rawShareRecord.PREFERRED_SHARES_PAYBALE),
      shareCapitalUnitNote: 'SHARE_CAPITAL is a balance-sheet currency amount, not a count; the existing coverage treats it as the count of ordinary shares.',
      preferredSharesUnitNote: 'PREFERRED_SHARES is a balance-sheet currency amount where present, not a verified share count.',
      shareCapitalEqualsCoverage: rawShareRecord.SHARE_CAPITAL === detail.shareCapital,
      treasurySharesFieldPresent: Object.hasOwn(rawShareRecord, 'TREASURY_SHARES'),
      treasuryShares: clean(rawShareRecord.TREASURY_SHARES),
      preferredSharesFieldPresent: Object.hasOwn(rawShareRecord, 'PREFERRED_SHARES'),
      usableForB2: false,
    }

    const bankEntry = bankSnapshot.ahStatements?.[shareSourceSymbol] || null
    const bankBalance = bankEntry ? annual2025(bankEntry.balance) : null
    const bankProfit = bankEntry ? annual2025(bankEntry.profit) : null
    let bankSourceSnapshot = null
    if (bankBalance) {
      const balanceFields = Object.fromEntries(BANK_BALANCE_FIELDS.map((field) => [field, clean(bankBalance[BANK_BALANCE_SOURCE_FIELDS[field]])]))
      const nullBalanceFields = Object.entries(balanceFields).filter(([, value]) => value === null).map(([field]) => field)
      bankSourceSnapshot = {
        present: true, sourceSymbol: shareSourceSymbol, mapping: shareMapping, periodEnd: String(bankBalance.REPORT_DATE).slice(0, 10), noticeDate: String(bankBalance.NOTICE_DATE).slice(0, 10), rawOrgType: bankBalance.ORG_TYPE || null,
        balanceFields, nullBalanceFields,
        profitFields: bankProfit ? {
          parentNetProfit: clean(bankProfit.PARENT_NETPROFIT), basicEps: clean(bankProfit.BASIC_EPS), dilutedEps: clean(bankProfit.DILUTED_EPS),
          weightedAverageShares: clean(bankProfit.WEIGHTED_AVG_SHARES), weightedAverageSharesFieldPresent: Object.hasOwn(bankProfit, 'WEIGHTED_AVG_SHARES'),
        } : null,
        usableForB2: false,
        reason: 'Raw A-share bank snapshot from the withdrawn bank-driver protocol and an Eastmoney convenience feed; not first-filed, not source-excerpted, and not usable as B2 evidence or for valuation.',
      }
    }
    const rawOrgType = bankSourceSnapshot?.rawOrgType || null
    const rawBankHint = rawOrgType === '银行' ? 'bank' : null
    const industryHint = routeEvidence?.industry || rawBankHint || null
    const industryHintSource = routeEvidence ? 'v4-financial-route-evidence' : rawBankHint ? 'withdrawn-bank-source-snapshot-ORG_TYPE' : null
    const industryFamily = industryHint === 'bank' ? 'bank' : ['insurance', 'life-insurance'].includes(industryHint) ? 'insurance' : null
    if (!industryHint) throw new Error('industry hint missing for ' + row.symbol)

    const publicFile = 'public/data/' + row.symbol.replace(':', '-') + '.json'
    const publicRecord = readJson(publicFile)
    const annual = publicRecord.financials?.annual || []
    const latestAnnual = annual.at(-1) || null
    const publicEvidence = {
      file: publicFile, sha256: sha256(publicFile), annualPeriods: annual.length, latestAnnualPeriod: latestAnnual?.date || null,
      tangibleBookAvailable: publicRecord.tangible_book != null,
      annualBookValuePerShareAvailable: annual.some((item) => item.book_value_per_share != null),
      ttmEpsAvailable: publicRecord.ttm_eps != null,
      perShareCurrency: publicRecord.per_share_currency || null,
      reportingCurrencyFromPublic: clean(publicRecord.statement_currency || publicRecord.reporting_currency),
    }

    const currencySourceSymbol = row.market === 'HKSE' ? row.symbol : pairedSymbol && hkCurrencyBySymbol.has(pairedSymbol) ? pairedSymbol : null
    const currencySource = currencySourceSymbol ? hkCurrencyBySymbol.get(currencySourceSymbol) : null
    const currencyAccess = row.market === 'HKSE' ? 'direct' : currencySource ? 'same-issuer-HK-peer' : 'missing'
    const currencyEvidence = {
      access: currencyAccess, sourceSymbol: currencySourceSymbol, reportingCurrency: currencySource?.reportingCurrency || publicEvidence.reportingCurrencyFromPublic,
      sourceTier: currencySource?.sourceTier || null, sourceUrl: currencySource?.sourceUrl || null, directSymbolEvidencePresent: row.market === 'HKSE',
    }

    const currentEntry = publicV4.entries?.[row.symbol]
    if (!currentEntry) throw new Error('v4 entry missing for ' + row.symbol)
    const routeEvidencePresent = Boolean(currentEntry.inputs?.v4FinancialRouteEvidence)

    const b1Gaps = ['B1_PRIMARY_SOURCE_BUSINESS_EVIDENCE_MISSING']
    if (row.market !== 'HKSE') b1Gaps.push('B1_DIRECT_SYMBOL_ROUTE_EVIDENCE_MISSING')
    if (routeEvidenceAccess === 'missing') b1Gaps.push('B1_ISSUER_ROUTE_EVIDENCE_MISSING')
    if (routeEvidenceSourceTier === 'secondary') b1Gaps.push('B1_ROUTE_EVIDENCE_SECONDARY_SOURCE')
    b1Gaps.sort()

    const b2Gaps = [...COMMON_B2_GAPS]
    if (bankSourceSnapshot) b2Gaps.push('B2_BANK_RAW_BALANCE_ONLY')
    else b2Gaps.push('B2_INSURANCE_NO_RAW_BALANCE_SNAPSHOT')
    if (bankSourceSnapshot?.balanceFields.otherEquityTool != null) b2Gaps.push('B2_OTHER_EQUITY_INSTRUMENTS_SCOPE_POLICY_MISSING')
    if (fy2025ShareCapital.preferredSharesAmount != null) b2Gaps.push('B2_PREFERRED_SHARES_AMOUNT_UNIT_UNVERIFIED')
    if (row.market === 'HKSE') b2Gaps.push('B2_HK_SHARE_COUNT_REQUIRES_H_FILING_CROSSCHECK')
    if (row.market !== 'HKSE') b2Gaps.push('B2_STATEMENT_CURRENCY_EVIDENCE_DIRECT_SYMBOL_MISSING')
    if (currencyAccess === 'missing') b2Gaps.push('B2_STATEMENT_CURRENCY_EVIDENCE_ISSUER_MISSING')
    if (currencyEvidence.sourceTier === 'secondary') b2Gaps.push('B2_STATEMENT_CURRENCY_EVIDENCE_SECONDARY')
    b2Gaps.sort()

    return {
      symbol: row.symbol, name: row.name, market: row.market, issuerKey: detail.issuerKey, issuerListings, pairedSymbol, listingRole,
      industryHint, industryFamily, industryHintSource,
      baseline: { status: row.baseline?.status || null, valuationPath: row.baseline?.valuationPath || null, model: row.baseline?.model || null, comparability: row.baseline?.comparability || null, pointEstimateAllowed: row.baseline?.pointEstimateAllowed ?? null, warnings: row.baseline?.warnings || [] },
      flags: row.flags || [], snapshotDataGaps: row.dataGaps || [], queueSource: row.queueSource || null, referenceMember: row.referenceMember ?? null,
      currentV4: { status: currentEntry.status, comparability: currentEntry.inputs?.comparability || null, model: currentEntry.inputs?.model || null, routeEvidencePresent, warnings: currentEntry.warnings || [] },
      b1: {
        routeEvidenceAccess, routeEvidenceSymbol, routeEvidence: routeEvidenceOut, routeEvidenceSourceTier,
        primarySourceBusinessEvidencePresent: false,
        gaps: b1Gaps,
      },
      b2: {
        contractReady: false,
        publicPerShareRecord: publicEvidence,
        currencyEvidence,
        existingRawEvidence: { shareCapitalCoverage: shareCoverage, fy2025ShareCapital, bankSourceSnapshot },
        gaps: b2Gaps,
      },
    }
  })

  const bankSnapshots = listings.filter((listing) => listing.b2.existingRawEvidence.bankSourceSnapshot)
  const bankSourceSymbols = [...new Set(bankSnapshots.map((listing) => listing.b2.existingRawEvidence.bankSourceSnapshot.sourceSymbol))]
  const bankFieldCounts = Object.fromEntries(BANK_BALANCE_FIELDS.map((field) => [field, bankSnapshots.filter((listing) => listing.b2.existingRawEvidence.bankSourceSnapshot.balanceFields[field] != null).length]))
  const bankProfitCounts = {
    parentNetProfit: bankSnapshots.filter((listing) => listing.b2.existingRawEvidence.bankSourceSnapshot.profitFields?.parentNetProfit != null).length,
    basicEps: bankSnapshots.filter((listing) => listing.b2.existingRawEvidence.bankSourceSnapshot.profitFields?.basicEps != null).length,
    dilutedEps: bankSnapshots.filter((listing) => listing.b2.existingRawEvidence.bankSourceSnapshot.profitFields?.dilutedEps != null).length,
    weightedAverageShares: bankSnapshots.filter((listing) => listing.b2.existingRawEvidence.bankSourceSnapshot.profitFields?.weightedAverageShares != null).length,
  }
  const allListings = listings
  const summary = {
    listings: allListings.length,
    issuers: new Set(allListings.map((listing) => listing.issuerKey)).size,
    marketCounts: countBy(allListings, (listing) => listing.market),
    industryFamilyCounts: countBy(allListings, (listing) => listing.industryFamily),
    industryHintCounts: countBy(allListings, (listing) => listing.industryHint),
    listingRoleCounts: countBy(allListings, (listing) => listing.listingRole),
    b1: {
      routeEvidenceAccess: countBy(allListings, (listing) => listing.b1.routeEvidenceAccess),
      routeEvidenceSourceTier: { primary: allListings.filter((listing) => listing.b1.routeEvidenceSourceTier === 'primary').length, secondary: allListings.filter((listing) => listing.b1.routeEvidenceSourceTier === 'secondary').length },
      primarySourceBusinessEvidencePresent: allListings.filter((listing) => listing.b1.primarySourceBusinessEvidencePresent).length,
      routeEvidenceObjectPresentInCurrentV4: allListings.filter((listing) => listing.currentV4.routeEvidencePresent).length,
    },
    b2: {
      contractReadyListings: allListings.filter((listing) => listing.b2.contractReady).length,
      publicPerShareAvailability: {
        tangibleBook: allListings.filter((listing) => listing.b2.publicPerShareRecord.tangibleBookAvailable).length,
        annualBookValuePerShare: allListings.filter((listing) => listing.b2.publicPerShareRecord.annualBookValuePerShareAvailable).length,
        ttmEps: allListings.filter((listing) => listing.b2.publicPerShareRecord.ttmEpsAvailable).length,
        annualHistory: allListings.filter((listing) => listing.b2.publicPerShareRecord.annualPeriods > 0).length,
      },
      fy2025ShareCapitalListings: allListings.filter((listing) => listing.b2.existingRawEvidence.fy2025ShareCapital.shareCapitalAmount != null).length,
      fy2025PreferredSharesAmountListings: allListings.filter((listing) => listing.b2.existingRawEvidence.fy2025ShareCapital.preferredSharesAmount != null).length,
      fy2025TreasurySharesNonnullListings: allListings.filter((listing) => listing.b2.existingRawEvidence.fy2025ShareCapital.treasuryShares != null).length,
      latestCoveragePreferredSharesListings: allListings.filter((listing) => listing.b2.existingRawEvidence.shareCapitalCoverage.preferredSharesSeparate != null).length,
      ordinaryShareCapitalEqualsLatestCoverageListings: allListings.filter((listing) => listing.b2.existingRawEvidence.fy2025ShareCapital.shareCapitalEqualsCoverage).length,
      bankSourceSnapshotListings: bankSnapshots.length,
      bankSourceSnapshotIssuers: bankSourceSymbols.length,
      insuranceWithoutBankSourceSnapshotListings: allListings.length - bankSnapshots.length,
      bankRawBalanceFieldsAvailableListings: bankFieldCounts,
      bankRawProfitFieldsAvailableListings: bankProfitCounts,
      statementCurrencyEvidenceAccess: countBy(allListings, (listing) => listing.b2.currencyEvidence.access),
      statementCurrencyEvidenceSourceTier: { primary: allListings.filter((listing) => listing.b2.currencyEvidence.sourceTier === 'primary').length, secondary: allListings.filter((listing) => listing.b2.currencyEvidence.sourceTier === 'secondary').length },
    },
    currentV4Comparability: countBy(allListings, (listing) => listing.currentV4.comparability),
  }
  summary.b1GapCounts = gapCounts(allListings.map((listing) => ({ gaps: listing.b1.gaps })), 'gaps')
  summary.b2GapCounts = gapCounts(allListings.map((listing) => ({ gaps: listing.b2.gaps })), 'gaps')

  const sourceFiles = [
    { file: PRIORITY_QUEUE, role: 'priority-queue input; selects the 21 non-US equity-bridge-pending listings', sha256: sha256(PRIORITY_QUEUE) },
    { file: SHARE_COVERAGE, role: 'issuer-level share coverage and A/H issuer mapping (latest interim)', sha256: sha256(SHARE_COVERAGE) },
    { file: SHARE_CAPITAL_RAW, role: 'FY2025 A-share raw SHARE_CAPITAL rows', sha256: sha256(SHARE_CAPITAL_RAW) },
    { file: BANK_SOURCE_SNAPSHOT, role: 'withdrawn-protocol raw A-share bank statements; inventory-only, not B2 evidence', sha256: sha256(BANK_SOURCE_SNAPSHOT) },
    { file: HK_CURRENCY_EVIDENCE, role: 'HK issuer statement-currency evidence and source tier', sha256: sha256(HK_CURRENCY_EVIDENCE) },
    { file: PUBLIC_V4, role: 'current public v4 artifact, read-only context', sha256: sha256(PUBLIC_V4) },
  ]

  return {
    schemaVersion: 1,
    role: 'valueprobe-v4-priority-nonus21-b1-b2-gap-inventory',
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
      predicate: "routeReviewClass === 'equity-bridge-pending' and market in HKSE/SHSE/SZSE",
      nonUsPriorityListings: nonUsRows.length,
      selectedListings: selectedRows.length,
      excludedNonUsListings: excludedRows.map((row) => ({ symbol: row.symbol, name: row.name, market: row.market, routeReviewClass: row.routeReviewClass, flags: row.flags })),
    },
    publicFingerprint: {
      policyHash: SHADOW_POLICY_HASH,
      publishBatch: SHADOW_BATCH,
      coverage: { valued: publicV4.coverage?.valued, refused: publicV4.coverage?.refused, knownFactIssueWithheld: publicV4.coverage?.reasons?.KNOWN_FACT_ISSUE_WITHHELD },
    },
    sources: sourceFiles,
    summary,
    globalGaps: [
      { id: 'B1_NO_SOURCE_REVIEWED_NON_US_BUSINESS_EVIDENCE_RECORD', listings: 21, note: 'The B1 US8-style primary-source business/model evidence record is absent for all 21; V4 route evidence is a separate industry-level source map.' },
      { id: 'B1_ROUTE_EVIDENCE_KEYED_BY_SYMBOL_NOT_ISSUER', listings: 13, note: 'Eight A-share listings can reach their issuer route evidence only through the HK peer and the frozen v4.crossListing issuer mapping; five A-only banks have no route evidence.' },
      { id: 'B2_NO_NON_US_STATEMENT_ADAPTER', listings: 21, note: 'The candidate equity bridge only reads SEC companyfacts / US-GAAP tags; no CAS or IFRS non-US source adapter is implemented.' },
      { id: 'B2_RAW_BANK_SOURCE_IS_WITHDRAWN_PROTOCOL_ONLY', listings: 15, note: 'Ten A-share bank issuers have raw FY2025 convenience-feed statements that cover 15 bank listings, but the bank protocol is withdrawn; the fields are inventory-only and cannot be used as B2 or valuation evidence.' },
      { id: 'B2_SHARE_CAPITAL_AMOUNT_USED_AS_COUNT', listings: 21, note: 'Existing issuer-level share coverage uses the CNY SHARE_CAPITAL balance-sheet amount as common share count; no source excerpt verifies par value, share classes, or treasury shares.' },
      { id: 'B2_CURRENT_V4_COMPARABILITY_IS_NOT_EVIDENCE', listings: 21, note: 'Current v4 marks all 21 comparable and residual-income, but only the eight HK listings carry the v4FinancialRouteEvidence input; the inventory does not change any public status.' },
    ],
    notes: [
      'Inventory of existing repository artifacts only; no new filings were fetched and no valuation was rerun.',
      'B1 gaps refer to source-reviewed issuer/business evidence. The existing HK V4 financial-route evidence is an industry-level source map and is counted separately; it can be reached from an A-share peer only through the frozen A/H issuer mapping.',
      'B2 gaps describe contract-ready reviewed evidence. Raw fields under existingRawEvidence are not B2 evidence. Ten A-share bank issuers share a withdrawn-protocol convenience-feed snapshot that covers 15 listings; the six insurance listings have no equivalent balance-sheet snapshot.',
      'The issuer share-capital coverage selects 2026-09-30 statements and treats the CNY SHARE_CAPITAL amount as the issuer common share count. Raw FY2025 rows are included for every A-share issuer; ordinary share capital is unchanged from FY2025 to the selected interim for all 21 listings. Preferred-share amounts are monetary balances; SHSE:600036 and SZSE:000001 have FY2025 preferred values but no value in the selected interim coverage row. Treasury shares are null or absent throughout.',
      'All current v4 entries for the 21 listings are comparable and residual-income, but only the eight HK listings carry an inputs.v4FinancialRouteEvidence object. This inventory changes no public status or value.',
    ],
    sourcesScope: 'Current repository evidence only; no new first-filed annual reports were fetched for this inventory and no valuation was rerun.',
    listings,
  }
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('scripts/research/v4-priority-nonus21-b1-b2-gap-inventory.mjs')) {
  const check = process.argv.includes('--check')
  const output = JSON.stringify(buildNonUs21Inventory(), null, 2) + '\n'
  if (check) {
    const existing = fs.readFileSync(NONUS21_INVENTORY_OUT, 'utf8')
    if (existing !== output) {
      console.error('non-US 21 gap inventory is out of date: ' + NONUS21_INVENTORY_OUT)
      process.exit(1)
    }
    console.log('non-US 21 gap inventory matches ' + NONUS21_INVENTORY_OUT)
  } else {
    fs.writeFileSync(NONUS21_INVENTORY_OUT, output)
    console.log('wrote ' + NONUS21_INVENTORY_OUT)
  }
}
