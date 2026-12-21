import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  CORRECTED_ROLLBACK_SNAPSHOT,
  ROLLBACK_SNAPSHOT,
  buildSignalPolicy,
  pauseSignalPolicy,
  signalArtifactSha256,
  signalArtifactText,
} from '../signal-policy.mjs'

const root = process.cwd()
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')
const round4Margin = (row) => Math.round(((row.anchorValue - row.price) / row.anchorValue) * 10000) / 10000
// The historical drill replays the archived V4.3 candidate against the corrected
// V3 research snapshot. The production fallback is separate: screening is
// paused until a fallback rule passes the qualification review.
const historicalV43 = buildSignalPolicy(root, 'v4.3-both-margin-10')
const production = buildSignalPolicy(root)
const paused = pauseSignalPolicy(production, '2026-12-20T00:00:00.000Z')
const rollback = buildSignalPolicy(root, 'v3')
const staleBytes = readFileSync(resolve(root, ROLLBACK_SNAPSHOT))
const stale = JSON.parse(staleBytes.toString('utf8'))
const activeSymbols = new Set(historicalV43.rows.map((row) => row.symbol))
const rollbackSymbols = new Set(rollback.rows.map((row) => row.symbol))
const staleMismatches = stale.rows.filter((row) => Math.abs(row.anchoredMargin - (row.anchorValue - row.price) / row.anchorValue) >= 5e-5)
const checks = {
  activeIsV43: historicalV43.policy.version === 'v4.3-both-margin-10',
  productionIsActiveV44: production.policy.version === 'v4.4-comparable-both-margin-10' && production.summary.signals === 52,
  rollbackIsCorrectedV3: rollback.policy.version === 'v3-corrected-1' && rollback.policy.parentVersion === 'v3',
  rollbackRestores220V3Positives: rollback.summary.signals === 220 && rollback.summary.v3Positive === 220,
  everyV3RowIsPositiveMargin: rollback.rows.every((row) => row.v3Value > row.price),
  v43IsSubsetOfV3: [...activeSymbols].every((symbol) => rollbackSymbols.has(symbol)),
  v43Excludes82V3Signals: rollbackSymbols.size - activeSymbols.size === 82,
  rollbackRowsUseV3Anchor: rollback.rows.every((row) => row.anchorSource === 'v3' && row.anchorValue === row.v3Value),
  everyCorrectedMarginMatchesItsAnchor: rollback.rows.every((row) => row.anchoredMargin === row.v3Margin && Math.abs(row.anchoredMargin - round4Margin(row)) < 5e-5),
  originalSnapshotPreserved: rollback.correction.originalSha256 === sha256(staleBytes),
  originalHad151MismatchedMargins: staleMismatches.length === 151 && rollback.correction.originalRowsWithChangedMargin === 151,
  correctedSnapshotFileMatches: readFileSync(resolve(root, CORRECTED_ROLLBACK_SNAPSHOT), 'utf8') === signalArtifactText(rollback),
  publicFallbackIsPausedNotV3: paused.state === 'paused' && paused.rows.length === 0 && paused.summary.signals === 0,
  pausedKeepsOnlyLastQualifiedReference: paused.summary.retainedSignals === 52 && paused.lastQualified.rows.length === 52 && paused.lastQualified.sha256 === signalArtifactSha256(production),
}
const report = {
  schemaVersion: 1,
  role: 'anchoredCoverageV4.4-v3corrected-rollback-pause-drill',
  at: new Date().toISOString(),
  status: Object.values(checks).every(Boolean) ? 'drill-pass-not-deployed' : 'drill-fail',
  checks,
  activeSignals: production.summary.signals,
  historicalV43Signals: historicalV43.summary.signals,
  rollbackSignals: rollback.summary.signals,
  rollbackArtifact: CORRECTED_ROLLBACK_SNAPSHOT,
  originalSnapshot: ROLLBACK_SNAPSHOT,
  originalSnapshotSha256: sha256(staleBytes),
  originalRowsWithChangedMargin: staleMismatches.length,
  paused: { state: paused.state, currentSignals: paused.summary.signals, retainedSignals: paused.summary.retainedSignals },
  commands: [
    'node scripts/signal-policy.mjs --select paused',
    'node scripts/signal-policy.mjs --check',
    'node scripts/signal-policy.mjs --select active',
    'node scripts/signal-policy.mjs --check',
  ],
}
if (report.status !== 'drill-pass-not-deployed') { console.error(JSON.stringify(report, null, 2)); process.exit(1) }
writeFileSync(resolve(root, 'scripts/research/v4-option3-v43-rollback-drill-2026-12-20.json'), JSON.stringify(report, null, 2) + '\n')
if (readFileSync(resolve(root, CORRECTED_ROLLBACK_SNAPSHOT), 'utf8') !== signalArtifactText(rollback)) throw new Error('corrected rollback snapshot is stale; rebuild with --rollback-v3')
console.log(JSON.stringify(report, null, 2))
