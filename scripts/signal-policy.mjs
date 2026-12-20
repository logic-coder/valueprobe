import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

export const SIGNAL_OUT = 'public/data/signals.json'
export const SIGNAL_CANDIDATE = 'scripts/research/v4-option3-v43-bothmargin10-candidate.json'
export const SIGNAL_CANDIDATE_SHA256 = '548c6af8b5f8990ca6161da379ba15beff59a8ecd2c83e1b6fb3a8cafcb921c4'
export const SIGNAL_POLICY_VERSION = 'v4.3-both-margin-10'

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')
const round4 = (value) => Math.round(value * 10000) / 10000

export function buildSignalPolicy (root = process.cwd(), policy = SIGNAL_POLICY_VERSION) {
  const v3Bytes = readFileSync(resolve(root, 'public/data/intrinsic/v3.json'))
  const v4Bytes = readFileSync(resolve(root, 'public/data/intrinsic/v4.json'))
  const specBytes = readFileSync(resolve(root, SIGNAL_CANDIDATE))
  const v3 = JSON.parse(v3Bytes.toString('utf8'))
  const v4 = JSON.parse(v4Bytes.toString('utf8'))
  const spec = JSON.parse(specBytes.toString('utf8'))
  if (sha256(specBytes) !== SIGNAL_CANDIDATE_SHA256) throw new Error('V4.3 candidate spec hash changed')
  if (policy !== SIGNAL_POLICY_VERSION && policy !== 'v3') throw new Error('unknown signal policy: ' + policy)

  const valued = []
  for (const [symbol, a] of Object.entries(v3.entries)) {
    const b = v4.entries[symbol]
    if (!b || a.status !== 'ok' || b.status !== 'ok' || !(a.value > 0) || !(a.price > 0)) continue
    if (!(b.value > 0)) continue
    valued.push({ symbol, a, b })
  }
  if (valued.length !== v4.coverage.valued) throw new Error('v3/v4 valued universe mismatch: ' + valued.length + ' vs ' + v4.coverage.valued)

  const v3Positive = valued.filter(({ a }) => a.value > a.price)
  const rows = []
  for (const { symbol, a, b } of valued) {
    const pointEstimateAllowed = b.inputs?.pointEstimateAllowed === true
    const anchor = pointEstimateAllowed ? b.value : a.value
    const v3Margin = (a.value - a.price) / a.value
    const anchoredMargin = (anchor - a.price) / anchor
    const selected = policy === 'v3' ? a.value > a.price : v3Margin >= 0.10 && anchoredMargin >= 0.10
    if (!selected) continue
    rows.push({
      symbol, name: a.name ?? b.name ?? symbol, price: a.price,
      currency: b.inputs?.currency ?? a.inputs?.currency ?? null,
      v3Value: a.value, v4Value: b.value,
      anchorValue: policy === 'v3' ? a.value : anchor,
      anchorSource: policy === 'v3' ? 'v3' : (pointEstimateAllowed ? 'v4' : 'v3'),
      pointEstimateAllowed,
      comparability: b.inputs?.comparability ?? null,
      v3Margin: round4(v3Margin),
      anchoredMargin: round4(anchoredMargin),
    })
  }
  rows.sort((x, y) => x.symbol.localeCompare(y.symbol))

  return {
    schemaVersion: 1,
    kind: 'valueprobe-signal-policy',
    policy: policy === 'v3'
      ? { id: 'V3-positive', version: 'v3', signalRule: 'v3.value > price', thresholds: null }
      : {
          id: spec.id, version: spec.policyVersion, policyVersion: spec.policyVersion,
          signalRule: spec.definition.signalRule, comparisonValue: spec.definition.comparisonValue,
          thresholds: spec.definition.thresholds, missing: spec.definition.missing,
          specFile: SIGNAL_CANDIDATE, specSha256: SIGNAL_CANDIDATE_SHA256,
        },
    fallbackPolicy: { version: 'v3', signalRule: 'v3.value > price', signalCount: v3Positive.length },
    generatedAt: v4.generatedAt,
    sources: {
      v3: { file: 'public/data/intrinsic/v3.json', policyVersion: v3.policyVersion, generatedAt: v3.generatedAt, sha256: sha256(v3Bytes) },
      v4: { file: 'public/data/intrinsic/v4.json', policyVersion: v4.policyVersion, generatedAt: v4.generatedAt, sha256: sha256(v4Bytes) },
    },
    summary: {
      universe: v4.universe?.declared ?? Object.keys(v4.entries).length,
      valued: valued.length,
      v3Positive: v3Positive.length,
      signals: rows.length,
      pointEstimateAllowedSignals: rows.filter((row) => row.pointEstimateAllowed).length,
      removedFromV3Positive: v3Positive.length - rows.length,
    },
    rows,
  }
}

export function verifySignalPolicy (root = process.cwd()) {
  const expected = buildSignalPolicy(root, SIGNAL_POLICY_VERSION)
  const committed = readFileSync(resolve(root, SIGNAL_OUT), 'utf8')
  const same = committed === JSON.stringify(expected, null, 2) + '\n'
  if (!same) return { ok: false, reason: 'committed signal artifact differs from deterministic rebuild' }
  if (expected.summary.signals !== 138 || expected.summary.pointEstimateAllowedSignals !== 88) return { ok: false, reason: 'sealed snapshot counts changed' }
  return { ok: true, summary: expected.summary }
}

const invokedDirectly = process.argv[1] && resolve(process.argv[1]).endsWith('signal-policy.mjs')
if (invokedDirectly) {
  const args = process.argv.slice(2)
  const check = args.includes('--check')
  const policy = args.includes('--rollback-v3') ? 'v3' : SIGNAL_POLICY_VERSION
  const outIndex = args.indexOf('--out')
  const out = outIndex >= 0 ? args[outIndex + 1] : (policy === 'v3' ? 'scripts/research/v4-option3-v43-rollback-snapshot.json' : SIGNAL_OUT)
  if (check) {
    const result = verifySignalPolicy(process.cwd())
    process.stdout.write(JSON.stringify(result) + '\n')
    if (!result.ok) process.exitCode = 1
  } else {
    const report = buildSignalPolicy(process.cwd(), policy)
    writeFileSync(resolve(process.cwd(), out), JSON.stringify(report, null, 2) + '\n')
    process.stdout.write(JSON.stringify({ out, policy: report.policy.id, summary: report.summary }) + '\n')
  }
}
