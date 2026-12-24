import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { fundamentalsFromFacts } from '../../src/data/providers/edgar-xbrl.js'
import { POLICY_V4_HASH, publishedValue } from '../../src/lib/policy.js'
import { standardizeStock } from '../../src/lib/stockRecord.js'
import { v3Forecast } from './build-v4-research-panel.mjs'

const hashes = {}
function read (path) {
  const bytes = readFileSync(path)
  hashes[path] = createHash('sha256').update(bytes).digest('hex')
  return JSON.parse(path.endsWith('.gz') ? gunzipSync(bytes) : bytes)
}
const root = 'scripts/research/v4-evidence'
const registration = read('scripts/research/v4-release-roster-registration-2015.json')
const covers = read(root + '/spdr-russell-1000-entry-covers-2015.json')
const market = read(root + '/spdr-russell-1000-close-leads-2015.json')
const archive = read('tmp-sec-fsds/spdr-russell-1000-companyfacts-asof-2015.json.gz')
const routeArchive = read(root + '/spdr-russell-1000-entry-sic-2015.json')
const actionReviewsPath = root + '/spdr-russell-1000-entry-action-reviews-2015.json'
const actionReviews = read(actionReviewsPath)
const actionIndex = read(root + '/spdr-russell-1000-entry-action-index-2015.json')
const { decisionAt } = registration
const pointInTime = { pointInTimeIndustry: true }
assert.equal(POLICY_V4_HASH, registration.candidate.policySha256)
assert.ok([covers, market, archive, routeArchive, actionReviews, actionIndex].every(input => input.decisionAt === decisionAt))
assert.equal(routeArchive.role, 'russell-pre-entry-filing-sic')
assert.equal(actionIndex.inputSha256['spdr-russell-1000-entry-action-reviews-2015.json'], hashes[actionReviewsPath])
const identity = 'spdr-russell-1000-identity-leads-2015.json'
assert.equal(covers.inputSha256[identity], market.inputSha256[identity])
assert.equal(covers.inputSha256[identity], archive.inputSha256[identity])
assert.equal(routeArchive.inputSha256[identity], covers.inputSha256[identity])
assert.equal(routeArchive.inputSha256['spdr-russell-1000-entry-covers-2015.json'], hashes[root + '/spdr-russell-1000-entry-covers-2015.json'])
const rate = { decisionAt, asOf: '2015-12-30', yieldPct: 2.31,
  source: 'US-Treasury-daily-par-yield-curve', sourceUrl: 'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve&field_tdr_date_value=2015' }
assert.ok(rate.asOf < decisionAt)
const facts = new Map(archive.issuers.map(row => [row.cik, row]))
const closing = new Map(market.rows.map(([line, cik, symbol, status, , price]) => [cik, { line, symbol, status, price }]))
const routes = new Map(routeArchive.rows.map(row => [row.cik, row]))
assert.equal(routes.size, covers.securities.length)
const actionByCik = new Map(actionReviews.events.map(event => [event.cik, event]))
assert.equal(actionByCik.size, actionReviews.events.length)
const operatingTags = ['OperatingIncomeLoss', 'SalesRevenueNet', 'SalesRevenueGoodsNet', 'SalesRevenueServicesNet',
  'RevenueFromContractWithCustomerExcludingAssessedTax']
const insuranceTags = ['LiabilityForClaimsAndClaimsAdjustmentExpense', 'LiabilityForFuturePolicyBenefits',
  'LiabilityForFuturePolicyBenefitsAndUnpaidClaimsAndClaimsAdjustmentExpense',
  'LiabilityForUnpaidClaimsAndClaimsAdjustmentExpenseNet', 'ReserveForLossesAndLossAdjustmentExpenses']

function contemporaneousRoute (entry, pack) {
  if (entry?.sic == null || !entry.filing || entry.form !== '10-K') return null
  const gaap = pack?.facts?.['us-gaap']
  const match = (concept, flow) => {
    const facts = (gaap?.[concept]?.units?.USD ?? []).filter(row => {
      const days = row.start == null ? 0 : (Date.parse(row.end) - Date.parse(row.start)) / 86400000 + 1
      return row.accn === entry.filing.accession && row.filed === entry.filing.filed && row.end === entry.filing.periodEnd
        && (flow ? days >= 350 && days <= 378 : row.start == null)
    })
    const values = new Set(facts.map(row => row.val))
    const [value] = values
    return values.size === 1 && Number.isFinite(value) ? value : null
  }
  const proof = (tags, flow) => tags.map(tag => ({ tag, value: match(tag, flow) })).filter(row =>
    row.value != null && (row.tag === 'OperatingIncomeLoss' || row.value > 0))
  const { sic } = entry
  let kind = null
  let statements = []
  if (routeArchive.depositorySic.includes(sic)) {
    statements = proof(['Deposits'], false)
    kind = 'depository-bank'
  } else if (routeArchive.insuranceCarrierSic.includes(sic)) {
    statements = proof(insuranceTags, false)
    kind = sic === 6311 ? 'life-insurer' : 'insurance-carrier'
  } else if (sic >= 100 && sic < 6000) {
    statements = proof(operatingTags, true)
    kind = 'operating-company'
  }
  return statements.length ? { kind, sic, accession: entry.filing.accession, statements } : null
}

const rows = covers.securities.map(({ cik, ticker, exchange: coverExchange, status, rosterLine }) => {
  const close = closing.get(cik)
  const entryIndustry = routes.get(cik)
  assert.equal(close.line, rosterLine)
  assert.equal(close.symbol, ticker)
  assert.equal(entryIndustry.ticker, ticker)
  assert.ok(!entryIndustry.filing || entryIndustry.filing.filed < decisionAt)
  const action = actionByCik.get(cik)
  if (action) assert.equal(action.symbol, ticker)
  const row = { cik, ticker, status, closeStatus: close.status, entryAction: action?.kind ?? null, v3: null, v4: null }
  if (action?.kind === 'common-claim-terminated-before-entry') return { ...row, status: action.kind }
  if (status !== 'ordinary-listing-verified') return row
  const exchange = action?.kind === 'listing-transferred' ? action.exchange : coverExchange
  if (action?.kind === 'listing-transferred') assert.ok([action.exchange, action.fromExchange].includes(coverExchange))
  // A split requires the financial per-share inputs and the raw entry quote to use the same shares.
  const quote = close.status === 'both-close-values-match' && action?.kind !== 'stock-split'
    ? [{ cik, ticker, decisionAt, asOf: decisionAt, price: close.price }]
    : []
  const asOfMarket = { bundle: { quotes: quote, rates: [rate] }, sha256: hashes[root + '/spdr-russell-1000-close-leads-2015.json'] }
  const listing = { cik, exchange, security: { securityClass: 'common-stock', securityPath: 'ordinary-common', adrRatio: 1 } }
  let candidate = null
  let checked = null
  let routing = null
  let basis = null
  const baseline = v3Forecast(facts.get(cik), exchange + ':' + ticker, ticker, decisionAt, asOfMarket, new Map(), listing, pointInTime,
    (_cik, frozenStock, _annual, options, { symbol, facts }) => {
      try {
        const { fields, financials } = fundamentalsFromFacts(symbol, facts)
        const raw = { ...fields, financials, price: frozenStock.price, as_of: decisionAt, quote_as_of: frozenStock.quote_as_of }
        const prepared = standardizeStock(raw, pointInTime)
        const stock = prepared.stock
        candidate = publishedValue(prepared, options)
        basis = stock.classification_basis
        routing = contemporaneousRoute(entryIndustry, facts)
        const targetPrepared = routing?.kind === 'operating-company'
          ? standardizeStock(raw, { ...pointInTime, corroboratedOperatingSic: routing.sic })
          : standardizeStock(raw, { ...pointInTime, corroboratedFinancialKind: routing?.kind })
        const target = targetPrepared?.stock
        const matched = routing && target && (routing.kind === 'operating-company'
          ? target.financial_institution !== true
          : target.financial_institution === true)
        // This branch isolates the effect of treating the independently matched filing as model evidence.
        checked = matched ? publishedValue({ ...targetPrepared, stock: { ...target, classification_basis: 'industry' } }, options) : candidate
      } catch (error) {
        candidate = { status: 'refused', value: null, reasons: [error.message], warnings: [] }
      }
    })
  const describe = result => {
    const comparable = result?.inputs?.pointEstimateAllowed === true && Number.isFinite(result?.marginOfSafety)
    return { value: result?.value ?? null, comparable, positive: comparable && result.marginOfSafety > 0,
      reasons: result?.reasons ?? [], warnings: result?.warnings ?? [] }
  }
  return { ...row, exchange, provisionalEntryClose: quote[0]?.price ?? null,
    v3: { value: baseline.value, comparable: baseline.marginAssessable, positive: baseline.marginOfSafety > 0, reasons: baseline.reasons },
    v4: describe(candidate), historicRoute: describe(checked), routing, basis }
})
const count = predicate => rows.filter(predicate).length
const counts = {
  identityLeads: rows.length,
  v3Values: count(row => row.v3?.value > 0),
  v4Values: count(row => row.v4?.value > 0),
  v3Comparable: count(row => row.v3?.comparable),
  v4Comparable: count(row => row.v4?.comparable),
  bothComparable: count(row => row.v3?.comparable && row.v4?.comparable),
  v3Positive: count(row => row.v3?.positive),
  v4Positive: count(row => row.v4?.positive),
  candidateLostComparisons: count(row => row.v3?.comparable && !row.v4?.comparable),
}
const report = { role: 'historical-routing-sensitivity-with-unverified-security-continuity', basePolicySha256: POLICY_V4_HASH,
  rate, hashes, counts, scoredIssuers: 0, rows }
const routeAffected = rows.filter(row => row.v4?.warnings.includes('ROUTE_UNVERIFIED') && row.v3?.comparable)
report.routeSummary = {
  provenBeforeDecision: count(row => row.routing),
  originalLostComparisonsWithUnverifiedRoute: routeAffected.length,
  scopeProvenOfUnverified: routeAffected.filter(row => row.routing).length,
  routeWarningCleared: routeAffected.filter(row => row.historicRoute && !row.historicRoute.warnings.includes('ROUTE_UNVERIFIED')).length,
  comparable: count(row => row.historicRoute?.comparable),
  v3AndCandidateComparable: count(row => row.v3?.comparable && row.historicRoute?.comparable),
  positive: count(row => row.historicRoute?.positive),
  rawValueMoved: count(row => row.historicRoute && row.historicRoute.value !== row.v4.value),
}
const output = 'tmp-sec-fsds/spdr-russell-1000-entry-routing-2015.json'
const body = JSON.stringify(report, null, 2) + '\n'
if (process.argv.includes('--check')) assert.equal(readFileSync(output, 'utf8'), body)
else writeFileSync(output, body)
console.log(JSON.stringify({ ...counts, ...report.routeSummary }, null, 2))
