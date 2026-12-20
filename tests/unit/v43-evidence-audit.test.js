import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
describe('V4.3 consolidated evidence audit', () => {
  it('passes all sealed, rebuild, forward-shadow, monitor and cutover checks', () => {
    const out = execFileSync(process.execPath, ['scripts/research/v4-option3-v43-evidence-audit.mjs'], { cwd: process.cwd(), encoding: 'utf8' })
    const report = JSON.parse(out)
    expect(report.ok).toBe(true)
    expect(report.checks).toMatchObject({ sealedReleaseManifest: true, signalPolicyRebuilds: true, forwardShadowLedger: true, forwardShadowStatusFile: true, monitorStatusFile: true, monitorGreen: true, liveCutoverRecord: true })
    expect(report.monitorStatus).toBe('green')
    expect(report.forwardStatus).toBe('awaiting-outcomes')
  })
})
