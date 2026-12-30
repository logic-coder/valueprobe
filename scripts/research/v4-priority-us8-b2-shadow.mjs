// First-pass B2 machine shadow for the eight US names in the 29-name priority
// residual-income queue. It uses first-filed SEC companyfacts and does not
// write the public artifact or change the current v4 policy.
import fs from 'node:fs'
import crypto from 'node:crypto'
import { SHADOW_BATCH, SHADOW_POLICY_HASH } from './v4-b1-b2-shadow.mjs'
import { equityBridgeFromFacts } from '../../src/lib/equityBridge.js'

export const US8_B2_SHADOW_OUT = 'docs/evidence/v4-priority-us8-b2-shadow-2026-12-30.json'
export const US8_EQUITY_FACTS = 'scripts/research/v4-evidence/priority-us8-equity-facts-2026-12-30.json'
export const US8_SYMBOLS = ['NASDAQ:AGNC', 'NASDAQ:ARCC', 'NYSE:JXN', 'NYSE:LNC', 'NYSE:NLY', 'NYSE:RNR', 'NYSE:SYF', 'NYSE:WAL']
const SCAN = 'docs/evidence/v4-semantic-risk-scan-1119-2026-12-30.json'
const AS_OF = '2026-12-30'
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const filingIndexUrl = (cik, accn) => 'https://www.sec.gov/Archives/edgar/data/' + Number(cik) + '/' + accn.replace(/-/g, '') + '/' + accn + '-index.htm'

export { SHADOW_BATCH, SHADOW_POLICY_HASH }

export function buildUs8B2Shadow () {
  const fixture = readJson(US8_EQUITY_FACTS)
  const scan = readJson(SCAN)
  const entries = fixture.entries.map((entry) => {
    const row = scan.rows.find((item) => item.symbol === entry.symbol)
    const bridge = equityBridgeFromFacts(entry.companyfacts, {
      symbol: entry.symbol, issuer: entry.issuer, cik: entry.cik, currency: entry.currency, decisionDate: fixture.decisionDate || AS_OF,
      sourceUrl: (fact) => filingIndexUrl(entry.cik, fact.accn),
    })
    return {
      symbol: entry.symbol, issuer: entry.issuer, cik: entry.cik, usedForPublication: false,
      baseline: row ? { value: row.baseline.value, marginOfSafety: row.baseline.marginOfSafety, valuationPath: row.baseline.valuationPath, pointEstimateAllowed: row.baseline.pointEstimateAllowed, currency: row.baseline.currency } : null,
      screening: row ? { sic: row.sec?.sic ?? null, sicDescription: row.sec?.sicDescription ?? null, flags: row.flags, reviewPriority: row.reviewPriority } : null,
      annualDocumentFromScan: row?.sec?.latestAnnual ?? null,
      b1ReviewStatus: 'pending-primary-source-review',
      b2MachineBridge: bridge,
      gapReasons: bridge.reasons,
      factIssues: bridge.factIssues,
    }
  })
  const reasonCounts = {}
  for (const entry of entries) for (const reason of entry.gapReasons) reasonCounts[reason] = (reasonCounts[reason] || 0) + 1
  const sortedReasonCounts = Object.fromEntries(Object.entries(reasonCounts).sort(([left], [right]) => left.localeCompare(right)))
  const counts = {
    names: entries.length,
    pointEstimateReady: entries.filter((entry) => entry.b2MachineBridge.pointEstimateReady).length,
    complete: entries.filter((entry) => entry.b2MachineBridge.status === 'complete').length,
    bookCompleteTangiblePending: entries.filter((entry) => entry.b2MachineBridge.status === 'book-complete-tangible-pending').length,
    incomplete: entries.filter((entry) => entry.b2MachineBridge.status === 'incomplete').length,
  }
  return {
    schemaVersion: 1,
    role: 'valueprobe-v4-priority-us8-b2-machine-shadow',
    generatedAt: AS_OF,
    status: 'candidate-shadow-only-machine-pass',
    candidateOnly: true,
    writesPublicArtifact: false,
    policyHashAtReview: SHADOW_POLICY_HASH,
    publicBatchAtReview: SHADOW_BATCH,
    publicValuesChanged: false,
    notes: [
      'First-pass B2 machine coverage for the eight US names in the 29-name priority residual-income queue. B1 source review is still pending for all eight.',
      'No hand-reviewed component overrides are applied in this pass. Missing facts remain pending; no zero is inferred.',
      'All entries are shadow diagnostics and usedForPublication=false. Public artifact, policy hash, withholding rules and signal state are unchanged.',
      'RJF and IBKR from the prior B1/B2 batches are not part of this eight-name machine pass.',
    ],
    counts,
    reasonCounts: sortedReasonCounts,
    entries,
    nextReview: [
      'B1: issuer/business/model source evidence for mortgage REITs, BDC, life and non-life insurance, consumer finance and bank names.',
      'B2: source-level preferred stock, NCI, goodwill/intangible, redeemable NCI, share count and EPS reconciliation evidence.',
      'Any data gap must be resolved from the original 10-K, not inferred from the missing XBRL fact.',
    ],
    sources: [
      { file: SCAN, sha256: sha256(SCAN) },
      { file: US8_EQUITY_FACTS, sha256: sha256(US8_EQUITY_FACTS) },
    ],
  }
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('scripts/research/v4-priority-us8-b2-shadow.mjs')) {
  const check = process.argv.includes('--check')
  const output = JSON.stringify(buildUs8B2Shadow(), null, 2) + '\n'
  if (check) {
    const existing = fs.readFileSync(US8_B2_SHADOW_OUT, 'utf8')
    if (existing !== output) {
      console.error('US8 B2 machine shadow ledger is out of date: ' + US8_B2_SHADOW_OUT)
      process.exit(1)
    }
    console.log('US8 B2 machine shadow ledger matches ' + US8_B2_SHADOW_OUT)
  } else {
    fs.writeFileSync(US8_B2_SHADOW_OUT, output)
    console.log('wrote ' + US8_B2_SHADOW_OUT)
  }
}
