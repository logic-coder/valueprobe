#!/usr/bin/env node
// Entry-time design precheck for any successor bank validation. It uses the
// frozen 2026-12-28 v4 entry inputs and pre-entry annual histories only. It does
// not read the registered FY2027-FY2029 outcomes and does not register a new
// protocol.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { simulateDriverPath } from './v4-bank-driver-historical-development-diagnostic.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const PRECHECK_PATH = 'docs/evidence/v4-bank-design-precheck-2026-12-28.json'
export const PRECHECK_ROLE = 'v4-bank-design-precheck'
export const PRECHECK_DATE = '2026-12-28'
const LEDGER_PATH = 'scripts/research/v4-bank-residual-income-validation-ledger-2026-12-28.json'
const PRECHECK_INPUTS_PATH = 'scripts/research/v4-evidence/v4-bank-design-precheck-inputs-2026-12-28.json'
const PRECHECK_INPUTS_SHA256 = '027e35b6344a29b574bd4fc1e11968aca0e4460887edd1c8e17b127ba0d65b05'
const HISTORICAL_DIAGNOSTIC_PATH = 'docs/evidence/v4-bank-driver-historical-development-diagnostic-2026-12-28.json'
const HORIZONS = [1, 2, 3, 5, 10]
const TARGETS = ['earningsPctOfBeginningBook', 'capitalGrowthPct', 'distributionsPctOfBeginningBook']
const readJson = (path) => JSON.parse(readFileSync(resolve(ROOT, path), 'utf8'))
const round = (value, digits = 4) => Number.isFinite(value) ? Number(value.toFixed(digits)) : null
const finiteNumber = (value) => {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}
const quantile = (values, probability) => {
  const sorted = values.filter(Number.isFinite).slice().sort((a, b) => a - b)
  if (!sorted.length) return null
  const position = (sorted.length - 1) * probability
  const lower = Math.floor(position); const upper = Math.ceil(position)
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower)
}
const summarize = (values) => {
  if (!values.length) return { n: 0, median: null, mean: null, p90: null, max: null }
  return { n: values.length, median: round(quantile(values, 0.5)), mean: round(values.reduce((sum, v) => sum + v, 0) / values.length), p90: round(quantile(values, 0.9)), max: round(Math.max(...values)) }
}

export function buildPrecheck () {
  const ledgerBytes = readFileSync(resolve(ROOT, LEDGER_PATH))
  const ledger = JSON.parse(ledgerBytes)
  const historicalBytes = readFileSync(resolve(ROOT, HISTORICAL_DIAGNOSTIC_PATH))
  const historical = JSON.parse(historicalBytes)
  const inputBytes = readFileSync(resolve(ROOT, PRECHECK_INPUTS_PATH))
  const inputSha256 = createHash('sha256').update(inputBytes).digest('hex')
  if (inputSha256 !== PRECHECK_INPUTS_SHA256) throw Error('Frozen precheck input hash mismatch')
  const frozen = JSON.parse(inputBytes)
  if (createHash('sha256').update(ledgerBytes).digest('hex') !== frozen.sourceHashes.ledger) throw Error('Ledger differs from the frozen precheck source hash')
  if (createHash('sha256').update(historicalBytes).digest('hex') !== frozen.sourceHashes.historicalDiagnostic) throw Error('Historical diagnostic differs from the frozen precheck source hash')
  const primary = ledger.rows.filter((row) => row.primaryRow === true && row.modelCovered === true)
  if (frozen.inputs.length !== primary.length || frozen.inputs.some((row) => !primary.some((source) => source.symbol === row.symbol))) throw Error('Frozen precheck inputs do not match the primary model-covered issuer set')
  const forecasts = Object.fromEntries(HORIZONS.map((h) => [String(h), Object.fromEntries(TARGETS.map((target) => [target, []]))]))
  const baseLatest = []
  const baseTtm = []
  const baseMedian = []
  const roeVolatility = []
  for (const frozenRow of frozen.inputs) {
    const entry = { inputs: frozenRow.inputs }
    const inputs = {
      base: entry.inputs.base, tangibleBook: entry.inputs.tangibleBook, growth: entry.inputs.growth,
      discountRate: entry.inputs.discountRate, terminalGrowthRate: entry.inputs.terminalGrowthRate,
      residualFadeYears: entry.inputs.residualFadeYears,
    }
    const model = simulateDriverPath(inputs, 'model', 10)
    const benchmark = simulateDriverPath(inputs, 'benchmark', 10)
    for (const h of HORIZONS) for (const target of TARGETS) forecasts[String(h)][target].push(Math.abs(model[String(h)][target] - benchmark[String(h)][target]))
    const book = finiteNumber(entry.inputs.tangibleBook)
    const latestFyEps = finiteNumber(entry.inputs.latestFyEps)
    const latestTtmEps = finiteNumber(entry.inputs.epsLatest)
    if (book > 0 && latestFyEps !== null) baseLatest.push(Math.abs((Number(entry.inputs.base) - latestFyEps) / book * 100))
    if (book > 0 && latestTtmEps !== null) baseTtm.push(Math.abs((Number(entry.inputs.base) - latestTtmEps) / book * 100))
    const annual = (frozenRow.annual ?? []).flatMap((year) => {
      const eps = finiteNumber(year.eps_without_nri)
      const bookValue = finiteNumber(year.book_value_per_share)
      return eps !== null && bookValue !== null && bookValue > 0 ? [{ eps, bookValue }] : []
    })
    if (annual.length >= 3) {
      const roes = annual.slice(-6).map((year) => 100 * year.eps / year.bookValue)
      const changes = roes.slice(1).map((value, index) => value - roes[index])
      const mean = changes.reduce((sum, value) => sum + value, 0) / changes.length
      const sd = Math.sqrt(changes.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (changes.length - 1))
      roeVolatility.push(sd)
    }
    const eps = annual.map((year) => year.eps).slice(-5)
    if (book > 0 && eps.length) baseMedian.push(Math.abs((Number(entry.inputs.base) - quantile(eps, 0.5)) / book * 100))
  }
  const h3 = Object.fromEntries(TARGETS.map((target) => [target, summarize(forecasts['3'][target])]))
  const h1 = Object.fromEntries(TARGETS.map((target) => [target, summarize(forecasts['1'][target])]))
  const noise = summarize(roeVolatility)
  const base = { latestFyEps: summarize(baseLatest), trailingTwelveMonthsEps: summarize(baseTtm), fiveYearMedianEps: summarize(baseMedian) }
  const summary = {
    h1,
    h2: Object.fromEntries(TARGETS.map((target) => [target, summarize(forecasts['2'][target])])),
    h3,
    h5: Object.fromEntries(TARGETS.map((target) => [target, summarize(forecasts['5'][target])])),
    h10: Object.fromEntries(TARGETS.map((target) => [target, summarize(forecasts['10'][target])])),
    preEntryRoeVolatilityPp: noise,
    baseChoiceDifferencePp: base,
  }
  const freshSample = {
    verifiedFreshIndependentIssuers: 0,
    currentProspectiveUniverseIssuers: ledger.sample.issuerClusters,
    currentProspectiveModelCoveredIssuers: ledger.sample.modelCoveredIssuers,
    historicalConsumedCohortRows: historical.sample.cohortRows,
    historicalConsumedBanks: historical.sample.uniqueBanks,
    eligibleFreshSamplesInRepository: 0,
    note: 'All currently available historical bank cohorts with v4 entry inputs were used in v4 development; the current 42-bank universe was selected for the withdrawn prospective registration. No untouched sample with adequate coverage has been assembled.',
  }
  const h3EarningsBelowNoise = h3.earningsPctOfBeginningBook.median !== null && noise.median !== null && h3.earningsPctOfBeginningBook.median < noise.median
  const failures = []
  if (freshSample.verifiedFreshIndependentIssuers < 30) failures.push('NO_FRESH_INDEPENDENT_SAMPLE_WITH_30_COVERAGE')
  if (h1.earningsPctOfBeginningBook.max === 0 && h1.capitalGrowthPct.max === 0 && h1.distributionsPctOfBeginningBook.max === 0) failures.push('H1_MODEL_AND_BENCHMARK_IDENTICAL_BY_CONSTRUCTION')
  if (h3EarningsBelowNoise) failures.push('H3_FADE_DIFFERENCE_BELOW_PRE_ENTRY_ROE_VOLATILITY')
  return {
    schemaVersion: 1,
    role: PRECHECK_ROLE,
    precheckDate: PRECHECK_DATE,
    outcomeRead: false,
    outcomeUse: 'none-for-registered-window',
    evidenceUse: 'design-precheck-only',
    confirmatory: false,
    publicClaimEffect: 'none',
    inputSnapshot: { file: PRECHECK_INPUTS_PATH, sha256: inputSha256, frozenForPrecheckDate: frozen.frozenForPrecheckDate, capturedAt: frozen.capturedAt, sourceHashes: frozen.sourceHashes },
    method: {
      entryInputs: 'Frozen input snapshot ' + PRECHECK_INPUTS_PATH + ' (SHA-256 ' + inputSha256 + ', captured ' + frozen.capturedAt + ' for precheck ' + PRECHECK_DATE + '); 41 model-covered primary issuers. Current public/data is not read.',
      forecastDifference: 'absolute difference between model and constant-driver benchmark cumulative forecasts, entry inputs only, horizons 1/2/3/5/10; percentage points of opening book equity',
      noiseProxy: 'within-bank standard deviation of annual ROE (eps_without_nri / book_value_per_share) over up to six pre-entry annual observations in the frozen input snapshot; years with null or non-numeric EPS or book value are skipped, not treated as zero; at least three usable annual observations are required; 41 banks',
      baseBenchmark: 'absolute difference between v4 normalized base EPS and latest FY EPS / latest TTM EPS / five-year median annual EPS, divided by entry tangible book per share; an even-count median averages the two middle values',
    },
    sample: freshSample,
    forecastDifference: forecasts,
    summary,
    verdict: {
      passes: failures.length === 0,
      decision: 'do-not-register-new-validation',
      failures,
      ifNearTermObjectiveIsEarnings: 'Test the earnings base directly, not the fade: v4 base versus latest FY EPS / five-year median EPS, one-year primary horizon. Entry-only base choice already differs by a median of ' + base.fiveYearMedianEps.median + 'pp of opening book (median 5y median EPS basis) and ' + base.latestFyEps.median + 'pp on latest FY EPS basis.',
      ifObjectiveIsFade: 'Only a window near the fade horizon (the current H10 median model-benchmark difference is ' + summary.h10.earningsPctOfBeginningBook.median + 'pp for earnings) can materially separate the mechanism; 1-3 years cannot. Even then, no fresh sample is available.',
      nextStep: 'Do not freeze a successor protocol. First build a fresh, unused sample with frozen entry inputs and pre-registered complete-data coverage; otherwise remain in development-only mode.',
    },
    limitations: [
      'Precheck uses entry inputs and pre-entry history only; no FY2027-FY2029 outcome was read.',
      'Forecast difference is mechanical model-vs-benchmark difference, not accuracy; accuracy requires outcomes and an independent sample.',
      'The H3-vs-ROE comparison is a transparent pre-entry scale check, not a formal statistical power calculation; the binding blocker remains that no fresh independent sample exists.',
      'No fresh independent sample currently exists in the repository, so the pass/fail verdict is expected to be fail regardless of the mechanical metrics.',
    ],
  }
}

export function writePrecheck () {
  const value = buildPrecheck()
  const target = resolve(ROOT, PRECHECK_PATH)
  mkdirSync(dirname(target), { recursive: true })
  const temporary = target + '.tmp'
  writeFileSync(temporary, JSON.stringify(value, null, 2) + '\n')
  renameSync(temporary, target)
  return value
}
export function checkPrecheck () {
  const issues = []
  const expected = buildPrecheck()
  let actual
  try { actual = readJson(PRECHECK_PATH) } catch { issues.push('precheck evidence is missing'); return { ok: false, issues } }
  if (JSON.stringify(expected, null, 2) + '\n' !== JSON.stringify(actual, null, 2) + '\n') issues.push('precheck evidence differs from deterministic rebuild')
  if (actual.outcomeRead !== false || actual.confirmatory !== false || actual.evidenceUse !== 'design-precheck-only') issues.push('precheck is not entry-only/non-confirmatory')
  return { ok: issues.length === 0, issues, evidence: actual }
}

if (process.argv[1] && resolve(process.argv[1]).endsWith('v4-bank-design-precheck.mjs')) {
  const args = process.argv.slice(2)
  try {
    if (args.includes('--write')) { const e = writePrecheck(); process.stdout.write(JSON.stringify({ written: true, file: PRECHECK_PATH, verdict: e.verdict, summary: e.summary }, null, 2) + '\n') }
    else if (args.includes('--check')) { const r = checkPrecheck(); process.stdout.write(JSON.stringify({ ok: r.ok, issues: r.issues, verdict: r.evidence?.verdict }, null, 2) + '\n'); if (!r.ok) process.exitCode = 1 }
    else { const e = buildPrecheck(); process.stdout.write(JSON.stringify({ verdict: e.verdict, summary: e.summary }, null, 2) + '\n') }
  } catch (error) { process.stderr.write(error.message + '\n'); process.exitCode = 1 }
}
