#!/usr/bin/env node
// Final umbrella after independent reviews and pre-outcome protocol amendments:
// ALLY and NLY are one-issuer financial-specific capex extensions (23 counted
// derived series); WAL net-of-proceeds remains rejected sensitivity-only.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const EXTENSIONS_SUMMARY_PATH = 'docs/evidence/v4-residual-income-cash-extensions-summary-2026-12-26.json'
const MAIN = 'docs/evidence/v4-residual-income-cash-per-share-2026-12-26.json'
const WAL = 'docs/evidence/v4-residual-income-wal-cash-provisional-2026-12-26.json'
const ALLY = 'docs/evidence/v4-residual-income-ally-cash-provisional-2026-12-26.json'
const NLY = 'docs/evidence/v4-residual-income-nly-cash-provisional-2026-12-28.json'
const protocol = 'scripts/research/v4-residual-income-global-prospective-protocol-2026-12-26.json'
const readText = (path) => readFileSync(resolve(ROOT, path), 'utf8')
const readJson = (path) => JSON.parse(readText(path))
const sha = (text) => createHash('sha256').update(text).digest('hex')

export function buildCashExtensionSummary () {
  const main = readJson(MAIN)
  const wal = readJson(WAL)
  const ally = readJson(ALLY)
  const nly = readJson(NLY)
  return {
    schemaVersion: 1,
    role: 'v4-residual-income-cash-extensions-summary',
    generatedAt: '2026-12-28',
    status: 'ally-nly-one-issuer-extensions-accepted-after-review-amendment3; wal-rejected-sensitivity-only',
    currentCounted: main.summary.candidateSignalsWithComplete2016to2025Cash,
    requiredResolvedFor30SignalCohort: main.summary.requiredResolvedFor30SignalCohort,
    baseTwentyOneCount: main.summary.baseTwentyOneCount,
    countedExtensions: [
      { symbol: ally.symbol, status: ally.status, counted: true, evidence: ALLY, evidenceSha256: sha(readText(ALLY)), definition: 'cash purchases of operating lease assets (vehicle fleet); filing line Purchases of operating lease assets / us-gaap:PaymentsToAcquireLeaseReceivables. Accepted under protocol amendment2 2026-12-26T05:32:41.000Z.' },
      { symbol: nly.symbol, status: nly.status, counted: true, evidence: NLY, evidenceSha256: sha(readText(NLY)), definition: 'gross cash purchases of direct mortgage servicing rights (MSR); Payments on purchases of MSR / us-gaap:PaymentsToAcquireMortgageServicingRightsMSR. Accepted under protocol amendment3 2026-12-28T01:34:17.000Z. Direct-MSR-only excludes interests in MSR; OCF restatement warning included.' },
    ],
    rejectedSensitivityOnly: [{ symbol: wal.symbol, status: wal.status, counted: false, evidence: WAL, evidenceSha256: sha(readText(WAL)), reason: 'PaymentsForProceedsFromProductiveAssets is net of sales/disposal proceeds; using it would be CFO - purchases + disposal proceeds, not CFO - gross capex. Not a valid primary cfo-minus-capex extension; sensitivity only.' }],
    remaining: { candidateSignalsWithoutDerivedCashSeries: main.summary.candidateSignalsWithoutDerivedCashSeries, derivedSeriesStillNeededFor23: main.summary.minimumMoreResolvedNeeded, outcomeResolved: 0, gatePassed: false, note: '23 derived series equals the minimum number of resolved outcomes required for 30 signals under maximumUnresolvedShare=0.25 arithmetically, but this is NOT 23 resolved outcomes and no gate is passed.' },
    protocol: { file: protocol, sha256: sha(readText(protocol)), amendmentAt: '2026-12-28T01:34:17.000Z', amendmentOutcomeReadAt: null },
    note: 'counted derived series23 after protocol amendment3; still outcomeResolved=0 and gatePassed=false. Confirmatory=false, thresholds/membership/discount unchanged, no outcome read, no snapshot installation, public claim research-preview.'
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = buildCashExtensionSummary()
  const text = JSON.stringify(out, null, 2) + '\n'
  if (process.argv.includes('--check')) {
    if (readText(EXTENSIONS_SUMMARY_PATH) !== text) throw Error('extensions summary is stale')
    console.log(JSON.stringify({ ok: true, status: out.status, counted: out.currentCounted, remaining: out.remaining }, null, 2))
  } else {
    writeFileSync(resolve(ROOT, EXTENSIONS_SUMMARY_PATH), text)
    console.log(JSON.stringify(out, null, 2).slice(0, 5000))
  }
}
