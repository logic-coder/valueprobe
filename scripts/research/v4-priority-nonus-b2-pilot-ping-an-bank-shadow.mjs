// Candidate non-US B2 source pilot for the first residual-income issuer.
// This script maps an original CNINFO annual report into the existing B2
// bridge without importing or activating any public policy path.
import fs from 'node:fs'
import crypto from 'node:crypto'
import { SHADOW_BATCH, SHADOW_POLICY_HASH } from './v4-b1-b2-shadow.mjs'
import { buildEquityBridge } from '../../src/lib/equityBridge.js'

export const NONUS_B2_PILOT_OUT = 'docs/evidence/v4-priority-nonus-b2-pilot-ping-an-bank-shadow-2026-12-31.json'
export const NONUS_B2_PILOT_EVIDENCE = 'scripts/research/v4-evidence/priority-nonus-b2-pilot-ping-an-bank-2026-12-31.json'
const NONUS24_INVENTORY = 'docs/evidence/v4-priority-nonus24-b1-b2-gap-inventory-2026-12-31.json'
const NONUS_B1_EVIDENCE = 'scripts/research/v4-evidence/priority-nonus-b1-issuer-route-evidence-2026-12-31.json'
const NONUS_B1_SHADOW = 'docs/evidence/v4-priority-nonus24-b1-shadow-2026-12-31.json'
const PUBLIC_RECORD = 'public/data/SZSE-000001.json'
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

function checkBridge (entry, bridge, sourceErrors) {
  const expected = entry.validation
  const checks = {
    parentEquity: same(bridge.parentEquity, expected.expectedParentEquity),
    totalEquity: same(bridge.totalEquity, expected.expectedTotalEquity),
    noncontrollingInterest: same(bridge.noncontrollingInterest, expected.expectedNoncontrollingInterest),
    preferredStock: same(bridge.preferredStock, expected.expectedPreferredStock),
    parentCommonEquity: same(bridge.parentCommonEquity, expected.expectedParentCommonEquity),
    goodwillDeduction: same(bridge.goodwillDeduction, expected.expectedGoodwill),
    intangibleDeduction: same(bridge.intangibleDeduction, expected.expectedIntangibles),
    parentTangibleCommonEquity: same(bridge.parentTangibleCommonEquity, expected.expectedParentTangibleCommonEquity),
    periodEndShares: same(bridge.shares?.count, expected.expectedPeriodEndShares),
    weightedAverageBasicShares: same(bridge.eps?.weightedAverageBasicShares, expected.expectedWeightedAverageShares),
    weightedAverageDilutedShares: same(bridge.eps?.weightedAverageDilutedShares, expected.expectedWeightedAverageShares),
    commonNetIncome: same(bridge.eps?.commonNetIncome, expected.expectedCommonNetIncome),
    epsReconciled: bridge.eps?.status === 'reconciled',
    reconciliationReconciled: bridge.reconciliation?.status === 'reconciled',
    bridgeComplete: bridge.status === 'complete',
    pointEstimateReady: bridge.pointEstimateReady === true,
    commonBookPerShareRounded: bridge.parentCommonBookPerShare !== null && Math.round(bridge.parentCommonBookPerShare * 100) / 100 === expected.reportedCommonBookPerShare,
  }
  const failed = Object.entries(checks).filter(([, passed]) => !passed).map(([name]) => 'VALIDATION_FAILED:' + name)
  return { checks, failed: [...new Set([...sourceErrors, ...failed, ...bridge.reasons])] }
}

export function buildNonUsB2PilotPingAnBankShadow () {
  const evidence = readJson(NONUS_B2_PILOT_EVIDENCE)
  const inventory = readJson(NONUS24_INVENTORY)
  const b1Evidence = readJson(NONUS_B1_EVIDENCE)
  const b1Shadow = readJson(NONUS_B1_SHADOW)
  const publicRecord = readJson(PUBLIC_RECORD)
  const publicV4 = readJson(PUBLIC_V4)
  const publish = readJson(PUBLIC_PUBLISH)
  if (evidence.entries.length !== 1) throw new Error('pilot evidence must contain exactly one issuer entry')
  if (publish.batch !== SHADOW_BATCH) throw new Error('public batch differs from the reviewed batch')
  const entry = evidence.entries[0]
  const inventoryListing = inventory.listings.find((listing) => listing.symbol === entry.symbol)
  const b1Record = b1Evidence.records.find((record) => record.id === entry.b1RecordId)
  const b1Entry = b1Shadow.entries.find((item) => item.symbol === entry.symbol)
  if (!inventoryListing) throw new Error('pilot listing is outside the 24-listing inventory')
  if (!b1Record) throw new Error('pilot B1 issuer record is missing')
  if (!b1Entry) throw new Error('pilot B1 shadow entry is missing')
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

  const componentSources = entry.components
  const bridge = buildEquityBridge({
    periodEnd: entry.periodEnd,
    decisionDate: AS_OF,
    currency: entry.currency,
    issuer: entry.issuer,
    symbol: entry.symbol,
    parentEquity: componentSources.parentEquity,
    totalEquity: componentSources.totalEquity,
    noncontrollingInterest: componentSources.noncontrollingInterest,
    preferredStock: componentSources.preferredStock,
    goodwill: componentSources.goodwill,
    intangibles: componentSources.intangibles,
    redeemableNoncontrollingInterest: componentSources.redeemableNoncontrollingInterest,
    shares: entry.shareEvidence,
    eps: entry.epsEvidence,
  })
  const checks = checkBridge(entry, bridge, sourceErrors)
  const resolved = checks.failed.length === 0
  const ttm = publicRecord.financials?.ttm?.[0] ?? null
  const annual2025 = publicRecord.financials?.annual?.find((row) => row.date === '2025-12') ?? null
  const publicComparison = {
    file: PUBLIC_RECORD,
    sha256: sha256(PUBLIC_RECORD),
    usedAsEvidence: false,
    publicAsOf: publicRecord.as_of ?? null,
    publicTtmPeriod: ttm?.date ?? null,
    publicTtmBookValuePerShare: ttm?.book_value_per_share ?? null,
    publicTtmEps: ttm?.eps_without_nri ?? null,
    publicLatestAnnualPeriod: annual2025?.date ?? null,
    publicLatestAnnualBookValuePerShare: annual2025?.book_value_per_share ?? null,
    publicLatestAnnualEps: annual2025?.eps_without_nri ?? null,
    note: 'Public per-share fields are latest TTM coverage (book 24.56 and EPS 2.14 at 2026-09) and are read-only comparison, not FY2025 B2 evidence. The candidate uses the FY2025 annual report (reported book per share 23.25 and EPS 2.07).',
  }
  const b2Listings = inventory.listings.filter((listing) => listing.b2?.applicable !== false)
  const b2IssuerKeys = [...new Set(b2Listings.map((listing) => listing.issuerKey))]
  const candidateListings = resolved ? 1 : 0
  const candidateIssuers = resolved ? 1 : 0
  const scope = {
    pilotIssuers: 1,
    pilotListings: 1,
    b2ApplicableListingsIn24: b2Listings.length,
    b2ApplicableIssuersIn24: b2IssuerKeys.length,
    baselineContractReadyListings: b2Listings.filter((listing) => listing.b2?.contractReady === true).length,
    candidatePointEstimateReadyListings: candidateListings,
    candidatePointEstimateReadyIssuers: candidateIssuers,
    remainingB2ApplicableListings: b2Listings.length - candidateListings,
    remainingB2ApplicableIssuers: b2IssuerKeys.length - candidateIssuers,
  }
  const entries = [{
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
      parentEquity: 'Total shareholders equity CNY 551,184m; no separate NCI line.',
      preferredStock: 'All other equity instruments: preference shares CNY 19,953m plus perpetual capital bonds CNY 80,000m; mapped to the bridge prior-claim slot because the bank deducts both in common equity and EPS.',
      noncontrollingInterest: 'Reported absent; consolidated shareholders equity equals parent equity.',
      goodwill: 'Consolidated goodwill CNY 7,568m; parent scope because no NCI.',
      intangibles: 'Consolidated intangible assets CNY 5,760m; parent scope because no NCI.',
    },
    treasuryShares: entry.treasuryShares,
    epsEvidence: entry.epsEvidence,
    publicComparison,
    b1Decision: b1Entry.decision,
    b2Bridge: bridge,
    validationChecks: checks.checks,
    decision: resolved ? 'candidate-point-estimate-ready' : 'candidate-pending',
    resolved,
    reasons: checks.failed,
  }]
  const counts = {
    names: entries.length,
    sourceReviewed: entries.filter((item) => item.sourceReview.allSourcesValidated).length,
    complete: entries.filter((item) => item.b2Bridge.status === 'complete').length,
    completeWithDateDisclosure: entries.filter((item) => item.b2Bridge.status === 'complete-with-date-disclosure').length,
    bookCompleteTangiblePending: entries.filter((item) => item.b2Bridge.status === 'book-complete-tangible-pending').length,
    incomplete: entries.filter((item) => item.b2Bridge.status === 'incomplete').length,
    pointEstimateReady: entries.filter((item) => item.b2Bridge.pointEstimateReady).length,
  }
  return {
    schemaVersion: 1,
    role: 'valueprobe-v4-priority-nonus-b2-pilot-ping-an-bank-shadow',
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
    entries,
    notes: [
      'This is the first non-US B2 issuer-level source pilot and covers SZSE:000001 (Ping An Bank), an A-share-only residual-income listing in the 24-listing scope.',
      'All source excerpts come from the original FY2025 Chinese annual report filed on CNINFO. No public artifact, policy hash, withholding or signal state is changed.',
      'The bridge preferredStock slot carries all CAS other equity instruments (preference shares plus perpetual capital bonds), matching the bank common-equity and EPS presentation; land-use rights remain inside reported intangibles. Both mappings require policy review before any activation.',
      'The baseline 24-listing inventory still records its pre-B2 gap state; this separate pilot ledger is the current candidate B2 status for SZSE:000001.',
      'US RNR remains open: the 2025 10-K Notes 3, 4, 10 and 16 do not disclose goodwill/intangibles allocation to redeemable NCI holders; no zero or parent-scope inference was made.',
    ],
    sources: [
      { file: NONUS_B2_PILOT_EVIDENCE, sha256: sha256(NONUS_B2_PILOT_EVIDENCE) },
      { file: NONUS24_INVENTORY, sha256: sha256(NONUS24_INVENTORY) },
      { file: NONUS_B1_EVIDENCE, sha256: sha256(NONUS_B1_EVIDENCE) },
      { file: NONUS_B1_SHADOW, sha256: sha256(NONUS_B1_SHADOW) },
      { file: PUBLIC_RECORD, sha256: sha256(PUBLIC_RECORD) },
      { file: PUBLIC_V4, sha256: sha256(PUBLIC_V4) },
      { file: PUBLIC_PUBLISH, sha256: sha256(PUBLIC_PUBLISH) },
    ],
  }
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('scripts/research/v4-priority-nonus-b2-pilot-ping-an-bank-shadow.mjs')) {
  const check = process.argv.includes('--check')
  const output = JSON.stringify(buildNonUsB2PilotPingAnBankShadow(), null, 2) + '\n'
  if (check) {
    const existing = fs.readFileSync(NONUS_B2_PILOT_OUT, 'utf8')
    if (existing !== output) {
      console.error('non-US B2 pilot shadow ledger is out of date: ' + NONUS_B2_PILOT_OUT)
      process.exit(1)
    }
    console.log('non-US B2 pilot shadow ledger matches ' + NONUS_B2_PILOT_OUT)
  } else {
    fs.writeFileSync(NONUS_B2_PILOT_OUT, output)
    console.log('wrote ' + NONUS_B2_PILOT_OUT)
  }
}