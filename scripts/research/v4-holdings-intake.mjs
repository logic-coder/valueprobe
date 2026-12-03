import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { filingAvailability } from './filing-availability.mjs'
import { selectDecisionDailyClose } from './fetch-v4-decision-market-inputs.mjs'

const sourcePath = new URL('./v4-evidence/select-sector-spdr-holdings-2013-2014.json', import.meta.url)
const bytes = readFileSync(sourcePath)
const source = JSON.parse(bytes)
assert.equal(source.schemaVersion, 1)
assert.deepEqual(source.columns, ['securityName', 'shares', 'marketValueUSD', 'sourceLine'])
const expected = {
  '2013-12-31': { accession: '0000950123-14-002962', Energy: [44, 8172731707], Materials: [31, 4211398645], Technology: [71, 13117052230] },
  '2014-12-31': { accession: '0000950123-15-003723', Energy: [43, 11820977708], Materials: [29, 2873899307], Technology: [71, 13362229749] },
}
const securityLabels = new Set()
function verifyCommonStockTable ({ holdings, totalCommonStockUSD }, control, table) {
  assert.deepEqual([holdings.length, totalCommonStockUSD], control, `${table} does not match the source table`)
  let previousLine = 0
  let sum = 0
  const names = new Set()
  for (const row of holdings) {
    assert.equal(row.length, source.columns.length)
    const [name, shares, usd, line] = row
    assert.ok(typeof name === 'string' && name.trim() && !names.has(name))
    assert.ok([shares, usd, line].every((number) => Number.isSafeInteger(number) && number > 0))
    assert.ok(line > previousLine)
    previousLine = line
    names.add(name)
    sum += usd
  }
  assert.equal(sum, totalCommonStockUSD, `${table} total does not reconcile`)
  return names
}

assert.deepEqual(source.batches.map((row) => row.observedAt), Object.keys(expected))
const batches = source.batches.map(({ observedAt, signedOn, accession, source: url, filing, sectors }) => {
  const batch = expected[observedAt]
  assert.equal(accession, batch.accession)
  assert.equal(new URL(url).hostname, 'www.sec.gov')
  assert.ok(url.includes(`/1064641/${accession.replaceAll('-', '')}/`))
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(signedOn) && signedOn > observedAt)
  let availability = null
  if (filing) {
    assert.equal(filing.source, new URL(`${accession}.txt`, url).href)
    assert.ok(filing.filingDate >= signedOn)
    const timing = filingAvailability({ filed: filing.filingDate, acceptanceDateTime: filing.acceptanceDateTime })
    assert.ok(timing.precision === 'timestamp' && timing.acceptedLocalAt.startsWith(filing.filingDate))
    availability = { filingDate: filing.filingDate, acceptedEastern: timing.acceptedLocalAt,
      earliestQuoteCalendarDate: timing.effectiveDate, source: filing.source }
  }
  assert.deepEqual(Object.keys(sectors), ['Energy', 'Materials', 'Technology'])
  const counts = Object.fromEntries(Object.entries(sectors).map(([sector, table]) => {
    const names = verifyCommonStockTable(table, batch[sector], `${observedAt} ${sector}`)
    for (const name of names) securityLabels.add(name)
    return [sector, names.size]
  }))
  return { observedAt, signedOn, accession, source: url, availability, holdingsBySector: counts }
})
const readPanel = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'))
const supplementBytes = readFileSync(new URL('./v4-evidence/select-sector-spdr-supplement-2014.json', import.meta.url))
const supplement = JSON.parse(supplementBytes)
const baseRegistration = readPanel('v4-continuation-preregistration-2015.json')
const original = batches.find(({ observedAt }) => observedAt === baseRegistration.universe.observedAt)
assert.equal(supplement.schemaVersion, 1)
assert.equal(supplement.role, 'supplemental-roster-frozen-before-financial-scoring')
assert.equal(supplement.panelSealed, false)
assert.equal(supplement.scored, false)
assert.equal(supplement.protocol.baseRegistration, 'v4-continuation-preregistration-2015.json')
assert.equal(supplement.protocol.baseRegistrationSha256, createHash('sha256').update(JSON.stringify(baseRegistration)).digest('hex'))
assert.deepEqual([supplement.observedAt, supplement.decisionAt, supplement.accession, supplement.source],
  [original.observedAt, original.availability.earliestQuoteCalendarDate, original.accession, original.source])
assert.deepEqual(supplement.columns, source.columns)
const controls = {
  'Consumer Discretionary': [85, 9720214998], 'Consumer Staples': [40, 9872039646], Financial: [85, 21174877633],
  'Health Care': [55, 11858902508], Industrial: [64, 9258061310], Utilities: [30, 7319786329],
}
assert.deepEqual(Object.keys(supplement.sectors), Object.keys(controls))
const supplementalHoldings = Object.fromEntries(Object.entries(supplement.sectors).map(([sector, table]) => {
  assert.ok(!(sector in original.holdingsBySector))
  return [sector, verifyCommonStockTable(table, controls[sector], `${supplement.observedAt} ${sector}`).size]
}))
assert.equal(Object.values(supplementalHoldings).reduce((a, b) => a + b, 0), supplement.size)
const midcap = readPanel('v4-continuation-preregistration-2013-midcap.json')
const midcapSources = { [midcap.baseProtocol.file]: midcap.baseProtocol.sha256,
  [midcap.universe.file]: midcap.universe.sha256, ...midcap.independence.additionalFrozenSources }
for (const [name, sha256] of Object.entries(midcapSources)) {
  assert.equal(createHash('sha256').update(readFileSync(new URL(name, import.meta.url))).digest('hex'), sha256, name)
}
assert.deepEqual(midcap.candidate, baseRegistration.candidate)
assert.equal(midcap.baseline, baseRegistration.baseline)
assert.equal(midcap.status, 'source-roster-and-candidate-frozen')
assert.equal(midcap.panelSealed, false)
assert.equal(midcap.scored, false)
const midcapHoldings = readPanel(midcap.universe.file)
assert.equal(midcapHoldings.role, 'audited-fund-long-common-holdings')
assert.equal(midcapHoldings.observedAt, midcap.universe.observedAt)
assert.deepEqual(midcapHoldings.columns, source.columns)
assert.equal(midcap.universe.size, 400)
assert.equal(verifyCommonStockTable(midcapHoldings, [400, 10002211249], midcapHoldings.fundTicker).size, midcap.universe.size)
assert.equal(midcapHoldings.shortPositionsUSD, 361101)
assert.equal(midcap.universe.submission, new URL(`${midcapHoldings.accession}.txt`, midcapHoldings.source).href)
const midcapAvailability = filingAvailability({ filed: midcap.universe.filingDate, acceptanceDateTime: midcap.universe.acceptanceDateTime })
assert.equal(midcapAvailability.effectiveDate, midcap.universe.decisionAt)
assert.ok(midcap.rate.asOf <= midcap.rate.publishedAt && midcap.rate.publishedAt < midcap.universe.decisionAt)
const earlierFiles = readPanel('v4-diagnostic-preregistration-2016.json').independence.priorPanelFiles
const earlierCiks = new Set([...earlierFiles, 'v4-diagnostic-panel-2016.json'].flatMap((file) =>
  readPanel(file).companies.map((company) => Number(company.cik))))
const checkedCiks = new Set()
const checkedNames = new Set()
const identityChecks = source.identityChecks.map((row) => {
  assert.ok(securityLabels.has(row.securityName) && !checkedNames.has(row.securityName))
  assert.ok(Number.isSafeInteger(row.cik) && row.cik > 0 && !checkedCiks.has(row.cik))
  assert.ok(new URL(row.source).hostname === 'www.sec.gov' && row.source.includes(`/data/${row.cik}/`))
  checkedCiks.add(row.cik)
  checkedNames.add(row.securityName)
  return { ...row, priorFrozenPanel: earlierCiks.has(row.cik) }
})
const leads = readPanel('v4-evidence/select-sector-current-sec-identity-leads.json')
assert.equal(leads.source, 'https://www.sec.gov/files/company_tickers_exchange.json')
assert.deepEqual(leads.columns, ['securityName', 'currentCik', 'currentName', 'currentTicker', 'currentExchange'])
const currentByName = new Map()
for (const row of leads.rows) {
  const [name, cik, currentName, ticker, exchange] = row
  assert.equal(row.length, leads.columns.length)
  assert.ok(securityLabels.has(name) && !currentByName.has(name) && Number.isSafeInteger(cik) && cik > 0)
  assert.ok([currentName, ticker, exchange].every((value) => typeof value === 'string' && value.trim()))
  currentByName.set(name, { cik, name: currentName, ticker, exchange })
}
const historicalByName = new Map(identityChecks.map((row) => [row.securityName, row]))
const identityIntake = [...securityLabels].map((securityName) => {
  const historical = historicalByName.get(securityName) ?? null
  const currentLead = currentByName.get(securityName) ?? null
  const status = historical ? 'historical-filing-found' : currentLead ? 'historical-filing-needed' : 'unmatched'
  return { securityName, status, historical, currentLead, cikConflict: Boolean(historical && currentLead && historical.cik !== currentLead.cik) }
})
const companyActions = readPanel('v4-evidence/select-sector-historical-company-actions.json')
assert.equal(companyActions.schemaVersion, 1)
for (const event of companyActions.events) {
  assert.ok(identityChecks.some(({ cik, ticker }) => cik === event.cik && ticker === event.ticker))
  assert.ok(new URL(event.source).hostname === 'www.sec.gov' && /^\d{4}-\d{2}-\d{2}$/.test(event.effectiveAt))
  if (event.kind === 'merger') {
    assert.ok(Number.isSafeInteger(event.successorCik) && event.successorCik > 0)
    assert.ok(Number.isFinite(event.successorSharesPerShare) && event.successorSharesPerShare > 0)
    assert.ok(Number.isFinite(event.cashUSDPerShare) && event.cashUSDPerShare >= 0)
  }
  if (event.kind === 'share-exchange') {
    assert.ok(event.successorTicker && Number.isFinite(event.successorSharesPerShare) && event.successorSharesPerShare > 0)
  }
}
const pilot = readPanel('v4-evidence/select-sector-market-pilot-2015.json')
assert.equal(pilot.role, 'source-probe-only')
assert.equal(pilot.schemaVersion, 1)
assert.equal(pilot.currency, 'USD')
assert.equal(pilot.priceField, 'c')
assert.deepEqual(pilot.columns, ['date', 'open', 'high', 'low', 'close', 'volume'])
const effectiveDate = batches.find((batch) => batch.observedAt === pilot.observedAt)?.availability?.earliestQuoteCalendarDate
assert.ok(effectiveDate)
const pilotQuotes = pilot.series.map(({ ticker, cik, payloadSha256, payloadBytes, rows }) => {
  assert.ok(identityChecks.some((row) => row.ticker === ticker && row.cik === cik))
  assert.ok(/^[0-9a-f]{64}$/.test(payloadSha256) && Number.isSafeInteger(payloadBytes) && payloadBytes > 0)
  const inconsistentOhlcDates = []
  for (const [date, open, high, low, close, volume] of rows) {
    assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(date) && [open, high, low, close, volume].every((value) => Number.isFinite(value) && value > 0))
    if (low > Math.min(open, close) || high < Math.max(open, close)) inconsistentOhlcDates.push(date)
  }
  const quote = selectDecisionDailyClose(rows.map(([asOf, , , , price]) => ({ asOf, price })), {
    decisionAt: effectiveDate, selectionMode: 'on-or-after-effective',
  })
  assert.ok(quote.selected && quote.quoteLagCalendarDays <= 7)
  assert.ok(!inconsistentOhlcDates.includes(quote.selected.asOf), `${ticker}: first eligible bar has inconsistent OHLC`)
  return { ticker, cik, ...quote.selected, inconsistentOhlcDates }
})
const cashPilot = readPanel('v4-evidence/select-sector-financial-pilot-2015.json')
assert.equal(cashPilot.role, pilot.role)
assert.equal(cashPilot.schemaVersion, 1)
assert.equal(cashPilot.unit, 'USD millions')
assert.deepEqual(cashPilot.columns, ['fiscalPeriodEnd', 'operatingCashFlow', 'capitalExpenditure', 'additionalReinvestment'])
const pilotFinancials = cashPilot.companies.map((company) => {
  const { ticker, cik, sourceUrl, filingProof, acceptedAt, archivedOn, rows } = company
  const quote = pilotQuotes.find((row) => row.ticker === ticker && row.cik === cik)
  assert.ok(quote && [sourceUrl, filingProof].every((uri) => new URL(uri).hostname === 'www.sec.gov' && uri.includes(`/data/${cik}/`)))
  const knownDate = acceptedAt?.slice(0, 10) ?? archivedOn
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(knownDate) && knownDate < quote.asOf)
  let prior = ''
  const annual = rows.map(([periodEnd, cfo, capex, additional]) => {
    assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(periodEnd) && prior < periodEnd && periodEnd < knownDate)
    assert.ok(Number.isFinite(cfo) && Number.isFinite(capex) && capex >= 0)
    assert.ok(additional === null || Number.isFinite(additional) && additional >= 0)
    prior = periodEnd
    const cashAfterCapex = cfo - capex
    return { periodEnd, cashAfterCapex, cashAfterDocumentedAdditionalReinvestment: additional === null ? null : cashAfterCapex - additional }
  })
  return { ticker, cik, sourceKnownDate: knownDate, annual }
})
console.log(JSON.stringify({
  status: 'roster-source-verified',
  sourceSha256: createHash('sha256').update(bytes).digest('hex'),
  holdings: batches.reduce((total, row) => total + Object.values(row.holdingsBySector).reduce((a, b) => a + b, 0), 0),
  distinctSecurityLabels: securityLabels.size,
  historicalFilingsFound: identityChecks.length,
  currentDirectoryLeads: currentByName.size,
  pendingDespiteLead: identityIntake.filter((row) => row.status === 'historical-filing-needed').length,
  unmatched: identityIntake.filter((row) => row.status === 'unmatched').length,
  currentCikConflicts: identityIntake.filter((row) => row.cikConflict).map(({ securityName, currentLead, historical }) =>
    ({ securityName, currentCik: currentLead.cik, historicalCik: historical.cik })),
  identityIntake,
  knownCompanyActions: companyActions.events.map((event) => ({ ...event,
    successorSeenInEarlierPanel: event.successorCik ? earlierCiks.has(event.successorCik) : null,
    outcomeReady: false,
  })),
  pilotQuotes: { role: pilot.role, effectiveDate, rows: pilotQuotes },
  pilotFinancials: { role: cashPilot.role, unit: cashPilot.unit, companies: pilotFinancials },
  scoredIssuers: 0,
  supplementalRoster: { source: supplement.source, decisionAt: supplement.decisionAt, holdings: supplement.size,
    sourceSha256: createHash('sha256').update(supplementBytes).digest('hex'), holdingsBySector: supplementalHoldings, scoredIssuers: 0 },
  midcapRoster: { source: midcapHoldings.source, observedAt: midcapHoldings.observedAt, holdings: midcap.universe.size,
    acceptedEastern: midcapAvailability.acceptedLocalAt, effectiveDate: midcapAvailability.effectiveDate,
    totalCommonStockUSD: midcapHoldings.totalCommonStockUSD, rate: midcap.rate, scoredIssuers: 0 },
  batches,
}, null, 2))
