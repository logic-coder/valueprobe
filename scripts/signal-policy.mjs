import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  EXCLUSION_REASON_ORDER,
  PRODUCTION_SIGNAL_RULE,
  evaluateSignalEligibility,
  meetsMarginThreshold,
  primaryExclusionReason,
  round4,
} from '../src/lib/comparisonEligibility.js'
import { baselineBytes, baselineJson, baselineSha256, readBaselineManifest, verifyBaselineArchive } from './research/baseline-archive.mjs'

export const SIGNAL_OUT = 'public/data/signals.json'
export const SIGNAL_CANDIDATE = PRODUCTION_SIGNAL_RULE.parent.specFile
export const SIGNAL_CANDIDATE_SHA256 = PRODUCTION_SIGNAL_RULE.parent.specSha256
export const SIGNAL_POLICY_VERSION = PRODUCTION_SIGNAL_RULE.version
export const SIGNAL_POLICY_ID = PRODUCTION_SIGNAL_RULE.id
export const LEGACY_SIGNAL_POLICY_VERSION = PRODUCTION_SIGNAL_RULE.parent.version
export const ROLLBACK_SNAPSHOT = 'scripts/research/v4-option3-v43-rollback-snapshot.json'
export const BASELINE_SIGNAL_ARCHIVE = 'scripts/research/baseline-2026-12-20/files/public/data/signals.json'

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')
const round4Safe = (value) => round4(value)

/** Frozen V4.3 / V3 replay: reads the baseline bytes, not live production files. */
export function legacySignalPolicy (root = process.cwd(), policy = LEGACY_SIGNAL_POLICY_VERSION) {
  const v3Bytes = baselineBytes(root, 'public/data/intrinsic/v3.json')
  const v4Bytes = baselineBytes(root, 'public/data/intrinsic/v4.json')
  const specBytes = baselineBytes(root, SIGNAL_CANDIDATE)
  const v3 = JSON.parse(v3Bytes.toString('utf8'))
  const v4 = JSON.parse(v4Bytes.toString('utf8'))
  const spec = JSON.parse(specBytes.toString('utf8'))
  if (sha256(specBytes) !== SIGNAL_CANDIDATE_SHA256) throw new Error('V4.3 candidate spec hash changed')
  if (policy !== LEGACY_SIGNAL_POLICY_VERSION && policy !== 'v3') throw new Error('unknown legacy signal policy: ' + policy)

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

function readProductionInputs (root) {
  const v3Bytes = readFileSync(resolve(root, 'public/data/intrinsic/v3.json'))
  const v4Bytes = readFileSync(resolve(root, 'public/data/intrinsic/v4.json'))
  const v3 = JSON.parse(v3Bytes.toString('utf8'))
  const v4 = JSON.parse(v4Bytes.toString('utf8'))
  if (v3.policyVersion !== 'v3' || v4.policyVersion !== 'v4') throw new Error('unexpected intrinsic policy version')
  if (!v3.entries || !v4.entries) throw new Error('intrinsic entries missing')
  const v3Keys = Object.keys(v3.entries).sort()
  const v4Keys = Object.keys(v4.entries).sort()
  if (v3Keys.length !== v4Keys.length || v3Keys.some((key, index) => key !== v4Keys[index])) throw new Error('v3/v4 entry key sets differ')
  if (new Set(v4Keys).size !== v4Keys.length) throw new Error('duplicate security keys in intrinsic artifact')
  if (v4.universe?.declared != null && v4.universe.declared !== v4Keys.length) throw new Error('intrinsic universe count differs from entries')
  return { v3, v4, v3Bytes, v4Bytes, keys: v4Keys }
}

/**
 * Production V4.4 rule: both v3 and v4 must be quote-comparable on the same
 * security, currency, price and quote date, and both must clear 10%. There is
 * no v3 anchor fallback. Exclusions are counted for the full universe.
 */
export function buildComparableSignalPolicy (root = process.cwd()) {
  const { v3, v4, v3Bytes, v4Bytes, keys } = readProductionInputs(root)
  const legacy = baselineJson(root, 'public/data/signals.json')
  if (legacy.policy?.version !== LEGACY_SIGNAL_POLICY_VERSION || legacy.summary?.signals !== 138) {
    throw new Error('baseline V4.3 signal artifact is not the frozen 138-row snapshot')
  }
  const legacySymbols = new Set(legacy.rows.map((row) => row.symbol))
  const exclusionAll = {}
  const exclusionPrimary = {}
  const eligible = []
  const excluded = []
  let valued = 0
  let v3Positive = 0
  for (const symbol of keys) {
    const a = v3.entries[symbol]
    const b = v4.entries[symbol]
    if (a.status === 'ok' && b.status === 'ok' && a.value > 0 && a.price > 0 && b.value > 0) valued += 1
    if (a.status === 'ok' && a.value > 0 && a.price > 0 && a.value > a.price) v3Positive += 1
    const result = evaluateSignalEligibility({ v3Entry: a, v4Entry: b, symbol })
    if (result.eligible) {
      eligible.push({ symbol, a, b, result })
      continue
    }
    const primary = primaryExclusionReason(result.reasons)
    exclusionPrimary[primary] = (exclusionPrimary[primary] || 0) + 1
    for (const code of result.reasons) exclusionAll[code] = (exclusionAll[code] || 0) + 1
    excluded.push({ symbol, primaryReason: primary, reasons: result.reasons })
  }
  eligible.sort((x, y) => x.symbol.localeCompare(y.symbol))
  const rows = eligible.map(({ symbol, a, b, result }) => ({
    symbol,
    name: b.name ?? a.name ?? symbol,
    price: b.price,
    priceDate: b.priceDate,
    currency: b.inputs.currency,
    v3Value: a.value,
    v3Margin: round4Safe(result.margins.v3),
    v4Value: b.value,
    v4Margin: round4Safe(result.margins.v4),
    anchorValue: b.value,
    anchorSource: 'v4',
    anchoredMargin: round4Safe(result.margins.v4),
    marginOfSafetyPct: b.marginOfSafety,
    pointEstimateAllowed: true,
    comparability: b.inputs.comparability,
  }))
  for (const row of rows) {
    if (!meetsMarginThreshold(row.v3Value, row.price, PRODUCTION_SIGNAL_RULE.thresholds.v3Margin) ||
        !meetsMarginThreshold(row.v4Value, row.price, PRODUCTION_SIGNAL_RULE.thresholds.v4Margin)) {
      throw new Error('signal row fails the 10% threshold: ' + row.symbol)
    }
  }
  const removedFromLegacy = excluded.filter((row) => legacySymbols.has(row.symbol))
  const addedVsLegacy = rows.filter((row) => !legacySymbols.has(row.symbol)).map((row) => row.symbol)
  if (removedFromLegacy.length + rows.filter((row) => legacySymbols.has(row.symbol)).length !== legacy.summary.signals) {
    throw new Error('legacy signal accounting does not conserve rows')
  }
  const baselineManifest = readBaselineManifest(root)
  const baseline = Object.fromEntries(baselineManifest.files.map((file) => [file.path, file.sha256]))
  const v3Sha = sha256(v3Bytes)
  const v4Sha = sha256(v4Bytes)
  const sameAsBaseline = baseline['public/data/intrinsic/v3.json'] === v3Sha && baseline['public/data/intrinsic/v4.json'] === v4Sha

  return {
    schemaVersion: 1,
    kind: 'valueprobe-signal-policy',
    policy: {
      id: PRODUCTION_SIGNAL_RULE.id,
      version: PRODUCTION_SIGNAL_RULE.version,
      policyVersion: v4.policyVersion,
      parent: { ...PRODUCTION_SIGNAL_RULE.parent },
      signalRule: 'signal only when both v3 and v4 are quote-comparable on the same security, currency, price and quote date, and both margins meet 10% (10*price <= 9*value in integer decimal units); the v4 arm never falls back to v3.value',
      comparisonValue: 'v4.value (point estimate required); v3.value is an independent gate, not a fallback',
      thresholds: { ...PRODUCTION_SIGNAL_RULE.thresholds },
      missing: 'no signal unless both arms have finite positive values and complete comparable quotes; a missing v4 point-estimate permission excludes the row',
      exclusionReasons: [...EXCLUSION_REASON_ORDER],
      exclusions: {
        eligible: rows.length,
        primary: Object.fromEntries(Object.entries(exclusionPrimary).sort(([a], [b]) => a.localeCompare(b))),
        all: Object.fromEntries(Object.entries(exclusionAll).sort(([a], [b]) => a.localeCompare(b))),
        primaryTotal: excluded.length,
      },
    },
    fallbackPolicy: { version: 'v3', role: 'gate-only-no-anchor-fallback', signalCount: v3Positive },
    generatedAt: v4.generatedAt,
    sources: {
      v3: { file: 'public/data/intrinsic/v3.json', policyVersion: v3.policyVersion, generatedAt: v3.generatedAt, sha256: v3Sha },
      v4: { file: 'public/data/intrinsic/v4.json', policyVersion: v4.policyVersion, generatedAt: v4.generatedAt, sha256: v4Sha },
      baseline: {
        archive: 'scripts/research/baseline-2026-12-20/manifest.json',
        baselineCommit: baselineManifest.baselineCommit,
        inputsMatchBaseline: sameAsBaseline,
        legacyV43SignalsSha256: baselineSha256(root, 'public/data/signals.json'),
      },
    },
    summary: {
      universe: v4.universe?.declared ?? keys.length,
      valued,
      v3Positive,
      signals: rows.length,
      pointEstimateAllowedSignals: rows.length,
      bothArmsComparableSignals: rows.length,
      removedFromV3Positive: v3Positive - rows.length,
      legacyV43Signals: legacy.summary.signals,
      legacyPointEstimateAllowedSignals: legacy.summary.pointEstimateAllowedSignals,
      removedFromLegacyV43: removedFromLegacy.length,
      addedVsLegacyV43: addedVsLegacy.length,
    },
    legacyAccounting: {
      source: 'scripts/research/baseline-2026-12-20/files/public/data/signals.json',
      removed: removedFromLegacy,
      added: addedVsLegacy,
    },
    rows,
  }
}

export function buildSignalPolicy (root = process.cwd(), policy = SIGNAL_POLICY_VERSION) {
  if (policy === SIGNAL_POLICY_VERSION || policy === SIGNAL_POLICY_ID) return buildComparableSignalPolicy(root)
  if (policy === LEGACY_SIGNAL_POLICY_VERSION || policy === 'v3') return legacySignalPolicy(root, policy)
  throw new Error('unknown signal policy: ' + policy)
}

export function verifySignalPolicy (root = process.cwd()) {
  const archive = verifyBaselineArchive(root)
  if (!archive.ok) return { ok: false, reason: 'frozen baseline archive is corrupt', problems: archive.problems }
  const expected = buildComparableSignalPolicy(root)
  const committedBytes = readFileSync(resolve(root, SIGNAL_OUT))
  const committed = committedBytes.toString('utf8')
  const same = committed === JSON.stringify(expected, null, 2) + '\n'
  if (!same) return { ok: false, reason: 'committed signal artifact differs from deterministic rebuild' }
  if (expected.policy.id !== SIGNAL_POLICY_ID || expected.policy.version !== SIGNAL_POLICY_VERSION) return { ok: false, reason: 'unexpected production policy id' }
  if (expected.rows.length !== expected.summary.signals || expected.summary.signals !== expected.summary.pointEstimateAllowedSignals) return { ok: false, reason: 'signal summary counts disagree' }
  const symbols = new Set(expected.rows.map((row) => row.symbol))
  if (symbols.size !== expected.rows.length) return { ok: false, reason: 'duplicate symbols in signals' }
  for (const row of expected.rows) {
    if (!meetsMarginThreshold(row.v3Value, row.price, 0.1) || !meetsMarginThreshold(row.v4Value, row.price, 0.1)) return { ok: false, reason: 'threshold check failed on ' + row.symbol }
    if (row.anchorSource !== 'v4' || row.anchorValue !== row.v4Value || row.pointEstimateAllowed !== true) return { ok: false, reason: 'non-v4 anchor on ' + row.symbol }
  }
  const currentV3 = sha256(readFileSync(resolve(root, 'public/data/intrinsic/v3.json')))
  const currentV4 = sha256(readFileSync(resolve(root, 'public/data/intrinsic/v4.json')))
  if (expected.sources.v3.sha256 !== currentV3 || expected.sources.v4.sha256 !== currentV4) {
    return { ok: false, reason: 'signal sources do not match the live intrinsic artifacts' }
  }
  if (expected.policy.exclusions.eligible !== expected.rows.length || expected.policy.exclusions.primaryTotal + expected.rows.length !== expected.summary.universe) {
    return { ok: false, reason: 'exclusion accounting does not conserve the universe' }
  }
  if (expected.sources.baseline.inputsMatchBaseline && expected.summary.signals !== 52) {
    return { ok: false, reason: 'baseline snapshot production count changed: ' + expected.summary.signals }
  }
  return { ok: true, summary: expected.summary }
}

const invokedDirectly = process.argv[1] && resolve(process.argv[1]).endsWith('signal-policy.mjs')
if (invokedDirectly) {
  const args = process.argv.slice(2)
  const check = args.includes('--check')
  const legacy = args.includes('--legacy-v43')
  const rollback = args.includes('--rollback-v3')
  const policy = rollback ? 'v3' : legacy ? LEGACY_SIGNAL_POLICY_VERSION : SIGNAL_POLICY_VERSION
  const outIndex = args.indexOf('--out')
  const out = outIndex >= 0 ? args[outIndex + 1] : (rollback ? ROLLBACK_SNAPSHOT : legacy ? 'scripts/research/v4-option3-v43-signals-2026-12-20.json' : SIGNAL_OUT)
  if (check) {
    const result = verifySignalPolicy(process.cwd())
    process.stdout.write(JSON.stringify(result) + '\n')
    if (!result.ok) process.exitCode = 1
  } else {
    const report = policy === SIGNAL_POLICY_VERSION ? buildComparableSignalPolicy(process.cwd()) : legacySignalPolicy(process.cwd(), policy)
    writeFileSync(resolve(process.cwd(), out), JSON.stringify(report, null, 2) + '\n')
    process.stdout.write(JSON.stringify({ out, policy: report.policy.id, version: report.policy.version, summary: report.summary }) + '\n')
  }
}
