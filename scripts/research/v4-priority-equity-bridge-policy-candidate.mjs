// Candidate-only policy scenario for the priority equity bridge. It applies the
// separate candidate policy layer to existing reviewed evidence and does not
// change any public policy hash, public value, withholding list or signal.
import fs from 'node:fs'
import crypto from 'node:crypto'
import { buildEquityBridge } from '../../src/lib/equityBridge.js'
import {
  CANDIDATE_POLICY_DECISIONS,
  CANDIDATE_POLICY_RULES,
  CANDIDATE_POLICY_VERSION,
  getCandidatePolicyAppliedDecisions,
  getCandidatePolicyGoodwillNciShare,
  getCandidatePolicyIntangibles,
  getCandidatePolicyUnresolvedItems,
} from '../../src/lib/equityBridgePolicyCandidate.js'

export const PRIORITY_POLICY_CANDIDATE_OUT = 'docs/evidence/v4-priority-equity-bridge-policy-candidate-2026-12-31.json'
const US8_FILE = 'docs/evidence/v4-priority-us8-b2-components-stage5-shadow-2026-12-31.json'
const NONUS_FILE = 'docs/evidence/v4-priority-nonus-b2-pilots-stage13-shadow-2026-12-31.json'
const GAP_REGISTER_FILE = 'docs/evidence/v4-priority-equity-gap-closure-register-2026-12-31.json'
const POLICY_MODULE_FILE = 'src/lib/equityBridgePolicyCandidate.js'
const PUBLIC_V4 = 'public/data/intrinsic/v4.json'
const PUBLIC_PUBLISH = 'public/data/publish.json'
const PUBLIC_SIGNALS = 'public/data/signals.json'
const AS_OF = '2026-12-31'
const GAP_CODES = ['GOODWILL_NCI_ALLOCATION_UNVERIFIED', 'INTANGIBLES_NCI_ALLOCATION_UNVERIFIED']
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const uniq = (items) => [...new Set(items)]
const gapReasonsOnly = (reasons) => reasons.filter((reason) => GAP_CODES.includes(reason))

function bridgeSummary (bridge) {
  return {
    status: bridge.status, bookStatus: bridge.bookStatus, tangibleStatus: bridge.tangibleStatus, pointEstimateReady: bridge.pointEstimateReady,
    parentEquity: bridge.parentEquity, totalEquity: bridge.totalEquity, noncontrollingInterest: bridge.noncontrollingInterest, preferredStock: bridge.preferredStock, parentCommonEquity: bridge.parentCommonEquity,
    parentCommonBookPerShare: bridge.parentCommonBookPerShare, goodwillDeduction: bridge.goodwillDeduction, intangibleDeduction: bridge.intangibleDeduction, parentTangibleCommonEquity: bridge.parentTangibleCommonEquity,
    reconciliation: bridge.reconciliation, sharesCount: bridge.shares?.count, sharesStatus: bridge.shares?.status, epsStatus: bridge.eps?.status, epsBasic: bridge.eps?.calculatedBasicEps, epsDiluted: bridge.eps?.calculatedDilutedEps,
    reasons: [...bridge.reasons],
  }
}

function summarizePolicy (entries) {
  const byStatus = (status) => entries.filter((entry) => entry.policyBridgeStatus === status).length
  return {
    issuers: entries.length,
    listings: entries.reduce((sum, entry) => sum + entry.listingCount, 0),
    complete: byStatus('complete'),
    completeWithDateDisclosure: byStatus('complete-with-date-disclosure'),
    bookCompleteTangiblePending: byStatus('book-complete-tangible-pending'),
    incomplete: byStatus('incomplete'),
    pointEstimateReady: entries.filter((entry) => entry.policyPointEstimateReady).length,
    withGapReasons: entries.filter((entry) => entry.policyGapReasons.length > 0).length,
    singleGap: entries.filter((entry) => entry.policyGapReasons.length === 1).length,
    doubleGap: entries.filter((entry) => entry.policyGapReasons.length === 2).length,
  }
}

export function buildPriorityEquityBridgePolicyCandidate () {
  const us8 = readJson(US8_FILE)
  const nonus = readJson(NONUS_FILE)
  const gapRegister = readJson(GAP_REGISTER_FILE)
  const publicV4 = readJson(PUBLIC_V4)
  const publish = readJson(PUBLIC_PUBLISH)
  const signals = readJson(PUBLIC_SIGNALS)
  if (publish.batch !== nonus.publicBatchAtReview || nonus.publicBatchAtReview !== gapRegister.publicBatchAtReview) throw new Error('candidate batch differs across inputs')
  if (nonus.policyHashAtReview !== gapRegister.policyHashAtReview) throw new Error('policy hash differs across inputs')
  const nonUsEvidenceFiles = uniq(nonus.sources.map((source) => source.file).filter((file) => file.startsWith('scripts/research/v4-evidence/priority-nonus-b2-pilot-') && file.endsWith('.json')))
  const evidenceBySymbol = new Map(nonUsEvidenceFiles.map((file) => { const data = readJson(file); return [data.entries[0].symbol, { file, data }] }))
  const gapBySymbol = new Map(gapRegister.entries.map((entry) => [entry.symbol, entry]))

  const usEntries = us8.entries.map((entry) => {
    const bridge = entry.b2Bridge
    const baseGapReasons = [...(entry.gapReasons ?? [])]
    const policyGapReasons = [...baseGapReasons]
    return {
      queue: 'us8', symbol: entry.symbol, issuer: entry.issuer, cik: entry.cik ?? null, listingSymbols: [entry.symbol], listingCount: 1, accountingBasis: 'US GAAP',
      policyApplied: false, policyVersion: CANDIDATE_POLICY_VERSION,
      baseBridgeStatus: bridge.status, basePointEstimateReady: bridge.pointEstimateReady, baseGapReasons,
      policyBridgeStatus: bridge.status, policyPointEstimateReady: bridge.pointEstimateReady, policyGapReasons,
      policyDecisionsApplied: [], policyUnresolvedItems: getCandidatePolicyUnresolvedItems('US GAAP', bridge.reasons),
      policyNciShareOfGoodwill: null, policyNciShareOfIntangibles: null, policyNciOtherEquityInstruments: null,
      policyBridge: bridgeSummary(bridge),
    }
  })

  const nonUsEntries = nonus.entries.map((entry) => {
    const evidence = evidenceBySymbol.get(entry.symbol)
    if (!evidence) throw new Error('non-US evidence missing: ' + entry.symbol)
    const evidenceEntry = evidence.data.entries[0]
    const components = evidenceEntry.components
    const policyIntangibles = getCandidatePolicyIntangibles(components)
    const nciShareOfGoodwill = getCandidatePolicyGoodwillNciShare(components)
    const input = {
      periodEnd: evidenceEntry.periodEnd, decisionDate: AS_OF, currency: evidenceEntry.currency, issuer: evidenceEntry.issuer, symbol: evidenceEntry.symbol,
      parentEquity: components.parentEquity, totalEquity: components.totalEquity, noncontrollingInterest: components.noncontrollingInterest, preferredStock: components.preferredStock,
      goodwill: components.goodwill, intangibles: policyIntangibles, redeemableNoncontrollingInterest: components.redeemableNoncontrollingInterest,
      shares: evidenceEntry.shareEvidence, eps: evidenceEntry.epsEvidence,
    }
    if (nciShareOfGoodwill !== null) input.nciShareOfGoodwill = nciShareOfGoodwill
    const policyBridge = buildEquityBridge(input)
    const baseBridge = entry.b2Bridge
    const policyGapReasons = gapReasonsOnly(policyBridge.reasons)
    const nci = components.noncontrollingInterest
    return {
      queue: 'nonUsB2', symbol: entry.symbol, issuer: entry.issuer, issuerKey: entry.issuerKey, listingSymbols: entry.listingSymbols, listingCount: entry.listingSymbols.length, accountingBasis: 'CAS',
      policyApplied: true, policyVersion: CANDIDATE_POLICY_VERSION, sourceEvidenceFile: evidence.file,
      baseBridgeStatus: baseBridge.status, basePointEstimateReady: baseBridge.pointEstimateReady, baseGapReasons: [...entry.gapReasons],
      policyBridgeStatus: policyBridge.status, policyPointEstimateReady: policyBridge.pointEstimateReady, policyGapReasons,
      policyNciShareOfGoodwill: nciShareOfGoodwill, policyNciShareOfIntangibles: null,
      policyIntangibleInput: { value: policyIntangibles.value, baseValue: components.intangibles.value, addition: policyIntangibles.policyLandUseRightsAddition ?? 0, basis: policyIntangibles.basis },
      policyNciOtherEquityInstruments: { value: nci.otherEquityInstruments ?? null, status: nci.otherEquityInstrumentsStatus ?? null, residualAfterOtherEquityInstruments: nci.residualAfterOtherEquityInstruments ?? null },
      policyDecisionsApplied: getCandidatePolicyAppliedDecisions(components, 'CAS'),
      policyUnresolvedItems: getCandidatePolicyUnresolvedItems('CAS', policyBridge.reasons),
      policyBridge: bridgeSummary(policyBridge),
    }
  })

  const allEntries = [...usEntries, ...nonUsEntries]
  const policyGapReasonCounts = {}
  for (const entry of allEntries) for (const reason of entry.policyGapReasons) policyGapReasonCounts[reason] = (policyGapReasonCounts[reason] ?? 0) + 1
  const policyOpen = allEntries.filter((entry) => entry.policyGapReasons.length > 0)
  const goodwillClosed = gapRegister.entries.filter((entry) => entry.gapReasons.includes('GOODWILL_NCI_ALLOCATION_UNVERIFIED') && !allEntries.find((candidate) => candidate.symbol === entry.symbol).policyGapReasons.includes('GOODWILL_NCI_ALLOCATION_UNVERIFIED')).map((entry) => entry.symbol)
  const newlyPointReady = allEntries.filter((entry) => {
    const base = gapBySymbol.get(entry.symbol)
    return base.pointEstimateReady === false && entry.policyPointEstimateReady === true
  }).map((entry) => entry.symbol)
  const policyAdjustedIntangibles = nonUsEntries.filter((entry) => entry.policyIntangibleInput.addition > 0).map((entry) => ({ symbol: entry.symbol, addition: entry.policyIntangibleInput.addition, valueBefore: entry.policyIntangibleInput.baseValue, valueAfter: entry.policyIntangibleInput.value }))
  const policyFingerprint = {
    policyHash: nonus.policyHashAtReview, publishBatch: publish.batch,
    coverage: { valued: publicV4.coverage?.valued, refused: publicV4.coverage?.refused, knownFactIssueWithheld: publicV4.coverage?.reasons?.KNOWN_FACT_ISSUE_WITHHELD },
    signals: { state: signals.state, currentRows: signals.rows?.length ?? null, referenceRows: signals.lastQualified?.rows?.length ?? null, notApprovalRecord: signals.reference?.notApprovalRecord ?? null },
  }
  const sources = uniq([US8_FILE, NONUS_FILE, GAP_REGISTER_FILE, ...nonUsEvidenceFiles, POLICY_MODULE_FILE, PUBLIC_V4, PUBLIC_PUBLISH, PUBLIC_SIGNALS])
  return {
    schemaVersion: 1, scenarioRevision: 2, role: 'valueprobe-v4-priority-equity-bridge-policy-candidate', generatedAt: AS_OF, status: 'candidate-policy-scenario-only', candidateOnly: true, writesPublicArtifact: false, publicValuesChanged: false,
    policyVersion: CANDIDATE_POLICY_VERSION, policyDecisions: [...CANDIDATE_POLICY_DECISIONS], policyRules: CANDIDATE_POLICY_RULES,
    policyHashAtReview: nonus.policyHashAtReview, publicBatchAtReview: nonus.publicBatchAtReview, publicFingerprintAtReview: policyFingerprint,
    scope: {
      base: { us8B2: gapRegister.scope.us8B2, nonUsB2: gapRegister.scope.nonUsB2, combinedB2: gapRegister.scope.combinedB2, openGapEntries: gapRegister.scope.openGapEntries, gapReasonCounts: gapRegister.scope.gapReasonCounts },
      policy: { us8B2: summarizePolicy(usEntries), nonUsB2: summarizePolicy(nonUsEntries), combinedB2: summarizePolicy(allEntries), openGapEntries: policyOpen.length, gapReasonCounts: policyGapReasonCounts, singleGapSymbols: allEntries.filter((entry) => entry.policyGapReasons.length === 1).map((entry) => entry.symbol), doubleGapSymbols: allEntries.filter((entry) => entry.policyGapReasons.length === 2).map((entry) => entry.symbol) },
      transition: { goodwillGapsClosed: goodwillClosed.length, goodwillGapsClosedSymbols: goodwillClosed, goodwillGapRemainingSymbols: policyOpen.filter((entry) => entry.policyGapReasons.includes('GOODWILL_NCI_ALLOCATION_UNVERIFIED')).map((entry) => entry.symbol), intangibleGapRemainingSymbols: policyOpen.filter((entry) => entry.policyGapReasons.includes('INTANGIBLES_NCI_ALLOCATION_UNVERIFIED')).map((entry) => entry.symbol), newlyPointEstimateReadySymbols: newlyPointReady, policyAdjustedIntangibles },
    },
    entries: allEntries,
    notes: [
      'Candidate-only policy scenario; it does not activate the bridge, change hashed v4 policy, public values, withholding or signals.',
      'CAS goodwill NCI share is set to zero for CAS issuers with reported goodwill and NCI; this removes their goodwill gap reason but does not produce new point estimates because intangible NCI allocations remain unresolved.',
      'No policy allocation method has been adopted for nciShareOfIntangibles; all twelve pending non-US issuers still have an intangibles gap.',
      'RNR is a US GAAP issuer; its goodwill and intangibles NCI gaps were closed by company-filed source evidence in US8 stage 5, not by this CAS policy.',
      'Separately presented land-use rights are added to CCB intangibles input for policy-scenario purposes; this is a deduction, not an NCI allocation.',
      'NCI other equity instruments remain within NCI and are not treated as parent preferred stock; book value uses period-end shares and EPS uses reported basic/diluted weighted averages.',
    ],
    sources: sources.map((file) => ({ file, sha256: sha256(file) })),
  }
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('scripts/research/v4-priority-equity-bridge-policy-candidate.mjs')) {
  const output = JSON.stringify(buildPriorityEquityBridgePolicyCandidate(), null, 2) + '\n'
  if (process.argv.includes('--check')) {
    if (fs.readFileSync(PRIORITY_POLICY_CANDIDATE_OUT, 'utf8') !== output) {
      console.error('priority equity policy candidate scenario is out of date: ' + PRIORITY_POLICY_CANDIDATE_OUT)
      process.exit(1)
    }
    console.log('priority equity policy candidate scenario matches ' + PRIORITY_POLICY_CANDIDATE_OUT)
  } else {
    fs.writeFileSync(PRIORITY_POLICY_CANDIDATE_OUT, output)
    console.log('wrote ' + PRIORITY_POLICY_CANDIDATE_OUT)
  }
}
