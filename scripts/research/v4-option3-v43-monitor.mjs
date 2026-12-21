import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { legacySignalPolicy } from '../signal-policy.mjs'
import { baselineJson, verifyBaselineArchive } from './baseline-archive.mjs'

export const MONITOR_STATUS_PATH = 'scripts/research/v4-option3-v43-monitor-status-2026-12-20.json'
export const MONITOR_POLICY_PATH = 'scripts/research/v4-option3-v43-monitor-policy.json'
const read = (root, p) => JSON.parse(readFileSync(resolve(root, p), 'utf8'))

export function buildMonitorReport (root = process.cwd()) {
  // After the 2026-12-21 refresh, production moved to V4.4. This V4.3 monitor is the frozen historical-baseline check.
  const s = baselineJson(root, 'public/data/signals.json')
  const v3 = baselineJson(root, 'public/data/intrinsic/v3.json')
  const v4 = baselineJson(root, 'public/data/intrinsic/v4.json')
  const publish = baselineJson(root, 'public/data/publish.json')
  const policy = read(root, MONITOR_POLICY_PATH)
  const cutover = baselineJson(root, 'scripts/research/v4-option3-v43-cutover-record.json')
  const archiveOk = verifyBaselineArchive(root).ok === true
  const legacy = legacySignalPolicy(root)
  const v3pos = Object.entries(v3.entries).filter(([, e]) => e.status === 'ok' && e.price > 0 && e.value > e.price).map(([symbol]) => symbol)
  const v3posSet = new Set(v3pos)
  const candidate = s.rows.map((r) => r.symbol)
  const checks = {
    signalArtifactRebuilds: archiveOk && JSON.stringify(legacy) === JSON.stringify(s),
    snapshotCountsMatch: s.summary.universe === policy.baseline.universe && s.summary.valued === policy.baseline.valued && s.summary.v3Positive === policy.baseline.v3Positive && s.summary.signals === policy.baseline.signals && s.summary.pointEstimateAllowedSignals === policy.baseline.pointEstimateAllowedSignals,
    allCandidateRulesHold: s.rows.every((r) => r.v3Margin >= 0.1 && r.anchoredMargin >= 0.1 && r.price > 0 && r.v3Value > r.price),
    candidateSubsetOfV3Positive: candidate.every((symbol) => v3posSet.has(symbol)),
    candidateCountEquals138: candidate.length === 138,
    publishNotBlocked: publish.status !== 'blocked',
    publishSnapshotMatchesV4: publish.generatedAt === v4.generatedAt,
    cutoverMatched: cutover.productionCutoverExecuted === true && cutover.liveVerification.signalsJson.signals === s.summary.signals && cutover.liveVerification.signalsJson.pointEstimateAllowedSignals === s.summary.pointEstimateAllowedSignals,
    valuedNotBelow90PctBaseline: s.summary.valued >= policy.baseline.valued * 0.9,
    refusalAtMost25Pct: (s.summary.universe - s.summary.valued) / s.summary.universe <= 0.25,
    warningBaselineMatches: JSON.stringify(v4.coverage.warnings ?? {}) === JSON.stringify(policy.baseline.warnings),
  }
  const failed = Object.entries(checks).filter(([, ok]) => !ok).map(([k]) => k)
  const warnings = v4.coverage.warnings ?? {}
  const warningTotal = Object.values(warnings).reduce((a, b) => a + b, 0)
  return {
    schemaVersion: 1,
    role: 'anchoredCoverageV4.3-frozen-baseline-monitor-status',
    scope: 'frozen-2026-12-15-v4.3-baseline; active production after 2026-12-21 is V4.4 and is audited by verifySignalPolicy',
    at: policy.effectiveAt,
    asOfSnapshot: s.generatedAt,
    status: failed.length ? 'alert' : 'green',
    failedChecks: failed,
    checks,
    snapshot: { universe: s.summary.universe, valued: s.summary.valued, refused: s.summary.universe - s.summary.valued, refusalRate: (s.summary.universe - s.summary.valued) / s.summary.universe, v3Positive: s.summary.v3Positive, signals: s.summary.signals, pointEstimateAllowedSignals: s.summary.pointEstimateAllowedSignals, signalShareOfValued: s.summary.signals / s.summary.valued, warnings: warnings, warningTotal },
    drift: { baselineSnapshot: policy.baseline, delta: { valued: s.summary.valued - policy.baseline.valued, signals: s.summary.signals - policy.baseline.signals, v3Positive: s.summary.v3Positive - policy.baseline.v3Positive, pointEstimateAllowed: s.summary.pointEstimateAllowedSignals - policy.baseline.pointEstimateAllowedSignals } },
    outcomes: { registeredAwaiting: 220, resolved: 0, gateResolutionPending: true, formalMaturityEarliest: '2036-12-15' },
    escalation: policy.escalation,
  }
}

if (process.argv[1] && resolve(process.argv[1]).endsWith('v4-option3-v43-monitor.mjs')) {
  const report = buildMonitorReport(process.cwd())
  if (process.argv.includes('--check')) {
    const committed = readFileSync(resolve(process.cwd(), MONITOR_STATUS_PATH), 'utf8')
    const ok = committed === JSON.stringify(report, null, 2) + '\n'
    process.stdout.write(JSON.stringify({ ok, status: report.status, failedChecks: report.failedChecks }) + '\n')
    if (!ok) process.exitCode = 1
  } else {
    writeFileSync(resolve(process.cwd(), MONITOR_STATUS_PATH), JSON.stringify(report, null, 2) + '\n')
    process.stdout.write(JSON.stringify({ status: report.status, failedChecks: report.failedChecks, snapshot: report.snapshot }) + '\n')
  }
}
