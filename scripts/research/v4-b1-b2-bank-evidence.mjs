// Follow-up B2 bank evidence ledger. It applies reviewed 10-K components on top of
// the prior B1/B2 shadow ledger without changing public artifacts or policy.
import fs from 'node:fs'
import crypto from 'node:crypto'
import { buildShadowLedger, SHADOW_BATCH, SHADOW_POLICY_HASH } from './v4-b1-b2-shadow.mjs'
import { equityBridgeFromFacts } from '../../src/lib/equityBridge.js'

export const BANK_EVIDENCE_SHADOW_OUT = 'docs/evidence/v4-b1-b2-shadow-bank-evidence-2026-12-30.json'
export const BANK_COMPONENT_EVIDENCE = 'scripts/research/v4-evidence/equity-bridge-components-2026-12-30.json'
const BANK_FACTS = 'scripts/research/v4-evidence/bank-equity-bridge-facts-2026-12-30.json'
const PRIOR_LEDGER = 'docs/evidence/v4-b1-b2-shadow-2026-12-30.json'
const AS_OF = '2026-12-30'
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const filingIndexUrl = (cik, accn) => 'https://www.sec.gov/Archives/edgar/data/' + Number(cik) + '/' + accn.replace(/-/g, '') + '/' + accn + '-index.htm'

export { SHADOW_BATCH, SHADOW_POLICY_HASH }

export function buildBankEvidenceShadow () {
  const base = buildShadowLedger()
  const bankFixture = readJson(BANK_FACTS)
  const componentEvidence = readJson(BANK_COMPONENT_EVIDENCE)
  const componentsBySymbol = new Map(componentEvidence.entries.map((entry) => [entry.symbol, entry]))
  const bankEntries = bankFixture.entries.map((entry) => {
    const reviewed = componentsBySymbol.get(entry.symbol)
    const options = {
      symbol: entry.symbol, issuer: entry.issuer, cik: entry.cik, currency: entry.currency,
      decisionDate: bankFixture.decisionDate || AS_OF,
      sourceUrl: (row) => filingIndexUrl(entry.cik, row.accn),
    }
    if (reviewed?.components && Object.keys(reviewed.components).length) options.components = reviewed.components
    if (reviewed?.shareEvidence) options.shareEvidence = reviewed.shareEvidence
    const bridge = equityBridgeFromFacts(entry.companyfacts, options)
    return {
      symbol: entry.symbol, issuer: entry.issuer, cik: entry.cik, usedForPublication: false, bridge,
      reviewStatus: reviewed?.reviewStatus || null,
      reviewNotes: reviewed?.reviewNotes || [],
      validation: reviewed?.validation || null,
      openQuestions: reviewed?.openQuestions || [],
    }
  })
  const ibkrBase = base.b2.entries.find((entry) => entry.symbol === 'NASDAQ:IBKR')
  const ibkrReview = componentEvidence.ibkrReview || null
  const ibkrEntry = {
    ...ibkrBase,
    reviewStatus: ibkrReview?.reviewStatus || ibkrBase?.reviewStatus || null,
    reviewNotes: ibkrReview?.reviewNotes || [],
    nciIntangibleAllocationReview: ibkrReview?.allocationReview || null,
    openQuestions: ibkrReview?.openQuestions || [],
  }
  const entries = [...bankEntries, ibkrEntry]
  const counts = {
    residualRouteCandidates: entries.length,
    complete: entries.filter((entry) => entry.bridge.status === 'complete').length,
    bookCompleteTangiblePending: entries.filter((entry) => entry.bridge.status === 'book-complete-tangible-pending').length,
    incomplete: entries.filter((entry) => entry.bridge.status === 'incomplete').length,
    pointEstimateReady: entries.filter((entry) => entry.bridge.pointEstimateReady).length,
  }
  const notes = base.notes.map((note) => note.startsWith('All B2 bridge results are shadow diagnostics.')
    ? 'BPOP, WTFC and UBSI now have complete candidate B2 source chains; RJF and IBKR remain pending. pointEstimateReady is only a candidate-input readiness flag: no public value is restored, and a new policy version plus independent review are still required.'
    : note)
  notes.push(
    'This follow-up ledger keeps the prior 2026-12-30 B1/B2 ledger unchanged for lineage and applies reviewed original-10-K components to the bank B2 entries only.',
    'BPOP and WTFC candidate tangible common equity matches their company-reported non-GAAP reconciliations; UBSI period-end shares and intangibles are taken directly from its 10-K balance sheet and intangible note.',
    'RJF remains pending because its NCI includes an interest arising from the GreensLedge acquisition with goodwill and identifiable intangibles, and the reviewed 10-K does not disclose the NCI allocation.',
    'IBKR remains pending because the reviewed 10-K does not disclose the parent/NCI allocation of its consolidated intangible assets.',
  )
  const sources = [
    ...base.sources,
    { file: BANK_COMPONENT_EVIDENCE, sha256: sha256(BANK_COMPONENT_EVIDENCE) },
    { file: PRIOR_LEDGER, sha256: sha256(PRIOR_LEDGER) },
  ]
  const summary = {
    ...base.summary,
    b2PointEstimateReady: counts.pointEstimateReady,
    b2Complete: counts.complete,
    b2BookCompleteTangiblePending: counts.bookCompleteTangiblePending,
    b2Incomplete: counts.incomplete,
  }
  return {
    ...base,
    schemaVersion: 1,
    role: 'valueprobe-v4-b1-b2-bank-evidence-shadow-ledger',
    generatedAt: AS_OF,
    status: 'candidate-shadow-only',
    notes,
    summary,
    b2: { ...base.b2, counts, entries },
    sources,
    bankComponentEvidence: { file: BANK_COMPONENT_EVIDENCE, sha256: sha256(BANK_COMPONENT_EVIDENCE) },
    priorLedger: { file: PRIOR_LEDGER, sha256: sha256(PRIOR_LEDGER) },
  }
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('scripts/research/v4-b1-b2-bank-evidence.mjs')) {
  const check = process.argv.includes('--check')
  const output = JSON.stringify(buildBankEvidenceShadow(), null, 2) + '\n'
  if (check) {
    const existing = fs.readFileSync(BANK_EVIDENCE_SHADOW_OUT, 'utf8')
    if (existing !== output) {
      console.error('Bank-evidence B1/B2 shadow ledger is out of date: ' + BANK_EVIDENCE_SHADOW_OUT)
      process.exit(1)
    }
    console.log('Bank-evidence B1/B2 shadow ledger matches ' + BANK_EVIDENCE_SHADOW_OUT)
  } else {
    fs.writeFileSync(BANK_EVIDENCE_SHADOW_OUT, output)
    console.log('wrote ' + BANK_EVIDENCE_SHADOW_OUT)
  }
}
