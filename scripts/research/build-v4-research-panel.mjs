import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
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
const hash = (value) => createHash('sha256').update(value).digest('hex')
const readJson = (path) => JSON.parse(readFileSync(resolve(root, path), 'utf8'))
const writeJson = (path, value) => writeFileSync(resolve(root, path), `${JSON.stringify(value, null, 2)}\n`)
const round = (value) => Number.isFinite(Number(value)) ? Math.round(Number(value) * 10000) / 10000 : null
const nextDay = (date) => new Date(Date.parse(`${date}T00:00:00Z`) + 86400000).toISOString().slice(0, 10)
const plain = (html) => html.replace(/<[^>]*>/g, '').replace(/&#147;|&#148;|&#146;/g, "'").replace(/&#151;/g, '-').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()

const identities = {
  '3M Co.': ['MMM', 66740],
  'American Express Co.': ['AXP', 4962],
  'Apple, Inc.': ['AAPL', 320193],
  'Boeing Co.': ['BA', 12927],
  'Caterpillar, Inc.': ['CAT', 18230],
  'Chevron Corp.': ['CVX', 93410],
  'Cisco Systems, Inc.': ['CSCO', 858877],
  'Coca-Cola Co.': ['KO', 21344],
  'E. I. du Pont de Nemours & Co.': ['DD', 30554],
  'Exxon Mobil Corp.': ['XOM', 34088],
  'General Electric Co.': ['GE', 40545],
  'Goldman Sachs Group, Inc.': ['GS', 886982],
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

function parseMembership (file, asOf, source) {
  const bytes = readFileSync(resolve(root, `${evidenceDir}/${file}`))
  const html = bytes.toString('utf8')
  const firstName = html.indexOf('>3M Co.<')
  const table = html.slice(html.lastIndexOf('<TR', firstName), html.indexOf('Total Common Stocks'))
  const names = [...table.matchAll(/<TR\b[^>]*>([\s\S]*?)<\/TR>/gi)].map((match) => {
    const cell = match[1].match(/<TD\b[^>]*>([\s\S]*?)<\/TD>/i)?.[1] || ''
    return plain(cell.match(/<FONT STYLE="font-family:Times New Roman" SIZE="2">([^<]+)<\/FONT>/i)?.[1] || '')
  }).filter(Boolean)
  if (names.length !== 30) throw Error(`Expected 30 DIA memberships in ${file}, got ${names.length}`)
  const members = names.map((name) => {
    const identity = identities[name]
    if (!identity) throw Error(`Unmapped membership name: ${name}`)
    const [ticker, cik] = identity
    return { ticker, cik, name, exchange: exchanges[ticker] || 'NYSE', startDate: asOf,
      endDate: endDates[ticker]?.endDate ?? null,
      selectionReason: `DIA constituent in frozen ${asOf} N-30D schedule`,
      membershipEvidence: { source, observedAt: asOf, evidenceFile: `${evidenceDir}/${file}`, sha256: hash(bytes) },
      lifecycle: endDates[ticker] ? { kind: 'merger-delisting', ...endDates[ticker], availableAt: '2017-09-01' }
        : ticker === 'UTX' ? { kind: 'issuer-name-and-symbol-change', endTicker: 'RTX', effectiveAt: '2020-04-03', source: `${evidenceDir}/utx-raytheon-merger-2020-04-03.htm` } : null,
    }
  })
  return members
}

function projectRows (rows, fields) {
  return rows.map((row) => Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, typeof value === 'function' ? value(row) : row[value]])))
}

function v3Forecast (raw, symbol, decisionAt) {
  const facts = availableFacts(raw, nextDay(decisionAt))
  const { fields, financials } = fundamentalsFromFacts(symbol, facts, { replayV1: true })
  const stock = toStock({ ...fields, financials, price: 1, as_of: decisionAt, quote_as_of: decisionAt })
  const result = policyValue(stock, { rate: 3, generatedAt: decisionAt })
  const inputs = result.inputs
  const value = inputs.eps > 0 ? round(inputs.eps * (1 + inputs.growth / 100)) : null
  return { value, decisionAt, epsBase: round(inputs.eps), growth: round(inputs.growth), model: inputs.model,
    status: result.status, reasons: result.reasons, policyVersion: 'v3' }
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
  const v3Forecasts = history.map((row) => {
    const decisionAt = [...history.filter((candidate) => candidate.fy <= row.fy).flatMap((candidate) => [candidate.availableAt])].sort().at(-1)
    return { fy: row.fy, ...v3Forecast(raw, symbol, decisionAt) }
  })
  const usable = (row) => row && Number.isFinite(row.eps) && row.eps > 0 && Number.isFinite(row.ocf) && row.ocf > 0 && Number.isFinite(row.capex) && row.capex >= 0 && Number.isFinite(row.shares) && row.shares > 0
  let hasWindow = false
  for (let index = 2; index < history.length; index += 1) {
    const window = history.slice(index - 2, index + 1)
    if (window.every((row, position) => position === 0 || row.fy === window[position - 1].fy + 1) && window.every(usable)) hasWindow = true
  }
  const reasons = hasWindow ? [] : ['V4_RESEARCH_NON_CONSECUTIVE_HISTORY', 'V4_RESEARCH_INPUT_MISSING'].filter((reason) =>
    reason === 'V4_RESEARCH_INPUT_MISSING' ? history.some((row) => !usable(row)) : history.length < 3 || history.some((row, index) => index > 0 && row.fy !== history[index - 1].fy + 1))
  const status = hasWindow ? 'eligible' : 'refused'
  const common = { fy: 'fy', periodEnd: 'periodEnd', availableAt: 'availableAt', source: 'source' }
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
    observations: projectRows(outcomes, { ...common, ocf: 'ocf', capex: 'capex', shares: 'shares' }),
    epsObservations: projectRows(outcomes, { ...common, eps: 'eps' }),
    outcomeAudit: projectRows(outcomes, { ...common, shares: 'shares', eps: 'eps', fcf: 'fcf', sources: 'sources' }),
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
  const manifestFiles = ['dia-2015-10-31.htm', 'dia-2018-10-31.htm', 'dow-dupont-merger-2017-08-31.htm', 'dd-delisting-2017-09-01.xml', 'utx-raytheon-merger-2020-04-03.htm', 'utx-delisting-2020-04-03.xml']
  const manifest = { frozenAt: `${freezeDate}T00:00:00Z`, files: manifestFiles.map((name) => {
    const bytes = readFileSync(resolve(root, evidenceDir, name))
    return { file: `${evidenceDir}/${name}`, sha256: hash(bytes), bytes: bytes.length }
  }) }
  if (check) {
    if (JSON.stringify(readJson(`${evidenceDir}/manifest.json`)) !== JSON.stringify(manifest)) throw Error('Evidence manifest differs')
  } else {
    writeJson(`${evidenceDir}/manifest.json`, manifest)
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
