import { createHash } from 'node:crypto'
import { mkdirSync, existsSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { availableFacts } from './as-of-valuation.mjs'
import { fundamentalsFromFacts } from '../../src/data/providers/edgar-xbrl.js'
import { standardizeStock } from '../../src/lib/stockRecord.js'
import { POLICY_V1_HASH, policyValue } from '../../src/lib/policy.js'
import { canonicalV4ResearchPanelHash, canonicalV4ResearchUniverseHash, validateV4ResearchPanel, V4_RESEARCH_V3_POLICY_SHA256, v4ResearchSecurityIdentityHash } from './v4-research-data-contract.mjs'
import { buildV4ResearchTrainingRows } from './v4-research-validation-lib.mjs'
import { V4_RESEARCH_PROTOCOL } from './v4-research-protocol.mjs'
import { yearRow } from './pit-panel-2015.mjs'
import { filingAvailability, loadFilingTimes } from './filing-availability.mjs'

const root = process.cwd()
const evidenceDir = 'scripts/research/v4-evidence'
const factsDir = process.env.VALUEPROBE_FACTS_DIR || 'tmp-historical-facts'
const freezeDate = '2026-11-28'
if (POLICY_V1_HASH !== V4_RESEARCH_V3_POLICY_SHA256) throw Error('Policy v3 implementation differs from the pinned research replay')
const membershipFilings = {
  2010: ['0000950123-10-117744', 'b83560a1nv30d.htm', '2010-12-30'],
  2011: ['0000950123-11-103653', 'b89069a1nv30d.htm', '2011-12-20'],
  2012: ['0001193125-12-518282', 'd451023dn30d.htm', '2012-12-28'],
  2013: ['0001193125-13-486376', 'd643100dn30d.htm', '2013-12-27'],
  2014: ['0001193125-14-456559', 'd829425dn30d.htm', '2014-12-30'],
  2015: ['0001193125-15-412510', 'd84289dn30d.htm', '2015-12-23'],
  2016: ['0001193125-16-794541', 'd285550dn30d.htm', '2016-12-15'],
  2017: ['0001193125-17-371615', 'd490901dn30d.htm', '2017-12-18'],
  2018: ['0001193125-18-351994', 'd597585dn30d.htm', '2018-12-18'],
}
const membershipSources = Object.fromEntries(Object.entries(membershipFilings).map(([year, [accession, document]]) => [
  year,
  `https://www.sec.gov/Archives/edgar/data/1041130/${accession.replaceAll('-', '')}/${document}`,
]))
const membershipAvailability = (year) => {
  const [accession, , filingDate] = membershipFilings[year]
  return filingAvailability({ accn: accession, filed: filingDate }, 'NYSE', loadFilingTimes())
}
const hash = (value) => createHash('sha256').update(value).digest('hex')
const readJson = (path) => JSON.parse(readFileSync(resolve(root, path), 'utf8'))
const writeJson = (path, value) => {
  const temporary = `${path}.tmp`
  writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`)
  renameSync(temporary, path)
}
const round = (value) => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)) ? Math.round(Number(value) * 10000) / 10000 : null
const nextDay = (date) => new Date(Date.parse(`${date}T00:00:00Z`) + 86400000).toISOString().slice(0, 10)
const plain = (html) => html.replace(/<[^>]*>/g, '').replace(/&#147;|&#148;|&#146;/g, "'").replace(/&#151;/g, '-').replace(/&#160;|&nbsp;/gi, ' ').replace(/&#0*38;|&amp;/gi, '&').replace(/\s+/g, ' ').trim()

const identities = {
  '3M Co.': ['MMM', 66740],
  'Alcoa, Inc.': ['AA', 4281],
  'American Express Co.': ['AXP', 4962],
  'AT&T, Inc.': ['T', 732717],
  'Bank of America Corp.': ['BAC', 70858],
  'Apple, Inc.': ['AAPL', 320193],
  'Boeing Co.': ['BA', 12927],
  'Caterpillar, Inc.': ['CAT', 18230],
  'Chevron Corp.': ['CVX', 93410],
  'Cisco Systems, Inc.': ['CSCO', 858877],
  'Hewlett-Packard Co.': ['HPQ', 47217],
  'Coca-Cola Co.': ['KO', 21344],
  'E. I. du Pont de Nemours & Co.': ['DD', 30554],
  'Exxon Mobil Corp.': ['XOM', 34088],
  'General Electric Co.': ['GE', 40545],
  'Goldman Sachs Group, Inc.': ['GS', 886982],
  'The Goldman Sachs Group, Inc.': ['GS', 886982],
  'The Boeing Co.': ['BA', 12927],
  'The Coca-Cola Co.': ['KO', 21344],
  'The Home Depot, Inc.': ['HD', 354950],
  'The Procter & Gamble Co.': ['PG', 80424],
  'The Travelers Cos., Inc.': ['TRV', 86312],
  'The Walt Disney Co.': ['DIS', 1001039],
  'Home Depot, Inc.': ['HD', 354950],
  'Intel Corp.': ['INTC', 50863],
  'International Business Machines Corp.': ['IBM', 51143],
  'Johnson & Johnson': ['JNJ', 200406],
  'JPMorgan Chase & Co.': ['JPM', 19617],
  "McDonald's Corp.": ['MCD', 63908],
  'Merck & Co., Inc.': ['MRK', 310158],
  'Microsoft Corp.': ['MSFT', 789019],
  'NIKE, Inc.': ['NKE', 320187],
  'NIKE, Inc. (Class B)': ['NKE', 320187],
  'NIKE, Inc. Class B': ['NKE', 320187],
  'Pfizer, Inc.': ['PFE', 78003],
  'Procter & Gamble Co.': ['PG', 80424],
  'Travelers Companies, Inc.': ['TRV', 86312],
  'Travelers Cos., Inc.': ['TRV', 86312],
  'United Technologies Corp.': ['UTX', 101829],
  'UnitedHealth Group, Inc.': ['UNH', 731766],
  'Verizon Communications, Inc.': ['VZ', 732712],
  'Visa, Inc.': ['V', 1403161],
  'Visa, Inc. (Class A)': ['V', 1403161],
  'Visa, Inc. Class A': ['V', 1403161],
  'Wal-Mart Stores, Inc.': ['WMT', 104169],
  'Walmart, Inc.': ['WMT', 104169],
  'Walt Disney Co.': ['DIS', 1001039],
  'DowDuPont, Inc.': ['DWDP', 1751788],
  'Walgreens Boots Alliance, Inc.': ['WBA', 1618921],
}
const industries = {
  AXP: 'Financials', GS: 'Financials', JPM: 'Financials', TRV: 'Financials', V: 'Financials',
  BA: 'Industrials', CAT: 'Industrials', DD: 'Materials', DWDP: 'Materials', GE: 'Industrials', HD: 'ConsumerDiscretionary',
  HON: 'Industrials', MMM: 'Industrials', UTX: 'Industrials', UNH: 'Healthcare', JNJ: 'Healthcare', MRK: 'Healthcare', PFE: 'Healthcare',
  KO: 'ConsumerStaples', PG: 'ConsumerStaples', WMT: 'ConsumerStaples', WBA: 'ConsumerStaples', MCD: 'ConsumerDiscretionary', DIS: 'CommunicationServices',
  AAPL: 'Technology', CSCO: 'Technology', IBM: 'Technology', INTC: 'Technology', MSFT: 'Technology', VZ: 'CommunicationServices', CVX: 'Energy', XOM: 'Energy', NKE: 'ConsumerDiscretionary',
}
const exchanges = { AAPL: 'NASDAQ', CSCO: 'NASDAQ', INTC: 'NASDAQ', MSFT: 'NASDAQ' }
const endDates = {
  DD: { endDate: '2017-09-01', source: 'scripts/research/v4-evidence/dow-dupont-merger-2017-08-31.htm', event: 'NYSE trading suspended before open after DowDuPont merger' },
}
const corporateActionSource = 'scripts/research/action-terms.json'
const chemoursSpinOffSource = 'https://www.sec.gov/Archives/edgar/data/30554/000003055415000065/a78158kseparation.htm'
const corporateActions = {
  sourceFile: corporateActionSource,
  outcomeReturnAdjustmentApplied: false,
  note: 'Corporate actions are inventoried separately from issuer cash outcomes. Multi-year shareholder-return validation must add distributed securities and cash before scoring; this panel does not claim that adjustment is complete.',
  delistings: [
    { ticker: 'DD', effectiveAt: '2017-09-01', kind: 'merger-delisting', source: 'scripts/research/v4-evidence/dd-delisting-2017-09-01.xml' },
  ],
  mergers: [
    { from: 'DD', into: 'DWDP', effectiveAt: '2017-08-31', exchangeRatio: { DWDP: 1.282 }, sourceFile: corporateActionSource, sourceKey: '2017-08-31:DD.old' },
    { from: 'UTX', into: 'RTX', effectiveAt: '2020-04-03', exchangeRatio: { RTX: 1 }, sourceFile: corporateActionSource, sourceKey: '2020-04-03:UTX' },
  ],
  spinOffs: [
    { from: 'DD', distributed: { CC: 0.2 }, recordAt: '2015-06-23', effectiveAt: '2015-07-01', source: chemoursSpinOffSource, evidenceFile: 'scripts/research/v4-evidence/dd-chemours-spin-off-2015-07-01.md' },
    { from: 'DWDP', distributed: { DOW: 1 / 3 }, effectiveAt: '2019-04-01', sourceFile: corporateActionSource, sourceKey: '2019-04-01:DWDP' },
    { from: 'DWDP', distributed: { DD: 1 / 3, CTVA: 1 / 3 }, effectiveAt: '2019-06-01', sourceFile: corporateActionSource, sourceKey: '2019-06-01:DWDP' },
    { from: 'UTX', distributed: { CARR: 1, OTIS: 0.5 }, effectiveAt: '2020-04-03', sourceFile: corporateActionSource, sourceKey: '2020-04-03:UTX' },
    { from: 'PFE', distributed: { VTRS: 0.124079 }, effectiveAt: '2020-11-16', sourceFile: corporateActionSource, sourceKey: '2020-11-16:PFE' },
    { from: 'MRK', distributed: { OGN: 0.1 }, effectiveAt: '2021-06-02', sourceFile: corporateActionSource, sourceKey: '2021-06-02:MRK' },
    { from: 'IBM', distributed: { KD: 0.2 }, effectiveAt: '2021-11-03', sourceFile: corporateActionSource, sourceKey: '2021-11-03:IBM' },
    { from: 'MMM', distributed: { SOLV: 0.25 }, effectiveAt: '2024-04-01', sourceFile: corporateActionSource, sourceKey: '2024-04-01:MMM' },
    { from: 'GE', distributed: { GEHC: 1 / 3 }, effectiveAt: '2023-01-03', sourceFile: corporateActionSource, sourceKey: '2023-01-03:GE' },
    { from: 'GE', distributed: { GEV: 0.25 }, effectiveAt: '2024-04-02', sourceFile: corporateActionSource, sourceKey: '2024-04-02:GE' },
  ],
  nameAndSymbolChanges: [
    { from: 'UTX', into: 'RTX', effectiveAt: '2020-04-03', continuingIssuer: true, source: 'scripts/research/v4-evidence/utx-raytheon-merger-2020-04-03.htm' },
  ],
}

function parseMembership (file, asOf, source) {
  const bytes = readFileSync(resolve(root, `${evidenceDir}/${file}`))
  const html = bytes.toString('utf8')
  const firstName = html.search(/3M Co\./i)
  if (firstName < 0) throw Error(`Membership table not found in ${file}`)
  const table = html.slice(html.lastIndexOf('<TR', firstName), html.indexOf('Total Common Stocks'))
  const rows = [...table.matchAll(/<TR\b[^>]*>([\s\S]*?)<\/TR>/gi)]
  const parsed = rows.map((match) => {
    const cells = [...match[1].matchAll(/<TD\b[^>]*>([\s\S]*?)<\/TD>/gi)].map((cell) => cell[1])
    const name = plain(cells[0] || '').replace(/\*+$/, '').trim()
    const shares = Number(plain(cells[3] || '').replaceAll(',', ''))
    const value = Number(plain(cells[7] || '').replaceAll(',', ''))
    return { name, shares, value }
  }).filter((row) => row.name)
  if (parsed.length !== 30) throw Error(`Expected 30 DIA memberships in ${file}, got ${parsed.length}`)
  const filing = membershipFilings[Number(asOf.slice(0, 4))]
  if (!filing) throw Error(`Missing filing metadata for ${asOf}`)
  const members = parsed.map(({ name, shares, value }) => {
    const identity = identities[name]
    if (!identity) return null
    const [ticker, cik] = identity
    const membershipTime = membershipAvailability(Number(asOf.slice(0, 4)))
    const snapshotPrice = shares > 0 && value > 0 ? value / shares : null
    return { ticker, cik, name, exchange: exchanges[ticker] || 'NYSE', startDate: asOf,
      endDate: endDates[ticker]?.endDate ?? null,
      selectionReason: `DIA constituent in frozen ${asOf} N-30D schedule`,
      membershipEvidence: { ...membershipTime, source, filingDateSource: 'https://data.sec.gov/submissions/CIK0001041130.json', accession: filing[0], observedAt: asOf, availableAt: membershipTime.effectiveDate, evidenceFile: `${evidenceDir}/${file}`, sha256: hash(bytes) },
      snapshotQuote: snapshotPrice === null ? null : { price: round(snapshotPrice), currency: 'USD', asOf: asOf, source, method: 'N-30D value/shares', evidenceFile: `${evidenceDir}/${file}`, sha256: hash(bytes) },
      lifecycle: endDates[ticker] ? { kind: 'merger-delisting', ...endDates[ticker], availableAt: '2017-09-01' }
        : ticker === 'UTX' ? { kind: 'issuer-name-and-symbol-change', endTicker: 'RTX', effectiveAt: '2020-04-03', source: `${evidenceDir}/utx-raytheon-merger-2020-04-03.htm` } : null,
    }
  }).filter(Boolean)
  return members
}

const membershipCache = new Map()
function membershipAt (year, cik) {
  if (!membershipCache.has(year)) {
    const date = `${year}-10-31`
    membershipCache.set(year, parseMembership(`dia-${date}.htm`, date, membershipSources[year]))
  }
  return membershipCache.get(year).find((candidate) => candidate.cik === cik) ?? null
}

export function membershipAtDecision (cik, decisionAt) {
  let latestRoster = null
  let latestAvailableAt = null
  for (let year = 2010; year <= 2018; year += 1) {
    if (!membershipCache.has(year)) {
      const date = `${year}-10-31`
      membershipCache.set(year, parseMembership(`dia-${date}.htm`, date, membershipSources[year]))
    }
    const roster = membershipCache.get(year)
    const availableAt = roster[0]?.membershipEvidence?.effectiveDate
    if (availableAt <= decisionAt && (!latestAvailableAt || availableAt > latestAvailableAt)) {
      latestRoster = roster
      latestAvailableAt = availableAt
    }
  }
  return latestRoster?.find((row) => row.cik === cik) ?? null
}

function projectRows (rows, fields) {
  return rows.map((row) => Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, typeof value === 'function' ? value(row) : row[value]])))
}

const marketInputPath = `${evidenceDir}/decision-market-inputs.json`
const loadMarketInputs = (path = marketInputPath) => {
  const resolved = resolve(root, path)
  if (!existsSync(resolved)) return { bundle: null, sha256: null }
  const bytes = readFileSync(resolved)
  return { bundle: JSON.parse(bytes), sha256: hash(bytes) }
}
const marketInputs = loadMarketInputs()
const marketAt = (cik, ticker, decisionAt, market = marketInputs) => ({
  quote: market.bundle?.quotes?.find((row) => row.cik === cik && row.ticker === ticker && row.decisionAt === decisionAt && Number(row.price) > 0) ?? null,
  rate: market.bundle?.rates?.find((row) => row.decisionAt === decisionAt && Number.isFinite(Number(row.yieldPct))) ?? null,
})

export function v3Forecast (raw, symbol, ticker, decisionAt, market = marketInputs, filingTimes = loadFilingTimes(), identity = {}, routeEvidence = null, onPreparedInputs = null) {
  const facts = availableFacts(raw, nextDay(decisionAt), filingTimes, symbol.split(':')[0])
  const inputs = marketAt(identity.cik, ticker, decisionAt, market)
  const replayIdentity = {
    cik: identity.cik,
    ticker,
    exchange: identity.exchange,
    securityClass: identity.security.securityClass,
    securityPath: identity.security.securityPath,
    adrRatio: identity.security.adrRatio,
    securityIdentitySha256: identity.security.identitySha256,
  }
  let fields
  let financials
  try {
    ;({ fields, financials } = fundamentalsFromFacts(symbol, facts, { replayV1: true }))
  } catch (error) {
    return {
      value: null,
      band: null,
      cashProxy: null,
      cashProxyMethod: 'v3-eps-base-times-one-plus-growth',
      decisionAt,
      entryAt: inputs.quote?.asOf ?? null,
      epsBase: null,
      growth: null,
      discountRate: null,
      model: null,
      kernel: null,
      baseKind: null,
      baseMethod: null,
      status: 'refused',
      reasons: ['V4_RESEARCH_INPUT_MISSING'],
      warnings: [error.message],
      price: inputs.quote?.price ?? null,
      marginOfSafety: null,
      marginAssessable: false,
      comparisonStatus: null,
      quote: inputs.quote,
      rate: inputs.rate,
      marketInputsSha256: market.sha256,
      policyVersion: 'v3',
      policySha256: POLICY_V1_HASH,
      valueUnit: 'USD/ordinary-share',
      financialCurrency: 'USD',
      shareBasis: 'decision-date-common-share',
      ...replayIdentity,
    }
  }
  const prepared = standardizeStock({ ...fields, financials, price: inputs.quote?.price ?? null, as_of: decisionAt, quote_as_of: inputs.quote?.asOf ?? null },
    routeEvidence ?? undefined)
  const stock = prepared.stock
  if (routeEvidence?.industryRoute) {
    stock.classification_basis = 'industry'
    stock.financial_institution = routeEvidence.industryRoute.financial === true
  }
  const policyOptions = { rate: inputs.rate?.yieldPct ?? null, generatedAt: decisionAt, units: prepared.units }
  policyOptions.prepared = prepared
  const result = policyValue(stock, policyOptions)
  onPreparedInputs?.(identity.cik, stock, prepared.annual, policyOptions, { symbol, facts })
  const modelInputs = result.inputs
  const cashProxy = result.status === 'ok' && modelInputs.eps > 0 ? round(modelInputs.eps * (1 + modelInputs.growth / 100)) : null
  const marginOfSafety = result.status === 'ok' && inputs.quote && Number.isFinite(result.marginOfSafety) ? round(result.marginOfSafety) : null
  return {
    value: result.status === 'ok' ? round(result.value) : null,
    band: result.status === 'ok' ? result.band : null,
    cashProxy,
    cashProxyMethod: 'v3-eps-base-times-one-plus-growth',
    decisionAt,
    entryAt: inputs.quote?.asOf ?? null,
    epsBase: round(modelInputs.eps),
    growth: round(modelInputs.growth),
    discountRate: round(modelInputs.discountRate),
    model: modelInputs.model,
    ...(routeEvidence ? { classification: modelInputs.classification } : {}),
    kernel: {
      model: modelInputs.model,
      base: modelInputs.eps,
      growthPct: modelInputs.growth,
      discountRatePct: modelInputs.discountRate,
      terminalGrowthRatePct: modelInputs.terminalGrowthRate,
      years: modelInputs.years,
      yearsOfTerminalGrowth: modelInputs.yearsOfTerminalGrowth,
      tangibleBook: modelInputs.tangibleBook,
      baseUnit: 'USD/ordinary-share',
      growthUnit: 'percent-per-year',
      discountRateUnit: 'percent-per-year',
      terminalGrowthRateUnit: 'percent-per-year',
    },
    baseKind: modelInputs.baseKind,
    baseMethod: modelInputs.baseMethod,
    status: result.status,
    reasons: result.reasons,
    warnings: result.warnings,
    price: inputs.quote?.price ?? null,
    marginOfSafety,
    marginAssessable: marginOfSafety !== null,
    comparisonStatus: result.comparisonStatus ?? null,
    quote: inputs.quote,
    rate: inputs.rate,
    marketInputsSha256: market.sha256,
    policyVersion: 'v3',
    policySha256: POLICY_V1_HASH,
    valueUnit: 'USD/ordinary-share',
    financialCurrency: 'USD',
    shareBasis: 'decision-date-common-share',
    ...replayIdentity,
  }
}

function company (member, { asOf, cutoff, latestFy, split, factsDirectory = factsDir, fixedDecision = null, fixedMembership = null, market = marketInputs, historyStart = latestFy - 4, outcomePolicy = 'latest-as-filed', splitOverride = null, corporateActionAttribution = null, onPreparedInputs = null }) {
  const { ticker, cik, exchange } = member
  const bytes = readFileSync(resolve(root, factsDirectory, `${cik}.json`))
  const raw = JSON.parse(bytes)
  if (Number(raw.cik) !== cik) throw Error(`Wrong filing entity for ${ticker}`)
  const factsHash = hash(bytes)
  const context = { asOf, cutoff, filingTimes: loadFilingTimes(), exchange }
  const history = []
  const historyEnd = fixedDecision ? Number(fixedDecision.slice(0, 4)) : latestFy
  for (let fy = historyStart; fy <= historyEnd; fy += 1) {
    const row = yearRow(raw, cik, ticker, fy, { visibleOnly: true }, splitOverride, context)
    if (row) history.push(row)
  }
  const entry = history.at(-1)
  const entryFy = entry?.fy ?? latestFy
  const decisionAtForFy = (fy) => fixedDecision ?? history.filter((candidate) => candidate.fy <= fy).map((candidate) => candidate.effectiveAt ?? candidate.availableAt).sort().at(-1)
  const entryDecisionAt = decisionAtForFy(entryFy)
  const symbol = `${exchange}:${ticker}`
  const quoteSecurity = {
    cik, ticker, exchange, securityClass: 'common-stock',
    securityPath: 'ordinary-common', quoteCurrency: 'USD', financialCurrency: 'USD', adrRatio: 1,
    spinOffs: [...new Map([
      ...corporateActions.spinOffs.filter((event) => event.from === ticker),
      ...(corporateActionAttribution?.issuer?.spinOffs ?? []).map((event) => ({ from: ticker, distributed: { [event.ticker]: event.ratio }, effectiveAt: event.effectiveAt, source: event.source, sourceFile: corporateActionAttribution.file })),
    ].map((event) => [`${event.effectiveAt}:${JSON.stringify(event.distributed)}`, { distributed: event.distributed, effectiveAt: event.effectiveAt, source: event.source, sourceFile: event.sourceFile ?? event.evidenceFile ?? corporateActionSource }])).values()],
  }
  quoteSecurity.identitySha256 = v4ResearchSecurityIdentityHash(quoteSecurity)
  const membershipForFy = (fy, decisionAt = null) => fixedMembership ?? (decisionAt ? membershipAtDecision(cik, decisionAt) : membershipAt(fy, cik))?.membershipEvidence ?? null
  const forecastRow = (row) => {
    const decisionAt = decisionAtForFy(row.fy)
    const forecast = v3Forecast(raw, symbol, ticker, decisionAt, market, loadFilingTimes(), { cik, exchange, security: quoteSecurity }, null, onPreparedInputs)
    return { fy: row.fy, decisionAt, quoteSelectionMode: fixedDecision ? 'prior-close' : 'on-or-after-effective', membershipEvidence: membershipForFy(row.fy, decisionAt), availability: row.availability, effectiveAt: row.effectiveAt, inputEvidence: row.inputEvidence, unitReconciled: row.unitReconciled, unitReasons: row.unitReasons, unitAudit: row.unitAudit, ...forecast }
  }
  const v3Forecasts = fixedDecision
    ? [forecastRow({ fy: entryFy })]
    : history.map(forecastRow)
  const entryAt = v3Forecasts.at(-1)?.entryAt ?? null
  const entryAtForFy = (fy) => {
    const priorForecast = v3Forecasts.find((candidate) => candidate.fy === fy)
    return priorForecast ? priorForecast.entryAt : entryAt
  }
  const outcomeStartFy = entryFy
  // Final acceptance may need an additional fiscal filing when the first year
  // is a stub or the fiscal year ends before the tenth entry anniversary.
  const outcomeEndFy = split === 'final-holdout' && entryAt
    ? Math.max(outcomeStartFy + 10, Number(entryAt.slice(0, 4)) + 11)
    : fixedDecision ? outcomeStartFy + 10 : 2025
  const outcomes = []
  if (entryAt) {
    for (let fy = outcomeStartFy; fy <= outcomeEndFy; fy += 1) {
      const row = yearRow(raw, cik, ticker, fy, { visibleOnly: false, outcomeVersion: outcomePolicy, requireDiluted: !fixedDecision }, splitOverride, context)
      if (row && row.periodEnd > entryAt) outcomes.push(row)
    }
  }
  const actionEvents = [
    ...corporateActions.mergers.map((event) => ({ ...event, kind: 'merger' })),
    ...corporateActions.spinOffs.map((event) => ({ ...event, kind: 'spin-off' })),
  ].filter((event) => event.from === ticker && entryAt && event.effectiveAt > entryAt && event.effectiveAt <= (outcomes.at(-1)?.periodEnd ?? entryAt))
  const attribution = corporateActionAttribution ?? {
    status: actionEvents.length ? 'unresolved' : 'resolved',
    policy: 'cash remains attributed to the frozen entry claim only when no merger or spin-off changes that claim during the outcome horizon',
    events: actionEvents,
  }
  const usableOutcomes = !entryAt ? [] : fixedDecision
    ? outcomes
    : outcomes.filter((row) => {
      const priorEntryAt = entryAtForFy(row.fy - 1)
      return priorEntryAt && row.availableAt > priorEntryAt
    })
  const usable = (row) => row && membershipForFy(row.fy, decisionAtForFy(row.fy)) && row.unitReconciled && Number.isFinite(row.eps) && row.eps > 0 && Number.isFinite(row.ocf) && row.ocf > 0 && Number.isFinite(row.capex) && row.capex >= 0 && Number.isFinite(row.shares) && row.shares > 0
  const requiredHistory = fixedDecision ? history.slice(-3) : history
  const recentEntry = !fixedDecision || entryFy >= Number(fixedDecision.slice(0, 4)) - 1
  let hasWindow = false
  if (fixedDecision) {
    hasWindow = recentEntry && requiredHistory.length === 3 && requiredHistory.every(usable)
      && requiredHistory.every((row, position) => position === 0 || row.fy === requiredHistory[position - 1].fy + 1)
  } else {
    for (let index = 2; index < history.length; index += 1) {
      const window = history.slice(index - 2, index + 1)
      if (window.every((row, position) => position === 0 || row.fy === window[position - 1].fy + 1) && window.every(usable)) hasWindow = true
    }
  }
  const reasons = hasWindow ? [] : ['V4_RESEARCH_NON_CONSECUTIVE_HISTORY', 'V4_RESEARCH_INPUT_MISSING'].filter((reason) =>
    reason === 'V4_RESEARCH_INPUT_MISSING' ? !recentEntry || requiredHistory.some((row) => !usable(row)) : requiredHistory.length < 3 || requiredHistory.some((row, index) => index > 0 && row.fy !== requiredHistory[index - 1].fy + 1))
  const status = hasWindow ? 'eligible' : 'refused'
  const common = { fy: 'fy', periodStart: 'periodStart', periodEnd: 'periodEnd', availableAt: 'availableAt', effectiveAt: 'effectiveAt', availability: 'availability', availabilityReasons: 'availabilityReasons', inputEvidence: 'inputEvidence', unitReconciled: 'unitReconciled', unitReasons: 'unitReasons', unitAudit: 'unitAudit', source: 'source',
    decisionAt: (row) => decisionAtForFy(row.fy), membershipEvidence: (row) => membershipForFy(row.fy, decisionAtForFy(row.fy)) }
  const outcomeCommon = { fy: 'fy', periodStart: 'periodStart', periodEnd: 'periodEnd', availableAt: 'availableAt', effectiveAt: 'effectiveAt', availability: 'availability', availabilityReasons: 'availabilityReasons', inputEvidence: 'inputEvidence', unitReconciled: 'unitReconciled', unitReasons: 'unitReasons', unitAudit: 'unitAudit', source: 'source' }
  return {
    ticker, cik, exchange, industry: member.industry ?? industries[ticker], entryDate: entryAt, decisionAt: entryDecisionAt, entryAt, entryYear: entryFy, status, reasons, quoteSecurity,
    entryShares: entry?.fy === entryFy ? entry.shares : null, entrySharesSource: entry?.fy === entryFy ? entry.sharesSource : null, entrySharesAvailableAt: entry?.fy === entryFy ? entry.availableAt : null,
    entrySharesUnit: 'shares', entrySharesBasis: 'decision-date-common-share', corporateActionAttribution: attribution,
    split, financialInstitution: (member.industry ?? industries[ticker]) === 'Financials', classificationSource: fixedDecision ? 'frozen-select-sector-spdr-industry-v1' : 'manual-gics-style-sector-map-v1',
    factsSha256: factsHash,
    lineage: { sourceFactsSha256: factsHash, sourceEntityName: raw.entityName,
      membershipEvidence: member.membershipEvidence, lifecycle: member.lifecycle,
      transformations: ['SEC Company Facts filtered by acceptance-time effective availability and periodEnd<=asOf', 'raw EPS, weighted shares and ending shares reconciled separately to the decision-date share basis', 'known split and reverse-split restatement applied once per field', ...(outcomePolicy === 'first-as-filed' ? ['outcomes bound to the first original 10-K accession; later amendments and comparative restatements excluded'] : []), 'v3 fundamentalsFromFacts+toStock+policyValue replay', fixedDecision ? 'frozen Select Sector SPDR industry classification v1' : 'manual broad-sector classification v1'] },
    epsSeries: projectRows(history, { ...common, val: (row) => row.eps }),
    baseYears: projectRows(history, { ...common, income: 'income', openingEquity: 'openingEquity', ocf: 'ocf', capex: 'capex', shares: 'shares', depreciation: 'depreciation', sbc: 'sbc', nonoperatingGain: 'nonoperatingGain', operatingIncome: 'operatingIncome', dividendsPerShare: 'dividendsPerShare' }),
    revenueChecks: projectRows(history, { ...common, revenue: 'revenue', shares: 'shares' }),
    observations: projectRows(usableOutcomes, { ...outcomeCommon, ocf: 'ocf', capex: 'capex', shares: 'shares' }),
    epsObservations: projectRows(usableOutcomes, { ...outcomeCommon, eps: 'eps' }),
    outcomeAudit: projectRows(usableOutcomes, { ...outcomeCommon, shares: 'shares', eps: 'eps', fcf: 'fcf', sources: 'sources' }),
    v3Forecasts,
  }
}

export function buildPanel ({ file, asOf, decisionAt = asOf, source, latestFy, split, out, delistingFiles, check = false }) {
  const membershipBytes = readFileSync(resolve(root, `${evidenceDir}/${file}`))
  const securities = parseMembership(file, asOf, source)
  const universeHash = canonicalV4ResearchUniverseHash(securities)
  const delistingEvidence = delistingFiles.map((name) => {
    const bytes = readFileSync(resolve(root, `${evidenceDir}/${name}`))
    return { file: `${evidenceDir}/${name}`, sha256: hash(bytes), bytes: bytes.length }
  })
  const membershipTime = membershipAvailability(Number(asOf.slice(0, 4)))
  const universe = { asOf: decisionAt, universeFrozenAt: `${freezeDate}T00:00:00Z`, selectionSource: source, universeHash,
    includesDelistings: true,
    startDateSemantics: 'First verified frozen membership observation, not IPO or original listing date',
    delistingCoverage: { reviewed: true, source: `${evidenceDir}/${delistingFiles[0]}`, evidence: delistingEvidence,
      note: 'All snapshot members retained. DD has a verified 2017-09-01 trading suspension. UTX changed name/symbol but the issuer continued; its notes-only Form 25 is not used as common-stock delisting evidence.' },
    pointInTimeMembershipEvidence: { ...membershipTime, source, snapshotAt: asOf, availableAt: membershipTime.effectiveDate, hash: hash(membershipBytes), file: `${evidenceDir}/${file}` },
    corporateActionInventory: {
      ...corporateActions,
      sourceSha256: hash(readFileSync(resolve(root, corporateActionSource))),
      chemoursEvidenceSha256: hash(readFileSync(resolve(root, corporateActions.spinOffs[0].evidenceFile))),
    },
    securities,
  }
  const companies = securities.map((member) => company(member, { asOf: decisionAt, cutoff: `${decisionAt}T23:59:59Z`, latestFy, split, outcomePolicy: 'first-as-filed' }))
  const panel = { kind: 'frozen-v4-research-panel', schemaVersion: 1, source: out, split, asOf: decisionAt, universeHash, universe, companies,
    methodology: 'Frozen DIA N-30D membership including subsequently delisted issuers. Five PIT fiscal years yield three rolling next-year cash forecasts. Inputs use only filings available at each decision; outcomes are separately dated. decisionAt preserves the disclosure-effective decision date and entryAt records the actual unadjusted quote session used for entry. startDate is a verified membership observation, not an IPO date.' }
  const panelSha256 = canonicalV4ResearchPanelHash(panel)
  if (check) {
    if (canonicalV4ResearchPanelHash(readJson(out)) !== panelSha256) throw Error(`Frozen panel differs: ${out}`)
  } else writeJson(out, panel)
  return { panel, panelSha256 }
}

export function buildFinalHoldoutPanel ({ check = false, onPreparedInputs = null } = {}) {
  const config = V4_RESEARCH_PROTOCOL.split.finalHoldout
  const selection = readJson(config.universePath)
  const selectionProjection = selection.securities.map(({ industry, ticker, cik, name }) => ({ industry, ticker, cik, name }))
  const selectionUniverseHash = hash(JSON.stringify(selectionProjection))
  if (selectionUniverseHash !== config.universeHash || selection.securities.length !== config.issuerCount) {
    throw Error('Frozen final-holdout selection differs from the preregistered universe')
  }
  for (const [industry, target] of Object.entries(config.sectorTarget)) {
    if (selection.securities.filter((row) => row.industry === industry).length !== target) {
      throw Error(`Frozen final-holdout sector target differs: ${industry}`)
    }
  }
  const lifecyclePath = 'scripts/research/v4-final-holdout-lifecycle-2016.json'
  const lifecycleBytes = readFileSync(resolve(root, lifecyclePath))
  const lifecycle = JSON.parse(lifecycleBytes)
  const lifecycleSha256 = hash(lifecycleBytes)
  const lifecycleByCik = new Map(lifecycle.issuers.map((row) => [Number(row.cik), row]))
  if (lifecycleByCik.size !== config.issuerCount || lifecycle.universeHash !== config.universeHash) {
    throw Error('Final-holdout lifecycle must cover every selected issuer')
  }
  const membershipFile = `${evidenceDir}/select-sector-spdr-nq-2015-12-31.md`
  const membershipBytes = readFileSync(resolve(root, membershipFile))
  const membershipEvidence = {
    source: selection.source,
    accession: selection.accession,
    observedAt: selection.observedAt,
    snapshotAt: selection.observedAt,
    availableAt: selection.availableAt,
    evidenceFile: membershipFile,
    hash: hash(membershipBytes),
    sha256: hash(membershipBytes),
  }
  const endDates = { LLTC: '2017-03-10' }
  const securities = selection.securities.map((row) => {
    const lifecycleRow = lifecycleByCik.get(Number(row.cik))
    if (!lifecycleRow) throw Error(`Missing lifecycle row for ${row.ticker}`)
    return {
      cik: Number(row.cik),
      ticker: row.ticker,
      exchange: row.exchange,
      industry: row.industry,
      name: row.name,
      startDate: selection.observedAt,
      endDate: endDates[row.ticker] ?? null,
      selectionReason: `Frozen ${row.industry} SHA256-ranked selection rank ${row.rank}`,
      selectionHash: row.selectionHash,
      membershipEvidence,
      lifecycle: lifecycleRow,
    }
  })
  const universeHash = canonicalV4ResearchUniverseHash(securities)
  const universe = {
    asOf: selection.decisionAt,
    universeFrozenAt: `${freezeDate}T00:00:00Z`,
    selectionSource: selection.source,
    selectionUniverseHash,
    universeHash,
    includesDelistings: true,
    startDateSemantics: 'Frozen index membership observation date, not IPO or original listing date',
    delistingCoverage: {
      reviewed: true,
      source: lifecyclePath,
      evidence: [{ file: lifecyclePath, sha256: lifecycleSha256, bytes: lifecycleBytes.length }],
      note: 'All 36 selected issuers are retained. LLTC and Yahoo attribution is unresolved and must be insufficient evidence, never treated as zero merger consideration.',
    },
    pointInTimeMembershipEvidence: membershipEvidence,
    corporateActionInventory: {
      file: lifecyclePath,
      sha256: lifecycleSha256,
      delistings: lifecycle.delistings,
      mergers: lifecycle.mergers,
      spinOffs: lifecycle.spinOffs,
      nameAndSymbolChanges: lifecycle.nameAndSymbolChanges,
      sources: lifecycle.sources,
      outcomeReturnAdjustmentApplied: false,
      limitation: lifecycle.scope,
    },
    securities,
  }
  const marketPath = `${evidenceDir}/final-holdout-decision-market-inputs.json`
  const market = loadMarketInputs(marketPath)
  if (!market.bundle || market.bundle.quotes === undefined || market.bundle.rates === undefined) {
    throw Error('Frozen final-holdout market inputs are required')
  }
  const companies = securities.map((member) => {
    const lifecycleRow = lifecycleByCik.get(member.cik)
    return company(member, {
      asOf: selection.decisionAt,
      cutoff: `${selection.decisionAt}T23:59:59Z`,
      latestFy: 2015,
      historyStart: 2011,
      split: 'final-holdout',
      factsDirectory: 'tmp-final-holdout-facts',
      fixedDecision: selection.decisionAt,
      fixedMembership: membershipEvidence,
      market,
      outcomePolicy: 'first-as-filed',
      onPreparedInputs,
      splitOverride: lifecycleRow.splitAdjustments.map(({ factor, date }) => ({ factor, date })),
      corporateActionAttribution: { status: lifecycleRow.attributionStatus, file: lifecyclePath, sha256: lifecycleSha256, issuer: lifecycleRow },
    })
  })
  const panel = {
    kind: 'frozen-v4-final-holdout-panel',
    schemaVersion: 1,
    source: config.source,
    split: 'final-holdout',
    asOf: selection.decisionAt,
    universeHash,
    selectionUniverseHash,
    universe,
    companies,
    methodology: 'Fixed 2016-03-31 decision using membership observed 2015-12-31 and filed 2016-02-29. Latest PIT annual inputs require three consecutive usable fiscal years and a recent share basis. entryAt is the actual prior-close quote session. Outcomes are the first ten fiscal years actually ending after entryAt, bound to the first original 10-K accession. Missing quotes, shares, outcomes and merger attribution remain missing.',
  }
  const panelSha256 = canonicalV4ResearchPanelHash(panel)
  if (check) {
    if (canonicalV4ResearchPanelHash(readJson(config.source)) !== panelSha256) throw Error(`Frozen panel differs: ${config.source}`)
  } else writeJson(config.source, panel)
  return { panel, panelSha256, selectionUniverseHash, universeHash }
}

export function buildDiagnosticPanel ({ check = false } = {}) {
  const selectionPath = 'scripts/research/v4-diagnostic-selection-2016.json'
  const identityPath = 'scripts/research/v4-diagnostic-identities-2016.json'
  const preregistrationPath = 'scripts/research/v4-diagnostic-preregistration-2016.json'
  const lifecyclePath = 'scripts/research/v4-diagnostic-lifecycle-2016.json'
  const out = 'scripts/research/v4-diagnostic-panel-2016.json'
  const selectionBytes = readFileSync(resolve(root, selectionPath))
  const identityBytes = readFileSync(resolve(root, identityPath))
  const preregistrationBytes = readFileSync(resolve(root, preregistrationPath))
  const lifecycleBytes = readFileSync(resolve(root, lifecyclePath))
  const selection = JSON.parse(selectionBytes)
  const identity = JSON.parse(identityBytes)
  const preregistration = JSON.parse(preregistrationBytes)
  const lifecycle = JSON.parse(lifecycleBytes)
  const selectionSha256 = hash(selectionBytes)
  const identitySha256 = hash(identityBytes)
  const lifecycleSha256 = hash(lifecycleBytes)
  const reconciliation = preregistration.freezeIntegrity
  const originalPreregistration = readJson(reconciliation?.originals?.preregistration)
  const originalPreregistrationBytes = readFileSync(resolve(root, reconciliation?.originals?.preregistration))
  const originalSelection = readJson(reconciliation?.originals?.selection)
  const originalIdentityBytes = readFileSync(resolve(root, reconciliation?.originals?.identities))
  const reconciledRules = { ...preregistration }
  delete reconciledRules.freezeIntegrity
  if (hash(originalIdentityBytes) !== reconciliation?.originalIdentitySha256
    || JSON.stringify(originalSelection) !== JSON.stringify({ ...selection, identitySha256: reconciliation?.reportedIdentitySha256 })
    || hash(originalPreregistrationBytes) !== reconciliation?.originalPreregistrationSha256
    || JSON.stringify(originalPreregistration) !== JSON.stringify({ ...reconciledRules, selectionSha256: reconciliation?.reportedSelectionSha256 })) {
    throw Error('Diagnostic freeze reconciliation changed the preregistered rules')
  }
  if (selection.securities.length !== preregistration.issuerCount || identity.identities.length !== preregistration.issuerCount || identitySha256 !== selection.identitySha256
    || JSON.stringify(identity.excludedIdentityIncoherent) !== JSON.stringify(selection.excludedIdentityIncoherent)
    || selectionSha256 !== preregistration.selectionSha256 || selection.universeHash !== preregistration.selectionUniverseHash) {
    throw Error('Frozen diagnostic selection, identity evidence or preregistration changed')
  }
  if (hash(JSON.stringify(selection.securities)) !== selection.universeHash) throw Error('Diagnostic selection universe hash differs')
  for (const [industry, target] of Object.entries(selection.sectorTarget)) {
    if (selection.securities.filter((row) => row.industry === industry).length !== target) throw Error(`Diagnostic sector target differs: ${industry}`)
  }
  const lifecycleByCik = new Map(lifecycle.issuers.map((row) => [Number(row.cik), row]))
  if (lifecycleByCik.size !== selection.securities.length || lifecycle.universeHash !== selection.universeHash) {
    throw Error('Diagnostic lifecycle must cover every selected issuer')
  }
  const membershipFile = selection.membershipEvidenceFile
  const membershipBytes = readFileSync(resolve(root, membershipFile))
  const membershipEvidence = {
    source: selection.source, accession: selection.accession,
    observedAt: selection.observedAt, snapshotAt: selection.observedAt, availableAt: selection.availableAt,
    evidenceFile: membershipFile, hash: hash(membershipBytes), sha256: hash(membershipBytes),
  }
  const endDates = { GMCR: '2016-03-03', RAI: '2017-07-25', WFM: '2017-08-28', COL: '2018-11-27', DNB: '2019-02-08' }
  const securities = selection.securities.map((row) => {
    const lifecycleRow = lifecycleByCik.get(Number(row.cik))
    if (!lifecycleRow) throw Error(`Missing lifecycle row for ${row.ticker}`)
    return {
      cik: Number(row.cik), ticker: row.ticker, exchange: row.exchange, industry: row.industry, name: row.name,
      startDate: selection.observedAt, endDate: endDates[row.ticker] ?? null,
      selectionReason: `Frozen independent ${row.industry} diagnostic rank ${row.rank}`,
      selectionHash: row.selectionHash, membershipEvidence, lifecycle: lifecycleRow,
    }
  })
  const universeHash = canonicalV4ResearchUniverseHash(securities)
  const universe = {
    asOf: selection.decisionAt, universeFrozenAt: preregistration.frozenAt,
    selectionSource: selection.source, selectionUniverseHash: selection.universeHash, universeHash,
    includesDelistings: true,
    startDateSemantics: 'Frozen source-universe observation date, not IPO or original listing date',
    delistingCoverage: {
      reviewed: true, source: lifecyclePath,
      evidence: [{ file: lifecyclePath, sha256: lifecycleSha256, bytes: lifecycleBytes.length }],
      note: 'All 36 issuers are retained. Delisted and reorganized claims without complete successor attribution remain insufficient evidence, never zero consideration.',
    },
    pointInTimeMembershipEvidence: membershipEvidence,
    independence: {
      unit: 'issuer', overlapCiks: selection.overlapAudit.overlapCiks,
      priorPanelFiles: selection.overlapAudit.priorPanelFiles, finalHoldoutExcluded: true,
      identityFile: identityPath, identitySha256, selectionSha256,
    },
    corporateActionInventory: {
      file: lifecyclePath, sha256: lifecycleSha256, delistings: lifecycle.delistings, mergers: lifecycle.mergers,
      spinOffs: lifecycle.spinOffs, nameAndSymbolChanges: lifecycle.nameAndSymbolChanges, sources: lifecycle.sources,
      outcomeReturnAdjustmentApplied: false, limitation: lifecycle.scope,
    },
    securities,
  }
  const market = loadMarketInputs(`${evidenceDir}/diagnostic-decision-market-inputs.json`)
  if (!market.bundle || market.bundle.quotes === undefined || market.bundle.rates === undefined) throw Error('Frozen diagnostic market inputs are required')
  const companies = securities.map((member) => {
    const lifecycleRow = lifecycleByCik.get(member.cik)
    return company(member, {
      asOf: selection.decisionAt, cutoff: `${selection.decisionAt}T23:59:59Z`, latestFy: 2015, historyStart: 2011,
      split: 'diagnostic', factsDirectory: 'tmp-diagnostic-2016-facts', fixedDecision: selection.decisionAt,
      fixedMembership: membershipEvidence, market, outcomePolicy: 'first-as-filed',
      splitOverride: lifecycleRow.splitAdjustments.map(({ factor, date }) => ({ factor, date })),
      corporateActionAttribution: { status: lifecycleRow.attributionStatus, file: lifecyclePath, sha256: lifecycleSha256, issuer: lifecycleRow },
    })
  })
  const panel = {
    kind: 'frozen-v4-diagnostic-panel', schemaVersion: 1, source: selection.source, split: 'diagnostic',
    asOf: selection.decisionAt, universeHash, selectionUniverseHash: selection.universeHash, universe, companies,
    methodology: 'Fixed 2016-03-31 decision from the frozen company-disjoint 2015-12-31 source universe. Latest PIT annual inputs require three consecutive usable fiscal years and a recent share basis. entryAt is the actual prior-close quote session. Outcomes are the first ten fiscal years actually ending after entryAt, bound to first original 10-K accessions. Missing quotes, shares, outcomes and corporate-action attribution remain missing. Final holdout is neither scored nor unsealed.',
  }
  const panelSha256 = canonicalV4ResearchPanelHash(panel)
  if (check) {
    if (canonicalV4ResearchPanelHash(readJson(out)) !== panelSha256) throw Error(`Frozen diagnostic panel differs: ${out}`)
  } else writeJson(out, panel)
  return { panel, panelSha256, selectionUniverseHash: selection.universeHash, universeHash }
}

export function buildV4ResearchPanels ({ check = false } = {}) {
  mkdirSync(resolve(root, evidenceDir), { recursive: true })
  const development = buildPanel({ file: 'dia-2015-10-31.htm', asOf: '2015-10-31', decisionAt: membershipAvailability(2015).effectiveDate,
    source: 'https://www.sec.gov/Archives/edgar/data/1041130/000119312515412510/d84289dn30d.htm', latestFy: 2014,
    split: 'development', out: 'scripts/research/v4-research-panel-2015.json', delistingFiles: ['dow-dupont-merger-2017-08-31.htm'], check })
  const holdout = buildPanel({ file: 'dia-2018-10-31.htm', asOf: '2018-10-31', decisionAt: membershipAvailability(2018).effectiveDate,
    source: 'https://www.sec.gov/Archives/edgar/data/1041130/000119312518351994/d597585dn30d.htm', latestFy: 2017,
    split: 'holdout', out: 'scripts/research/v4-research-holdout-2018.json', delistingFiles: ['dow-dupont-merger-2017-08-31.htm', 'utx-raytheon-merger-2020-04-03.htm'], check })
  const finalHoldout = buildFinalHoldoutPanel({ check })
  const manifestFiles = ['dia-2010-10-31.htm', 'dia-2011-10-31.htm', 'dia-2012-10-31.htm', 'dia-2013-10-31.htm', 'dia-2014-10-31.htm', 'dia-2015-10-31.htm', 'dia-2016-10-31.htm', 'dia-2017-10-31.htm', 'dia-2018-10-31.htm', 'dow-dupont-merger-2017-08-31.htm', 'dd-delisting-2017-09-01.xml', 'utx-raytheon-merger-2020-04-03.htm', 'utx-delisting-2020-04-03.xml', 'decision-market-inputs.json', 'final-holdout-decision-market-inputs.json', 'dd-chemours-spin-off-2015-07-01.md']
  const manifestPaths = manifestFiles.map((name) => `${evidenceDir}/${name}`).concat(corporateActionSource, [
    `${evidenceDir}/select-sector-spdr-nq-2015-12-31.md`,
    `${evidenceDir}/select-sector-spdr-filing-metadata-2016-02-29.json`,
    `${evidenceDir}/filing-times.json`,
    ...readdirSync(resolve(root, `${evidenceDir}/submissions`)).filter((file) => file.endsWith('.gz')).sort().map((file) => `${evidenceDir}/submissions/${file}`),
    'scripts/research/v4-final-holdout-universe-2016.json',
    'scripts/research/v4-final-holdout-identities-2016.json',
    'scripts/research/v4-final-holdout-lifecycle-2016.json',
    'scripts/research/v4-diagnostic-selection-2016.json',
    'scripts/research/v4-diagnostic-identities-2016.json',
    'scripts/research/v4-diagnostic-preregistration-2016.json',
    'scripts/research/v4-diagnostic-preregistration-2016.pre-hash-reconciliation.json',
    'scripts/research/v4-diagnostic-selection-2016.pre-hash-reconciliation.json',
    'scripts/research/v4-diagnostic-identities-2016.pre-hash-reconciliation.json',
    'scripts/research/v4-diagnostic-lifecycle-2016.json',
    'scripts/research/v4-diagnostic-panel-2016.json',
    `${evidenceDir}/diagnostic-decision-market-inputs.json`,
  ])
  const manifest = { frozenAt: `${freezeDate}T00:00:00Z`, files: manifestPaths.map((file) => {
    const bytes = readFileSync(resolve(root, file))
    return { file, sha256: hash(bytes), bytes: bytes.length }
  }) }
  const manifestPath = resolve(root, `${evidenceDir}/manifest.json`)
  const manifestBody = `${JSON.stringify(manifest, null, 2)}\n`
  if (check) {
    if (readFileSync(manifestPath, 'utf8') !== manifestBody) throw Error('Evidence manifest differs')
  } else {
    const temporary = `${manifestPath}.tmp`
    writeFileSync(temporary, manifestBody)
    renameSync(temporary, manifestPath)
  }
  return { development, holdout, finalHoldout, manifest }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(root, 'scripts/research/build-v4-research-panel.mjs')) {
  if (process.argv.includes('--diagnostic')) {
    const item = buildDiagnosticPanel({ check: process.argv.includes('--check') })
    const contract = validateV4ResearchPanel(item.panel)
    if (!contract.valid) throw Error(JSON.stringify(contract.issues))
    console.log(JSON.stringify({ diagnostic: item.panel.companies.length, panelSha256: item.panelSha256, contract }, null, 2))
    process.exit(0)
  }
  const result = buildV4ResearchPanels({ check: process.argv.includes('--check') })
  if (process.argv.includes('--provisional')) {
    console.log(JSON.stringify({ provisional: true, panels: [result.development, result.holdout, result.finalHoldout].map((item) => ({ asOf: item.panel.asOf, panelSha256: item.panelSha256 })) }, null, 2))
    process.exit(0)
  }
  const summaries = []
  for (const item of [result.development, result.holdout, result.finalHoldout]) {
    const contract = validateV4ResearchPanel(item.panel)
    const training = buildV4ResearchTrainingRows(item.panel)
    if (!contract.valid || !training.rows.length) throw Error(JSON.stringify({ contract, skipped: training.skipped.slice(0, 20) }))
    summaries.push({ asOf: item.panel.asOf, companies: item.panel.companies.length, panelSha256: item.panelSha256, rows: training.rows.length, v3Paired: training.rows.filter((row) => Number.isFinite(row.v3)).length, coverage: training.coverage })
  }
  console.log(JSON.stringify({ development: summaries[0], diagnosticHoldout: summaries[1], finalHoldout: summaries[2] }, null, 2))
}
