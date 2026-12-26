#!/usr/bin/env node
// Umbrella summary for the two non-counted US provisional cash series.
// Nothing here changes the counted 21-candidate dataset or the protocol.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const EXTENSIONS_SUMMARY_PATH = 'docs/evidence/v4-residual-income-cash-extensions-summary-2026-12-26.json'
const MAIN = 'docs/evidence/v4-residual-income-cash-per-share-2026-12-26.json'
const WAL = 'docs/evidence/v4-residual-income-wal-cash-provisional-2026-12-26.json'
const ALLY = 'docs/evidence/v4-residual-income-ally-cash-provisional-2026-12-26.json'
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
    status: 'provisional-definition-extensions-pending-independent-review',
    currentCounted: main.summary.candidateSignalsWithComplete2016to2025Cash,
    requiredResolvedFor30SignalCohort: main.summary.requiredResolvedFor30SignalCohort,
    countedExtensions: 0,
    provisionalExtensions: [
      { symbol: wal.symbol, status: wal.status, counted: false, evidence: WAL, evidenceSha256: sha(readText(WAL)), definition: 'SEC PaymentsForProceedsFromProductiveAssets: purchase of premises, equipment and other assets, net; original FY2025 10-K line confirms net.' },
      { symbol: ally.symbol, status: ally.status, counted: false, evidence: ALLY, evidenceSha256: sha(readText(ALLY)), definition: 'SEC PaymentsToAcquireLeaseReceivables / filing line Purchases of operating lease assets: vehicle fleet capex, financial-specific long-lived operating asset definition extension; FY2016 from original 10-K.' },
    ],
    ifBothProvisionalAccepted: { countedSeries: 23, requiredResolved: 23, meetsDerivedSeriesRequirement: true, stillNotAnOutcomeOrValidation: true },
    note: 'The 23 figure is only derived-series count if both provisional definition extensions were accepted after independent review. They are NOT currently counted; no gate is passed, no outcome read, no snapshot/protocol modification. Any acceptance requires pre-registration of the capex mapping before outcomes and independent review.'
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = buildCashExtensionSummary()
  const text = JSON.stringify(out, null, 2) + '\n'
  if (process.argv.includes('--check')) {
    if (readText(EXTENSIONS_SUMMARY_PATH) !== text) throw Error('extensions summary is stale')
    console.log(JSON.stringify({ ok: true, status: out.status, ifBothProvisionalAccepted: out.ifBothProvisionalAccepted }, null, 2))
  } else {
    writeFileSync(resolve(ROOT, EXTENSIONS_SUMMARY_PATH), text)
    console.log(JSON.stringify(out, null, 2).slice(0, 5000))
  }
}
