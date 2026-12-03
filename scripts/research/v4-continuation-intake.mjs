import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { filingAvailability } from './filing-availability.mjs'
import { CONTINUATION_CANDIDATE, CONTINUATION_OUTCOME_GROWTH_PCT } from './v4-continuation-policy.mjs'
import { selectDecisionDailyClose } from './fetch-v4-decision-market-inputs.mjs'

const read = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'))
const hash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const registration = read('v4-continuation-preregistration-2015.json')
assert.equal(registration.schemaVersion, 1)
assert.equal(registration.status, 'source-roster-and-candidate-frozen')
assert.equal(registration.baseline, 'v3')
assert.deepEqual(registration.candidate, CONTINUATION_CANDIDATE)
assert.deepEqual(registration.outcome.continuationGrowthPct, CONTINUATION_OUTCOME_GROWTH_PCT)
assert.equal(registration.panelSealed, false)
assert.equal(registration.scored, false)

const expected = registration.universe
const evidence = read(expected.source)
const source = evidence.batches.find((batch) => batch.observedAt === expected.observedAt)
assert.equal(source.accession, expected.accession)
assert.equal(hash(source), expected.snapshotSha256)
const { filingDate, acceptanceDateTime } = source.filing
const { effectiveDate } = filingAvailability({ filed: filingDate, acceptanceDateTime })
assert.equal(effectiveDate, expected.decisionAt)
const roster = Object.entries(source.sectors).flatMap(([sector, table]) =>
  table.holdings.map(([name, shares, value, line]) => ({ sector, name, shares, value, line })))
assert.equal(roster.length, expected.size)
assert.equal(hash(roster), expected.rosterSha256)

const prior = new Set(registration.independence.priorIssuerCiks)
assert.equal(hash([...prior].sort((a, b) => a - b)), registration.independence.priorIssuerSha256)
const historical = new Map(evidence.identityChecks.map((row) => [row.securityName, row]))
const fsds = read('v4-evidence/select-sector-fsds-intake-2015.json')
assert.equal(fsds.role, 'as-of-issuer-leads-only')
assert.equal(fsds.decisionAt, effectiveDate)
assert.deepEqual(fsds.rows.map((row) => row.securityName), roster.map((row) => row.name))
const archivedLeads = new Map(fsds.rows.map(({ securityName, matches }) => [securityName, matches]))
const { rows: currentLeads } = read('v4-evidence/select-sector-current-sec-identity-leads.json')
const leads = new Map(currentLeads.map(([name, cik, , ticker]) => [name, { cik, ticker }]))
const { events } = read('v4-evidence/select-sector-historical-company-actions.json')
const { series: quoteProbes } = read('v4-evidence/select-sector-market-pilot-2015.json')
const marketIntake = read('v4-evidence/select-sector-market-intake-2015.json')
assert.equal(marketIntake.decisionAt, effectiveDate)
assert.equal(marketIntake.role, 'provider-rows-pending-security-lineage')
assert.equal(marketIntake.currency, 'USD')
assert.deepEqual(marketIntake.columns, ['date', 'open', 'high', 'low', 'close', 'volume'])
const quoteIntake = new Map()
for (const { ticker, cik, vendorDateRange, payloadBytes, payloadSha256, rows } of marketIntake.series) {
  assert.ok(evidence.identityChecks.some((entry) => entry.ticker === ticker && entry.cik === cik) && !quoteIntake.has(cik))
  assert.ok(Number.isSafeInteger(payloadBytes) && payloadBytes > 0 && /^[a-f0-9]{64}$/.test(payloadSha256))
  for (const [date, open, high, low, close, volume] of rows) {
    assert.ok(date >= vendorDateRange[0] && date <= vendorDateRange[1])
    assert.ok([open, high, low, close, volume].every((value) => Number.isFinite(value) && value > 0))
    assert.ok(low <= Math.min(open, close) && high >= Math.max(open, close))
  }
  const selection = selectDecisionDailyClose(rows.map(([asOf, , , , price]) => ({ asOf, price })), {
    decisionAt: effectiveDate, selectionMode: 'on-or-after-effective',
  })
  const claimChanges = events.filter((event) => event.cik === cik && event.effectiveAt > effectiveDate)
  const extendsPastClaim = claimChanges.some((event) => vendorDateRange[1] > event.effectiveAt)
  const status = !selection.selected ? 'entry-quote-not-found' : extendsPastClaim ? 'provider-series-spans-claim-change' : 'provider-entry-quote-found'
  quoteIntake.set(cik, { ticker, cik, status, selected: selection.selected })
}
const securityQuotes = read('v4-evidence/select-sector-security-quotes-2015.json')
assert.equal(securityQuotes.role, 'historical-security-and-quote-intake')
assert.equal(securityQuotes.decisionAt, effectiveDate)
for (const row of securityQuotes.securities) {
  const archived = archivedLeads.get(row.name)
  assert.ok(archived?.length === 1 && archived[0].cik === row.cik)
  const known = historical.get(row.name)
  if (known) assert.ok(known.cik === row.cik && known.ticker === row.ticker)
  historical.set(row.name, { ...known, securityName: row.name, cik: row.cik, ticker: row.ticker,
    exchange: row.exchange, shareClass: row.shareClass, source: row.symbolSource })
  quoteIntake.set(row.cik, { cik: row.cik, ticker: row.ticker, status: row.status, selected: row.quoteLead })
}
const entryReplay = read('v4-evidence/select-sector-entry-replay-2015.json')
assert.equal(entryReplay.role, 'entry-value-replay-before-quote-share-and-outcome-reconciliation')
assert.equal(entryReplay.decisionAt, effectiveDate)
assert.deepEqual(entryReplay.candidate, CONTINUATION_CANDIDATE)
assert.equal(entryReplay.counts.scoredIssuers, 0)
const independentQuotes = read('v4-evidence/select-sector-historical-quote-audit-2015.json')
assert.equal(independentQuotes.role, 'retrospective-price-unit-audit-before-cash-outcomes')
assert.equal(independentQuotes.source.coverage, 'full-archive')
assert.equal(independentQuotes.decisionAt, effectiveDate)
assert.equal(independentQuotes.scoredIssuers, 0)
for (const file of ['select-sector-entry-replay-2015.json', 'select-sector-security-quotes-2015.json']) {
  const bytes = readFileSync(new URL(`./v4-evidence/${file}`, import.meta.url))
  assert.equal(createHash('sha256').update(bytes).digest('hex'), independentQuotes.inputSha256[file])
}
const independentQuoteByCik = new Map(independentQuotes.securities.map((row) => [row.cik, row]))
assert.equal(independentQuoteByCik.size, securityQuotes.securities.length)
const settledSecurities = read('v4-evidence/select-sector-settlement-identity-audit-2015.json')
const expandedReplay = read('v4-evidence/select-sector-expanded-entry-replay-2015.json')
const ownershipCash = read('v4-evidence/select-sector-ownership-cash-evidence-2015.json')
assert.equal(settledSecurities.role, 'security-identity-and-price-evidence-before-valuation-and-cash-scoring')
assert.equal(expandedReplay.role, 'expanded-entry-value-replay-before-cash-outcome-scoring')
assert.equal(ownershipCash.role, 'first-annual-filing-cash-and-share-claim-inputs')
assert.ok([settledSecurities, expandedReplay, ownershipCash].every((bundle) => bundle.decisionAt === effectiveDate))
assert.equal(expandedReplay.counts.scoredIssuers, 0)
assert.equal(ownershipCash.scoredIssuers, 0)
assert.deepEqual(expandedReplay.candidate, CONTINUATION_CANDIDATE)
const expandedByCik = new Map(expandedReplay.issuers.map((row) => [row.cik, row]))
const cashByCik = new Map(ownershipCash.issuers.map((row) => [row.cik, row]))
function coverageByHorizon (replay, cashByCik) {
  return Object.fromEntries([...registration.outcome.monitoringHorizonsYears, registration.outcome.minimumElapsedYears].map((years) => {
    const matches = replay.issuers.filter((row) => row.signals && cashByCik.get(row.cik)?.continuousSourceHorizons.includes(years))
    return [years, { comparableWithContinuousSourceFields: matches.length, v3Positive: matches.filter((row) => row.signals.v3).length,
      candidatePositive: matches.filter((row) => row.signals[CONTINUATION_CANDIDATE.id]).length }]
  }))
}
const horizonCoverage = coverageByHorizon(expandedReplay, cashByCik)

const midcapRegistration = 'v4-continuation-preregistration-2013-midcap.json'
const midcapReg = read(midcapRegistration)
const midcapReplay = read('v4-evidence/midcap-400-entry-replay-2013.json')
const midcapCash = read('v4-evidence/midcap-400-ownership-cash-2013.json')
assert.equal(midcapReplay.role, 'midcap-entry-replay-before-successor-and-cash-outcome-verification')
assert.equal(midcapCash.role, ownershipCash.role)
assert.equal(midcapReplay.decisionAt, midcapReg.universe.decisionAt)
assert.equal(midcapCash.decisionAt, midcapReplay.decisionAt)
for (const [name, directory, expectedHash] of [
  [midcapRegistration, './', midcapReplay.inputSha256[midcapRegistration]],
  ['midcap-400-covers-2013.json', './v4-evidence/', midcapCash.inputSha256['midcap-400-covers-2013.json']],
]) {
  assert.equal(createHash('sha256').update(readFileSync(new URL(`${directory}${name}`, import.meta.url))).digest('hex'), expectedHash)
}
assert.deepEqual(midcapReplay.candidate, CONTINUATION_CANDIDATE)
assert.equal(midcapReplay.counts.scoredIssuers, 0)
assert.equal(midcapCash.scoredIssuers, 0)
const midcapCashByCik = new Map(midcapCash.issuers.map((row) => [row.cik, row]))
const midcapCoverage = coverageByHorizon(midcapReplay, midcapCashByCik)

const supplementalReplay = read('v4-evidence/select-sector-supplemental-entry-replay-2015.json')
const supplementalCash = read('v4-evidence/select-sector-supplemental-ownership-cash-2015.json')
const claimPilot = read('v4-evidence/select-sector-claim-event-pilot-2015.json')
assert.equal(supplementalReplay.role, 'supplemental-entry-replay-before-successor-and-cash-outcome-verification')
assert.equal(supplementalCash.role, ownershipCash.role)
assert.equal(claimPilot.role, 'selected-shareholder-transaction-paths-separate-from-operating-cash-scoring')
assert.ok([supplementalReplay, supplementalCash, claimPilot].every((report) => report.decisionAt === effectiveDate))
assert.deepEqual(supplementalReplay.candidate, CONTINUATION_CANDIDATE)
assert.ok([supplementalReplay.counts.scoredIssuers, supplementalCash.scoredIssuers, claimPilot.scoredIssuers].every((count) => count === 0))
const sectorsByCik = new Map(settledSecurities.securities.map(({ cik, holding }) => [cik, holding.sector]))
const cashSources = new Map([...ownershipCash.issuers, ...supplementalCash.issuers].map((row) => [row.cik, row]))
assert.equal(cashSources.size, ownershipCash.issuers.length + supplementalCash.issuers.length)
const allEntries = [...expandedReplay.issuers, ...supplementalReplay.issuers]
assert.equal(new Set(allEntries.map(({ cik }) => cik)).size, allEntries.length)
const horizon = registration.outcome.minimumElapsedYears
const candidateId = CONTINUATION_CANDIDATE.id
const comparable = allEntries.filter(({ signals }) => signals).map((row) => {
  const sector = row.sector ?? sectorsByCik.get(row.cik)
  assert.ok(sector)
  return { ...row, sector, hasContinuousCashFields: cashSources.get(row.cik)?.continuousSourceHorizons.includes(horizon) ?? false }
})
const entryPositive = comparable.filter(({ signals }) => signals[candidateId])
const positiveWithFields = entryPositive.filter(({ hasContinuousCashFields }) => hasContinuousCashFields).length
const { minimumResolvedSignals, maximumUnresolvedSignalShare, minimumSectorSignals } = registration.gates
const requiredByPendingShareLimit = Math.ceil(entryPositive.length * (1 - maximumUnresolvedSignalShare))
const sectorSignalCeilings = [...new Set(comparable.map(({ sector }) => sector))].sort().map((sector) => {
  const signals = entryPositive.filter((row) => row.sector === sector)
  return { sector, knownComparableIssuers: comparable.filter((row) => row.sector === sector).length,
    candidateSignals: signals.length, candidateSignalsWithContinuousFields: signals.filter(({ hasContinuousCashFields }) => hasContinuousCashFields).length,
    shortfallEvenIfEveryKnownSignalResolves: Math.max(0, minimumSectorSignals - signals.length) }
})
const knownCoverage = {
  // These are upper bounds from currently matched source fields. Cash attribution can reduce them further.
  comparableIssuers: comparable.length, comparableWithContinuousFields: comparable.filter(({ hasContinuousCashFields }) => hasContinuousCashFields).length,
  candidateSignals: entryPositive.length, candidateSignalsWithContinuousFields: positiveWithFields,
  minimumResolvedSignals, requiredByPendingShareLimit,
  leastAdditionalResolvedSignalsWithCurrentEntries: Math.max(0, Math.max(minimumResolvedSignals, requiredByPendingShareLimit) - positiveWithFields),
  leastPendingShareWithCurrentFields: entryPositive.length ? (entryPositive.length - positiveWithFields) / entryPositive.length : null,
  minimumSectorSignals, sectorSignalCeilings,
  pendingCandidateSignals: entryPositive.filter(({ hasContinuousCashFields }) => !hasContinuousCashFields).map(({ cik, ticker, sector }) => ({
    cik, ticker, sector, annualSourceRows: cashSources.get(cik)?.filings.length ?? 0,
  })),
  knownSharedSuccessorPaths: claimPilot.cases.flatMap(({ cik, ticker, overlappingSuccessors }) => overlappingSuccessors.map((successor) => ({
    sourceCik: cik, sourceTicker: ticker, successorCik: successor.cik, successorTicker: successor.ticker,
  }))),
  scoredIssuers: 0,
}
const jointComparable = [
  ...comparable.map((row) => ({ ...row, issuerCash: cashSources.get(row.cik), decisionAt: effectiveDate })),
  ...midcapReplay.issuers.filter(({ signals }) => signals).map((row) => ({ ...row, issuerCash: midcapCashByCik.get(row.cik), decisionAt: midcapReplay.decisionAt })),
]
assert.equal(new Set(jointComparable.map(({ cik }) => cik)).size, jointComparable.length)
const pairedCashReadiness = Object.fromEntries([
  ['retainedPositive', jointComparable.filter(({ signals }) => signals.v3 && signals[candidateId])],
  ['removedPositive', jointComparable.filter(({ signals }) => signals.v3 && !signals[candidateId])],
  ['addedPositive', jointComparable.filter(({ signals }) => !signals.v3 && signals[candidateId])],
  ['neitherPositive', jointComparable.filter(({ signals }) => !signals.v3 && !signals[candidateId])],
].map(([key, group]) => {
  const withFields = group.filter(({ issuerCash }) => issuerCash?.continuousSourceHorizons.includes(horizon))
  const paths = withFields.map(({ issuerCash, decisionAt }) => {
    const target = new Date(`${decisionAt}T00:00:00Z`)
    target.setUTCFullYear(target.getUTCFullYear() + horizon)
    const anniversary = target.toISOString().slice(0, 10)
    const end = issuerCash.filings.findIndex((row) => row.periodEnd >= anniversary)
    assert.ok(end >= 0)
    return issuerCash.filings.slice(0, end + 1)
  })
  return [key, { comparable: group.length, withContinuousSourceFields: withFields.length,
    withAnyAwardTaxCash: paths.filter((path) => path.some((filing) => filing.financingCashUSD?.awardTaxWithholding > 0)).length,
    withAnyDeferredAcquisitionCash: paths.filter((path) => path.some((filing) => filing.financingCashUSD?.deferredAcquisitionCash > 0)).length,
    withDisputedFinancingCash: paths.filter((path) => path.some((filing) => filing.disputedFinancingCash?.length)).length }]
}))
const replayByCik = new Map(entryReplay.securities.map((row) => [row.cik, row]))
assert.equal(replayByCik.size, entryReplay.securities.length)
const rejectedPriceImpacts = securityQuotes.securities.flatMap((row) => {
  if (row.status !== 'price-unit-conflict') return []
  const replay = replayByCik.get(row.cik)
  const audit = row.priceUnitAudit
  const bar = row.entryWindow.find(({ d }) => d === effectiveDate)
  assert.ok(bar && effectiveDate >= audit.start && effectiveDate <= audit.end)
  const models = Object.fromEntries(Object.entries({ v3: replay.v3?.value, [CONTINUATION_CANDIDATE.id]: replay[CONTINUATION_CANDIDATE.id] })
    .filter(([, value]) => Number.isFinite(value) && value > 0)
    .map(([model, value]) => [model, { fairValue: value, signalAtRejectedClose: value > bar.c,
      signAcrossReportedRange: value > audit.highUSD ? 'positive' : value <= audit.lowUSD ? 'non-positive' : 'indeterminate' }]))
  return [{ ticker: row.ticker, rejectedClose: bar.c, range: [audit.lowUSD, audit.highUSD], source: audit.source, models }]
})
const preciseFile = new URL('./v4-evidence/select-sector-precise-filing-dates-2015.json.gz', import.meta.url)
const exactFilings = JSON.parse(gunzipSync(readFileSync(preciseFile)))
assert.equal(exactFilings.decisionAt, effectiveDate)
assert.equal(exactFilings.role, 'filing-dates-before-claim-and-valuation-verification')
const periodsByIssuer = new Map()
for (const row of exactFilings.filings) {
  if (row.status !== 'period-reconciled') continue
  let periods = periodsByIssuer.get(row.cik)
  if (!periods) periodsByIssuer.set(row.cik, (periods = { entry: 0, outcome: 0 }))
  periods[row.use]++
}
const preferredByCik = new Map()
for (const row of [...roster].sort((a, b) => b.value - a.value || a.line - b.line)) {
  const archived = archivedLeads.get(row.name)
  const cik = historical.get(row.name)?.cik ?? (archived.length === 1 ? archived[0].cik : null)
  if (cik && !preferredByCik.has(cik)) preferredByCik.set(cik, row)
}

const counts = {}
const entries = roster.map((row) => {
  const issuer = historical.get(row.name) ?? null
  const lead = leads.get(row.name) ?? null
  const matched = archivedLeads.get(row.name)
  const archival = matched.length === 1 ? matched[0] : null
  if (issuer && archival) assert.equal(issuer.cik, archival.cik)
  const cik = issuer?.cik ?? archival?.cik ?? null
  const replay = issuer ? replayByCik.get(issuer.cik) : null
  if (replay) assert.equal(replay.ticker, issuer.ticker)
  const expanded = expandedByCik.get(cik)
  const quoteAudit = issuer ? independentQuoteByCik.get(issuer.cik) : null
  if (quoteAudit) assert.equal(quoteAudit.ticker, issuer.ticker)
  const companyActions = cik ? events.filter((event) => event.cik === cik) : []
  const priorClaim = expanded?.independenceExclusion || companyActions.some((event) => event.successorCik && prior.has(event.successorCik))
  let status
  if (!cik) status = matched.length > 1 ? 'conflicting-historical-issuers' : lead ? 'historical-identity-needed' : 'unmatched-history'
  else if (preferredByCik.get(cik) !== row) status = 'duplicate-issuer-line'
  else if (prior.has(cik) || issuer?.priorCaseResearch) status = 'prior-research'
  else if (priorClaim) status = 'related-to-prior-issuer'
  else if (!issuer) status = 'historical-security-needed'
  else if (companyActions.length) status = 'claim-path-needed'
  else status = 'financial-evidence-needed'
  counts[status] = (counts[status] ?? 0) + 1
  return { ...row, status, historical: issuer, archival, currentLead: lead,
    companyActionCount: companyActions.length, quoteProbe: issuer ? quoteProbes.some(({ cik }) => cik === issuer.cik) : false,
    marketIntake: issuer ? quoteIntake.get(issuer.cik) ?? null : null,
    independentPriceAudit: quoteAudit ? { status: quoteAudit.status, price: quoteAudit.reconciledQuote } : null,
    expandedEntryReplayStatus: expanded?.modelStatus ?? null,
    continuousCashAndShareSourceHorizons: cashByCik.get(cik)?.continuousSourceHorizons ?? [],
    entryValueReplayStatus: replay?.status ?? null,
    reconciledFilingPeriods: cik ? periodsByIssuer.get(cik) ?? null : null }
})
assert.equal(Object.values(counts).reduce((sum, count) => sum + count, 0), expected.size)
console.log(JSON.stringify({
  status: registration.status,
  candidate: CONTINUATION_CANDIDATE,
  decisionAt: effectiveDate,
  rosterSha256: expected.rosterSha256,
  priorIssuerCount: prior.size,
  historicalFiledNameMatches: fsds.uniqueIssuerLeads,
  coverageAtReferenceDate: exactFilings.coverageAtReferenceDate,
  entryValueReplay: entryReplay.counts,
  independentPriceAudit: independentQuotes.counts,
  settledSecurityIntake: settledSecurities.counts,
  expandedEntryReplay: expandedReplay.counts,
  horizonCoverageBeforeClaimAttribution: horizonCoverage,
  midcapOutcomeCoverageBeforeClaimAttribution: midcapCoverage,
  knownCoverageBeforeClaimAttribution: knownCoverage,
  pairedCashReadinessBeforeClaimAttribution: pairedCashReadiness,
  rejectedPriceImpacts,
  counts,
  marketIntake: [...quoteIntake.values()],
  scoredIssuers: 0,
  entries,
}, null, 2))
