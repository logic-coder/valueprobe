// Stage 4 B2 component shadow for the US priority names: applies the reviewed
// WAL balance-sheet overrides and RNR redeemable-NCI / EPS evidence without
// changing any historical stage ledger.
import fs from 'node:fs'
import crypto from 'node:crypto'
import { SHADOW_BATCH, SHADOW_POLICY_HASH } from './v4-b1-b2-shadow.mjs'
import { US8_EQUITY_FACTS } from './v4-priority-us8-b2-shadow.mjs'
import { equityBridgeFromFacts } from '../../src/lib/equityBridge.js'

export const US8_B2_STAGE4_OUT = 'docs/evidence/v4-priority-us8-b2-components-stage4-shadow-2026-12-31.json'
export const US8_STAGE4_COMPONENTS = 'scripts/research/v4-evidence/priority-us8-stage4-equity-components-2026-12-31.json'
const PRIOR_COMPONENT_LEDGER = 'docs/evidence/v4-priority-us8-b2-components-stage3-shadow-2026-12-30.json'
const B1_LEDGER = 'docs/evidence/v4-priority-us8-b1-shadow-2026-12-30.json'
const AS_OF = '2026-12-31'
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const filingIndexUrl = (cik, accn) => 'https://www.sec.gov/Archives/edgar/data/' + Number(cik) + '/' + accn.replace(/-/g, '') + '/' + accn + '-index.htm'

export { SHADOW_BATCH, SHADOW_POLICY_HASH }

export function buildUs8B2Stage4Shadow () {
  const fixture = readJson(US8_EQUITY_FACTS)
  const prior = readJson(PRIOR_COMPONENT_LEDGER)
  const b1 = readJson(B1_LEDGER)
  const review = readJson(US8_STAGE4_COMPONENTS)
  if (review.entries.length !== 2) throw new Error('stage 4 review must contain two entries')
  const reviewedBySymbol = new Map(review.entries.map((entry) => [entry.symbol, entry]))
  const entries = prior.entries.map((oldEntry) => {
    const reviewed = reviewedBySymbol.get(oldEntry.symbol)
    if (!reviewed) return oldEntry
    const factsEntry = fixture.entries.find((entry) => entry.symbol === reviewed.symbol)
    if (!factsEntry) throw new Error(reviewed.symbol + ' facts entry missing')
    const options = {
      symbol: factsEntry.symbol, issuer: factsEntry.issuer, cik: factsEntry.cik, currency: factsEntry.currency,
      decisionDate: fixture.decisionDate || AS_OF, components: reviewed.components,
      shareEvidence: reviewed.shareEvidence || null, epsEvidence: reviewed.epsEvidence || null, sourceOverrides: true,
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
        reviewedAt: review.reviewedAt || null,
        filing: { form: reviewed.form, accession: reviewed.accession, filedAt: reviewed.filedAt, url: reviewed.url, periodEnd: reviewed.periodEnd },
        validation: reviewed.validation || null,
        sourceOverridesApplied: true,
      },
      reviewNotes: reviewed.reviewNotes || [],
      openQuestions: reviewed.openQuestions || [],
      epsReview: reviewed.epsReview || null,
      sourceReviewNciShares: reviewed.nciShares || null,
      b2Bridge: bridge,
      gapReasons: bridge.reasons.filter((reason) => !reason.endsWith('_CLAIM_PLACEMENT_RECORDED')),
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
    role: 'valueprobe-v4-priority-us8-b2-components-stage4-shadow',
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
      'Stage 4 enables sourceOverrides for WAL and RNR. Historical stage ledgers are unchanged because the new override path is opt-in.',
      'WAL consumes the reviewed 0.1m statement-of-stockholders-equity balances: preferred 294.5m, NCI 293.3m, total equity 7,945.9m and parent equity 7,652.6m derived as total less NCI. Its reconciliation is zero and it becomes candidate pointEstimateReady=true.',
      'RNR consumes the reviewed redeemable-NCI placement outside parent equity and the Note 13 participating-share EPS allocation of 42.424m. EPS now reconciles; the bridge still cannot assign consolidated goodwill/intangibles to redeemable NCI holders because the 10-K does not disclose that allocation.',
      'All other six US names are unchanged: JXN, LNC and NLY remain complete point-ready; AGNC, ARCC and SYF remain complete-with-date-disclosure; all entries usedForPublication=false.',
      'Public artifact, policy hash, withholding rules and signal state are unchanged.',
    ],
    nextReview: [
      'RNR still needs source evidence for the allocation of consolidated goodwill and intangibles to redeemable NCI holders.',
      'Expand the non-US priority scope to the 24 three-market listings and begin B1/B2 source work.',
    ],
    sources: [
      ...prior.sources,
      { file: US8_STAGE4_COMPONENTS, sha256: sha256(US8_STAGE4_COMPONENTS) },
      { file: PRIOR_COMPONENT_LEDGER, sha256: sha256(PRIOR_COMPONENT_LEDGER) },
    ],
  }
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('scripts/research/v4-priority-us8-b2-components-stage4-shadow.mjs')) {
  const check = process.argv.includes('--check')
  const output = JSON.stringify(buildUs8B2Stage4Shadow(), null, 2) + '\n'
  if (check) {
    const existing = fs.readFileSync(US8_B2_STAGE4_OUT, 'utf8')
    if (existing !== output) {
      console.error('US8 B2 stage 4 shadow ledger is out of date: ' + US8_B2_STAGE4_OUT)
      process.exit(1)
    }
    console.log('US8 B2 stage 4 shadow ledger matches ' + US8_B2_STAGE4_OUT)
  } else {
    fs.writeFileSync(US8_B2_STAGE4_OUT, output)
    console.log('wrote ' + US8_B2_STAGE4_OUT)
  }
}
