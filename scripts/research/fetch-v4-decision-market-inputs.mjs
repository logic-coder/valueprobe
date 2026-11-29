import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { v4ResearchSecurityIdentityHash } from './v4-research-data-contract.mjs'

const root = process.cwd()
const out = 'scripts/research/v4-evidence/decision-market-inputs.json'
const finalOut = 'scripts/research/v4-evidence/final-holdout-decision-market-inputs.json'
const diagnosticOut = 'scripts/research/v4-evidence/diagnostic-decision-market-inputs.json'
const quoteAliases = { HORMEL: 'HRL' }
const readJson = (path) => JSON.parse(readFileSync(resolve(root, path), 'utf8'))
const hash = (value) => createHash('sha256').update(typeof value === 'string' ? value : JSON.stringify(value)).digest('hex')
const calendarDays = (left, right) => (Date.parse(`${left}T00:00:00Z`) - Date.parse(`${right}T00:00:00Z`)) / 86400000
const validDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
const consistentClose = (row) => row && row.c > 0 && row.v > 0 && row.l <= row.c && row.c <= row.h
const addDays = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10)
const ordinarySecurity = (cik, ticker, exchange, spinOffs = []) => ({
  cik, ticker, exchange, securityClass: 'common-stock',
  securityPath: 'ordinary-common', quoteCurrency: 'USD', financialCurrency: 'USD', adrRatio: 1, spinOffs,
})
const requestKey = (row) => `${row.cik}:${row.ticker}:${row.decisionAt}`
const panelSecurity = (company) => {
  const security = {
    cik: company.cik, ticker: company.ticker, exchange: company.exchange,
    securityClass: company.quoteSecurity?.securityClass ?? 'common-stock',
    securityPath: company.quoteSecurity?.securityPath ?? 'ordinary-common',
    quoteCurrency: company.quoteSecurity?.quoteCurrency ?? 'USD',
    financialCurrency: company.quoteSecurity?.financialCurrency ?? 'USD',
    adrRatio: Number(company.quoteSecurity?.adrRatio ?? 1),
    spinOffs: company.quoteSecurity?.spinOffs ?? [],
  }
  security.identitySha256 = v4ResearchSecurityIdentityHash(security)
  return security
}

function requestsFromPanels () {
  const panels = ['scripts/research/v4-research-panel-2015.json', 'scripts/research/v4-research-holdout-2018.json'].map(readJson)
  return [...new Map(panels.flatMap((panel) => panel.companies.flatMap((company) =>
    (company.v3Forecasts ?? []).map((row) => [requestKey({ cik: company.cik, ticker: company.ticker, decisionAt: row.decisionAt }), {
      cik: company.cik,
      ticker: company.ticker,
      exchange: company.exchange,
      decisionAt: row.decisionAt,
      effectiveDate: row.effectiveAt ?? row.decisionAt,
      selectionMode: row.quoteSelectionMode ?? 'on-or-after-effective',
      quoteSecurity: panelSecurity(company),
    }])
  ))).values()].sort((left, right) => left.decisionAt.localeCompare(right.decisionAt) || left.ticker.localeCompare(right.ticker))
}

function finalHoldoutRequests () {
  const universe = readJson('scripts/research/v4-final-holdout-universe-2016.json')
  const lifecycle = readJson('scripts/research/v4-final-holdout-lifecycle-2016.json')
  const issuers = new Map(lifecycle.issuers.map((row) => [Number(row.cik), row]))
  return universe.securities.map((row) => {
    const quoteSecurity = ordinarySecurity(Number(row.cik), row.ticker, row.exchange, issuers.get(Number(row.cik))?.spinOffs ?? [])
    quoteSecurity.identitySha256 = v4ResearchSecurityIdentityHash(quoteSecurity)
    return {
      cik: Number(row.cik),
      ticker: row.ticker,
      exchange: row.exchange,
      decisionAt: universe.decisionAt,
      effectiveDate: universe.decisionAt,
      selectionMode: 'prior-close',
      quoteSecurity,
    }
  }).sort((left, right) => left.decisionAt.localeCompare(right.decisionAt) || left.ticker.localeCompare(right.ticker))
}

export function diagnosticRequests () {
  const universe = readJson('scripts/research/v4-diagnostic-selection-2016.json')
  const lifecycle = readJson('scripts/research/v4-diagnostic-lifecycle-2016.json')
  const issuers = new Map(lifecycle.issuers.map((row) => [Number(row.cik), row]))
  return universe.securities.map((row) => {
    const quoteSecurity = ordinarySecurity(Number(row.cik), row.ticker, row.exchange, issuers.get(Number(row.cik))?.spinOffs ?? [])
    quoteSecurity.identitySha256 = v4ResearchSecurityIdentityHash(quoteSecurity)
    return {
      cik: Number(row.cik), ticker: row.ticker, exchange: row.exchange,
      decisionAt: universe.decisionAt, effectiveDate: universe.decisionAt,
      selectionMode: 'prior-close', quoteSecurity,
    }
  }).sort((left, right) => left.ticker.localeCompare(right.ticker))
}

export function selectDecisionDailyClose (rows, { decisionAt, selectionMode, effectiveDate = decisionAt }) {
  const ordered = [...(rows ?? [])]
    .filter((row) => validDate(row.asOf) && Number.isFinite(row.price) && row.price > 0)
    .sort((left, right) => left.asOf.localeCompare(right.asOf))
  const eligible = selectionMode === 'prior-close'
    ? ordered.filter((row) => row.asOf <= decisionAt)
    : selectionMode === 'on-or-after-effective' ? ordered.filter((row) => row.asOf >= effectiveDate) : []
  const selected = selectionMode === 'prior-close' ? eligible.at(-1) ?? null : eligible[0] ?? null
  const selectedIndex = selected ? ordered.findIndex((row) => row.asOf === selected.asOf) : -1
  return {
    selected,
    nextTradingDay: selectedIndex >= 0 ? ordered[selectedIndex + 1]?.asOf ?? null : null,
    quoteLagCalendarDays: selected ? Math.abs(calendarDays(selected.asOf, effectiveDate)) : null,
  }
}

export function reconcileDecisionQuoteUnit (request, rawPrice) {
  const security = request?.quoteSecurity
  const reasons = []
  if (!security || !['ordinary-common', 'adr'].includes(security.securityPath)) reasons.push('V4_RESEARCH_QUOTE_UNIT_UNRECONCILED')
  if (security?.quoteCurrency !== 'USD' || security?.financialCurrency !== 'USD') reasons.push('V4_RESEARCH_QUOTE_UNIT_UNRECONCILED')
  if (!(Number(security?.adrRatio) > 0) || security.securityPath === 'ordinary-common' && security.adrRatio !== 1) reasons.push('V4_RESEARCH_QUOTE_UNIT_UNRECONCILED')
  if (!Array.isArray(security?.spinOffs)) reasons.push('V4_RESEARCH_QUOTE_UNIT_UNRECONCILED')
  if (!(Number(rawPrice) > 0)) reasons.push('V4_RESEARCH_QUOTE_UNIT_UNRECONCILED')
  const audit = {
    reconciled: reasons.length === 0,
    reasons: [...new Set(reasons)],
    rawUnit: security?.securityPath === 'adr' ? 'USD/ADR' : 'USD/ordinary-share',
    rawValue: Number.isFinite(Number(rawPrice)) ? rawPrice : null,
    quoteCurrency: security?.quoteCurrency ?? null,
    financialCurrency: security?.financialCurrency ?? null,
    targetUnit: 'USD/ordinary-share',
    adrRatio: Number(security?.adrRatio) || null,
    conversion: security?.securityPath === 'adr' ? 'raw-adr-price-divided-once-by-adr-ratio' : 'identity',
    spinOffPolicy: 'unadjusted-parent-quote; distributed-securities-excluded',
    spinOffs: security?.spinOffs ?? [],
  }
  return { ...audit, price: audit.reconciled ? rawPrice / security.adrRatio : null }
}

function sourceUrlFor (quoteSymbol) {
  return `https://stock.finance.sina.com.cn/usstock/api/jsonp.php/var/US_MinKService.getDailyK/US_MinKService.getDailyK?symbol=${quoteSymbol}`
}

export function parseDailySource (body) {
  const match = String(body).match(/var\((.*)\)/s)
  if (!match) throw Error('Sina daily response is not the expected JSONP payload')
  const parsed = JSON.parse(match[1])
  if (parsed === null) return []
  if (!Array.isArray(parsed)) throw Error('Sina daily response payload is neither an array nor null')
  return parsed.map((row) => ({
    d: row.d,
    o: Number(row.o),
    h: Number(row.h),
    l: Number(row.l),
    c: Number(row.c),
    v: Number(row.v),
    a: Number(row.a),
  })).filter((row) => validDate(row.d) && row.v > 0 && ['o', 'h', 'l', 'c', 'v', 'a'].every((key) => Number.isFinite(row[key])))
    .sort((left, right) => left.d.localeCompare(right.d))
}

async function fetchInputs (inputRequests, output) {
  const identities = new Map()
  for (const request of inputRequests) {
    const identity = request.quoteSecurity?.identitySha256
    if (!request.cik || !identity || identity !== v4ResearchSecurityIdentityHash(request.quoteSecurity)) throw Error(`Invalid security identity for ${request.ticker}`)
    if (identities.has(request.ticker) && identities.get(request.ticker) !== identity) throw Error(`Ticker maps to multiple securities: ${request.ticker}`)
    identities.set(request.ticker, identity)
  }
  const retrievedAt = new Date().toISOString()
  const decisions = inputRequests.map((row) => row.decisionAt).sort()
  const windowStart = addDays(decisions[0], -30)
  const windowEnd = addDays(decisions.at(-1), 30)
  const series = []
  for (const ticker of [...new Set(inputRequests.map((row) => row.ticker))].sort()) {
    const request = inputRequests.find((row) => row.ticker === ticker)
    const quoteSymbol = quoteAliases[ticker] || ticker
    const sourceUrl = sourceUrlFor(quoteSymbol)
    const response = await fetch(sourceUrl, { headers: { Referer: 'https://finance.sina.com.cn/', 'User-Agent': 'ValueProbe research contact logic-coder' }, signal: AbortSignal.timeout(30000) })
    if (!response.ok) throw Error(`${response.status} ${sourceUrl}`)
    const body = await response.text()
    const rawRows = parseDailySource(body).filter((row) => row.d >= windowStart && row.d <= windowEnd)
    const rows = rawRows.map((row) => ({ asOf: row.d, price: row.c }))
    series.push({
      cik: request.cik, ticker, quoteSymbol, exchange: request.exchange, security: request.quoteSecurity,
      securityIdentitySha256: request.quoteSecurity.identitySha256,
      source: 'sina-usstock-daily', sourceUrl, rawCloseField: 'c',
      interval: 'daily', adjustment: 'none', windowStart, windowEnd,
      sourcePayloadSha256: hash(body), sourcePayloadBytes: Buffer.byteLength(body),
      rawRowsSha256: hash(rawRows), rawRows, rows, sha256: hash(rows),
    })
    console.log(`${ticker}${quoteSymbol === ticker ? '' : ` (${quoteSymbol})`}: ${rows.length} unadjusted daily closes`)
  }
  const quotes = []
  const missingQuotes = []
  for (const request of inputRequests) {
    const source = series.find((row) => row.ticker === request.ticker)
    const selected = selectDecisionDailyClose(source.rows, request)
    const selectedRaw = source.rawRows.find((row) => row.d === selected.selected?.asOf)
    const unitAudit = reconcileDecisionQuoteUnit(request, selectedRaw?.c)
    const stale = selected.quoteLagCalendarDays === null || selected.quoteLagCalendarDays < 0 || selected.quoteLagCalendarDays > 7
    const reason = !source.rawRows.length ? 'NO_SOURCE_DAILY_DATA'
      : !selected.selected ? request.selectionMode === 'prior-close' ? 'NO_PRIOR_UNADJUSTED_CLOSE' : 'NO_ON_OR_AFTER_EFFECTIVE_CLOSE'
        : stale ? 'SELECTED_CLOSE_STALE'
          : !consistentClose(selectedRaw) ? 'INVALID_SELECTED_RAW_CLOSE'
            : !unitAudit.reconciled ? 'V4_RESEARCH_QUOTE_UNIT_UNRECONCILED' : null
    if (reason) {
      missingQuotes.push({
        ...request, securityIdentitySha256: request.quoteSecurity.identitySha256,
        quoteSymbol: source.quoteSymbol, reason,
        selectedAsOf: selected.selected?.asOf ?? null, quoteLagCalendarDays: selected.quoteLagCalendarDays,
      })
      continue
    }
    quotes.push({
      cik: request.cik,
      ticker: request.ticker,
      exchange: request.exchange,
      securityIdentitySha256: request.quoteSecurity.identitySha256,
      security: request.quoteSecurity,
      quoteSymbol: source.quoteSymbol,
      decisionAt: request.decisionAt,
      effectiveDate: request.effectiveDate,
      selectionMode: request.selectionMode,
      asOf: selected.selected.asOf,
      price: unitAudit.price,
      nextTradingDay: selected.nextTradingDay,
      currency: 'USD',
      adjustment: 'none',
      interval: 'daily',
      source: 'sina-usstock-daily',
      sourceUrl: source.sourceUrl,
      seriesSha256: source.sha256,
      method: request.selectionMode === 'prior-close' ? 'unadjusted-daily-close-on-or-before-decision' : 'unadjusted-daily-close-first-session-on-or-after-effective-date',
      quoteLagCalendarDays: selected.quoteLagCalendarDays,
      unitAudit,
    })
  }
  const rateSourceUrl = `https://fred.stlouisfed.org/graph/fredgraph.csv?id=DGS10&cosd=${windowStart.slice(0, 4)}-01-01&coed=${windowEnd}`
  const response = await fetch(rateSourceUrl, { headers: { 'User-Agent': 'ValueProbe research contact logic-coder' }, signal: AbortSignal.timeout(30000) })
  if (!response.ok) throw Error(`${response.status} DGS10`)
  const rateSeries = (await response.text()).trim().split(/\r?\n/).slice(1).map((line) => {
    const [date, value] = line.split(',')
    return { asOf: date, yieldPct: value === '.' || value === '' ? null : Number(value) }
  }).filter((row) => validDate(row.asOf))
  const rateRows = rateSeries.filter((row) => Number.isFinite(row.yieldPct)).sort((left, right) => left.asOf.localeCompare(right.asOf))
  const rates = [...new Set(decisions)].map((decisionAt) => {
    const prior = rateRows.filter((row) => row.asOf <= decisionAt).at(-1)
    if (!prior) throw Error(`No prior DGS10 observation for ${decisionAt}`)
    return { decisionAt, asOf: prior.asOf, yieldPct: prior.yieldPct, source: 'FRED-DGS10', sourceUrl: rateSourceUrl, method: 'prior-available-daily-observation' }
  })
  const apple = series.find((row) => row.ticker === 'AAPL')?.rawRows ?? []
  const splitControl = apple.length ? {
    ticker: 'AAPL', splitDate: '2014-06-09', before: apple.find((row) => row.d === '2014-06-06')?.c ?? null,
    after: apple.find((row) => row.d === '2014-06-09')?.c ?? null,
    rule: 'raw close falls by the 7-for-1 split without a retrospective adjustment transform',
  } : null
  const bundle = {
    schemaVersion: 5,
    retrievedAt,
    quoteInterval: 'daily',
    quoteMethod: 'Fixed decisions use the prior actual close; disclosure-based decisions use the first actual close on or after the timestamp-adjusted effective date; maximum seven calendar days',
    rateMethod: 'DGS10 percent; last published daily observation on or before decision date',
    splitControl,
    series,
    rateSeries,
    quotes,
    rates,
    missingQuotes,
  }
  writeFileSync(resolve(root, output), `${JSON.stringify(bundle, null, 2)}\n`)
  console.log(JSON.stringify({ out: output, quotes: quotes.length, rates: rates.length, missingQuotes: missingQuotes.length }, null, 2))
}

export function validateMarketInputsBundle (bundle, inputRequests) {
  const errors = []
  const expectedQuotes = new Map(inputRequests.map((row) => [requestKey(row), row]))
  const expectedRates = new Set(inputRequests.map((row) => row.decisionAt))
  const expectedTickers = new Set(inputRequests.map((row) => row.ticker))
  const identitiesByTicker = new Map()
  for (const request of inputRequests) {
    const identity = request.quoteSecurity?.identitySha256
    if (!request.cik || !identity || identity !== v4ResearchSecurityIdentityHash(request.quoteSecurity)
      || request.quoteSecurity.cik !== request.cik || request.quoteSecurity.ticker !== request.ticker || request.quoteSecurity.exchange !== request.exchange) errors.push(`invalid request identity ${request.ticker}`)
    if (identitiesByTicker.has(request.ticker) && identitiesByTicker.get(request.ticker) !== identity) errors.push(`ticker maps to multiple securities ${request.ticker}`)
    identitiesByTicker.set(request.ticker, identity)
  }
  if (bundle?.schemaVersion !== 5 || bundle.quoteInterval !== 'daily') errors.push('daily market-input schema required')
  const seriesByTicker = new Map()
  for (const source of bundle?.series ?? []) {
    const key = source.ticker
    if (!expectedTickers.delete(key)) errors.push(`unexpected daily series ${key}`)
    if (seriesByTicker.has(key)) errors.push(`duplicate daily series ${key}`)
    seriesByTicker.set(key, source)
    const request = inputRequests.find((row) => row.ticker === key)
    const quoteSymbol = quoteAliases[key] || key
    if (source.exchange !== request?.exchange || source.cik !== request?.cik || source.securityIdentitySha256 !== request?.quoteSecurity?.identitySha256 || source.interval !== 'daily' || source.adjustment !== 'none'
      || source.quoteSymbol !== quoteSymbol || source.rawCloseField !== 'c' || source.source !== 'sina-usstock-daily'
      || source.sourceUrl !== sourceUrlFor(quoteSymbol) || !validDate(source.windowStart) || !validDate(source.windowEnd)
      || JSON.stringify(source.security) !== JSON.stringify(request?.quoteSecurity)) {
      errors.push(`invalid daily quote lineage ${key}`)
    }
    if (!Array.isArray(source.rawRows) || source.rawRowsSha256 !== hash(source.rawRows)) errors.push(`raw daily series hash missing ${key}`)
    if (!Array.isArray(source.rows) || source.sha256 !== hash(source.rows)) errors.push(`daily series hash missing ${key}`)
    const expectedRows = (source.rawRows ?? []).filter((row) => row.d >= source.windowStart && row.d <= source.windowEnd)
      .map((row) => ({ asOf: row.d, price: row.c }))
    if (JSON.stringify(source.rows ?? []) !== JSON.stringify(expectedRows)) errors.push(`daily rows do not match raw c field ${key}`)
    let previous = null
    for (const row of source.rawRows ?? []) {
      if (!validDate(row.d) || !(row.c > 0) || !(row.v > 0) || previous && row.d <= previous || row.d < source.windowStart || row.d > source.windowEnd) errors.push(`invalid raw trading row ${key}:${row?.d}`)
      previous = row?.d ?? previous
    }
  }
  for (const ticker of expectedTickers) errors.push(`missing daily series ${ticker}`)
  const seenQuotes = new Set()
  for (const quote of bundle?.quotes ?? []) {
    const key = requestKey(quote)
    const request = expectedQuotes.get(key)
    if (!request) { errors.push(`unexpected quote ${key}`); continue }
    if (seenQuotes.has(key)) errors.push(`unexpected quote ${key}`)
    seenQuotes.add(key)
    const source = seriesByTicker.get(quote.ticker)
    const selected = selectDecisionDailyClose(source?.rows, request)
    const selectedRaw = source?.rawRows?.find((row) => row.d === selected.selected?.asOf)
    const unitAudit = reconcileDecisionQuoteUnit(request, selectedRaw?.c)
    const lag = selected.quoteLagCalendarDays
    if (!validDate(quote.asOf) || !(Number(quote.price) > 0) || quote.currency !== 'USD' || quote.adjustment !== 'none' || quote.interval !== 'daily'
      || quote.source !== 'sina-usstock-daily' || quote.quoteSymbol !== source?.quoteSymbol || quote.decisionAt !== request?.decisionAt
      || quote.cik !== request?.cik || quote.ticker !== request?.ticker || quote.exchange !== request?.exchange
      || quote.securityIdentitySha256 !== request?.quoteSecurity?.identitySha256 || JSON.stringify(quote.security) !== JSON.stringify(request?.quoteSecurity)
      || quote.effectiveDate !== request.effectiveDate || quote.selectionMode !== request.selectionMode
      || quote.asOf !== selected.selected?.asOf || quote.price !== unitAudit.price || quote.nextTradingDay !== selected.nextTradingDay
      || quote.quoteLagCalendarDays !== lag || !(lag >= 0 && lag <= 7)
      || quote.seriesSha256 !== source?.sha256 || quote.sourceUrl !== source?.sourceUrl
      || JSON.stringify(quote.unitAudit) !== JSON.stringify(unitAudit)
      || !consistentClose(selectedRaw)) {
      errors.push(`quote is not the first verified post-effective trading-day close or prior close ${key}`)
    }
  }
  const seenMissing = new Set()
  for (const missing of bundle?.missingQuotes ?? []) {
    const key = requestKey(missing)
    if (!expectedQuotes.has(key)) { errors.push(`unexpected missing quote ${key}`); continue }
    if (seenMissing.has(key) || seenQuotes.has(key)) errors.push(`unexpected missing quote ${key}`)
    seenMissing.add(key)
    const request = expectedQuotes.get(key)
    const source = seriesByTicker.get(missing.ticker)
    const selected = selectDecisionDailyClose(source?.rows, request)
    const selectedRaw = source?.rawRows?.find((row) => row.d === selected.selected?.asOf)
    const unitAudit = reconcileDecisionQuoteUnit(request, selectedRaw?.c)
    const lag = selected.quoteLagCalendarDays
    const expectedReason = !source?.rawRows?.length ? 'NO_SOURCE_DAILY_DATA'
      : !selected.selected ? request.selectionMode === 'prior-close' ? 'NO_PRIOR_UNADJUSTED_CLOSE' : 'NO_ON_OR_AFTER_EFFECTIVE_CLOSE'
        : lag < 0 || lag > 7 ? 'SELECTED_CLOSE_STALE'
          : !consistentClose(selectedRaw) ? 'INVALID_SELECTED_RAW_CLOSE'
            : !unitAudit.reconciled ? 'V4_RESEARCH_QUOTE_UNIT_UNRECONCILED' : null
    if (missing.reason !== expectedReason || missing.selectedAsOf !== (selected.selected?.asOf ?? null) || missing.quoteLagCalendarDays !== lag || missing.quoteSymbol !== source?.quoteSymbol
      || missing.cik !== request?.cik || missing.securityIdentitySha256 !== request?.quoteSecurity?.identitySha256 || JSON.stringify(missing.quoteSecurity) !== JSON.stringify(request?.quoteSecurity)) errors.push(`invalid missing quote reason ${key}`)
  }
  for (const key of expectedQuotes.keys()) if (!seenQuotes.has(key) && !seenMissing.has(key)) errors.push(`missing quote record ${key}`)
  const apple = seriesByTicker.get('AAPL')?.rawRows ?? []
  const control = bundle?.splitControl
  if (apple.length && (!control || control.ticker !== 'AAPL' || control.before !== (apple.find((row) => row.d === '2014-06-06')?.c ?? null)
    || control.after !== (apple.find((row) => row.d === '2014-06-09')?.c ?? null) || !(control.before > 0 && control.after > 0)
    || control.before / control.after < 6.8 || control.before / control.after > 7.2)) {
    errors.push('AAPL raw-close split control failed')
  }
  if (!Array.isArray(bundle?.rateSeries) || bundle.rateSeries.some((row) => !validDate(row.asOf) || row.yieldPct !== null && !Number.isFinite(row.yieldPct))) errors.push('invalid DGS10 source series')
  const rateRows = (bundle?.rateSeries ?? []).filter((row) => Number.isFinite(row.yieldPct) && row.asOf <= (bundle?.rates ?? []).map((rate) => rate.decisionAt).sort().at(-1))
    .sort((left, right) => left.asOf.localeCompare(right.asOf))
  const seenRates = new Set()
  for (const rate of bundle?.rates ?? []) {
    if (!expectedRates.has(rate.decisionAt) || seenRates.has(rate.decisionAt)) errors.push(`unexpected rate ${rate.decisionAt}`)
    seenRates.add(rate.decisionAt)
    const prior = rateRows.filter((row) => row.asOf <= rate.decisionAt).at(-1)
    if (!validDate(rate.asOf) || !Number.isFinite(Number(rate.yieldPct)) || rate.asOf !== prior?.asOf || rate.yieldPct !== prior.yieldPct || rate.asOf > rate.decisionAt) errors.push(`invalid rate ${rate.decisionAt}`)
  }
  for (const decisionAt of expectedRates) if (!seenRates.has(decisionAt)) errors.push(`missing rate record ${decisionAt}`)
  return errors
}

function checkInputs (inputRequests, output) {
  const bytes = readFileSync(resolve(root, output))
  const bundle = JSON.parse(bytes)
  const errors = validateMarketInputsBundle(bundle, inputRequests)
  if (errors.length) throw Error(errors.join('\n'))
  console.log(JSON.stringify({ valid: true, out: output, sha256: createHash('sha256').update(bytes).digest('hex'), quotes: bundle.quotes.length, missingQuotes: bundle.missingQuotes.length }, null, 2))
}

function main () {
  const args = process.argv.slice(2)
  if (args.includes('--final-holdout') && args.includes('--fetch')) return fetchInputs(finalHoldoutRequests(), finalOut)
  if (args.includes('--diagnostic') && args.includes('--fetch')) return fetchInputs(diagnosticRequests(), diagnosticOut)
  if (!args.includes('--final-holdout') && !args.includes('--diagnostic') && args.includes('--fetch')) return fetchInputs(requestsFromPanels(), out)
  if (!args.includes('--final-holdout') && !args.includes('--diagnostic')) checkInputs(requestsFromPanels(), out)
  if (args.includes('--diagnostic')) checkInputs(diagnosticRequests(), diagnosticOut)
  checkInputs(finalHoldoutRequests(), finalOut)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()
