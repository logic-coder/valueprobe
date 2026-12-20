import { afterEach, describe, expect, it } from 'vitest'
import { appendFileSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { V43_MANIFEST, V43_MANIFEST_SHA256, verifyV43Release } from '../../scripts/research/v4-option3-v43-release-verify.mjs'

const root = process.cwd()
const tempRoots = []
afterEach(() => { while (tempRoots.length) rmSync(tempRoots.pop(), { recursive: true, force: true }) })

function copyArtifactSet () {
  const dir = mkdtempSync(join(tmpdir(), 'v43-release-verify-'))
  tempRoots.push(dir)
  const manifest = JSON.parse(readFileSync(join(root, V43_MANIFEST), 'utf8'))
  mkdirSync(join(dir, dirname(V43_MANIFEST)), { recursive: true })
  copyFileSync(join(root, V43_MANIFEST), join(dir, V43_MANIFEST))
  for (const rel of Object.keys(manifest.artifacts)) {
    mkdirSync(join(dir, dirname(rel)), { recursive: true })
    copyFileSync(join(root, rel), join(dir, rel))
  }
  return dir
}

describe('V4.3 release manifest verifier', () => {
  it('accepts the committed release set without claiming a live cutover', () => {
    const report = verifyV43Release(root)
    expect(report.ok).toBe(true)
    expect(report.manifestSha256).toBe(V43_MANIFEST_SHA256)
    expect(report.artifactHashesMatched).toBe(12)
    expect(report.checks.gateAllNineSafetyGatesPass).toBe(true)
    expect(report.checks.shadowCountsAre138of220).toBe(true)
    expect(report.productionCutoverExecuted).toBe(false)
  })

  it('rejects a tampered artifact even when the manifest itself is unchanged', () => {
    const dir = copyArtifactSet()
    expect(verifyV43Release(dir).ok).toBe(true)
    appendFileSync(join(dir, 'scripts/research/v4-option3-v43-bothmargin10-candidate.json'), ' ')
    const report = verifyV43Release(dir)
    expect(report.ok).toBe(false)
    expect(report.checks.artifactHashes).toBe(false)
  })

  it('rejects a different pinned manifest digest', () => {
    const report = verifyV43Release(root, { expectedManifestSha256: '0'.repeat(64) })
    expect(report.ok).toBe(false)
    expect(report.checks.manifestDigest).toBe(false)
  })
})
