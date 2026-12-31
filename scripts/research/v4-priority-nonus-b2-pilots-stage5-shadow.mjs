// Current non-US B2 pilot batch (stage 5). It keeps Ping An Bank, Minsheng
// Bank, Industrial Bank and Pudong Bank and adds China Merchants Bank using
// original CNINFO annual-report evidence. Candidate-only; never imports or
// changes the public policy path.
import fs from 'node:fs'
import crypto from 'node:crypto'
import { SHADOW_BATCH, SHADOW_POLICY_HASH } from './v4-b1-b2-shadow.mjs'
import { buildEquityBridge } from '../../src/lib/equityBridge.js'

export const NONUS_B2_STAGE5_OUT = 'docs/evidence/v4-priority-nonus-b2-pilots-stage5-shadow-2026-12-31.json'
export const NONUS_B2_STAGE5_EVIDENCE = [
  'scripts/research/v4-evidence/priority-nonus-b2-pilot-ping-an-bank-2026-12-31.json',
  'scripts/research/v4-evidence/priority-nonus-b2-pilot-minsheng-bank-2026-12-31.json',
  'scripts/research/v4-evidence/priority-nonus-b2-pilot-xingye-bank-2026-12-31.json',
  'scripts/research/v4-evidence/priority-nonus-b2-pilot-pudong-bank-2026-12-31.json',
  'scripts/research/v4-evidence/priority-nonus-b2-pilot-cmb-2026-12-31.json',
]
const NONUS24_INVENTORY = 'docs/evidence/v4-priority-nonus24-b1-b2-gap-inventory-2026-12-31.json'
const NONUS_B1_EVIDENCE = 'scripts/research/v4-evidence/priority-nonus-b1-issuer-route-evidence-2026-12-31.json'
const NONUS_B1_SHADOW = 'docs/evidence/v4-priority-nonus24-b1-shadow-2026-12-31.json'
const PRIOR_STAGE = 'docs/evidence/v4-priority-nonus-b2-pilots-stage4-shadow-2026-12-31.json'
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
    preferredStock: same(bridge.preferredStock, expected.expectedPreferredStock),
    preferredShares: same(components.preferredStock.composition?.find((item) => item.name === '优先股')?.value, expected.expectedPreferredShares),
    perpetualBonds: same(components.preferredStock.composition?.find((item) => item.name === '永续债')?.value, expected.expectedPerpetualBonds),
    parentCommonEquity: same(bridge.parentCommonEquity, expected.expectedParentCommonEquity),
    goodwillComponent: same(components.goodwill.value, expected.expectedGoodwill),
    goodwillDeduction: same(bridge.goodwillDeduction, expectedGoodwillDeduction),
    intangiblesComponent: same(components.intangibles.value, expected.expectedIntangibles),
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
function resolveEntry (entry, inventoryListing, b1Record, b1Entry, publicV4, publicRecord) {
  const publicFile = 'public/data/' + entry.symbol.replace(':', '-') + '.json'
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
  if (JSON.stringify(entry.listingSymbols) !== JSON.stringify(b1Record.symbols)) sourceErrors.push('B1_LISTING_SYMBOLS_MISMATCH')
  if (entry.announcementId !== b1Record.sources[0].announcementId || entry.url !== b1Record.sources[0].url || entry.pdfSha256 !== b1Record.sources[0].pdfSha256 || entry.filedAt !== b1Record.sources[0].filedAt) sourceErrors.push('B1_SOURCE_DOCUMENT_MISMATCH')
  if (b1Entry.decision !== 'verified-route' || b1Entry.route !== 'residual-income') sourceErrors.push('B1_ROUTE_NOT_VERIFIED_RESIDUAL_INCOME')
  if (inventoryListing.issuerKey !== entry.issuerKey || inventoryListing.b2?.applicable !== true) sourceErrors.push('INVENTORY_B2_SCOPE_MISMATCH')
  if (inventoryListing.baseline?.valuationPath !== 'residual-income') sourceErrors.push('INVENTORY_VALUATION_PATH_MISMATCH')
  if (entry.reviewedAt !== AS_OF || entry.reviewStatus !== 'candidate-primary-source-reviewed') sourceErrors.push('EVIDENCE_REVIEW_STATUS_MISMATCH')
  if (entry.filedAt > AS_OF) sourceErrors.push('EVIDENCE_FILED_AFTER_REVIEW')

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
  const ttm = publicRecord.financials?.ttm?.[0] ?? null
  const annual = publicRecord.financials?.annual?.find((row) => row.date === '2025-12') ?? null
  const publicComparison = {
    file: publicFile,
    sha256: sha256(publicFile),
    usedAsEvidence: false,
    publicAsOf: publicRecord.as_of ?? null,
    publicTtmPeriod: ttm?.date ?? null,
    publicTtmBookValuePerShare: ttm?.book_value_per_share ?? null,
    publicTtmEps: ttm?.eps_without_nri ?? null,
    publicLatestAnnualPeriod: annual?.date ?? null,
    publicLatestAnnualBookValuePerShare: annual?.book_value_per_share ?? null,
    publicLatestAnnualEps: annual?.eps_without_nri ?? null,
    note: 'Public per-share fields are latest TTM coverage (' + ttm?.book_value_per_share + ' book and ' + ttm?.eps_without_nri + ' EPS at ' + ttm?.date + ') and are read-only comparison, not FY2025 B2 evidence. The candidate uses the FY2025 annual report.',
  }
  return {
    symbol: entry.symbol,
    name: inventoryListing.name,
    market: inventoryListing.market,
    issuerKey: entry.issuerKey,
    issuer: entry.issuer,
    listingRole: inventoryListing.listingRole,
    listingSymbols: entry.listingSymbols,
    usedForPublication: false,
    periodEnd: entry.periodEnd,
    currency: entry.currency,
    sourceReview: {
      status: entry.reviewStatus,
      reviewedAt: entry.reviewedAt,
      filing: { form: entry.form, announcementId: entry.announcementId, filedAt: entry.filedAt, url: entry.url, pdfSha256: entry.pdfSha256, periodEnd: entry.periodEnd, pageCount: entry.pageCount },
      sourceCount: entry.sources.length,
      allSourcesValidated: sourceErrors.length === 0,
      b1RecordId: entry.b1RecordId,
      b1Decision: b1Entry.decision,
      b1Route: b1Entry.route,
    },
    componentMapping: {
      preferredStockBasis: components.preferredStock.basis,
      preferredStockComposition: components.preferredStock.composition,
      goodwillScope: components.goodwill.scope,
      intangibleScope: components.intangibles.scope,
      nciStatus: components.noncontrollingInterest.status,
    },
    treasuryShares: entry.treasuryShares,
    epsEvidence: entry.epsEvidence,
    publicComparison,
    b2Bridge: bridge,
    validationChecks: validation.checks,
    decision,
    resolved: decision === 'candidate-point-estimate-ready',
    validationFailures,
    gapReasons: bridge.reasons,
  }
}

export function buildNonUsB2PilotsStage5Shadow () {
  const inventory = readJson(NONUS24_INVENTORY)
  const b1Evidence = readJson(NONUS_B1_EVIDENCE)
  const b1Shadow = readJson(NONUS_B1_SHADOW)
  const publicV4 = readJson(PUBLIC_V4)
  const publish = readJson(PUBLIC_PUBLISH)
  const priorStage = readJson(PRIOR_STAGE)
  if (publish.batch !== SHADOW_BATCH) throw new Error('public batch differs from the reviewed batch')
  const evidenceInputs = NONUS_B2_STAGE5_EVIDENCE.map((file) => ({ file, data: readJson(file), sha256: sha256(file) }))
  if (evidenceInputs.length !== 5) throw new Error('stage 5 must contain exactly five issuer evidence files')
  if (evidenceInputs.some((item) => item.data.entries.length !== 1)) throw new Error('each stage 5 evidence file must contain one issuer entry')
  const entries = evidenceInputs.map((item) => {
    const entry = item.data.entries[0]
    const inventoryListing = inventory.listings.find((listing) => listing.symbol === entry.symbol)
    const b1Record = b1Evidence.records.find((record) => record.id === entry.b1RecordId)
    const b1Entry = b1Shadow.entries.find((item) => item.symbol === entry.symbol)
    const publicRecord = readJson('public/data/' + entry.symbol.replace(':', '-') + '.json')
    if (!inventoryListing) throw new Error('pilot listing is outside the 24-listing inventory: ' + entry.symbol)
    if (!b1Record) throw new Error('pilot B1 issuer record is missing: ' + entry.symbol)
    if (!b1Entry) throw new Error('pilot B1 shadow entry is missing: ' + entry.symbol)
    return resolveEntry(entry, inventoryListing, b1Record, b1Entry, publicV4, publicRecord)
  })
  const b2Listings = inventory.listings.filter((listing) => listing.b2?.applicable !== false)
  const b2IssuerKeys = [...new Set(b2Listings.map((listing) => listing.issuerKey))]
  const pilotListingSymbols = new Set(entries.map((entry) => entry.symbol))
  const pilotIssuerKeys = new Set(entries.map((entry) => entry.issuerKey))
  const pointReadyEntries = entries.filter((entry) => entry.decision === 'candidate-point-estimate-ready')
  const pendingTangibleEntries = entries.filter((entry) => entry.decision === 'candidate-book-complete-tangible-pending')
  const pointReadyIssuers = new Set(pointReadyEntries.map((entry) => entry.issuerKey))
  const pendingTangibleIssuers = new Set(pendingTangibleEntries.map((entry) => entry.issuerKey))
  const scope = {
    pilotIssuers: pilotIssuerKeys.size,
    pilotListings: pilotListingSymbols.size,
    b2ApplicableListingsIn24: b2Listings.length,
    b2ApplicableIssuersIn24: b2IssuerKeys.length,
    baselineContractReadyListings: b2Listings.filter((listing) => listing.b2?.contractReady === true).length,
    candidatePointEstimateReadyListings: pointReadyEntries.length,
    candidatePointEstimateReadyIssuers: pointReadyIssuers.size,
    bookCompleteTangiblePendingListings: pendingTangibleEntries.length,
    bookCompleteTangiblePendingIssuers: pendingTangibleIssuers.size,
    unpilotedB2ApplicableListings: b2Listings.length - pilotListingSymbols.size,
    unpilotedB2ApplicableIssuers: b2IssuerKeys.length - pilotIssuerKeys.size,
    b2ApplicableListingsWithoutPointEstimateReady: b2Listings.length - pointReadyEntries.length,
    b2ApplicableIssuersWithoutPointEstimateReady: b2IssuerKeys.length - pointReadyIssuers.size,
  }
  const counts = {
    names: entries.length,
    sourceReviewed: entries.filter((entry) => entry.sourceReview.allSourcesValidated).length,
    complete: entries.filter((entry) => entry.b2Bridge.status === 'complete').length,
    completeWithDateDisclosure: entries.filter((entry) => entry.b2Bridge.status === 'complete-with-date-disclosure').length,
    bookCompleteTangiblePending: entries.filter((entry) => entry.b2Bridge.status === 'book-complete-tangible-pending').length,
    incomplete: entries.filter((entry) => entry.b2Bridge.status === 'incomplete').length,
    pointEstimateReady: entries.filter((entry) => entry.b2Bridge.pointEstimateReady).length,
  }
  const gapSummary = [...new Set(entries.flatMap((entry) => entry.gapReasons.length ? [entry.symbol + ': ' + entry.gapReasons.join(', ')] : []))]
  const publicSources = [...new Set(entries.map((entry) => entry.publicComparison.file))]
  return {
    schemaVersion: 1,
    role: 'valueprobe-v4-priority-nonus-b2-pilots-stage5-shadow',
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
      'Stage 5 current non-US B2 batch keeps Ping An Bank, Minsheng Bank, Industrial Bank and Pudong Bank and adds China Merchants Bank (CMB). All five use original FY2025 CNINFO annual reports; no public artifact, policy hash, withholding or signal state is changed.',
      'Ping An Bank remains candidate point-estimate-ready. Minsheng Bank is book-complete-tangible-pending with the NCI intangible-allocation gap; its CNY 208m goodwill is parent-scope from the wholly-owned Minsheng Shangyin International.',
      'Industrial Bank is book-complete-tangible-pending: only CNY 80,000m perpetual bonds are treated as prior claims; the CNY 2,612m convertible-bond equity component stays in common equity, matching the bank reported common equity and basic EPS. Its goodwill and intangibles NCI shares are not disclosed.',
      'Pudong Bank is book-complete-tangible-pending: all CNY 79,919m other equity instruments are prior claims. Goodwill from the 97.33%-held Shanghai Trust and intangibles at group and parent levels remain pending NCI allocation.',
      'China Merchants Bank is book-complete-tangible-pending: all CNY 177,457m other equity instruments (preference shares CNY 27,468m and perpetual bonds CNY 149,989m) are prior claims. Goodwill of CNY 9,954m from China Merchants Wing Lung Bank, China Merchants Fund and CMB Network Technology, and intangibles of CNY 6,000m at group versus CNY 5,043m at the bank, remain pending NCI allocation. The bank states there are no subsidiaries with important NCI, but CNY 8,024m aggregate NCI is not zero.',
      'The bridge preferredStock slot carries prior claims only; the treatment of intangible assets and any non-US CAS mapping require policy review before any activation.',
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

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('scripts/research/v4-priority-nonus-b2-pilots-stage5-shadow.mjs')) {
  const check = process.argv.includes('--check')
  const output = JSON.stringify(buildNonUsB2PilotsStage5Shadow(), null, 2) + '\n'
  if (check) {
    const existing = fs.readFileSync(NONUS_B2_STAGE5_OUT, 'utf8')
    if (existing !== output) {
      console.error('non-US B2 stage 5 shadow ledger is out of date: ' + NONUS_B2_STAGE5_OUT)
      process.exit(1)
    }
    console.log('non-US B2 stage 5 shadow ledger matches ' + NONUS_B2_STAGE5_OUT)
  } else {
    fs.writeFileSync(NONUS_B2_STAGE5_OUT, output)
    console.log('wrote ' + NONUS_B2_STAGE5_OUT)
  }
}