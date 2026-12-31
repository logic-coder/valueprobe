// Stage 5 B2 component shadow for the US priority names: updates only RNR with
// the company-filed Q4 2025 Financial Supplement tangible book value per common
// share reconciliation. Stage 4 and all earlier ledgers stay byte-unchanged.
import fs from 'node:fs'
import crypto from 'node:crypto'
import { SHADOW_BATCH, SHADOW_POLICY_HASH } from './v4-b1-b2-shadow.mjs'
import { US8_EQUITY_FACTS } from './v4-priority-us8-b2-shadow.mjs'
import { equityBridgeFromFacts } from '../../src/lib/equityBridge.js'

export const US8_B2_STAGE5_OUT = 'docs/evidence/v4-priority-us8-b2-components-stage5-shadow-2026-12-31.json'
export const US8_STAGE5_COMPONENTS = 'scripts/research/v4-evidence/priority-us8-stage5-equity-components-2026-12-31.json'
const PRIOR_COMPONENT_LEDGER = 'docs/evidence/v4-priority-us8-b2-components-stage4-shadow-2026-12-31.json'
const B1_LEDGER = 'docs/evidence/v4-priority-us8-b1-shadow-2026-12-30.json'
const AS_OF = '2026-12-31'
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const filingIndexUrl = (cik, accn) => 'https://www.sec.gov/Archives/edgar/data/' + Number(cik) + '/' + accn.replace(/-/g, '') + '/' + accn + '-index.htm'

export { SHADOW_BATCH, SHADOW_POLICY_HASH }

export function buildUs8B2Stage5Shadow () {
  const fixture = readJson(US8_EQUITY_FACTS)
  const prior = readJson(PRIOR_COMPONENT_LEDGER)
  const b1 = readJson(B1_LEDGER)
  const review = readJson(US8_STAGE5_COMPONENTS)
  if (review.entries.length !== 1) throw new Error('stage 5 review must contain one entry')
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
    role: 'valueprobe-v4-priority-us8-b2-components-stage5-shadow',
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
      'Stage 5 updates only RNR with the company-filed Q4 2025 Financial Supplement (8-K Exhibit 99.2, accession 0000913144-26-000003, filed 2026-02-03). All historical ledgers are unchanged.',
      'RNR book value per common share of $247.00 less acquisition-related goodwill and other intangibles $14.40, other goodwill and intangibles $0.21 and acquisition-related purchase accounting adjustments $2.29 equals tangible book value per common share $230.10. Footnote 1 identifies $633.1m of acquired goodwill and other intangible assets at 2025-12-31, matching the 10-K consolidated goodwill and intangibles of $633,087 thousand.',
      'The reconciliation starts from RenaissanceRe common shareholders’ equity (after preference shares; redeemable NCI is outside shareholders’ equity) and deducts the full $633.1m consolidated goodwill and intangibles. This supports NCI shares of zero for both; RNR becomes complete and pointEstimateReady=true.',
      'The bridge deducts $300,534 thousand goodwill and $332,553 thousand intangibles, giving parent tangible common equity $10,225,570 thousand and tangible book value per share $232.6026. The company non-GAAP measure is $230.10 because it additionally deducts $8.9m of equity-method goodwill/intangibles and acquisition-related purchase accounting adjustments outside the bridge inputs.',
      'Counts: complete 5, complete-with-date-disclosure 3, book-complete-tangible-pending 0, incomplete 0, pointEstimateReady 5. No US allocation gap remains; AGNC, ARCC and SYF remain date-disclosure limited.',
      'Public artifact, policy hash, withholding rules and signal state are unchanged. All entries usedForPublication=false.',
    ],
    nextReview: [
      'No US B2 allocation gap remains. Remaining gap-closure work is on the non-US allocation gaps and the separate candidate policy scenario.',
      'Reconcile RNR into the cross-queue gap register and candidate policy snapshot in a later update.',
    ],
    sources: [
      ...prior.sources,
      { file: US8_STAGE5_COMPONENTS, sha256: sha256(US8_STAGE5_COMPONENTS) },
      { file: PRIOR_COMPONENT_LEDGER, sha256: sha256(PRIOR_COMPONENT_LEDGER) },
    ],
  }
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('scripts/research/v4-priority-us8-b2-components-stage5-shadow.mjs')) {
  const check = process.argv.includes('--check')
  const output = JSON.stringify(buildUs8B2Stage5Shadow(), null, 2) + '\n'
  if (check) {
    const existing = fs.readFileSync(US8_B2_STAGE5_OUT, 'utf8')
    if (existing !== output) {
      console.error('US8 B2 stage 5 shadow ledger is out of date: ' + US8_B2_STAGE5_OUT)
      process.exit(1)
    }
    console.log('US8 B2 stage 5 shadow ledger matches ' + US8_B2_STAGE5_OUT)
  } else {
    fs.writeFileSync(US8_B2_STAGE5_OUT, output)
    console.log('wrote ' + US8_B2_STAGE5_OUT)
  }
}
