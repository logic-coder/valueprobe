// The d499203 baseline audit is immutable historical evidence. The old writer
// and legacy sensitivity assembler no longer exist after the W1/W4 repairs, so
// this command verifies and replays the frozen baseline record instead of
// pretending current code can reproduce the retired bug.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const baseline = JSON.parse(readFileSync('docs/evidence/v4-product-consistency-2026-12-24/baseline.json', 'utf8'))
const commit = baseline.baselineCommit
const bytes = execFileSync('git', ['show', commit + ':public/data/intrinsic/v4.json'], { maxBuffer: 200 * 1024 * 1024 })
const sha256 = createHash('sha256').update(bytes).digest('hex')
if (sha256 !== baseline.artifactSha256) throw new Error('frozen baseline artifact digest does not match baseline.json')
if (baseline.metrics.sensitivity.centerMismatch !== 645 || baseline.metrics.refused.leakedMargin !== 17) {
  throw new Error('frozen baseline summary was altered')
}
console.log(JSON.stringify({
  kind: baseline.kind,
  baselineCommit: commit,
  artifactSha256: sha256,
  counts: baseline.metrics.counts,
  sensitivity: baseline.metrics.sensitivity,
  refused: baseline.metrics.refused,
  standardization: baseline.metrics.standardization,
  reverse: baseline.metrics.reverse,
}, null, 2))
