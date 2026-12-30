// Data gate: the committed snapshots, rates, catalog, intrinsic artifact and
// manifest must describe the same facts. Runs on every push (npm run verify).
//   npm run verify:data
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve, join, extname } from 'node:path'
import { POLICY_V1, POLICY_V4_HASH, publishedValue } from '../src/lib/policy.js'
import { isKnownReason, isKnownWarning } from '../src/lib/reasons.js'
import { standardizeStock } from '../src/lib/stockRecord.js'
import { V4_LISTING_GROUPS } from '../src/data/listingGroups.js'
import { quoteUnitReconciliation } from '../src/lib/unreconciledUnits.js'
import { withholdPublishedValue } from '../src/lib/publicationWithholdings.js'
import { ARTIFACT_PATH, MANIFEST_PATH, buildArtifacts, crossListingReview, policyHash, readRates, snapshotFiles } from './lib/policy-artifact.mjs'
import { PUBLISH_PATH, isPublishReady, latestPeriod, matchesPublishHistory } from './lib/publish-gate.mjs'
import { CURRENT_V3_OUT, CURRENT_V3_SHA256, SIGNAL_MANIFEST_EXTRAS, verifySignalPolicy } from './signal-policy.mjs'
import { buildCurrentV3Artifact } from './lib/signal-batch.mjs'

// Verify from the repository root even when npm runs the script from a workspace.
const root = process.cwd()
const failures = []
const warnings = []
const ok = (name, detail = '') => console.log('ok   ' + name + (detail ? ' — ' + detail : ''))
const fail = (name, detail = '') => { console.log('FAIL ' + name + (detail ? ' — ' + detail : '')); failures.push(name) }
const warn = (name, detail = '') => { console.log('warn ' + name + (detail ? ' — ' + detail : '')); warnings.push(name) }
const readJson = (path) => JSON.parse(readFileSync(resolve(root, path), 'utf8'))

// UTF-8 strict validation: all text files under src/, scripts/, tests/, docs/
// must be valid UTF-8. Catches encoding corruption (e.g. truncated em dash).
{
  const TEXT_DIRS = ['src', 'scripts', 'tests', 'docs']
  const TEXT_EXTS = new Set(['.js', '.mjs', '.vue', '.json', '.md', '.css', '.html', '.ts', '.cjs', '.yaml', '.yml'])
  const utf8Errors = []
  const walkUtf8 = (dir) => {
    let entries
    try { entries = readdirSync(dir, { withFileTypes: true }) } catch { return }
    for (const entry of entries) {
      const full = join(dir, entry.name)
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name.startsWith('.')) continue
        walkUtf8(full)
      } else if (entry.isFile() && TEXT_EXTS.has(extname(entry.name))) {
        const buf = readFileSync(full)
        const decoder = new TextDecoder('utf-8', { fatal: true })
        try { decoder.decode(buf) } catch (e) { utf8Errors.push(full + ': ' + e.message) }
      }
    }
  }
  for (const d of TEXT_DIRS) walkUtf8(join(root, d))
  utf8Errors.length ? fail('UTF-8 validation', utf8Errors.length + ' file(s) with invalid bytes') : ok('UTF-8 validation', 'all text files valid')
}

const hash = policyHash()
if (hash === POLICY_V4_HASH) ok('policy hash pinned', hash.slice(0, 12) + '…')
else fail('policy hash pinned', 'POLICY_V4 changed without a version bump and hash update')

const artifact = readJson(ARTIFACT_PATH)
const manifest = readJson(MANIFEST_PATH)
const { artifact: rebuilt, manifest: rebuiltManifest, problems } = buildArtifacts({ root, generatedAt: artifact.generatedAt, extraManifestFiles: SIGNAL_MANIFEST_EXTRAS })
for (const problem of problems) fail('artifact build', problem)
const same = JSON.stringify(rebuilt) === JSON.stringify(artifact) && JSON.stringify(rebuiltManifest) === JSON.stringify(manifest)
same ? ok('artifact reproducible', ARTIFACT_PATH) : fail('artifact reproducible', 'committed artifact is stale: run npm run intrinsic')

let v3Control
try { v3Control = buildCurrentV3Artifact({ root, generatedAt: artifact.generatedAt }) } catch (error) { fail('current v3 comparator build', error.message) }
if (v3Control) {
  JSON.stringify(v3Control.artifact) === JSON.stringify(readJson(CURRENT_V3_OUT))
    ? ok('current v3 comparator reproducible', v3Control.artifact.policyHash.slice(0, 12) + '…')
    : fail('current v3 comparator reproducible', CURRENT_V3_OUT + ' is stale: run npm run intrinsic')
}
if (v3Control) {
  const actual = createHash('sha256').update(readFileSync(resolve(root, CURRENT_V3_OUT))).digest('hex')
  actual === CURRENT_V3_SHA256
    ? ok('v3 comparator digest pinned', actual.slice(0, 12) + '…')
    : fail('v3 comparator digest pinned', actual + ' != pinned ' + CURRENT_V3_SHA256)
}
const signalCheck = verifySignalPolicy(root)
signalCheck.ok
  ? ok('selected signal policy', signalCheck.state + ' ' + signalCheck.summary.signals + ' current / ' + (signalCheck.summary.retainedSignals ?? signalCheck.summary.signals) + ' retained')
  : fail('selected signal policy', signalCheck.reason || JSON.stringify(signalCheck.problems))

// Freshness is disclosed, not enforced: the product's policy is to keep publishing
// and label stale data (STALE_DATA / STALE_PRICE warnings on the value). Making age
// a hard gate would also make this script depend on today's clock and fail unrelated
// pushes weeks after a refresh. Structure and reproducibility stay hard failures.
const generation = Date.parse(artifact.generatedAt)
const ageDays = (Date.now() - generation) / 86_400_000
ageDays <= POLICY_V1.staleness.fundamentalsDays
  ? ok('artifact fresh', artifact.generatedAt + ' (' + Math.floor(ageDays) + 'd)')
  : warn('artifact age', artifact.generatedAt + ' is older than ' + POLICY_V1.staleness.fundamentalsDays + ' days; refresh snapshots and artifacts before announcing values')

// The release records which upstream batch produced it. A stale digest means the
// artifact was edited without a refresh; a blocked status means the refresh was short.
let publish = null
try { publish = readJson(PUBLISH_PATH) } catch { fail('publish state', 'missing ' + PUBLISH_PATH) }
if (publish) {
  isPublishReady(publish, artifact, manifest)
    ? ok('publish state', publish.status + ' batch ' + String(publish.batch).slice(0, 12) + '… mode ' + publish.mode)
    : fail('publish state', publish.status + ' batch ' + String(publish.batch).slice(0, 12) + '…')
  if (publish.partial?.length) warn('publish partial', publish.partial.length + ' kept/limited item(s)')
  if (publish.latestPeriod !== latestPeriod(artifact)) fail('publish latest period', publish.latestPeriod + ' vs ' + latestPeriod(artifact))
  if (publish.status === 'rebuilt') {
    publish.upstreamCheckedAt === null
      ? warn('publish upstream check', 'unknown for local rebuild')
      : ok('publish upstream check', 'inherited ' + publish.upstreamCheckedAt)
  } else if (!(Date.parse(publish.upstreamCheckedAt) >= Date.parse(artifact.generatedAt))) {
    fail('publish checked date', publish.upstreamCheckedAt)
  }
}

if (publish && process.argv.includes('--check-lineage')) {
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  const stateAt = ref => JSON.parse(git('show', ref + ':' + PUBLISH_PATH))
  const head = git('rev-parse', '--verify', (process.env.PUBLISH_HISTORY_HEAD || 'HEAD') + '^{commit}')
  const paths = git('log', '--first-parent', '--format=%H', head, '--', PUBLISH_PATH).split('\n').filter(Boolean)
  const history = []
  for (const ref of paths) {
    let state
    try { state = stateAt(ref) } catch { continue } // A rollback may delete the old sidecar.
    if (ref === head && JSON.stringify(state) === JSON.stringify(publish)) continue
    history.push(state)
  }
  if (matchesPublishHistory(publish, history)) ok('publish lineage', publish.previousBatch ?? 'initial batch')
  else fail('publish lineage', 'previous batch does not match Git history')
}

// Rate rows must accompany the date they were captured; age is disclosed only.
for (const code of ['CNY', 'USD', 'HKD']) {
  const row = artifact.rates?.[code]
  if (!row) { fail('rate ' + code, 'missing'); continue }
  const age = (generation - Date.parse(row.asOf)) / 86_400_000
  if (!Number.isFinite(age)) warn('rate ' + code, 'unreadable asOf ' + row.asOf)
  else if (age > POLICY_V1.staleness.ratesDays) warn('rate ' + code, 'asOf ' + row.asOf + ' is ' + Math.floor(age) + ' days old')
  else ok('rate ' + code, row.value + '% ' + row.asOf + (row.proxy ? ' proxy ' + row.proxy : ''))
}

// Universe: declared, committed files, catalog and artifact entries agree.
const declared = readJson('scripts/watchlist.json')
const files = snapshotFiles(root).map((name) => name.replace(/\.json$/, ''))
const symbols = files.map((name) => name.replace(/^([A-Z]+)-/, '$1:'))
const entries = Object.keys(artifact.entries)
const catalog = readJson('public/data/catalog.json').map((row) => row.symbol)
const setEqual = (left, right) => {
  const names = new Set(right)
  return left.length === right.length && new Set(left).size === names.size && names.size === right.length &&
    left.every(value => names.has(value))
}
setEqual(declared, symbols) ? ok('universe declared = committed', declared.length + ' symbols') : fail('universe declared = committed', 'declared ' + declared.length + ' vs files ' + symbols.length)
setEqual(catalog, symbols) ? ok('catalog matches files') : fail('catalog matches files', 'catalog ' + catalog.length + ' vs files ' + symbols.length)
setEqual(entries, symbols) ? ok('artifact entries match files') : fail('artifact entries match files', 'entries ' + entries.length)
artifact.universe.declared === declared.length && artifact.universe.snapshots === files.length
  ? ok('artifact universe counts')
  : fail('artifact universe counts')

// Manifest hashes must equal the files on disk.
const sha = (path) => createHash('sha256').update(readFileSync(resolve(root, path))).digest('hex')
let hashesOk = true
for (const file of manifest.files) {
  const actual = sha('public/data/' + file.name)
  if (actual !== file.sha256) { hashesOk = false; fail('manifest hash ' + file.name) }
}
hashesOk ? ok('manifest hashes', manifest.files.length + ' files') : null

// Every published value must carry known codes and a rate row.
let codesOk = true
let policyOk = true
for (const [symbol, entry] of Object.entries(artifact.entries)) {
  for (const code of entry.reasons) if (!isKnownReason(code)) { codesOk = false; fail('reason code ' + symbol + ' ' + code) }
  for (const code of entry.warnings) if (!isKnownWarning(code)) { codesOk = false; fail('warning code ' + symbol + ' ' + code) }
  if (!entry.inputs?.rate) { policyOk = false; fail('rate input ' + symbol) }
  if (entry.status === 'ok' && !(entry.value > 0)) { policyOk = false; fail('published value ' + symbol) }
  if (entry.status === 'refused' && entry.value !== null) { policyOk = false; fail('refused value ' + symbol) }
}
codesOk ? ok('reason and warning codes known') : null
policyOk ? ok('entries carry inputs and a rate row') : null

// Snapshot schema: required keys exist even when a value is null.
let schemaOk = true
for (const name of snapshotFiles(root)) {
  const raw = readJson('public/data/' + name)
  for (const key of ['as_of', 'symbol', 'exchange_', 'currency', 'price', 'ttm_eps', 'ttm_eps_nri', 'tangible_book', 'earning_growth_10y',
    'reporting_currency', 'reporting_currency_source', 'per_share_currency', 'per_share_fx_to_quote', 'unit_unreconciled']) {
    if (!(key in raw)) { schemaOk = false; fail('snapshot schema ' + name, 'missing ' + key) }
  }
  if (!Array.isArray(raw.financials?.annual)) { schemaOk = false; fail('snapshot schema ' + name, 'annual missing') }
}
schemaOk ? ok('snapshot schema', snapshotFiles(root).length + ' files') : null

let unitsOk = true
let refusedInputsOk = true
for (const name of snapshotFiles(root)) {
  const raw = readJson('public/data/' + name)
  const symbol = raw.exchange_ + ':' + raw.symbol
  const prepared = standardizeStock(raw)
  const unit = quoteUnitReconciliation(prepared.stock)
  if (!unit.metadataComplete) { unitsOk = false; fail('snapshot unit metadata ' + symbol, unit.reason) }
  const saved = artifact.entries[symbol]
  if (saved?.status === 'ok' && !unit.ok) { unitsOk = false; fail('published unit reconciliation ' + symbol, unit.reason) }
  if (saved?.withheld) {
    if (saved.status !== 'refused' || saved.value !== null || saved.band !== null || saved.cash !== null || saved.terminalShare !== null || saved.marginOfSafety !== null) {
      fail('withheld entry ' + symbol, 'derived amount or band still published')
    }
    if (saved.extendedBand != null || saved.scenarioMarginOfSafety != null || saved.comparisonStatus != null) {
      fail('withheld entry ' + symbol, 'diagnostic or comparison field still published')
    }
    if (['eps', 'base', 'epsLatest', 'epsNormalized', 'cashMedian', 'growth', 'growth10', 'growthRequested', 'discountRate', 'tangibleBook', 'valuationPath', 'fundingRoe', 'levelRoe', 'valueDrivers', 'ownerCashBridge', 'ownerCashCapexEnvelope'].some((key) => saved.inputs?.[key] != null)) {
      fail('withheld entry ' + symbol, 'executable valuation input still published')
    }
  }
  if (saved?.reasons.includes('UNIT_UNRECONCILED') && ['eps', 'epsLatest', 'epsNormalized', 'cashMedian', 'latestFyEps', 'growth', 'growth10', 'tangibleBook']
    .some((key) => saved.inputs?.[key] != null)) {
    refusedInputsOk = false
    fail('refused unit inputs ' + symbol, 'executable valuation inputs must not be published')
  }
}
unitsOk ? ok('snapshot quote units reconciled') : null
refusedInputsOk ? ok('refused unit inputs withheld') : null

// Official growth must equal policyGrowth(toStock(snapshot)), not a stale stored g10.
let growthOk = true
let missingQuoteDates = 0
for (const name of snapshotFiles(root)) {
  const raw = readJson('public/data/' + name)
  const symbol = raw.exchange_ + ':' + raw.symbol
  const prepared = standardizeStock(raw)
  const saved = artifact.entries[symbol]
  const recomputed = withholdPublishedValue(
    publishedValue(prepared, { rates: readRates(root).rates, generatedAt: artifact.generatedAt }), symbol,
  )
  if (!saved) continue
  if (saved.status !== recomputed.status) {
    growthOk = false
    fail('official status ' + symbol, 'artifact ' + saved.status + ' vs publishedValue(toStock) ' + recomputed.status)
  }
  if (saved.status === 'ok' && saved.inputs?.growth !== recomputed.inputs?.growth) {
    growthOk = false
    fail('official growth ' + symbol, 'artifact growth ' + saved.inputs?.growth + ' vs policyGrowth(toStock) ' + recomputed.inputs?.growth)
  }
  if (saved.price > 0 && !raw.quote_as_of) missingQuoteDates++
}
growthOk ? ok('official growth matches toStock') : null
if (missingQuoteDates) {
  warn('quote dates missing', missingQuoteDates + ' committed snapshots have a price and no quote_as_of; leftover until a dated refresh, not a release failure')
}

// Cross-listing report must cover every curated pair and be honest about mismatches.
const groups = artifact.crossListing.map((row) => row.id)
groups.length === V4_LISTING_GROUPS.length ? ok('cross-listing report', groups.length + ' pairs') : fail('cross-listing report', groups.length + ' pairs')
const mismatched = artifact.crossListing.filter((row) => row.status === 'input-mismatch').map((row) => row.id).sort()
const unreviewedGaps = artifact.crossListing.filter((row) => {
  const review = crossListingReview(row, artifact.generatedAt)
  const pointEstimate = artifact.entries[row.a]?.inputs?.pointEstimateAllowed === true ||
    artifact.entries[row.h]?.inputs?.pointEstimateAllowed === true
  return review.required && !review.allowed && pointEstimate
})
unreviewedGaps.length
  ? fail('cross-listing gap review', unreviewedGaps.map((row) => row.id + ' (' + row.valueDiffPct + '%)').join(', '))
  : ok('cross-listing gap review', 'no unreviewed value gap over 25%')
console.log('     cross-listing input mismatches: ' + (mismatched.length ? mismatched.join(', ') : 'none'))
const notValued = artifact.crossListing.filter((row) => row.status === 'not-valued')
if (notValued.length) console.log('     cross-listing not valued: ' + notValued.map((row) => row.id).join(', '))

// Recompute one entry from the raw file as a last independent check.
let sampleOk = true
for (const symbol of ['SHSE:601398', 'NASDAQ:AAPL', 'NYSE:TSM']) {
  const name = symbol.replace(':', '-') + '.json'
  const raw = readJson('public/data/' + name)
  const prepared = standardizeStock(raw)
  const value = publishedValue(prepared, { rates: readRates(root).rates, generatedAt: artifact.generatedAt })
  const saved = artifact.entries[symbol]
  if (!saved || saved.value !== value.value || JSON.stringify(saved.reasons) !== JSON.stringify(value.reasons)) {
    sampleOk = false
    fail('recompute ' + symbol)
  }
}
sampleOk ? ok('independent recompute', '601398, AAPL, TSM') : null

console.log('')
if (failures.length) {
  console.error('data gate: ' + failures.length + ' check(s) failed')
  process.exit(1)
}
if (warnings.length) console.log('data gate: all structural checks passed; ' + warnings.length + ' freshness warning(s) — refresh when publishing new values')
else console.log('data gate: all checks passed')
