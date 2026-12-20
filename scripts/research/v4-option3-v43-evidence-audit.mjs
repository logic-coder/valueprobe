import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { verifyV43Release, V43_MANIFEST_SHA256 } from './v4-option3-v43-release-verify.mjs'
import { verifySignalPolicy } from '../signal-policy.mjs'
import { verifyForwardShadowLedger } from './v4-option3-v43-forward-shadow-ledger.mjs'
import { buildForwardShadowStatus, FORWARD_STATUS_PATH } from './v4-option3-v43-forward-shadow-status.mjs'
import { buildMonitorReport, MONITOR_STATUS_PATH } from './v4-option3-v43-monitor.mjs'

const root = process.cwd()
const read = (p) => readFileSync(resolve(root, p), 'utf8')
const release = verifyV43Release(root)
const signals = verifySignalPolicy(root)
const ledger = verifyForwardShadowLedger(root)
const forward = buildForwardShadowStatus(root)
const monitor = buildMonitorReport(root)
const cutover = JSON.parse(read('scripts/research/v4-option3-v43-cutover-record.json')).productionCutoverExecuted === true
const checks = {
  sealedReleaseManifest: release.ok === true,
  signalPolicyRebuilds: signals.ok === true,
  forwardShadowLedger: ledger.ok === true,
  forwardShadowStatusFile: read(FORWARD_STATUS_PATH) === JSON.stringify(forward, null, 2) + '\n',
  monitorStatusFile: read(MONITOR_STATUS_PATH) === JSON.stringify(monitor, null, 2) + '\n',
  monitorGreen: monitor.status === 'green',
  noOutcomeYet: forward.status === 'awaiting-outcomes',
  liveCutoverRecord: cutover === true,
}
const report = { schemaVersion: 1, role: 'anchoredCoverageV4.3-evidence-reproducibility-audit', at: '2026-12-20', manifestSha256: V43_MANIFEST_SHA256, checks, ok: Object.values(checks).every(Boolean), sealedManifestPredatesCutover: release.productionCutoverExecuted === false, productionCutoverExecuted: cutover, monitorStatus: monitor.status, forwardStatus: forward.status }
console.log(JSON.stringify(report, null, 2))
if (!report.ok) process.exitCode = 1
