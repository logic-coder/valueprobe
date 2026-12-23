#!/usr/bin/env node
// Evidence-completion ledger: read-only accounting of why valued names cannot be
// point estimates, plus the release-sample input gaps. It changes no policy.
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const ROOT = process.cwd() + '/'
const ARTIFACT = ROOT + 'public/data/intrinsic/v4.json'
const VALIDATION = ROOT + 'public/research/v4-research-validation.json'
const OUT = ROOT + 'public/research/v4-evidence-gap-ledger.json'
const BLOCKERS = new Set(['CASH_UNAVAILABLE', 'ROUTE_UNVERIFIED', 'MODEL_DISAGREEMENT', 'TINY_PRICED_BASE', 'CASH_BASIS_BROAD', 'FUNDING_ROE_LEVEL_ONLY', 'GROWTH_EXCEEDS_FUNDING_ROE', 'PROXY_PATH', 'CASH_PROXY_UNINDEPENDENT', 'CASH_SHORTFALL'])
const sha = (path) => createHash('sha256').update(fs.readFileSync(path)).digest('hex')

export function buildEvidenceGapLedger () {
  const artifact = JSON.parse(fs.readFileSync(ARTIFACT, 'utf8'))
  const validation = JSON.parse(fs.readFileSync(VALIDATION, 'utf8'))
  const entries = Object.values(artifact.entries)
  const valued = entries.filter((entry) => entry.status === 'ok')
  const nonPoint = valued.filter((entry) => !entry.inputs.pointEstimateAllowed)
  const blockerCounts = {}
  const singleBlockerCounts = {}
  const records = []
  for (const entry of nonPoint) {
    const blockers = [...new Set(entry.warnings.filter((code) => BLOCKERS.has(code)))]
    for (const code of blockers) blockerCounts[code] = (blockerCounts[code] ?? 0) + 1
    if (blockers.length === 1) singleBlockerCounts[blockers[0]] = (singleBlockerCounts[blockers[0]] ?? 0) + 1
    records.push({ symbol: entry.symbol, comparability: entry.inputs.comparability, blockers })
  }
  const single = Object.values(singleBlockerCounts).reduce((sum, count) => sum + count, 0)
  const release = validation.releaseSample?.blockingReasons ?? null
  return {
    schemaVersion: 1, kind: 'v4-evidence-gap-ledger', generatedAt: artifact.generatedAt,
    sources: { artifactSha256: sha(ARTIFACT), validationSha256: sha(VALIDATION), policyHash: artifact.policyHash },
    summary: {
      universe: entries.length, valued: valued.length, pointEstimateAllowed: valued.length - nonPoint.length,
      nonPoint: nonPoint.length, scenario: valued.filter((entry) => entry.inputs.comparability === 'scenario').length,
      nonComparable: valued.filter((entry) => entry.inputs.comparability === 'non-comparable').length,
      blockerCounts: Object.fromEntries(Object.entries(blockerCounts).sort((a, b) => b[1] - a[1])),
      singleBlockerCounts: Object.fromEntries(Object.entries(singleBlockerCounts).sort((a, b) => b[1] - a[1])),
      singleBlocker: single, multiOrUnknownBlocker: nonPoint.length - single,
      pointCeilingIfEverySingleBlockerIsResolved: valued.length - nonPoint.length + single,
    },
    releaseSample: release ? { universe: validation.releaseSample.universe, outputs: release.outputs, blocked: release.blocked, reasons: release.reasons } : null,
    records,
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const ledger = buildEvidenceGapLedger()
  const text = JSON.stringify(ledger, null, 2) + '\n'
  if (process.argv.includes('--check')) {
    const current = fs.readFileSync(OUT, 'utf8')
    if (current !== text) { console.error('evidence-gap ledger is stale; rerun without --check'); process.exit(1) }
    console.log('evidence-gap ledger current', ledger.summary.pointEstimateAllowed, 'point;', ledger.summary.singleBlocker, 'single-blocker')
  } else {
    fs.writeFileSync(OUT, text)
    console.log(JSON.stringify(ledger.summary, null, 2))
  }
}
