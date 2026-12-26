#!/usr/bin/env node
// Final umbrella after independent review and protocol amendment:
// ALLY one-issuer operating-lease capex extension accepted (22 counted);
// WAL net-of-proceeds series rejected from primary coverage (sensitivity only).
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const EXTENSIONS_SUMMARY_PATH = 'docs/evidence/v4-residual-income-cash-extensions-summary-2026-12-26.json'
const MAIN = 'docs/evidence/v4-residual-income-cash-per-share-2026-12-26.json'
const WAL = 'docs/evidence/v4-residual-income-wal-cash-provisional-2026-12-26.json'
const ALLY = 'docs/evidence/v4-residual-income-ally-cash-provisional-2026-12-26.json'
const protocol = 'scripts/research/v4-residual-income-global-prospective-protocol-2026-12-26.json'
const readText = (path) => readFileSync(resolve(ROOT, path), 'utf8')
const readJson = (path) => JSON.parse(readText(path))
const sha = (text) => createHash('sha256').update(text).digest('hex')

export function buildCashExtensionSummary () {
  const main = readJson(MAIN)
  const wal = readJson(WAL)
  const ally = readJson(ALLY)
  return {
    schemaVersion: 1,
    role: 'v4-residual-income-cash-extensions-summary',
    generatedAt: '2026-12-26',
    status: 'ally-extension-accepted-after-review-and-amendment; wal-rejected-sensitivity-only',
    currentCounted: main.summary.candidateSignalsWithComplete2016to2025Cash,
    requiredResolvedFor30SignalCohort: main.summary.requiredResolvedFor30SignalCohort,
    baseTwentyOneCount: main.summary.baseTwentyOneCount,
    countedExtensions: [{ symbol: ally.symbol, status: ally.status, counted: true, evidence: ALLY, evidenceSha256: sha(readText(ALLY)), definition: 'cash purchases of operating lease assets (vehicle fleet); filing line Purchases of operating lease assets / us-gaap:PaymentsToAcquireLeaseReceivables. Accepted only under protocol amendment2 2026-12-26T05:32:41.000Z. Outcome-unseen post-hoc one-issuer definition extension; not generic PP&E.' }],
    rejectedSensitivityOnly: [{ symbol: wal.symbol, status: wal.status, counted: false, evidence: WAL, evidenceSha256: sha(readText(WAL)), reason: 'PaymentsForProceedsFromProductiveAssets is net of sales/disposal proceeds; using it would be CFO - purchases + disposal proceeds, not CFO - gross capex. Not a valid primary cfo-minus-capex extension; sensitivity only.' }],
    remaining: { candidateSignalsWithoutDerivedCashSeries: main.summary.candidateSignalsWithoutDerivedCashSeries, derivedSeriesStillNeededFor23: main.summary.minimumMoreResolvedNeeded, outcomeResolved: 0, gatePassed: false, note: '23 is the minimum number of resolved outcomes required for 30 signals under maximumUnresolvedShare=0.25. 22 derived series is NOT 23 resolved outcomes and no gate is passed.' },
    protocol: { file: protocol, sha256: sha(readText(protocol)), amendmentAt: '2026-12-26T05:32:41.000Z', amendmentOutcomeReadAt: null },
    note: 'counted derived series 22 after protocol amendment2; one still missing. Confirmatory=false, thresholds/membership/discount unchanged, no outcome read, no snapshot installation, public claim research-preview.'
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
