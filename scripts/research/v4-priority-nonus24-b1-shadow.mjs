// Candidate B1 shadow for all 24 non-US priority listings in the three markets.
// It reads original CNINFO annual-report excerpts plus the frozen public v4
// artifact, and never writes public data or changes the current v4 policy.
import fs from 'node:fs'
import crypto from 'node:crypto'
import { SHADOW_BATCH, SHADOW_POLICY_HASH } from './v4-b1-b2-shadow.mjs'

export const NONUS24_B1_SHADOW_OUT = 'docs/evidence/v4-priority-nonus24-b1-shadow-2026-12-31.json'
export const NONUS24_B1_EVIDENCE = 'scripts/research/v4-evidence/priority-nonus-b1-issuer-route-evidence-2026-12-31.json'
export const NONUS24_INVENTORY = 'docs/evidence/v4-priority-nonus24-b1-b2-gap-inventory-2026-12-31.json'
const PUBLIC_V4 = 'public/data/intrinsic/v4.json'
const PUBLIC_PUBLISH = 'public/data/publish.json'
const AS_OF = '2026-12-31'
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const isDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)

export { SHADOW_BATCH, SHADOW_POLICY_HASH }

// The non-US resolver is intentionally local to candidate research. The SEC
// resolver in src/lib/issuerRouteResolution.js depends on CIK/ticker identity
// and must not be reused to imply a public-policy activation.
function isPrimaryAnnualReport (source) {
  return source?.type === 'cninfo-annual-report' &&
    source?.form === 'annual-report' &&
    source?.periodEnd === '2025-12-31' &&
    /^\d{10,}$/.test(source?.announcementId ?? '') &&
    isDate(source?.filedAt) &&
    /^[a-f0-9]{64}$/.test(source?.pdfSha256 ?? '') &&
    source?.url === 'https://static.cninfo.com.cn/finalpage/' + source.filedAt + '/' + source.announcementId + '.PDF' &&
    Number.isInteger(source?.page) && source.page > 0 &&
    typeof source?.excerpt === 'string' && source.excerpt.length >= 20
}

function resolveListing (record, listing, publicEntry, publicV4) {
  const reasons = []
  if (record.issuerKey !== listing.issuerKey) reasons.push('ISSUER_IDENTITY_MISMATCH')
  if (!record.symbols?.includes(listing.symbol)) reasons.push('LISTING_NOT_COVERED_BY_ISSUER_RECORD')

  const sources = record.sources ?? []
  const primarySources = sources.filter(isPrimaryAnnualReport)
  if (primarySources.length === 0) reasons.push('NO_PRIMARY_CNINFO_ANNUAL_REPORT')
  if (primarySources.length !== sources.length) reasons.push('UNREVIEWED_SOURCE_IN_RECORD')
  if (!isDate(record.availableAt) || record.availableAt > AS_OF) reasons.push('EVIDENCE_NOT_AVAILABLE_AT_REVIEW')
  if (sources.some((source) => isDate(source.filedAt) && source.filedAt > record.availableAt)) reasons.push('EVIDENCE_AVAILABLE_BEFORE_SOURCE_FILED')
  if (record.reviewStatus !== 'candidate-primary-source-reviewed') reasons.push('EVIDENCE_REVIEW_STATUS_MISSING')
  if (record.reviewedAt !== AS_OF) reasons.push('EVIDENCE_REVIEW_DATE_MISMATCH')

  const financial = record.business?.financial
  const route = record.model?.route
  if (typeof financial !== 'boolean') reasons.push('BUSINESS_FINANCIAL_FLAG_MISSING')
  if (!record.business?.category) reasons.push('BUSINESS_CATEGORY_MISSING')
  if (!record.business?.description) reasons.push('BUSINESS_DESCRIPTION_MISSING')
  if (record.model?.applicability !== 'verified') reasons.push('MODEL_NOT_VERIFIED')
  const expectedRoute = financial === true ? 'residual-income' : 'owner-funding-consistent'
  if (route !== expectedRoute) reasons.push('MODEL_ROUTE_DOES_NOT_MATCH_BUSINESS')
  if (financial === true && route === 'owner-funding-consistent') reasons.push('FINANCIAL_BUSINESS_ON_OWNER_ROUTE')
  if (financial === false && route === 'residual-income') reasons.push('NONFINANCIAL_BUSINESS_ON_RESIDUAL_INCOME_ROUTE')

  const inputs = publicEntry?.inputs
  if (!inputs) {
    reasons.push('PUBLIC_V4_ENTRY_MISSING')
  } else {
    if (inputs.valuationPath !== route) reasons.push('PUBLIC_VALUATION_PATH_MISMATCH')
    if (inputs.model !== (route === 'owner-funding-consistent' ? 'owner' : 'residual')) reasons.push('PUBLIC_MODEL_ROUTE_MISMATCH')
  }
  const publicRoute = inputs?.v4FinancialRouteEvidence ?? null
  if (publicRoute) {
    if (publicRoute.financial !== financial) reasons.push('PUBLIC_ROUTE_FINANCIAL_CONFLICT')
    if (publicRoute.industry !== record.business?.category) reasons.push('PUBLIC_ROUTE_INDUSTRY_CONFLICT')
  }

  // A/H issuers share one issuer-level record. Any pre-existing HK route
  // evidence must agree with that record, but it is not required for B1.
  const hkPeer = record.symbols?.find((symbol) => symbol.startsWith('HKSE:'))
  const hkPublicRoute = hkPeer ? publicV4.entries[hkPeer]?.inputs?.v4FinancialRouteEvidence ?? null : null
  const prior = record.priorIndustryEvidence
  if (hkPublicRoute) {
    if (!prior || prior.industry !== hkPublicRoute.industry || prior.financial !== hkPublicRoute.financial || prior.source !== hkPublicRoute.source) {
      reasons.push('PRIOR_EVIDENCE_DOES_NOT_MATCH_HK_PUBLIC_ROUTE')
    }
  } else if (prior) {
    reasons.push('PRIOR_EVIDENCE_WITHOUT_HK_PUBLIC_ROUTE')
  }

  const resolved = reasons.length === 0
  const decision = resolved ? 'verified-route' : reasons.every((reason) => reason === 'MODEL_NOT_VERIFIED') ? 'pending-model' : 'unresolved'
  return {
    symbol: listing.symbol,
    name: listing.name,
    market: listing.market,
    issuerKey: listing.issuerKey,
    issuer: record.issuer,
    listingRole: listing.listingRole,
    issuerListings: record.symbols,
    pairedSymbol: listing.pairedSymbol,
    usedForPublication: false,
    identity: {
      evidenceRecordId: record.id,
      aShareCode: record.aShareCode,
      hShareCode: record.hShareCode,
      evidenceSymbols: record.symbols,
    },
    publicV4: {
      valuationPath: inputs?.valuationPath ?? null,
      model: inputs?.model ?? null,
      routeEvidencePresent: publicRoute !== null,
      routeEvidence: publicRoute,
    },
    priorIndustryEvidence: prior ?? null,
    business: record.business,
    model: record.model,
    filingSelectionNote: record.filingSelectionNote,
    decision,
    resolved,
    route,
    financial,
    modelApplicability: record.model?.applicability ?? null,
    reasons,
    conflicts: [],
    evidence: {
      recordId: record.id,
      at: record.availableAt,
      tier: 'primary',
      sources,
    },
    availableAt: record.availableAt,
    reviewedAt: record.reviewedAt,
    reviewStatus: record.reviewStatus,
  }
}

export function buildNonUs24B1Shadow () {
  const evidence = readJson(NONUS24_B1_EVIDENCE)
  const inventory = readJson(NONUS24_INVENTORY)
  const publicV4 = readJson(PUBLIC_V4)
  const publish = readJson(PUBLIC_PUBLISH)
  if (publish.batch !== SHADOW_BATCH) throw new Error('public batch differs from the reviewed batch')
  if (inventory.policyHashAtReview !== SHADOW_POLICY_HASH) throw new Error('inventory policy hash differs from the reviewed policy hash')

  const recordBySymbol = new Map()
  for (const record of evidence.records) {
    for (const symbol of record.symbols) {
      if (recordBySymbol.has(symbol)) throw new Error('duplicate B1 issuer evidence for ' + symbol)
      recordBySymbol.set(symbol, record)
    }
  }
  const listingSymbols = new Set(inventory.listings.map((listing) => listing.symbol))
  for (const symbol of recordBySymbol.keys()) {
    if (!listingSymbols.has(symbol)) throw new Error('B1 evidence symbol is outside the 24-listing inventory: ' + symbol)
  }

  const entries = inventory.listings.map((listing) => {
    const record = recordBySymbol.get(listing.symbol)
    if (!record) throw new Error('missing B1 issuer evidence for ' + listing.symbol)
    return resolveListing(record, listing, publicV4.entries[listing.symbol], publicV4)
  })
  const count = (predicate) => entries.filter(predicate).length
  const counts = {
    issuerRecords: evidence.records.length,
    listings: entries.length,
    verifiedRouteListings: count((entry) => entry.decision === 'verified-route'),
    pendingModels: count((entry) => entry.decision === 'pending-model'),
    unresolved: count((entry) => !['verified-route', 'pending-model'].includes(entry.decision)),
    residualIncomeListings: count((entry) => entry.route === 'residual-income'),
    ownerListings: count((entry) => entry.route === 'owner-funding-consistent'),
    financialBusinessListings: count((entry) => entry.financial === true),
    nonFinancialBusinessListings: count((entry) => entry.financial === false),
    existingPublicRouteEvidenceObjects: count((entry) => entry.publicV4.routeEvidencePresent),
  }
  return {
    schemaVersion: 1,
    role: 'valueprobe-v4-priority-nonus24-b1-shadow',
    generatedAt: AS_OF,
    status: 'candidate-shadow-only',
    candidateOnly: true,
    writesPublicArtifact: false,
    publicValuesChanged: false,
    policyHashAtReview: SHADOW_POLICY_HASH,
    publicBatchAtReview: SHADOW_BATCH,
    publicFingerprintAtReview: {
      publishBatch: publish.batch,
      coverage: {
        valued: publicV4.coverage?.valued,
        refused: publicV4.coverage?.refused,
        knownFactIssueWithheld: publicV4.coverage?.reasons?.KNOWN_FACT_ISSUE_WITHHELD,
      },
    },
    counts,
    relatedInventory: {
      file: NONUS24_INVENTORY,
      sha256: sha256(NONUS24_INVENTORY),
      baselineB1GapCounts: inventory.summary.b1GapCounts,
      b2: {
        applicableListings: inventory.summary.b2.applicableListings,
        contractReadyListings: inventory.summary.b2.contractReadyListings,
        notApplicableListings: inventory.summary.b2.notApplicableListings,
      },
    },
    notes: [
      'Candidate B1 shadow for all 24 non-US priority listings. Business and model-route evidence comes from 16 original FY2025 Chinese annual reports published on CNINFO; the public v4 artifact is read only for consistency checks.',
      'A/H dual-listed issuers share one issuer-level A-share annual-report record. All 24 listings resolve to candidate verified-route, while existing public route-evidence objects remain unchanged and are present only for the eight H-share listings.',
      'The three owner-model listings are financial=false and owner-funding-consistent. This shadow is candidate-only: it does not change the public policy, public values, withholding or signal state, and it does not resolve any B2 gap.',
      'The companion 24-listing inventory is the pre-B1 baseline and is not rewritten by this shadow. Its B2 counts remain 21 applicable, 0 contract-ready and 3 not applicable.',
    ],
    entries,
    sources: [
      { file: NONUS24_B1_EVIDENCE, sha256: sha256(NONUS24_B1_EVIDENCE) },
      { file: NONUS24_INVENTORY, sha256: sha256(NONUS24_INVENTORY) },
      { file: PUBLIC_V4, sha256: sha256(PUBLIC_V4) },
      { file: PUBLIC_PUBLISH, sha256: sha256(PUBLIC_PUBLISH) },
    ],
  }
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('scripts/research/v4-priority-nonus24-b1-shadow.mjs')) {
  const check = process.argv.includes('--check')
  const output = JSON.stringify(buildNonUs24B1Shadow(), null, 2) + '\n'
  if (check) {
    const existing = fs.readFileSync(NONUS24_B1_SHADOW_OUT, 'utf8')
    if (existing !== output) {
      console.error('non-US 24 B1 shadow ledger is out of date: ' + NONUS24_B1_SHADOW_OUT)
      process.exit(1)
    }
    console.log('non-US 24 B1 shadow ledger matches ' + NONUS24_B1_SHADOW_OUT)
  } else {
    fs.writeFileSync(NONUS24_B1_SHADOW_OUT, output)
    console.log('wrote ' + NONUS24_B1_SHADOW_OUT)
  }
}