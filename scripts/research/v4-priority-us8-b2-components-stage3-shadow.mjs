// Stage 3 B2 component shadow for the US priority names: applies the remaining
// four source-reviewed component sets and leaves prior stage ledgers unchanged.
import fs from 'node:fs'
import crypto from 'node:crypto'
import { SHADOW_BATCH, SHADOW_POLICY_HASH } from './v4-b1-b2-shadow.mjs'
import { US8_EQUITY_FACTS } from './v4-priority-us8-b2-shadow.mjs'
import { equityBridgeFromFacts } from '../../src/lib/equityBridge.js'

export const US8_B2_STAGE3_OUT = 'docs/evidence/v4-priority-us8-b2-components-stage3-shadow-2026-12-30.json'
export const US8_REMAINING_COMPONENTS = 'scripts/research/v4-evidence/priority-us8-remaining-equity-components-2026-12-30.json'
const PRIOR_COMPONENT_LEDGER = 'docs/evidence/v4-priority-us8-b2-components-stage2-shadow-2026-12-30.json'
const B1_LEDGER = 'docs/evidence/v4-priority-us8-b1-shadow-2026-12-30.json'
const AS_OF = '2026-12-30'
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const filingIndexUrl = (cik, accn) => 'https://www.sec.gov/Archives/edgar/data/' + Number(cik) + '/' + accn.replace(/-/g, '') + '/' + accn + '-index.htm'

export { SHADOW_BATCH, SHADOW_POLICY_HASH }

export function buildUs8B2Stage3Shadow () {
  const fixture = readJson(US8_EQUITY_FACTS)
  const prior = readJson(PRIOR_COMPONENT_LEDGER)
  const b1 = readJson(B1_LEDGER)
  const review = readJson(US8_REMAINING_COMPONENTS)
  if (review.entries.length !== 4) throw new Error('stage 3 review must contain four entries')
  const reviewedBySymbol = new Map(review.entries.map((entry) => [entry.symbol, entry]))
  const entries = prior.entries.map((oldEntry) => {
    const reviewed = reviewedBySymbol.get(oldEntry.symbol)
    if (!reviewed) return oldEntry
    const factsEntry = fixture.entries.find((entry) => entry.symbol === reviewed.symbol)
    if (!factsEntry) throw new Error(reviewed.symbol + ' facts entry missing')
    const options = {
      symbol: factsEntry.symbol, issuer: factsEntry.issuer, cik: factsEntry.cik, currency: factsEntry.currency, decisionDate: fixture.decisionDate || AS_OF,
      components: reviewed.components, shareEvidence: reviewed.shareEvidence || null,
      sourceUrl: (fact) => filingIndexUrl(factsEntry.cik, fact.accn),
    }
    if (reviewed.nciShares) {
      options.nciShareOfGoodwill = reviewed.nciShares.goodwill
      options.nciShareOfIntangibles = reviewed.nciShares.intangibles
    }
    const bridge = equityBridgeFromFacts(factsEntry.companyfacts, options)
    const b1Entry = b1.entries.find((entry) => entry.symbol === reviewed.symbol)
    return {
      ...oldEntry,
      usedForPublication: false,
      b1Decision: b1Entry?.decision ?? oldEntry.b1Decision,
      b2SourceReview: {
        status: reviewed.reviewStatus,
        filing: { form: reviewed.form, accession: reviewed.accession, filedAt: reviewed.filedAt, url: reviewed.url, periodEnd: reviewed.periodEnd },
        validation: reviewed.validation || null,
      },
      reviewNotes: reviewed.reviewNotes || [],
      openQuestions: reviewed.openQuestions || [],
      epsReview: reviewed.epsReview || null,
      sourceReviewNciShares: reviewed.nciShares || null,
      b2Bridge: bridge,
      gapReasons: bridge.reasons,
      factIssues: bridge.factIssues,
    }
  })
  const reasonCounts = {}
  for (const entry of entries) for (const reason of entry.gapReasons) reasonCounts[reason] = (reasonCounts[reason] || 0) + 1
  const sortedReasonCounts = Object.fromEntries(Object.entries(reasonCounts).sort(([left], [right]) => left.localeCompare(right)))
  const counts = {
    names: entries.length,
    sourceReviewed: entries.filter((entry) => entry.b2SourceReview.status !== 'pending-source-review').length,
    sourcePending: entries.filter((entry) => entry.b2SourceReview.status === 'pending-source-review').length,
    complete: entries.filter((entry) => entry.b2Bridge.status === 'complete').length,
    completeWithDateDisclosure: entries.filter((entry) => entry.b2Bridge.status === 'complete-with-date-disclosure').length,
    bookCompleteTangiblePending: entries.filter((entry) => entry.b2Bridge.status === 'book-complete-tangible-pending').length,
    incomplete: entries.filter((entry) => entry.b2Bridge.status === 'incomplete').length,
    pointEstimateReady: entries.filter((entry) => entry.b2Bridge.pointEstimateReady).length,
  }
  return {
    ...prior,
    schemaVersion: 1,
    role: 'valueprobe-v4-priority-us8-b2-components-stage3-shadow',
    generatedAt: AS_OF,
    status: 'candidate-shadow-only',
    candidateOnly: true,
    writesPublicArtifact: false,
    policyHashAtReview: SHADOW_POLICY_HASH,
    publicBatchAtReview: SHADOW_BATCH,
    publicValuesChanged: false,
    counts,
    reasonCounts: sortedReasonCounts,
    entries,
    relatedPreviousComponentStage: { file: PRIOR_COMPONENT_LEDGER, sha256: sha256(PRIOR_COMPONENT_LEDGER), counts: prior.counts },
    notes: [
      'All eight US priority names now have original-10-K component review. Three are pointEstimateReady under the current B2 contract: JXN, LNC and NLY. WAL has complete book and tangible-equity status but remains pointEstimateReady=false on the $100 thousand reconciliation; AGNC, ARCC and SYF remain complete-with-date-disclosure; RNR remains tangible-pending.',
      'LNC and NLY are complete under the reviewed component values. LNC carries preferred stock at $986m and deducts net goodwill $1,144m and net specifically identifiable intangibles $411m; DAC/VOBA/DSI treatment remains a separate policy question. NLY has no goodwill, parent-scope assembled-workforce intangibles of $6,726 thousand, and separately presented NCI of $69,139 thousand.',
      'RNR records consolidated goodwill $300,534 thousand and intangibles $332,553 thousand, redeemable NCI $7,602,092 thousand outside parent equity, and EPS after the $42,424 thousand participating-share allocation. The current machine bridge does not consume the redeemable-NCI override or EPS allocation and does not allocate consolidated goodwill/intangibles to redeemable NCI holders.',
      'WAL uses the exact period-end share count 109,509,381 and follows the company tangible-common-equity reconciliation with zero NCI share of the $527m goodwill and $122m intangibles. The remaining $100 thousand reconciliation difference is a rounding/source-override gap, not an economic-value difference.',
      'All entries usedForPublication=false. Public artifact, policy hash, withholding rules and signal state are unchanged.',
    ],
    nextReview: [
      'Add source-reviewed parentEquity, totalEquity and noncontrollingInterest overrides to eliminate WAL rounding mismatch from the 0.1m statement-of-stockholders-equity detail.',
      'Add redeemable-NCI placement and EPS participating-share allocation support to consume the RNR evidence; verify whether consolidated goodwill/intangibles are attributable to redeemable NCI holders.',
      'Inventory the 21 non-US priority listings for B1/B2 data-contract gaps after closing the US source review.',
    ],
    sources: [
      ...prior.sources,
      { file: US8_REMAINING_COMPONENTS, sha256: sha256(US8_REMAINING_COMPONENTS) },
      { file: PRIOR_COMPONENT_LEDGER, sha256: sha256(PRIOR_COMPONENT_LEDGER) },
    ],
  }
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('scripts/research/v4-priority-us8-b2-components-stage3-shadow.mjs')) {
  const check = process.argv.includes('--check')
  const output = JSON.stringify(buildUs8B2Stage3Shadow(), null, 2) + '\n'
  if (check) {
    const existing = fs.readFileSync(US8_B2_STAGE3_OUT, 'utf8')
    if (existing !== output) {
      console.error('US8 B2 stage 3 shadow ledger is out of date: ' + US8_B2_STAGE3_OUT)
      process.exit(1)
    }
    console.log('US8 B2 stage 3 shadow ledger matches ' + US8_B2_STAGE3_OUT)
  } else {
    fs.writeFileSync(US8_B2_STAGE3_OUT, output)
    console.log('wrote ' + US8_B2_STAGE3_OUT)
  }
}
