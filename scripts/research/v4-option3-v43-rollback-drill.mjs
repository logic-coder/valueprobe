import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { buildSignalPolicy } from '../signal-policy.mjs'

const root = process.cwd()
// The historical drill compares the frozen V4.3 candidate against the V3 rollback;
// production now runs V4.4, so read the archived V4.3 rule explicitly.
const active = buildSignalPolicy(root, 'v4.3-both-margin-10')
const rollback = buildSignalPolicy(root, 'v3')
const activeSymbols = new Set(active.rows.map((row) => row.symbol))
const rollbackSymbols = new Set(rollback.rows.map((row) => row.symbol))
const checks = {
  activeIsV43: active.policy.version === 'v4.3-both-margin-10',
  rollbackIsV3: rollback.policy.version === 'v3',
  rollbackRestores220V3Positives: rollback.summary.signals === 220 && rollback.summary.v3Positive === 220,
  everyV3RowIsPositiveMargin: rollback.rows.every((row) => row.v3Value > row.price),
  v43IsSubsetOfV3: [...activeSymbols].every((symbol) => rollbackSymbols.has(symbol)),
  v43Excludes82V3Signals: rollbackSymbols.size - activeSymbols.size === 82,
  rollbackRowsUseV3Anchor: rollback.rows.every((row) => row.anchorSource === 'v3' && row.anchorValue === row.v3Value),
}
const report = { schemaVersion: 1, role: 'anchoredCoverageV4.3-v3-rollback-drill', at: new Date().toISOString(), status: Object.values(checks).every(Boolean) ? 'drill-pass-not-deployed' : 'drill-fail', checks, activeSignals: active.summary.signals, rollbackSignals: rollback.summary.signals, rollbackArtifact: 'scripts/research/v4-option3-v43-rollback-snapshot.json', commands: ['node scripts/signal-policy.mjs --rollback-v3', 'node scripts/signal-policy.mjs --rollback-v3 --out public/data/signals.json'] }
if (report.status !== 'drill-pass-not-deployed') { console.error(JSON.stringify(report, null, 2)); process.exit(1) }
writeFileSync(resolve(root, 'scripts/research/v4-option3-v43-rollback-drill-2026-12-20.json'), JSON.stringify(report, null, 2) + '\n')
const committed = readFileSync(resolve(root, 'scripts/research/v4-option3-v43-rollback-snapshot.json'), 'utf8')
if (committed !== JSON.stringify(rollback, null, 2) + '\n') throw new Error('rollback snapshot is stale; rebuild with --rollback-v3')
console.log(JSON.stringify(report, null, 2))
