// Stage 2 B2 component shadow for the US priority names: adds reviewed AGNC
// components and leaves the prior stage ledger unchanged.
import fs from 'node:fs'
import crypto from 'node:crypto'
import { SHADOW_BATCH, SHADOW_POLICY_HASH } from './v4-b1-b2-shadow.mjs'
import { US8_EQUITY_FACTS } from './v4-priority-us8-b2-shadow.mjs'
import { equityBridgeFromFacts } from '../../src/lib/equityBridge.js'

export const US8_B2_STAGE2_OUT = 'docs/evidence/v4-priority-us8-b2-components-stage2-shadow-2026-12-30.json'
export const US8_AGNC_COMPONENTS = 'scripts/research/v4-evidence/priority-us8-agnc-equity-components-2026-12-30.json'
const PRIOR_COMPONENT_LEDGER = 'docs/evidence/v4-priority-us8-b2-components-shadow-2026-12-30.json'
const B1_LEDGER = 'docs/evidence/v4-priority-us8-b1-shadow-2026-12-30.json'
const AS_OF = '2026-12-30'
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const filingIndexUrl = (cik, accn) => 'https://www.sec.gov/Archives/edgar/data/' + Number(cik) + '/' + accn.replace(/-/g, '') + '/' + accn + '-index.htm'

export { SHADOW_BATCH, SHADOW_POLICY_HASH }

export function buildUs8B2Stage2Shadow () {
  const fixture = readJson(US8_EQUITY_FACTS)
  const prior = readJson(PRIOR_COMPONENT_LEDGER)
  const b1 = readJson(B1_LEDGER)
  const agncReview = readJson(US8_AGNC_COMPONENTS)
  const reviewed = agncReview.entries[0]
  const factsEntry = fixture.entries.find((entry) => entry.symbol === reviewed.symbol)
  if (!factsEntry) throw new Error('AGNC facts entry missing')
  const bridge = equityBridgeFromFacts(factsEntry.companyfacts, {
    symbol: factsEntry.symbol, issuer: factsEntry.issuer, cik: factsEntry.cik, currency: factsEntry.currency, decisionDate: fixture.decisionDate || AS_OF,
    components: reviewed.components, shareEvidence: reviewed.shareEvidence,
    sourceUrl: (fact) => filingIndexUrl(factsEntry.cik, fact.accn),
  })
  const oldEntry = prior.entries.find((entry) => entry.symbol === reviewed.symbol)
  if (!oldEntry) throw new Error('prior AGNC entry missing')
  const b1Entry = b1.entries.find((entry) => entry.symbol === reviewed.symbol)
  const newEntry = {
    ...oldEntry, usedForPublication: false, b1Decision: b1Entry?.decision ?? oldEntry.b1Decision,
    b2SourceReview: {
      status: reviewed.reviewStatus,
      filing: { form: reviewed.form, accession: reviewed.accession, filedAt: reviewed.filedAt, url: reviewed.url, periodEnd: reviewed.periodEnd },
      validation: reviewed.validation || null,
    },
    reviewNotes: reviewed.reviewNotes || [], openQuestions: reviewed.openQuestions || [],
    b2Bridge: bridge, gapReasons: bridge.reasons, factIssues: bridge.factIssues,
  }
  const entries = prior.entries.map((entry) => entry.symbol === reviewed.symbol ? newEntry : entry)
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
    role: 'valueprobe-v4-priority-us8-b2-components-stage2-shadow',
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
      'Reviewed original-10-K B2 components are applied for AGNC, ARCC, JXN and SYF. LNC, NLY, RNR and WAL remain at the prior machine gap state.',
      'AGNC uses GAAP preferred carrying value of 1,968 million dollars and exact 2026-01-31 cover shares. The company net book value of 9.35 dollars uses aggregate liquidation preference of 2,033 million dollars and rounded period-end shares; that basis choice remains an open policy question.',
      'JXN is candidate complete and pointEstimateReady. ARCC, SYF and AGNC are complete-with-date-disclosure and remain pointEstimateReady=false because exact shares are later than period end.',
      'All entries usedForPublication=false. Public artifact, policy hash, withholding rules and signal state are unchanged.',
    ],
    nextReview: [
      'LNC still needs preferred stock and intangible asset evidence and an NCI review.',
      'NLY still needs goodwill evidence and NCI allocation of intangibles.',
      'RNR still needs redeemable NCI placement, goodwill/intangibles and EPS reconciliation.',
      'WAL still needs the 100,000 dollar rounding reconciliation, NCI allocation of goodwill/intangibles and share-date treatment.',
      'After the eight US names, inventory the 21 non-US priority listings for B1/B2 data-contract gaps.',
    ],
    sources: [
      ...prior.sources,
      { file: US8_AGNC_COMPONENTS, sha256: sha256(US8_AGNC_COMPONENTS) },
      { file: PRIOR_COMPONENT_LEDGER, sha256: sha256(PRIOR_COMPONENT_LEDGER) },
    ],
  }
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('scripts/research/v4-priority-us8-b2-components-stage2-shadow.mjs')) {
  const check = process.argv.includes('--check')
  const output = JSON.stringify(buildUs8B2Stage2Shadow(), null, 2) + '\n'
  if (check) {
    const existing = fs.readFileSync(US8_B2_STAGE2_OUT, 'utf8')
    if (existing !== output) {
      console.error('US8 B2 stage 2 shadow ledger is out of date: ' + US8_B2_STAGE2_OUT)
      process.exit(1)
    }
    console.log('US8 B2 stage 2 shadow ledger matches ' + US8_B2_STAGE2_OUT)
  } else {
    fs.writeFileSync(US8_B2_STAGE2_OUT, output)
    console.log('wrote ' + US8_B2_STAGE2_OUT)
  }
}
