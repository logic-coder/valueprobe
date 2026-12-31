// Candidate-only gap-closure register across the eight US residual-income names
// and the thirteen non-US B2 issuers. It reads existing candidate shadows and
// reviewed evidence, adds no source facts, and never imports the public policy path.
import fs from 'node:fs'
import crypto from 'node:crypto'

export const GAP_REGISTER_OUT = 'docs/evidence/v4-priority-equity-gap-closure-register-2026-12-31.json'
const US8_FILE = 'docs/evidence/v4-priority-us8-b2-components-stage5-shadow-2026-12-31.json'
const NONUS_FILE = 'docs/evidence/v4-priority-nonus-b2-pilots-stage13-shadow-2026-12-31.json'
const AUDIT_FILE = 'docs/evidence/v4-priority-equity-gap-search-audit-2026-12-31.json'
const INVENTORY_FILE = 'docs/evidence/v4-priority-nonus24-b1-b2-gap-inventory-2026-12-31.json'
const US8_EVIDENCE_FILE = 'scripts/research/v4-evidence/priority-us8-stage5-equity-components-2026-12-31.json'
const PUBLIC_V4 = 'public/data/intrinsic/v4.json'
const PUBLIC_PUBLISH = 'public/data/publish.json'
const PUBLIC_SIGNALS = 'public/data/signals.json'
const AS_OF = '2026-12-31'
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const uniq = (items) => [...new Set(items)]
const missingInputs = (gaps) => gaps.map((gap) => gap === 'GOODWILL_NCI_ALLOCATION_UNVERIFIED' ? 'nciShareOfGoodwill' : gap === 'INTANGIBLES_NCI_ALLOCATION_UNVERIFIED' ? 'nciShareOfIntangibles' : gap)

function statusCounts (entries) {
  const count = (status) => entries.filter((entry) => entry.bridgeStatus === status).length
  return {
    issuers: entries.length,
    listings: entries.reduce((sum, entry) => sum + entry.listingCount, 0),
    sourceReviewed: entries.filter((entry) => entry.sourceReviewed).length,
    complete: count('complete'),
    completeWithDateDisclosure: count('complete-with-date-disclosure'),
    bookCompleteTangiblePending: count('book-complete-tangible-pending'),
    incomplete: count('incomplete'),
    pointEstimateReady: entries.filter((entry) => entry.pointEstimateReady).length,
    withGapReasons: entries.filter((entry) => entry.gapReasons.length > 0).length,
    singleGap: entries.filter((entry) => entry.gapReasons.length === 1).length,
    doubleGap: entries.filter((entry) => entry.gapReasons.length === 2).length,
    withoutGapReasonsButNotPointReady: entries.filter((entry) => entry.gapReasons.length === 0 && entry.pointEstimateReady === false).length,
  }
}

export function buildPriorityEquityGapClosureRegister () {
  const us8 = readJson(US8_FILE)
  const nonus = readJson(NONUS_FILE)
  const audit = readJson(AUDIT_FILE)
  const inventory = readJson(INVENTORY_FILE)
  const publicV4 = readJson(PUBLIC_V4)
  const publish = readJson(PUBLIC_PUBLISH)
  const signals = readJson(PUBLIC_SIGNALS)
  if (publish.batch !== nonus.publicBatchAtReview || nonus.publicBatchAtReview !== us8.publicBatchAtReview) throw new Error('candidate batch differs across registers')
  if (nonus.policyHashAtReview !== us8.policyHashAtReview) throw new Error('policy hash differs across registers')
  const nonUsEvidenceFiles = uniq(nonus.sources.map((source) => source.file).filter((file) => file.startsWith('scripts/research/v4-evidence/priority-nonus-b2-pilot-') && file.endsWith('.json')))
  const evidenceRecords = nonUsEvidenceFiles.map((file) => ({ file, data: readJson(file) }))
  const evidenceBySymbol = new Map(evidenceRecords.map((record) => [record.data.entries[0].symbol, record]))
  const auditBySymbol = new Map(audit.issuers.map((item) => [item.symbol, item]))
  const auditSha = sha256(AUDIT_FILE)
  const pendingNonUs = nonus.entries.filter((entry) => entry.gapReasons.length > 0)
  if (audit.issuers.length !== pendingNonUs.length) throw new Error('search audit does not cover the pending non-US issuer set')
  for (const entry of pendingNonUs) {
    const found = auditBySymbol.get(entry.symbol)
    if (!found) throw new Error('search audit entry missing: ' + entry.symbol)
    const evidence = evidenceBySymbol.get(entry.symbol)
    if (!evidence) throw new Error('non-US evidence missing: ' + entry.symbol)
    if (found.pdfSha256 !== evidence.data.entries[0].pdfSha256) throw new Error('search audit PDF hash mismatch: ' + entry.symbol)
    if (found.explicitNciAllocationFound) throw new Error('search audit unexpectedly reports an allocation: ' + entry.symbol)
  }

  const usEntries = us8.entries.map((entry) => {
    const bridge = entry.b2Bridge
    const validation = entry.b2SourceReview?.validation ?? {}
    const gapReasons = [...(entry.gapReasons ?? [])]
    const shareDateAfterPeriodEnd = Boolean(bridge.shares?.dateAfterPeriodEnd)
    const pointReadinessBlockers = [...gapReasons]
    if (bridge.pointEstimateReady === false && shareDateAfterPeriodEnd && !pointReadinessBlockers.includes('SHARE_DATE_AFTER_PERIOD_END')) pointReadinessBlockers.push('SHARE_DATE_AFTER_PERIOD_END')
    const nciShares = entry.sourceReviewNciShares ? { goodwill: entry.sourceReviewNciShares.goodwill ?? null, intangibles: entry.sourceReviewNciShares.intangibles ?? null, basis: entry.sourceReviewNciShares.basis ?? null, sourceLocation: entry.sourceReviewNciShares.source?.location ?? null } : null
    return {
      queue: 'us8', symbol: entry.symbol, issuer: entry.issuer, cik: entry.cik ?? null, listingSymbols: [entry.symbol], listingCount: 1,
      sourceReviewed: entry.b2SourceReview?.status === 'candidate-primary-source-reviewed',
      bridgeStatus: bridge.status, bookStatus: bridge.bookStatus, pointEstimateReady: bridge.pointEstimateReady,
      gapReasons, pointReadinessBlockers, missingInputs: missingInputs(gapReasons), bookPerShare: bridge.parentCommonBookPerShare,
      amounts: {
        parentEquity: bridge.parentEquity, totalEquity: bridge.totalEquity, noncontrollingInterest: bridge.noncontrollingInterest,
        redeemableNoncontrollingInterest: validation.expectedRedeemableNoncontrollingInterest ?? null, preferredStock: bridge.preferredStock, parentCommonEquity: bridge.parentCommonEquity,
        expectedGoodwill: validation.expectedGoodwill ?? null, expectedIntangibles: validation.expectedIntangibles ?? null,
        goodwillDeduction: bridge.goodwillDeduction, intangibleDeduction: bridge.intangibleDeduction, parentTangibleCommonEquity: bridge.parentTangibleCommonEquity,
      },
      nciShares, otherClaimsStatus: bridge.otherClaimsStatus ?? null, bridgeReasons: [...bridge.reasons],
    }
  })

  const nonUsEntries = nonus.entries.map((entry) => {
    const evidence = evidenceBySymbol.get(entry.symbol)
    if (!evidence) throw new Error('non-US evidence missing: ' + entry.symbol)
    const components = evidence.data.entries[0].components
    const bridge = entry.b2Bridge
    const gapReasons = [...entry.gapReasons]
    const auditEntry = auditBySymbol.get(entry.symbol)
    const nci = components.noncontrollingInterest
    return {
      queue: 'nonUsB2', symbol: entry.symbol, issuer: entry.issuer, issuerKey: entry.issuerKey, listingSymbols: entry.listingSymbols, listingCount: entry.listingSymbols.length,
      b1RecordId: entry.sourceReview.b1RecordId, evidenceFile: evidence.file,
      sourceReviewed: entry.sourceReview.allSourcesValidated === true,
      bridgeStatus: bridge.status, bookStatus: bridge.bookStatus, pointEstimateReady: bridge.pointEstimateReady,
      gapReasons, pointReadinessBlockers: [...gapReasons], missingInputs: missingInputs(gapReasons), bookPerShare: bridge.parentCommonBookPerShare,
      amounts: {
        parentEquity: bridge.parentEquity, totalEquity: bridge.totalEquity, noncontrollingInterest: bridge.noncontrollingInterest, preferredStock: bridge.preferredStock, parentCommonEquity: bridge.parentCommonEquity,
        goodwill: components.goodwill.value, intangibles: components.intangibles.value,
        goodwillStatus: components.goodwill.status, intangiblesStatus: components.intangibles.status, preferredStockStatus: components.preferredStock.status,
        goodwillDeduction: bridge.goodwillDeduction, intangibleDeduction: bridge.intangibleDeduction, parentTangibleCommonEquity: bridge.parentTangibleCommonEquity,
        redeemableNoncontrollingInterest: components.redeemableNoncontrollingInterest?.value ?? null,
      },
      nciComposition: {
        otherEquityInstruments: nci.otherEquityInstruments ?? null,
        otherEquityInstrumentsStatus: nci.otherEquityInstrumentsStatus ?? null,
        residualAfterOtherEquityInstruments: nci.residualAfterOtherEquityInstruments ?? null,
      },
      reviewedComponentPages: { goodwill: components.goodwill.source?.page ?? null, intangibles: components.intangibles.source?.page ?? null, nciComposition: nci.compositionSource?.page ?? null },
      negativeSearch: auditEntry ? { file: AUDIT_FILE, sha256: auditSha, explicitNciAllocationFound: auditEntry.explicitNciAllocationFound, cooccurrencePages: auditEntry.cooccurrencePages } : null,
      bridgeReasons: [...bridge.reasons],
    }
  })

  const usSummary = statusCounts(usEntries)
  const nonUsSummary = statusCounts(nonUsEntries)
  const allEntries = [...usEntries, ...nonUsEntries]
  const combined = statusCounts(allEntries)
  const gapReasonCounts = {}
  for (const entry of allEntries) for (const gap of entry.gapReasons) gapReasonCounts[gap] = (gapReasonCounts[gap] ?? 0) + 1

  const gapRequirement = (code, missingInput, description, closureEvidence) => ({
    code, missingInput, status: 'open', affectedSymbols: allEntries.filter((entry) => entry.gapReasons.includes(code)).map((entry) => entry.symbol), affectedCount: allEntries.filter((entry) => entry.gapReasons.includes(code)).length, description, closureEvidence,
  })
  const gapRequirements = [
    gapRequirement('GOODWILL_NCI_ALLOCATION_UNVERIFIED', 'nciShareOfGoodwill', 'The bridge cannot subtract goodwill from parent common equity until it has an explicit NCI share of goodwill or a source-supported parent-only/zero-NCI scope disclosure.', 'An audited FY2025 note or equivalent primary-source disclosure quantifying goodwill attributable to NCI holders, or explicitly establishing parent-only scope; no inferred zero.'),
    gapRequirement('INTANGIBLES_NCI_ALLOCATION_UNVERIFIED', 'nciShareOfIntangibles', 'The bridge cannot subtract intangibles from parent common equity until it has an explicit NCI share of intangibles or a source-supported parent-only/zero-NCI scope disclosure.', 'An audited FY2025 note or equivalent primary-source disclosure quantifying intangibles attributable to NCI holders, or explicitly establishing parent-only scope; no inferred zero.'),
  ]

  const policyMemoItems = []
  for (const record of evidenceRecords) {
    const entry = record.data.entries[0]
    const c = entry.components
    const eps = entry.epsEvidence
    if (c.landUseRights) policyMemoItems.push({ symbol: entry.symbol, item: 'separately-presented-land-use-rights', value: c.landUseRights.value, bankValue: c.landUseRights.bankValue, bridgeMapped: false, basis: c.landUseRights.basis })
    if (c.noncontrollingInterest.otherEquityInstruments !== undefined || c.noncontrollingInterest.otherEquityInstrumentsStatus) policyMemoItems.push({ symbol: entry.symbol, item: 'nci-other-equity-instruments', value: c.noncontrollingInterest.otherEquityInstruments ?? null, status: c.noncontrollingInterest.otherEquityInstrumentsStatus ?? null, residualAfterOtherEquityInstruments: c.noncontrollingInterest.residualAfterOtherEquityInstruments ?? null })
    if (eps.convertibleBonds) policyMemoItems.push({ symbol: entry.symbol, item: 'convertible-instruments', series: eps.convertibleBonds, combinedPotentialHShares: eps.combinedPotentialConvertibleHShares ?? null, antiDilutive: eps.convertibleBondsTreatedAsAntiDilutive ?? null, status: eps.convertibleBondStatus ?? null })
    else if (eps.convertibleBondPrincipalHkd) policyMemoItems.push({ symbol: entry.symbol, item: 'convertible-instruments', series: [{ principalHkd: eps.convertibleBondPrincipalHkd, conversionPriceHkd: eps.convertibleBondConversionPriceHkd, potentialHShares: eps.potentialConvertibleHShares }], combinedPotentialHShares: eps.potentialConvertibleHShares, antiDilutive: null, status: eps.convertibleBondStatus ?? null })
    if (entry.shareEvidence.classes.length === 1 && /no unrounded A\/H split is inferred/.test(entry.shareEvidence.note ?? '')) policyMemoItems.push({ symbol: entry.symbol, item: 'share-class-split-rounded-only', classes: entry.shareEvidence.classes, note: entry.shareEvidence.note })
  }

  const ownerListings = inventory.listings.filter((listing) => listing.b2?.applicable === false).map((listing) => ({ symbol: listing.symbol, name: listing.name, issuerKey: listing.issuerKey, market: listing.market, listingRole: listing.listingRole, b2Applicable: false, baselineValuationPath: listing.baseline?.valuationPath ?? null, reason: listing.b2?.reason ?? null }))
  const publicFingerprint = {
    policyHash: nonus.policyHashAtReview, publishBatch: publish.batch,
    coverage: { valued: publicV4.coverage?.valued, refused: publicV4.coverage?.refused, knownFactIssueWithheld: publicV4.coverage?.reasons?.KNOWN_FACT_ISSUE_WITHHELD },
    signals: { state: signals.state, currentRows: signals.rows?.length ?? null, referenceRows: signals.lastQualified?.rows?.length ?? null, notApprovalRecord: signals.reference?.notApprovalRecord ?? null },
  }
  const sources = uniq([US8_FILE, NONUS_FILE, AUDIT_FILE, INVENTORY_FILE, US8_EVIDENCE_FILE, ...nonUsEvidenceFiles, PUBLIC_V4, PUBLIC_PUBLISH, PUBLIC_SIGNALS])
  return {
    schemaVersion: 1, registerVersion: 2, role: 'valueprobe-v4-priority-equity-gap-closure-register', generatedAt: AS_OF, status: 'candidate-register-only', candidateOnly: true, writesPublicArtifact: false, publicValuesChanged: false,
    policyHashAtReview: nonus.policyHashAtReview, publicBatchAtReview: nonus.publicBatchAtReview, publicFingerprintAtReview: publicFingerprint,
    scope: {
      priorityQueue: { nonUsListings: inventory.listings.length, us8Listings: us8.entries.length, totalListings: inventory.listings.length + us8.entries.length, nonUsB2ApplicableListings: nonUsSummary.listings, nonUsOwnerB2NotApplicableListings: ownerListings.length },
      us8B2: usSummary, nonUsB2: nonUsSummary, combinedB2: combined,
      openGapEntries: allEntries.filter((entry) => entry.gapReasons.length > 0).length,
      singleGapSymbols: allEntries.filter((entry) => entry.gapReasons.length === 1).map((entry) => entry.symbol),
      doubleGapSymbols: allEntries.filter((entry) => entry.gapReasons.length === 2).map((entry) => entry.symbol),
      noGapButNotPointReadySymbols: allEntries.filter((entry) => entry.gapReasons.length === 0 && entry.pointEstimateReady === false).map((entry) => entry.symbol),
      gapReasonCounts,
      ownerListingsB2NotApplicable: ownerListings,
    },
    gapRequirements,
    negativeSearchAudit: { file: AUDIT_FILE, sha256: auditSha, summary: audit.summary, method: audit.method, issuers: audit.issuers.map((item) => ({ symbol: item.symbol, issuer: item.issuer, explicitNciAllocationFound: item.explicitNciAllocationFound, cooccurrencePages: item.cooccurrencePages, gapReasons: item.gapReasons })) },
    policyMemoItems,
    entries: allEntries,
    notes: [
      'Candidate-only consolidation; no record here activates the equity bridge or changes hashed policy.',
      'This register adds no source facts: all twelve pending non-US issuers remain book-complete-tangible-pending; RNR was closed by company-filed Q4 2025 Financial Supplement evidence in US8 stage 5 and has no open gap reason.',
      'The negative-search audit covers the twelve pending non-US annual reports; no explicit NCI share of goodwill or intangibles was located.',
      'US AGNC, ARCC and SYF are complete-with-date-disclosure and not point-ready because share information follows period end; they have no open allocation gap reasons.',
      'Owner listings are B1-only for the current owner-funding-consistent model; the B2 residual-income bridge is not applicable.',
    ],
    sources: sources.map((file) => ({ file, sha256: sha256(file) })),
  }
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('scripts/research/v4-priority-equity-gap-closure-register.mjs')) {
  const output = JSON.stringify(buildPriorityEquityGapClosureRegister(), null, 2) + '\n'
  if (process.argv.includes('--check')) {
    if (fs.readFileSync(GAP_REGISTER_OUT, 'utf8') !== output) {
      console.error('priority equity gap register is out of date: ' + GAP_REGISTER_OUT)
      process.exit(1)
    }
    console.log('priority equity gap register matches ' + GAP_REGISTER_OUT)
  } else {
    fs.writeFileSync(GAP_REGISTER_OUT, output)
    console.log('wrote ' + GAP_REGISTER_OUT)
  }
}
