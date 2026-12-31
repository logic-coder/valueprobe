// Current non-US B2 pilot batch (stage 13). It keeps Ping An Bank, the four
// other A-share-only issuers and the Agricultural Bank, Bank of Communications,
// ICBC, Bank of China, China Construction Bank, China Life and China Pacific
// Insurance A/H issuers, and adds Ping An, whose one issuer-level annual report
// covers HKSE:02318 and SHSE:601318. With this batch all 13 B2-applicable non-US
// issuers / 21 listings are covered. Candidate-only; never imports or changes
// the public policy path.
import fs from 'node:fs'
import crypto from 'node:crypto'
import { SHADOW_BATCH, SHADOW_POLICY_HASH } from './v4-b1-b2-shadow.mjs'
import { buildEquityBridge } from '../../src/lib/equityBridge.js'

export const NONUS_B2_STAGE13_OUT = 'docs/evidence/v4-priority-nonus-b2-pilots-stage13-shadow-2026-12-31.json'
export const NONUS_B2_STAGE13_EVIDENCE = [
  'scripts/research/v4-evidence/priority-nonus-b2-pilot-ping-an-bank-2026-12-31.json',
  'scripts/research/v4-evidence/priority-nonus-b2-pilot-minsheng-bank-2026-12-31.json',
  'scripts/research/v4-evidence/priority-nonus-b2-pilot-xingye-bank-2026-12-31.json',
  'scripts/research/v4-evidence/priority-nonus-b2-pilot-pudong-bank-2026-12-31.json',
  'scripts/research/v4-evidence/priority-nonus-b2-pilot-cmb-2026-12-31.json',
  'scripts/research/v4-evidence/priority-nonus-b2-pilot-abc-2026-12-31.json',
  'scripts/research/v4-evidence/priority-nonus-b2-pilot-bocom-2026-12-31.json',
  'scripts/research/v4-evidence/priority-nonus-b2-pilot-icbc-2026-12-31.json',
  'scripts/research/v4-evidence/priority-nonus-b2-pilot-boc-2026-12-31.json',
  'scripts/research/v4-evidence/priority-nonus-b2-pilot-ccb-2026-12-31.json',
  'scripts/research/v4-evidence/priority-nonus-b2-pilot-china-life-2026-12-31.json',
  'scripts/research/v4-evidence/priority-nonus-b2-pilot-cpic-2026-12-31.json',
  'scripts/research/v4-evidence/priority-nonus-b2-pilot-ping-an-2026-12-31.json',
]
const NONUS24_INVENTORY = 'docs/evidence/v4-priority-nonus24-b1-b2-gap-inventory-2026-12-31.json'
const NONUS_B1_EVIDENCE = 'scripts/research/v4-evidence/priority-nonus-b1-issuer-route-evidence-2026-12-31.json'
const NONUS_B1_SHADOW = 'docs/evidence/v4-priority-nonus24-b1-shadow-2026-12-31.json'
const PRIOR_STAGE = 'docs/evidence/v4-priority-nonus-b2-pilots-stage12-shadow-2026-12-31.json'
const PUBLIC_V4 = 'public/data/intrinsic/v4.json'
const PUBLIC_PUBLISH = 'public/data/publish.json'
const AS_OF = '2026-12-31'
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const isDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
const same = (left, right) => left === right

export { SHADOW_BATCH, SHADOW_POLICY_HASH }

function validSource (source) {
  return source?.type === 'cninfo-annual-report' &&
    source?.form === 'annual-report' &&
    source?.periodEnd === '2025-12-31' &&
    /^\d{10,}$/.test(source?.announcementId ?? '') &&
    isDate(source?.filedAt) &&
    /^[a-f0-9]{64}$/.test(source?.pdfSha256 ?? '') &&
    source?.url === 'https://static.cninfo.com.cn/finalpage/' + source.filedAt + '/' + source.announcementId + '.PDF' &&
    Number.isInteger(source?.page) && source.page > 0 &&
    typeof source?.location === 'string' && source.location.length > 0 &&
    typeof source?.excerpt === 'string' && source.excerpt.length >= 20
}

function collectSources (node, path, out) {
  if (!node || typeof node !== 'object') return
  if (node.type === 'cninfo-annual-report' && 'pdfSha256' in node) {
    out.push({ path, source: node })
    return
  }
  if (Array.isArray(node)) {
    node.forEach((item, index) => collectSources(item, path + '[' + index + ']', out))
    return
  }
  for (const [key, value] of Object.entries(node)) collectSources(value, path + '.' + key, out)
}

function checkBridge (entry, bridge) {
  const expected = entry.validation
  const components = entry.components
  const expectsTangible = expected.expectedParentTangibleCommonEquity !== null && expected.expectedParentTangibleCommonEquity !== undefined
  const expectedBasicShares = expected.expectedWeightedAverageBasicShares ?? expected.expectedWeightedAverageShares
  const expectedDilutedShares = expected.expectedWeightedAverageDilutedShares ?? expected.expectedWeightedAverageShares
  const expectedDilutedNetIncome = expected.expectedCommonNetIncomeDiluted ?? expected.expectedCommonNetIncome
  const expectedGoodwillDeduction = expected.expectedGoodwillDeduction !== undefined ? expected.expectedGoodwillDeduction : expected.expectedGoodwill
  const expectedIntangibleDeduction = expected.expectedIntangibleDeduction !== undefined ? expected.expectedIntangibleDeduction : (expectsTangible ? expected.expectedIntangibles : null)
  const checks = {
    parentEquity: same(bridge.parentEquity, expected.expectedParentEquity),
    totalEquity: same(bridge.totalEquity, expected.expectedTotalEquity),
    noncontrollingInterest: same(bridge.noncontrollingInterest, expected.expectedNoncontrollingInterest),
    nciOtherEquityInstruments: expected.expectedNciOtherEquityInstruments === undefined ? true : same(components.noncontrollingInterest.otherEquityInstruments, expected.expectedNciOtherEquityInstruments),
    nciOtherEquityInstrumentsStatus: expected.expectedNciOtherEquityInstrumentsStatus === undefined ? true : same(components.noncontrollingInterest.otherEquityInstrumentsStatus, expected.expectedNciOtherEquityInstrumentsStatus),
    nciResidualAfterOtherEquityInstruments: expected.expectedNciResidualAfterOtherEquityInstruments === undefined ? true : same(components.noncontrollingInterest.residualAfterOtherEquityInstruments, expected.expectedNciResidualAfterOtherEquityInstruments),
    preferredStock: same(bridge.preferredStock, expected.expectedPreferredStock),
    preferredStockStatus: expected.expectedPreferredStockStatus === undefined ? true : same(components.preferredStock?.status, expected.expectedPreferredStockStatus),
    preferredShares: same(components.preferredStock.composition?.find((item) => item.name === '优先股')?.value, expected.expectedPreferredShares),
    perpetualBonds: same(components.preferredStock.composition?.find((item) => item.name === '永续债')?.value, expected.expectedPerpetualBonds),
    parentCommonEquity: same(bridge.parentCommonEquity, expected.expectedParentCommonEquity),
    goodwillComponent: same(components.goodwill.value, expected.expectedGoodwill),
    goodwillStatus: expected.expectedGoodwillStatus === undefined ? true : same(components.goodwill?.status, expected.expectedGoodwillStatus),
    goodwillDeduction: same(bridge.goodwillDeduction, expectedGoodwillDeduction),
    intangiblesComponent: same(components.intangibles.value, expected.expectedIntangibles),
    intangiblesStatus: expected.expectedIntangiblesStatus === undefined ? true : same(components.intangibles?.status, expected.expectedIntangiblesStatus),
    landUseRightsComponent: expected.expectedLandUseRights === undefined ? true : same(components.landUseRights?.value, expected.expectedLandUseRights),
    landUseRightsBank: expected.expectedLandUseRightsBank === undefined ? true : same(components.landUseRights?.bankValue, expected.expectedLandUseRightsBank),
    intangibleDeduction: same(bridge.intangibleDeduction, expectedIntangibleDeduction),
    parentTangibleCommonEquity: expectsTangible ? same(bridge.parentTangibleCommonEquity, expected.expectedParentTangibleCommonEquity) : same(bridge.parentTangibleCommonEquity, null),
    periodEndShares: same(bridge.shares?.count, expected.expectedPeriodEndShares),
    weightedAverageBasicShares: same(bridge.eps?.weightedAverageBasicShares, expectedBasicShares),
    weightedAverageDilutedShares: same(bridge.eps?.weightedAverageDilutedShares, expectedDilutedShares),
    basicNetIncome: same(bridge.eps?.commonNetIncome, expected.expectedCommonNetIncome),
    dilutedNetIncome: same(bridge.eps?.commonNetIncomeDiluted, expectedDilutedNetIncome),
    reportedBasicEps: same(bridge.eps?.reportedBasicEps, expected.expectedBasicEps),
    reportedDilutedEps: same(bridge.eps?.reportedDilutedEps, expected.expectedDilutedEps),
    epsReconciled: bridge.eps?.status === 'reconciled',
    reconciliationReconciled: bridge.reconciliation?.status === 'reconciled',
    commonBookPerShareRounded: bridge.parentCommonBookPerShare !== null && Math.round(bridge.parentCommonBookPerShare * 100) / 100 === expected.reportedCommonBookPerShare,
    pointEstimateReady: expected.expectedPointEstimateReady === undefined ? true : same(bridge.pointEstimateReady, expected.expectedPointEstimateReady),
    bridgeStatus: expected.expectedBridgeStatus === undefined ? true : same(bridge.status, expected.expectedBridgeStatus),
    gapReasons: expected.expectedGapReasons === undefined ? true : JSON.stringify([...bridge.reasons].sort()) === JSON.stringify([...expected.expectedGapReasons].sort()),
  }
  return { checks, failed: Object.entries(checks).filter(([, passed]) => !passed).map(([name]) => 'VALIDATION_FAILED:' + name) }
}
function resolveEntry (entry, inventoryListings, b1Record, b1Entries) {
  const listingSymbols = entry.listingSymbols
  const primaryListing = inventoryListings.find((listing) => listing.symbol === entry.symbol)
  if (!primaryListing) throw new Error('primary listing is outside the inventory: ' + entry.symbol)
  const sourceErrors = []
  const collected = []
  collectSources(entry, 'entry', collected)
  for (const item of collected) {
    if (!validSource(item.source)) sourceErrors.push('INVALID_SOURCE:' + item.path)
    if (item.source.pdfSha256 !== entry.pdfSha256 || item.source.announcementId !== entry.announcementId || item.source.url !== entry.url || item.source.filedAt !== entry.filedAt) {
      sourceErrors.push('SOURCE_DOCUMENT_MISMATCH:' + item.path)
    }
  }
  if (entry.issuerKey !== b1Record.issuerKey || entry.issuer !== b1Record.issuer || entry.aShareCode !== b1Record.aShareCode) sourceErrors.push('B1_ISSUER_IDENTITY_MISMATCH')
  if (JSON.stringify(listingSymbols) !== JSON.stringify(b1Record.symbols)) sourceErrors.push('B1_LISTING_SYMBOLS_MISMATCH')
  if (entry.announcementId !== b1Record.sources[0].announcementId || entry.url !== b1Record.sources[0].url || entry.pdfSha256 !== b1Record.sources[0].pdfSha256 || entry.filedAt !== b1Record.sources[0].filedAt) sourceErrors.push('B1_SOURCE_DOCUMENT_MISMATCH')
  if (entry.reviewedAt !== AS_OF || entry.reviewStatus !== 'candidate-primary-source-reviewed') sourceErrors.push('EVIDENCE_REVIEW_STATUS_MISMATCH')
  if (entry.filedAt > AS_OF) sourceErrors.push('EVIDENCE_FILED_AFTER_REVIEW')
  const b1ListingDecisions = {}
  for (const listing of inventoryListings) {
    if (listing.issuerKey !== entry.issuerKey || listing.b2?.applicable !== true) sourceErrors.push('INVENTORY_B2_SCOPE_MISMATCH:' + listing.symbol)
    if (listing.baseline?.valuationPath !== 'residual-income') sourceErrors.push('INVENTORY_VALUATION_PATH_MISMATCH:' + listing.symbol)
  }
  for (const symbol of listingSymbols) {
    const b1 = b1Entries.find((item) => item.symbol === symbol)
    if (!b1) {
      sourceErrors.push('B1_SHADOW_ENTRY_MISSING:' + symbol)
      continue
    }
    b1ListingDecisions[symbol] = { decision: b1.decision, route: b1.route }
    if (b1.decision !== 'verified-route' || b1.route !== 'residual-income') sourceErrors.push('B1_ROUTE_NOT_VERIFIED_RESIDUAL_INCOME:' + symbol)
  }

  const components = entry.components
  const bridge = buildEquityBridge({
    periodEnd: entry.periodEnd,
    decisionDate: AS_OF,
    currency: entry.currency,
    issuer: entry.issuer,
    symbol: entry.symbol,
    parentEquity: components.parentEquity,
    totalEquity: components.totalEquity,
    noncontrollingInterest: components.noncontrollingInterest,
    preferredStock: components.preferredStock,
    goodwill: components.goodwill,
    intangibles: components.intangibles,
    redeemableNoncontrollingInterest: components.redeemableNoncontrollingInterest,
    shares: entry.shareEvidence,
    eps: entry.epsEvidence,
  })
  const validation = checkBridge(entry, bridge)
  const validationFailures = [...sourceErrors, ...validation.failed]
  let decision = 'candidate-incomplete'
  if (validationFailures.length) decision = 'candidate-validation-failed'
  else if (bridge.status === 'complete' && bridge.pointEstimateReady) decision = 'candidate-point-estimate-ready'
  else if (bridge.status === 'book-complete-tangible-pending') decision = 'candidate-book-complete-tangible-pending'

  const publicComparisons = listingSymbols.map((symbol) => {
    const file = 'public/data/' + symbol.replace(':', '-') + '.json'
    const record = readJson(file)
    const ttm = record.financials?.ttm?.[0] ?? null
    const annual = record.financials?.annual?.find((row) => row.date === '2025-12') ?? null
    return {
      symbol,
      file,
      sha256: sha256(file),
      usedAsEvidence: false,
      publicAsOf: record.as_of ?? null,
      publicCurrency: record.currency ?? null,
      publicPerShareCurrency: record.per_share_currency ?? null,
      publicTtmPeriod: ttm?.date ?? null,
      publicTtmBookValuePerShare: ttm?.book_value_per_share ?? null,
      publicTtmEps: ttm?.eps_without_nri ?? null,
      publicLatestAnnualPeriod: annual?.date ?? null,
      publicLatestAnnualBookValuePerShare: annual?.book_value_per_share ?? null,
      publicLatestAnnualEps: annual?.eps_without_nri ?? null,
      note: 'Public per-share fields are latest TTM coverage (' + ttm?.book_value_per_share + ' book and ' + ttm?.eps_without_nri + ' EPS at ' + ttm?.date + ') quoted in ' + (record.per_share_currency ?? 'reporting currency') + ' for this listing; read-only comparison, not FY2025 B2 evidence. The candidate uses the FY2025 CNY annual report.',
    }
  })
  const publicComparison = publicComparisons.find((item) => item.symbol === entry.symbol) ?? publicComparisons[0]
  const allVerified = b1Entries.length === listingSymbols.length && b1Entries.every((item) => item?.decision === 'verified-route')
  const allResidual = b1Entries.length === listingSymbols.length && b1Entries.every((item) => item?.route === 'residual-income')
  return {
    symbol: entry.symbol,
    name: primaryListing.name,
    market: primaryListing.market,
    issuerKey: entry.issuerKey,
    issuer: entry.issuer,
    listingRole: primaryListing.listingRole,
    listings: inventoryListings.map((listing) => ({ symbol: listing.symbol, name: listing.name, market: listing.market, listingRole: listing.listingRole })),
    listingSymbols,
    usedForPublication: false,
    periodEnd: entry.periodEnd,
    currency: entry.currency,
    sourceReview: {
      status: entry.reviewStatus,
      reviewedAt: entry.reviewedAt,
      filing: { form: entry.form, announcementId: entry.announcementId, filedAt: entry.filedAt, url: entry.url, pdfSha256: entry.pdfSha256, periodEnd: entry.periodEnd, pageCount: entry.pageCount },
      sourceCount: entry.sources.length,
      listingCount: listingSymbols.length,
      listingSymbols,
      allSourcesValidated: sourceErrors.length === 0,
      b1RecordId: entry.b1RecordId,
      b1Decision: allVerified ? 'verified-route' : 'not-all-verified',
      b1Route: allResidual ? 'residual-income' : 'not-all-residual-income',
      b1ListingDecisions,
    },
    componentMapping: {
      preferredStockBasis: components.preferredStock.basis,
      preferredStockStatus: components.preferredStock.status,
      preferredStockComposition: components.preferredStock.composition,
      goodwillScope: components.goodwill.scope,
      goodwillStatus: components.goodwill.status,
      intangibleScope: components.intangibles.scope,
      intangiblesStatus: components.intangibles.status,
      landUseRightsScope: components.landUseRights?.scope ?? null,
      nciStatus: components.noncontrollingInterest.status,
      nciOtherEquityInstruments: components.noncontrollingInterest.otherEquityInstruments ?? null,
      nciOtherEquityInstrumentsStatus: components.noncontrollingInterest.otherEquityInstrumentsStatus ?? null,
      nciResidualAfterOtherEquityInstruments: components.noncontrollingInterest.residualAfterOtherEquityInstruments ?? null,
    },
    treasuryShares: entry.treasuryShares,
    separatelyPresentedLandUseRights: components.landUseRights ?? null,
    epsEvidence: entry.epsEvidence,
    publicComparison,
    publicComparisons,
    b2Bridge: bridge,
    validationChecks: validation.checks,
    decision,
    resolved: decision === 'candidate-point-estimate-ready',
    validationFailures,
    gapReasons: bridge.reasons,
  }
}
export function buildNonUsB2PilotsStage13Shadow () {
  const inventory = readJson(NONUS24_INVENTORY)
  const b1Evidence = readJson(NONUS_B1_EVIDENCE)
  const b1Shadow = readJson(NONUS_B1_SHADOW)
  const publicV4 = readJson(PUBLIC_V4)
  const publish = readJson(PUBLIC_PUBLISH)
  const priorStage = readJson(PRIOR_STAGE)
  if (publish.batch !== SHADOW_BATCH) throw new Error('public batch differs from the reviewed batch')
  const evidenceInputs = NONUS_B2_STAGE13_EVIDENCE.map((file) => ({ file, data: readJson(file), sha256: sha256(file) }))
  if (evidenceInputs.length !== 13) throw new Error('stage 13 must contain exactly thirteen issuer evidence files')
  if (evidenceInputs.some((item) => item.data.entries.length !== 1)) throw new Error('each stage 13 evidence file must contain one issuer entry')
  const entries = evidenceInputs.map((item) => {
    const entry = item.data.entries[0]
    const inventoryListings = entry.listingSymbols.map((symbol) => inventory.listings.find((listing) => listing.symbol === symbol))
    if (inventoryListings.some((listing) => !listing)) throw new Error('pilot listing is outside the 24-listing inventory: ' + entry.symbol)
    const b1Record = b1Evidence.records.find((record) => record.id === entry.b1RecordId)
    const b1Entries = entry.listingSymbols.map((symbol) => b1Shadow.entries.find((listing) => listing.symbol === symbol))
    if (!b1Record) throw new Error('pilot B1 issuer record is missing: ' + entry.symbol)
    if (b1Entries.some((listing) => !listing)) throw new Error('pilot B1 shadow entry is missing: ' + entry.symbol)
    return resolveEntry(entry, inventoryListings, b1Record, b1Entries)
  })
  const allPilotSymbols = entries.flatMap((entry) => entry.listingSymbols)
  if (new Set(allPilotSymbols).size !== allPilotSymbols.length) throw new Error('duplicate listing coverage in the batch')
  const b2Listings = inventory.listings.filter((listing) => listing.b2?.applicable !== false)
  const b2IssuerKeys = [...new Set(b2Listings.map((listing) => listing.issuerKey))]
  const pilotListingSymbols = new Set(allPilotSymbols)
  const pilotIssuerKeys = new Set(entries.map((entry) => entry.issuerKey))
  const pointReadyEntries = entries.filter((entry) => entry.decision === 'candidate-point-estimate-ready')
  const pendingTangibleEntries = entries.filter((entry) => entry.decision === 'candidate-book-complete-tangible-pending')
  const pointReadyIssuers = new Set(pointReadyEntries.map((entry) => entry.issuerKey))
  const pendingTangibleIssuers = new Set(pendingTangibleEntries.map((entry) => entry.issuerKey))
  const pointReadyListings = pointReadyEntries.reduce((sum, entry) => sum + entry.listingSymbols.length, 0)
  const pendingTangibleListings = pendingTangibleEntries.reduce((sum, entry) => sum + entry.listingSymbols.length, 0)
  const scope = {
    pilotIssuers: pilotIssuerKeys.size,
    pilotListings: pilotListingSymbols.size,
    b2ApplicableListingsIn24: b2Listings.length,
    b2ApplicableIssuersIn24: b2IssuerKeys.length,
    baselineContractReadyListings: b2Listings.filter((listing) => listing.b2?.contractReady === true).length,
    candidatePointEstimateReadyListings: pointReadyListings,
    candidatePointEstimateReadyIssuers: pointReadyIssuers.size,
    bookCompleteTangiblePendingListings: pendingTangibleListings,
    bookCompleteTangiblePendingIssuers: pendingTangibleIssuers.size,
    unpilotedB2ApplicableListings: b2Listings.length - pilotListingSymbols.size,
    unpilotedB2ApplicableIssuers: b2IssuerKeys.length - pilotIssuerKeys.size,
    b2ApplicableListingsWithoutPointEstimateReady: b2Listings.length - pointReadyListings,
    b2ApplicableIssuersWithoutPointEstimateReady: b2IssuerKeys.length - pointReadyIssuers.size,
  }
  const counts = {
    names: entries.length,
    listings: pilotListingSymbols.size,
    sourceReviewed: entries.filter((entry) => entry.sourceReview.allSourcesValidated).length,
    complete: entries.filter((entry) => entry.b2Bridge.status === 'complete').length,
    completeWithDateDisclosure: entries.filter((entry) => entry.b2Bridge.status === 'complete-with-date-disclosure').length,
    bookCompleteTangiblePending: entries.filter((entry) => entry.b2Bridge.status === 'book-complete-tangible-pending').length,
    incomplete: entries.filter((entry) => entry.b2Bridge.status === 'incomplete').length,
    pointEstimateReady: entries.filter((entry) => entry.b2Bridge.pointEstimateReady).length,
  }
  const gapSummary = [...new Set(entries.flatMap((entry) => entry.gapReasons.length ? [entry.symbol + ': ' + entry.gapReasons.join(', ')] : []))]
  const publicSources = [...new Set(entries.flatMap((entry) => entry.publicComparisons.map((comparison) => comparison.file)))]
  return {
    schemaVersion: 1,
    role: 'valueprobe-v4-priority-nonus-b2-pilots-stage13-shadow',
    generatedAt: AS_OF,
    status: 'candidate-shadow-only',
    candidateOnly: true,
    writesPublicArtifact: false,
    publicValuesChanged: false,
    policyHashAtReview: SHADOW_POLICY_HASH,
    publicBatchAtReview: SHADOW_BATCH,
    publicFingerprintAtReview: {
      publishBatch: publish.batch,
      coverage: { valued: publicV4.coverage?.valued, refused: publicV4.coverage?.refused, knownFactIssueWithheld: publicV4.coverage?.reasons?.KNOWN_FACT_ISSUE_WITHHELD },
    },
    scope,
    counts,
    relatedBaselineInventory: {
      file: NONUS24_INVENTORY,
      sha256: sha256(NONUS24_INVENTORY),
      baselineB2: { applicableListings: b2Listings.length, applicableIssuers: b2IssuerKeys.length, contractReadyListings: scope.baselineContractReadyListings },
    },
    priorStage: {
      file: PRIOR_STAGE,
      sha256: sha256(PRIOR_STAGE),
      counts: priorStage.counts,
      retainedAsHistoricalStage: true,
    },
    gapSummary,
    entries,
    notes: [
      'Stage 13 current non-US B2 batch covers all B2-applicable non-US issuers: 13 issuers and 21 listings, including the five A-share-only issuers and the Agricultural Bank, Bank of Communications, ICBC, Bank of China, China Construction Bank, China Life, China Pacific Insurance and Ping An A/H issuers. The final addition, Ping An, uses one issuer-level annual report covering HKSE:02318 and SHSE:601318. No public artifact, policy hash, withholding or signal state is changed.',
      'Ping An Bank remains candidate point-estimate-ready. Minsheng Bank, Industrial Bank, Pudong Bank, China Merchants Bank, Agricultural Bank, Bank of Communications, ICBC, Bank of China, China Construction Bank, China Life, China Pacific Insurance and Ping An are book-complete-tangible-pending because the NCI share of goodwill and/or intangibles is not disclosed. China Life has no reported goodwill and no other equity instruments, so its only bridge gap is INTANGIBLES_NCI_ALLOCATION_UNVERIFIED.',
      'Agricultural Bank NCI of CNY 6,189m includes ordinary and other equity instruments; BOCOM NCI of CNY 11,050m includes CNY 8,350m ordinary NCI and CNY 2,700m NCI other equity instruments. Their NCI shares of goodwill and intangibles are not disclosed.',
      'ICBC NCI of CNY 27,765m includes CNY 7,000m of other equity instruments issued by subsidiaries in 2025; the annual report does not present a complete ordinary/other NCI split. Its CNY 384,657m other equity instruments are all parent prior claims. Goodwill is CNY 18,862m and intangibles are CNY 24,749m at group; NCI shares are not disclosed.',
      'Bank of China NCI of CNY 144,080m includes CNY 105,010m for BOC Hong Kong (Group), CNY 16,294m for BOC Group Investment, CNY 11,092m for Tai Fung Bank and CNY 11,684m other; no ordinary/other split is presented. Its CNY 369,953m other equity instruments are all parent prior claims. Goodwill is CNY 2,757m and intangibles CNY 32,352m at group; NCI shares are not disclosed.',
      'China Construction Bank NCI of CNY 22,666m is described in note 13 as not material; no NCI share of goodwill or intangibles is disclosed. Its CNY 199,977m other equity instruments are all parent prior claims. Reported intangibles are CNY 5,611m at group and CNY 4,565m at the bank. Separately presented land-use rights of CNY 11,548m at group and CNY 11,036m at the bank are recorded as a memo item and are not mapped into the intangibles slot; whether they belong in tangible-equity deductions is an open policy question.',
      'China Life presents no goodwill and no other equity instruments in either the consolidated or company balance sheets. NCI is CNY 13,188m and intangibles are CNY 8,090m at group versus CNY 6,768m at the company. No NCI share of intangibles is disclosed. Issued ordinary shares are exactly 28,264,705,000; note 26 shows only a rounded A/H split (20,824m and 7,441m).',
      'China Pacific Insurance presents no parent other equity instruments, but NCI of CNY 32,081m includes CNY 20,134m of perpetual bonds issued by CPIC Life; the residual NCI after that reported other-equity-instrument balance is CNY 11,947m. Goodwill is CNY 1,357m at group and nil at the parent; consolidated intangibles are CNY 7,257m versus CNY 274m at the parent; no NCI share is disclosed. Shares are 9,620,341,455 (A 6,845,041,455; H 2,775,300,000). The HKD 15,556m zero-coupon H-share convertible bonds could convert into 398,463,114 H shares; none converted in 2025, and basic EPS 5.56 versus diluted EPS 5.54 are both recorded.',
      'Ping An presents no parent other equity instruments. NCI of CNY 415,569m includes perpetual bonds of Ping An Life, Ping An Finance Lease and Ping An Securities; note 41 describes their NCI as mainly perpetual bonds but does not quantify a complete aggregate balance, while the 2025 equity statement shows CNY 39,816m from subsidiaries issuing/redeeming other equity instruments within NCI. Goodwill is CNY 38,130m at group and nil at the parent; intangibles are CNY 22,196m at group and CNY 6m at the parent; no NCI share of either is disclosed. Shares are 18,107,641,995 (A 10,660,065,083; H 7,447,576,912) after cancelling 102,592,612 repurchased A shares. Basic EPS is 7.68 and diluted EPS is 7.44; the USD 3.5bn 2024 and HKD 11.765bn 2025 convertible bonds are anti-dilutive and excluded from diluted EPS, with combined potential H shares of 892,793,807.',
      'Each A-share annual report is shared issuer-level evidence for both its A and H listings. Public A-share CNY and H-share HKD per-share fields are read-only comparisons and are not used as B2 evidence.',
      'The bridge preferredStock slot carries parent prior claims only; the treatment of intangible assets and any non-US CAS mapping require policy review before any activation.',
      'US RNR remains open after the 2025 10-K Notes 3, 4, 10 and 16 showed no goodwill/intangibles allocation to redeemable NCI holders; no zero or parent-scope inference was made.',
      'The 24-listing inventory remains the pre-B2 baseline and is not rewritten by this batch.',
    ],
    sources: [
      ...evidenceInputs.map((item) => ({ file: item.file, sha256: item.sha256 })),
      { file: NONUS24_INVENTORY, sha256: sha256(NONUS24_INVENTORY) },
      { file: NONUS_B1_EVIDENCE, sha256: sha256(NONUS_B1_EVIDENCE) },
      { file: NONUS_B1_SHADOW, sha256: sha256(NONUS_B1_SHADOW) },
      { file: PRIOR_STAGE, sha256: sha256(PRIOR_STAGE) },
      ...publicSources.map((file) => ({ file, sha256: sha256(file) })),
      { file: PUBLIC_V4, sha256: sha256(PUBLIC_V4) },
      { file: PUBLIC_PUBLISH, sha256: sha256(PUBLIC_PUBLISH) },
    ],
  }
}
if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('scripts/research/v4-priority-nonus-b2-pilots-stage13-shadow.mjs')) {
  const check = process.argv.includes('--check')
  const output = JSON.stringify(buildNonUsB2PilotsStage13Shadow(), null, 2) + '\n'
  if (check) {
    const existing = fs.readFileSync(NONUS_B2_STAGE13_OUT, 'utf8')
    if (existing !== output) {
      console.error('non-US B2 stage 13 shadow ledger is out of date: ' + NONUS_B2_STAGE13_OUT)
      process.exit(1)
    }
    console.log('non-US B2 stage 13 shadow ledger matches ' + NONUS_B2_STAGE13_OUT)
  } else {
    fs.writeFileSync(NONUS_B2_STAGE13_OUT, output)
    console.log('wrote ' + NONUS_B2_STAGE13_OUT)
  }
}