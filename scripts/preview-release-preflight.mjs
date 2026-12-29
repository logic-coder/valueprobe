#!/usr/bin/env node
// Local preflight for the exact production batch in dist/. It audits the
// metadata release, publish batch, all detail/summary margins, quote dates and
// the selected (possibly paused) signal release. It never changes data.
//
//   vite-node --script scripts/preview-release-preflight.mjs -- --check-date=2026-12-29 --out=docs/evidence/...json
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { quoteDateStatus } from '../src/lib/policy.js'
import { modelAllowsComparison } from '../src/lib/comparisonEligibility.js'
import { publishedRow } from '../src/lib/watchlistView.js'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const arg = (name) => {
  const prefix = '--' + name + '='
  return process.argv.find((value) => value.startsWith(prefix))?.slice(prefix.length) ?? null
}
const DIST = arg('dist') || 'dist'
const CHECK_DATE = arg('check-date') || new Date().toISOString().slice(0, 10)
const OUT = arg('out')
if (!/^\d{4}-\d{2}-\d{2}$/.test(CHECK_DATE)) throw Error('--check-date must be YYYY-MM-DD')
const rootPath = (...parts) => resolve(ROOT, ...parts)
const bytes = (path) => readFileSync(rootPath(path))
const read = (path) => JSON.parse(readFileSync(rootPath(path), 'utf8'))
const sha256 = (value) => createHash('sha256').update(value).digest('hex')
const days = (later, earlier) => Math.floor((Date.parse(later + 'T00:00:00Z') - Date.parse(earlier + 'T00:00:00Z')) / 86400000)

const issues = []
const issue = (condition, message) => { if (!condition) issues.push(message) }
const meta = read(DIST + '/data/valuation/meta.json')
const publish = read(DIST + '/data/publish.json')
const manifest = read(DIST + '/data/manifest.json')
const rawArtifact = bytes(DIST + '/data/intrinsic/' + manifest.policyVersion + '.json')
const artifact = JSON.parse(rawArtifact)
const summary = read(DIST + '/data/valuation/' + meta.release + '/summary.json')
const signalBytes = bytes(DIST + '/data/valuation/' + meta.release + '/signals.json')
const signals = JSON.parse(signalBytes)

issue(/^[a-f0-9]{20}$/.test(meta.release), 'release id is not 20 hex characters')
issue(meta.policyVersion === manifest.policyVersion && artifact.policyVersion === manifest.policyVersion, 'policyVersion differs between meta, manifest and artifact')
issue(meta.policyHash === manifest.policyHash && manifest.policyHash === artifact.policyHash, 'policy hash differs between meta, manifest and artifact')
issue(publish.status !== 'blocked' && publish.blocked?.length === 0, 'publish state is blocked')
issue(publish.batch === meta.publication?.batch && publish.generatedAt === meta.publication?.generatedAt, 'publish metadata differs from publication block')
const digest = sha256(Buffer.concat([Buffer.from(JSON.stringify(artifact, null, 2) + '\n'), Buffer.from(JSON.stringify(manifest, null, 2) + '\n')]))
issue(digest === publish.batch, 'publish batch does not equal the artifact+manifest release digest')
issue(summary.release === meta.release, 'summary release differs from meta release')
issue(sha256(signalBytes) === meta.signals?.sha256, 'signal file hash differs from meta.signals.sha256')
issue(signals.state === meta.signals?.state, 'signal state differs from meta.signals.state')
const symbols = Object.keys(summary.entries || {})
issue(symbols.length === meta.symbols?.length && symbols.length === Object.keys(artifact.entries).length, 'universe size differs between meta, summary and artifact')
issue(symbols.every((symbol) => meta.symbols.includes(symbol)), 'symbol sets differ between meta and summary')
const computedRelease = sha256(Buffer.concat([rawArtifact, bytes(DIST + '/data/manifest.json'), bytes(DIST + '/data/publish.json'), signalBytes, Buffer.from(JSON.stringify(summary.entries))])).slice(0, 20)
issue(computedRelease === meta.release, 'release id does not recompute from artifact, manifest, publish, signals and summary')

const details = new Map()
const byDate = new Map()
const quoteMismatches = []
const quoteDateMissing = []
const staleWarnings = []
const staleExpected = []
const marginWithoutEligibility = []
const listMarginMismatch = []
const listValueMismatch = []
const listLabelMismatch = []
const detailSummaryMismatch = []
const stateCounts = new Map()
const statusCounts = new Map()
const comparabilityCounts = new Map()
const comparisonStatusCounts = new Map()
const add = (map, key) => map.set(key, (map.get(key) || 0) + 1)
let nonComparableWithStatus = 0
let olderThanSevenAtCheckDate = 0
let olderThanSevenAtBatchDate = 0
for (const symbol of symbols) {
  const detail = read(DIST + '/data/valuation/' + meta.release + '/' + symbol.replace(':', '-') + '.json')
  details.set(symbol, detail)
  const entry = detail.entry
  const raw = artifact.entries[symbol]
  const row = summary.entries[symbol]
  issue(detail.release === meta.release && entry.symbol === symbol, symbol + ': detail release/symbol mismatch')
  issue(entry.value === row.value && entry.marginOfSafety === row.marginOfSafety && entry.comparisonEligible === row.comparisonEligible, symbol + ': detail and summary value/margin/eligibility differ')
  if (entry.value !== row.value || entry.marginOfSafety !== row.marginOfSafety || entry.comparisonEligible !== row.comparisonEligible) detailSummaryMismatch.push(symbol)
  issue(entry.price === row.price && entry.priceDate === row.priceDate && entry.status === row.status, symbol + ': detail and summary quote/status differ')
  issue(modelAllowsComparison(entry).eligible === row.inputs?.pointEstimateAllowed, symbol + ': summary point-estimate flag differs from the shared model rule')
  const view = publishedRow({ name: entry.name, currency: entry.inputs?.currency || '$' }, entry, key => key)
  if (view.mos !== row.marginOfSafety) listMarginMismatch.push(symbol)
  if (view.fairValue !== row.value) listValueMismatch.push(symbol)
  const expectedLabel = entry.status !== 'ok' || !Number.isFinite(entry.value)
    ? 'policy_refused_title'
    : entry.comparisonStatus
      ? 'comparison_short_' + entry.comparisonStatus
      : entry.inputs?.comparability && entry.inputs.comparability !== 'comparable'
        ? 'comparability_' + entry.inputs.comparability.replace('-', '_')
        : ''
  if (view.comparisonLabel !== expectedLabel) listLabelMismatch.push(symbol)
  if (entry.marginOfSafety !== null && (!entry.comparisonEligible || entry.inputs?.pointEstimateAllowed !== true)) marginWithoutEligibility.push(symbol)
  if (entry.status !== 'ok' && (entry.value !== null || entry.marginOfSafety !== null)) marginWithoutEligibility.push(symbol + ':refused-value')
  if (entry.comparisonStatus && entry.marginOfSafety !== null) marginWithoutEligibility.push(symbol + ':status-margin')
  if (entry.inputs?.comparability === 'non-comparable' && entry.comparisonStatus) nonComparableWithStatus += 1
  if (entry.comparisonEligible) issue(entry.marginOfSafety === raw.marginOfSafety, symbol + ': eligible detail margin differs from artifact margin')
  if (!entry.comparisonEligible) issue(entry.marginOfSafety === null, symbol + ': ineligible detail still has a margin')
  if (entry.priceDate) { add(byDate, entry.priceDate); issue(entry.priceDate === row.priceDate, symbol + ': summary quote date differs') } else quoteDateMissing.push(symbol)
  const snapshot = read(DIST + '/data/' + symbol.replace(':', '-') + '.json')
  issue(entry.priceDate === snapshot.quote_as_of, symbol + ': snapshot quote date differs')
  if (entry.priceDate !== snapshot.quote_as_of) quoteMismatches.push(symbol)
  const stale = quoteDateStatus(entry.price, entry.priceDate, meta.generatedAt) === 'historical'
  if (entry.warnings?.includes('STALE_PRICE')) staleWarnings.push(symbol)
  if (stale) staleExpected.push(symbol)
  if (entry.priceDate && days(meta.generatedAt, entry.priceDate) > 7) olderThanSevenAtBatchDate += 1
  if (entry.priceDate && days(CHECK_DATE, entry.priceDate) > 7) olderThanSevenAtCheckDate += 1
  if (entry.status !== 'ok') stateCounts.set('refused', (stateCounts.get('refused') || 0) + 1)
  else if (entry.comparisonStatus) stateCounts.set('comparisonStatus', (stateCounts.get('comparisonStatus') || 0) + 1)
  else if (entry.inputs?.comparability === 'scenario') stateCounts.set('scenario', (stateCounts.get('scenario') || 0) + 1)
  else if (entry.inputs?.comparability === 'non-comparable') stateCounts.set('nonComparable', (stateCounts.get('nonComparable') || 0) + 1)
  else if (entry.inputs?.comparability === 'comparable' && entry.marginOfSafety !== null) stateCounts.set('eligible', (stateCounts.get('eligible') || 0) + 1)
  else stateCounts.set('other', (stateCounts.get('other') || 0) + 1)
  add(statusCounts, entry.status)
  add(comparabilityCounts, entry.inputs?.comparability ?? 'none')
  add(comparisonStatusCounts, entry.comparisonStatus ?? 'none')
}

issue(quoteDateMissing.length === 0, 'quote date missing for ' + quoteDateMissing.length + ' entries')
issue(quoteMismatches.length === 0, 'quote date differs from snapshot for ' + quoteMismatches.length + ' entries')
issue(listMarginMismatch.length === 0, 'list margin differs from summary for ' + listMarginMismatch.length + ' entries')
issue(listValueMismatch.length === 0, 'list value differs from summary for ' + listValueMismatch.length + ' entries')
issue(listLabelMismatch.length === 0, 'list state label differs from expected for ' + listLabelMismatch.length + ' entries')
issue(detailSummaryMismatch.length === 0, 'detail and summary differ for ' + detailSummaryMismatch.length + ' entries')
issue(marginWithoutEligibility.length === 0, 'margin appears without eligibility for ' + marginWithoutEligibility.length + ' entries')
issue(staleWarnings.length === staleExpected.length && staleWarnings.every((symbol) => staleExpected.includes(symbol)), 'STALE_PRICE warnings differ from quote-age computation')
issue(manifest.counts?.snapshots === symbols.length, 'manifest snapshot count differs')
issue(artifact.universe?.declared === symbols.length, 'artifact universe count differs')
const signalReferenceRows = signals.lastQualified?.rows?.length ?? 0
if (signals.state === 'paused') {
  issue(signals.summary?.signals === 0, 'paused signal artifact has a non-zero current count')
  issue(signalReferenceRows === signals.lastQualified?.summary?.signals, 'reference rows differ from their summary')
  issue(signalReferenceRows === signals.lastQualified?.summary?.retainedSignals || signalReferenceRows === signals.summary?.retainedSignals, 'reference rows differ from retainedSignals')
}

const report = {
  schemaVersion: 1,
  role: 'v4-preview-release-local-preflight',
  checkDate: CHECK_DATE,
  release: meta.release,
  policyVersion: meta.policyVersion,
  policyHash: meta.policyHash,
  publish: { status: publish.status, batch: publish.batch, generatedAt: publish.generatedAt, upstreamCheckedAt: publish.upstreamCheckedAt, latestPeriod: publish.latestPeriod },
  hashes: { artifactSha256: sha256(rawArtifact), manifestSha256: sha256(bytes(DIST + '/data/manifest.json')), publishSha256: sha256(bytes(DIST + '/data/publish.json')), signalsSha256: sha256(signalBytes) },
  coverage: { entries: symbols.length, valued: artifact.coverage?.valued ?? statusCounts.get('ok'), refused: artifact.coverage?.refused ?? statusCounts.get('refused'), detailFilesRead: details.size, summaryRows: symbols.length },
  quoteDates: { byDate: Object.fromEntries(byDate), missing: quoteDateMissing, snapshotMismatches: quoteMismatches, staleWarningSymbols: staleWarnings.sort(), staleExpectedSymbols: staleExpected.sort(), olderThanSevenDaysAtBatchDate: olderThanSevenAtBatchDate, olderThanSevenDaysAtCheckDate: olderThanSevenAtCheckDate, batchReferenceDate: meta.generatedAt, checkDateReferenceDate: CHECK_DATE },
  displayStates: { primary: Object.fromEntries(stateCounts), status: Object.fromEntries(statusCounts), comparability: Object.fromEntries(comparabilityCounts), comparisonStatus: Object.fromEntries(comparisonStatusCounts), nonComparableWithComparisonStatus: nonComparableWithStatus, listMarginMismatches: listMarginMismatch, listValueMismatches: listValueMismatch, listLabelMismatches: listLabelMismatch, detailSummaryMismatches: detailSummaryMismatch, marginWithoutEligibility },
  signals: { state: signals.state, current: signals.summary?.signals ?? null, referenceRows: signalReferenceRows, referenceGeneratedAt: signals.lastQualified?.generatedAt ?? null, pausedAt: signals.pausedAt ?? null, metaState: meta.signals?.state ?? null, metaShaMatches: sha256(signalBytes) === meta.signals?.sha256 },
  issues,
  ok: issues.length === 0,
}

if (OUT) {
  const target = rootPath(OUT)
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, JSON.stringify(report, null, 2) + '\n')
}
process.stdout.write(JSON.stringify(report, null, 2) + '\n')
if (issues.length) process.exitCode = 1