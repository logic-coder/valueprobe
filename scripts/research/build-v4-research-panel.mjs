import { createHash } from 'node:crypto'
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { availableFacts } from './as-of-valuation.mjs'
import { fundamentalsFromFacts } from '../../src/data/providers/edgar-xbrl.js'
import { toStock } from '../../src/lib/stockRecord.js'
import { policyValue } from '../../src/lib/policy.js'
import { canonicalV4ResearchPanelHash, canonicalV4ResearchUniverseHash, validateV4ResearchPanel } from './v4-research-data-contract.mjs'
import { buildV4ResearchTrainingRows } from './v4-research-validation-lib.mjs'
import { yearRow } from './pit-panel-2015.mjs'

const root = process.cwd()
const evidenceDir = 'scripts/research/v4-evidence'
const factsDir = process.env.VALUEPROBE_FACTS_DIR || 'tmp-historical-facts'
const freezeDate = '2026-11-28'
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
const hash = (value) => createHash('sha256').update(value).digest('hex')
const readJson = (path) => JSON.parse(readFileSync(resolve(root, path), 'utf8'))
const writeJson = (path, value) => writeFileSync(resolve(root, path), `${JSON.stringify(value, null, 2)}\n`)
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
    const snapshotPrice = shares > 0 && value > 0 ? value / shares : null
    return { ticker, cik, name, exchange: exchanges[ticker] || 'NYSE', startDate: asOf,
      endDate: endDates[ticker]?.endDate ?? null,
      selectionReason: `DIA constituent in frozen ${asOf} N-30D schedule`,
      membershipEvidence: { source, filingDateSource: 'https://data.sec.gov/submissions/CIK0001041130.json', accession: filing[0], observedAt: asOf, availableAt: filing[2], evidenceFile: `${evidenceDir}/${file}`, sha256: hash(bytes) },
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
    const availableAt = roster[0]?.membershipEvidence?.availableAt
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
const loadMarketInputs = () => {
  const path = resolve(root, marketInputPath)
  if (!existsSync(path)) return { bundle: null, sha256: null }
  const bytes = readFileSync(path)
  return { bundle: JSON.parse(bytes), sha256: hash(bytes) }
}
const marketInputs = loadMarketInputs()
const marketAt = (ticker, decisionAt) => ({
  quote: marketInputs.bundle?.quotes?.find((row) => row.ticker === ticker && row.decisionAt === decisionAt && Number(row.price) > 0) ?? null,
  rate: marketInputs.bundle?.rates?.find((row) => row.decisionAt === decisionAt && Number.isFinite(Number(row.yieldPct))) ?? null,
})

function v3Forecast (raw, symbol, ticker, decisionAt) {
  const facts = availableFacts(raw, nextDay(decisionAt))
  const { fields, financials } = fundamentalsFromFacts(symbol, facts, { replayV1: true })
  const market = marketAt(ticker, decisionAt)
  const stock = toStock({ ...fields, financials, price: market.quote?.price ?? null, as_of: decisionAt, quote_as_of: market.quote?.asOf ?? null })
  const result = policyValue(stock, { rate: market.rate?.yieldPct ?? null, generatedAt: decisionAt })
  const inputs = result.inputs
  const cashProxy = result.status === 'ok' && inputs.eps > 0 ? round(inputs.eps * (1 + inputs.growth / 100)) : null
  return {
    value: result.status === 'ok' ? round(result.value) : null,
    band: result.status === 'ok' ? result.band : null,
    cashProxy,
    cashProxyMethod: 'v3-eps-base-times-one-plus-growth',
    decisionAt,
    epsBase: round(inputs.eps),
    growth: round(inputs.growth),
    discountRate: round(inputs.discountRate),
    model: inputs.model,
    baseKind: inputs.baseKind,
    baseMethod: inputs.baseMethod,
    status: result.status,
    reasons: result.reasons,
    warnings: result.warnings,
    price: market.quote?.price ?? null,
    marginOfSafety: result.status === 'ok' && market.quote ? round(result.marginOfSafety) : null,
    marginAssessable: result.status === 'ok' && Boolean(market.quote),
    quote: market.quote,
    rate: market.rate,
    marketInputsSha256: marketInputs.sha256,
    policyVersion: 'v3',
  }
}

function company (member, { asOf, cutoff, latestFy, split }) {
  const { ticker, cik, exchange } = member
  const bytes = readFileSync(resolve(root, factsDir, `${cik}.json`))
  const raw = JSON.parse(bytes)
  if (Number(raw.cik) !== cik) throw Error(`Wrong filing entity for ${ticker}`)
  const factsHash = hash(bytes)
  const context = { asOf, cutoff }
  const history = []
  for (let fy = latestFy - 4; fy <= latestFy; fy += 1) {
    const row = yearRow(raw, cik, ticker, fy, { visibleOnly: true }, null, context)
    if (row) history.push(row)
  }
  const outcomes = []
  for (let fy = latestFy + 1; fy <= 2025; fy += 1) {
    const row = yearRow(raw, cik, ticker, fy, { visibleOnly: false }, null, context)
    if (row) outcomes.push(row)
  }
  const symbol = `${exchange}:${ticker}`
  const decisionAtForFy = (fy) => history.filter((candidate) => candidate.fy <= fy).map((candidate) => candidate.availableAt).sort().at(-1)
  const membershipForFy = (fy, decisionAt = null) => (decisionAt ? membershipAtDecision(cik, decisionAt) : membershipAt(fy, cik))?.membershipEvidence ?? null
  const v3Forecasts = history.map((row) => {
    const decisionAt = decisionAtForFy(row.fy)
    return { fy: row.fy, decisionAt, membershipEvidence: membershipForFy(row.fy, decisionAt), ...v3Forecast(raw, symbol, ticker, decisionAt) }
  })
  const usable = (row) => row && membershipForFy(row.fy, decisionAtForFy(row.fy)) && Number.isFinite(row.eps) && row.eps > 0 && Number.isFinite(row.ocf) && row.ocf > 0 && Number.isFinite(row.capex) && row.capex >= 0 && Number.isFinite(row.shares) && row.shares > 0
  let hasWindow = false
  for (let index = 2; index < history.length; index += 1) {
    const window = history.slice(index - 2, index + 1)
    if (window.every((row, position) => position === 0 || row.fy === window[position - 1].fy + 1) && window.every(usable)) hasWindow = true
  }
  const reasons = hasWindow ? [] : ['V4_RESEARCH_NON_CONSECUTIVE_HISTORY', 'V4_RESEARCH_INPUT_MISSING'].filter((reason) =>
    reason === 'V4_RESEARCH_INPUT_MISSING' ? history.some((row) => !usable(row)) : history.length < 3 || history.some((row, index) => index > 0 && row.fy !== history[index - 1].fy + 1))
  const status = hasWindow ? 'eligible' : 'refused'
  const common = { fy: 'fy', periodEnd: 'periodEnd', availableAt: 'availableAt', source: 'source',
    decisionAt: (row) => decisionAtForFy(row.fy), membershipEvidence: (row) => membershipForFy(row.fy, decisionAtForFy(row.fy)) }
  const outcomeCommon = { fy: 'fy', periodEnd: 'periodEnd', availableAt: 'availableAt', source: 'source' }
  return {
    ticker, cik, exchange, industry: industries[ticker], entryDate: asOf, entryYear: latestFy, status, reasons,
    split, financialInstitution: industries[ticker] === 'Financials', classificationSource: 'manual-gics-style-sector-map-v1',
    factsSha256: factsHash,
    lineage: { sourceFactsSha256: factsHash, sourceEntityName: raw.entityName,
      membershipEvidence: member.membershipEvidence, lifecycle: member.lifecycle,
      transformations: ['SEC Company Facts filtered by filed<=cutoff and periodEnd<=asOf', 'yearRow absolute-to-per-share reconstruction', 'known split restatement from pit-panel-2015.mjs', 'v3 fundamentalsFromFacts+toStock+policyValue replay', 'manual broad-sector classification v1'] },
    epsSeries: projectRows(history, { ...common, val: (row) => row.eps }),
    baseYears: projectRows(history, { ...common, income: 'income', openingEquity: 'openingEquity', ocf: 'ocf', capex: 'capex', shares: 'shares', depreciation: 'depreciation', sbc: 'sbc', nonoperatingGain: 'nonoperatingGain', operatingIncome: 'operatingIncome', dividendsPerShare: 'dividendsPerShare' }),
    revenueChecks: projectRows(history, { ...common, revenue: 'revenue', shares: 'shares' }),
    observations: projectRows(outcomes, { ...outcomeCommon, ocf: 'ocf', capex: 'capex', shares: 'shares' }),
    epsObservations: projectRows(outcomes, { ...outcomeCommon, eps: 'eps' }),
    outcomeAudit: projectRows(outcomes, { ...outcomeCommon, shares: 'shares', eps: 'eps', fcf: 'fcf', sources: 'sources' }),
    v3Forecasts,
  }
}

export function buildPanel ({ file, asOf, source, latestFy, split, out, delistingFiles, check = false }) {
  const membershipBytes = readFileSync(resolve(root, `${evidenceDir}/${file}`))
  const securities = parseMembership(file, asOf, source)
  const universeHash = canonicalV4ResearchUniverseHash(securities)
  const delistingEvidence = delistingFiles.map((name) => {
    const bytes = readFileSync(resolve(root, `${evidenceDir}/${name}`))
    return { file: `${evidenceDir}/${name}`, sha256: hash(bytes), bytes: bytes.length }
  })
  const universe = { asOf, universeFrozenAt: `${freezeDate}T00:00:00Z`, selectionSource: source, universeHash,
    includesDelistings: true,
    startDateSemantics: 'First verified frozen membership observation, not IPO or original listing date',
    delistingCoverage: { reviewed: true, source: `${evidenceDir}/${delistingFiles[0]}`, evidence: delistingEvidence,
      note: 'All snapshot members retained. DD has a verified 2017-09-01 trading suspension. UTX changed name/symbol but the issuer continued; its notes-only Form 25 is not used as common-stock delisting evidence.' },
    pointInTimeMembershipEvidence: { source, snapshotAt: asOf, hash: hash(membershipBytes), file: `${evidenceDir}/${file}` },
    corporateActionInventory: {
      ...corporateActions,
      sourceSha256: hash(readFileSync(resolve(root, corporateActionSource))),
      chemoursEvidenceSha256: hash(readFileSync(resolve(root, corporateActions.spinOffs[0].evidenceFile))),
    },
    securities,
  }
  const companies = securities.map((member) => company(member, { asOf, cutoff: `${asOf}T23:59:59Z`, latestFy, split }))
  const panel = { kind: 'frozen-v4-research-panel', schemaVersion: 1, source: out, split, asOf, universeHash, universe, companies,
    methodology: 'Frozen DIA N-30D membership including subsequently delisted issuers. Five PIT fiscal years yield three rolling next-year cash forecasts. Inputs use only filings available at each decision; outcomes are separately dated. startDate is a verified membership observation, not an IPO date.' }
  const panelSha256 = canonicalV4ResearchPanelHash(panel)
  if (check) {
    if (canonicalV4ResearchPanelHash(readJson(out)) !== panelSha256) throw Error(`Frozen panel differs: ${out}`)
  } else writeJson(out, panel)
  return { panel, panelSha256 }
}

export function buildV4ResearchPanels ({ check = false } = {}) {
  mkdirSync(resolve(root, evidenceDir), { recursive: true })
  const development = buildPanel({ file: 'dia-2015-10-31.htm', asOf: '2015-10-31',
    source: 'https://www.sec.gov/Archives/edgar/data/1041130/000119312515412510/d84289dn30d.htm', latestFy: 2014,
    split: 'development', out: 'scripts/research/v4-research-panel-2015.json', delistingFiles: ['dow-dupont-merger-2017-08-31.htm'], check })
  const holdout = buildPanel({ file: 'dia-2018-10-31.htm', asOf: '2018-10-31',
    source: 'https://www.sec.gov/Archives/edgar/data/1041130/000119312518351994/d597585dn30d.htm', latestFy: 2017,
    split: 'holdout', out: 'scripts/research/v4-research-holdout-2018.json', delistingFiles: ['dow-dupont-merger-2017-08-31.htm', 'utx-raytheon-merger-2020-04-03.htm'], check })
  const manifestFiles = ['dia-2010-10-31.htm', 'dia-2011-10-31.htm', 'dia-2012-10-31.htm', 'dia-2013-10-31.htm', 'dia-2014-10-31.htm', 'dia-2015-10-31.htm', 'dia-2016-10-31.htm', 'dia-2017-10-31.htm', 'dia-2018-10-31.htm', 'dow-dupont-merger-2017-08-31.htm', 'dd-delisting-2017-09-01.xml', 'utx-raytheon-merger-2020-04-03.htm', 'utx-delisting-2020-04-03.xml', 'decision-market-inputs.json', 'dd-chemours-spin-off-2015-07-01.md']
  const manifestPaths = manifestFiles.map((name) => `${evidenceDir}/${name}`).concat(corporateActionSource, [
    `${evidenceDir}/select-sector-spdr-nq-2015-12-31.md`,
    `${evidenceDir}/select-sector-spdr-filing-metadata-2016-02-29.json`,
    'scripts/research/v4-final-holdout-universe-2016.json',
    'scripts/research/v4-final-holdout-identities-2016.json',
  ])
  const manifest = { frozenAt: `${freezeDate}T00:00:00Z`, files: manifestPaths.map((file) => {
    const bytes = readFileSync(resolve(root, file))
    return { file, sha256: hash(bytes), bytes: bytes.length }
  }) }
  const manifestPath = resolve(root, `${evidenceDir}/manifest.json`)
  const manifestBody = `${JSON.stringify(manifest, null, 2)}\n`
  if (check) {
    if (readFileSync(manifestPath, 'utf8') !== manifestBody) throw Error('Evidence manifest differs')
  } else if (readFileSync(manifestPath, 'utf8') !== manifestBody) {
    writeFileSync(manifestPath, manifestBody)
  }
  return { development, holdout, manifest }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(root, 'scripts/research/build-v4-research-panel.mjs')) {
  const result = buildV4ResearchPanels({ check: process.argv.includes('--check') })
  for (const item of [result.development, result.holdout]) {
    const contract = validateV4ResearchPanel(item.panel)
    const training = buildV4ResearchTrainingRows(item.panel)
    if (!contract.valid || !training.rows.length) throw Error(JSON.stringify({ contract, skipped: training.skipped.slice(0, 20) }))
    item.panel.trainingRows = training.rows.length
    item.panel.v3PairedRows = training.rows.filter((row) => Number.isFinite(row.v3)).length
  }
  console.log(JSON.stringify({
    development: { asOf: result.development.panel.asOf, companies: result.development.panel.companies.length, panelSha256: result.development.panelSha256, rows: result.development.panel.trainingRows, v3Paired: result.development.panel.v3PairedRows },
    holdout: { asOf: result.holdout.panel.asOf, companies: result.holdout.panel.companies.length, panelSha256: result.holdout.panelSha256, rows: result.holdout.panel.trainingRows, v3Paired: result.holdout.panel.v3PairedRows },
  }, null, 2))
}
