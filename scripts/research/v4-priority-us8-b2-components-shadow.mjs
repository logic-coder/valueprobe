// B2 source-component follow-up for the eight US priority names. It applies
// reviewed original-10-K components for ARCC, JXN and SYF on top of the facts
// fixture; AGNC, LNC, NLY, RNR and WAL remain at the prior machine gap state.
import fs from 'node:fs'
import crypto from 'node:crypto'
import { SHADOW_BATCH, SHADOW_POLICY_HASH } from './v4-b1-b2-shadow.mjs'
import { US8_EQUITY_FACTS } from './v4-priority-us8-b2-shadow.mjs'
import { equityBridgeFromFacts } from '../../src/lib/equityBridge.js'

export const US8_B2_COMPONENTS_OUT = 'docs/evidence/v4-priority-us8-b2-components-shadow-2026-12-30.json'
export const US8_EQUITY_COMPONENTS = 'scripts/research/v4-evidence/priority-us8-equity-components-2026-12-30.json'
const MACHINE_LEDGER = 'docs/evidence/v4-priority-us8-b2-shadow-2026-12-30.json'
const B1_LEDGER = 'docs/evidence/v4-priority-us8-b1-shadow-2026-12-30.json'
const SCAN = 'docs/evidence/v4-semantic-risk-scan-1119-2026-12-30.json'
const AS_OF = '2026-12-30'
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const filingIndexUrl = (cik, accn) => 'https://www.sec.gov/Archives/edgar/data/' + Number(cik) + '/' + accn.replace(/-/g, '') + '/' + accn + '-index.htm'

export { SHADOW_BATCH, SHADOW_POLICY_HASH }

export function buildUs8B2ComponentsShadow () {
  const fixture = readJson(US8_EQUITY_FACTS)
  const review = readJson(US8_EQUITY_COMPONENTS)
  const scan = readJson(SCAN)
  const b1 = readJson(B1_LEDGER)
  const machine = readJson(MACHINE_LEDGER)
  const reviewBySymbol = new Map(review.entries.map((entry) => [entry.symbol, entry]))
  const b1BySymbol = new Map(b1.entries.map((entry) => [entry.symbol, entry]))
  const entries = fixture.entries.map((entry) => {
    const reviewed = reviewBySymbol.get(entry.symbol)
    const scanRow = scan.rows.find((row) => row.symbol === entry.symbol)
    const options = {
      symbol: entry.symbol, issuer: entry.issuer, cik: entry.cik, currency: entry.currency, decisionDate: fixture.decisionDate || AS_OF,
      sourceUrl: (fact) => filingIndexUrl(entry.cik, fact.accn),
    }
    if (reviewed?.components) options.components = reviewed.components
    if (reviewed?.shareEvidence) options.shareEvidence = reviewed.shareEvidence
    const bridge = equityBridgeFromFacts(entry.companyfacts, options)
    return {
      symbol: entry.symbol, issuer: entry.issuer, cik: entry.cik, usedForPublication: false,
      baseline: scanRow ? { value: scanRow.baseline.value, marginOfSafety: scanRow.baseline.marginOfSafety, valuationPath: scanRow.baseline.valuationPath, pointEstimateAllowed: scanRow.baseline.pointEstimateAllowed, currency: scanRow.baseline.currency } : null,
      screening: scanRow ? { sic: scanRow.sec?.sic ?? null, sicDescription: scanRow.sec?.sicDescription ?? null, flags: scanRow.flags, reviewPriority: scanRow.reviewPriority } : null,
      b1Decision: b1BySymbol.get(entry.symbol)?.decision ?? null,
      b2SourceReview: reviewed ? {
        status: reviewed.reviewStatus,
        filing: { form: reviewed.form, accession: reviewed.accession, filedAt: reviewed.filedAt, url: reviewed.url, periodEnd: reviewed.periodEnd },
        validation: reviewed.validation || null,
      } : { status: 'pending-source-review', filing: null, validation: null },
      reviewNotes: reviewed?.reviewNotes || [],
      openQuestions: reviewed?.openQuestions || [],
      b2Bridge: bridge, gapReasons: bridge.reasons, factIssues: bridge.factIssues,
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
    schemaVersion: 1,
    role: 'valueprobe-v4-priority-us8-b2-components-shadow',
    generatedAt: AS_OF,
    status: 'candidate-shadow-only',
    candidateOnly: true,
    writesPublicArtifact: false,
    policyHashAtReview: SHADOW_POLICY_HASH,
    publicBatchAtReview: SHADOW_BATCH,
    publicValuesChanged: false,
    counts,
    reasonCounts: sortedReasonCounts,
    relatedMachinePass: { file: MACHINE_LEDGER, sha256: sha256(MACHINE_LEDGER), counts: machine.counts },
    relatedB1Shadow: { file: B1_LEDGER, sha256: sha256(B1_LEDGER), counts: b1.counts },
    notes: [
      'Reviewed original-10-K B2 components are applied for ARCC, JXN and SYF only. AGNC, LNC, NLY, RNR and WAL remain at the prior machine gap state.',
      'JXN is candidate complete and pointEstimateReady under the B2 gate. ARCC and SYF are complete-with-date-disclosure because exact cover-date share counts are later than the period end; they remain pointEstimateReady=false.',
      'ARCC and JXN have no goodwill or intangible asset lines in the reviewed 10-K; SYF has no NCI line. ARCC and SYF report period-end shares rounded to millions and use exact cover-date counts instead.',
      'All entries usedForPublication=false. Public artifact, policy hash, withholding rules and signal state are unchanged.',
    ],
    entries,
    nextReview: [
      'AGNC, LNC, NLY, RNR and WAL still need source-level B2 components and reconciliations.',
      'AGNC still needs NCI/intangible scope and book-per-share reconciliation; LNC still needs preferred-stock and intangible evidence; NLY still needs goodwill/NCI allocation; RNR still needs redeemable NCI placement, goodwill/intangibles and EPS; WAL still needs the 100,000 dollar reconciliation and share-date treatment.',
      'After the eight US names, inventory the 21 non-US priority listings for B1/B2 data-contract gaps.',
    ],
    sources: [
      { file: US8_EQUITY_FACTS, sha256: sha256(US8_EQUITY_FACTS) },
      { file: US8_EQUITY_COMPONENTS, sha256: sha256(US8_EQUITY_COMPONENTS) },
      { file: MACHINE_LEDGER, sha256: sha256(MACHINE_LEDGER) },
      { file: B1_LEDGER, sha256: sha256(B1_LEDGER) },
      { file: SCAN, sha256: sha256(SCAN) },
    ],
  }
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('scripts/research/v4-priority-us8-b2-components-shadow.mjs')) {
  const check = process.argv.includes('--check')
  const output = JSON.stringify(buildUs8B2ComponentsShadow(), null, 2) + '\n'
  if (check) {
    const existing = fs.readFileSync(US8_B2_COMPONENTS_OUT, 'utf8')
    if (existing !== output) {
      console.error('US8 B2 components shadow ledger is out of date: ' + US8_B2_COMPONENTS_OUT)
      process.exit(1)
    }
    console.log('US8 B2 components shadow ledger matches ' + US8_B2_COMPONENTS_OUT)
  } else {
    fs.writeFileSync(US8_B2_COMPONENTS_OUT, output)
    console.log('wrote ' + US8_B2_COMPONENTS_OUT)
  }
}
