import { createHash } from 'node:crypto'

const HASH = /^[a-f0-9]{64}$/
const DATE = /^\d{4}-\d{2}-\d{2}/
const datePart = (value) => typeof value === 'string' && DATE.test(value) ? value.slice(0, 10) : null
const validDate = (value) => {
  const date = datePart(value)
  return date !== null && !Number.isNaN(Date.parse(`${date}T00:00:00Z`))
}
const text = (value) => typeof value === 'string' && value.trim().length > 0
const calendarDays = (left, right) => (Date.parse(`${left}T00:00:00Z`) - Date.parse(`${right}T00:00:00Z`)) / 86400000

function issue (issues, code, path, message) {
  issues.push({ code, path, message })
}

export function canonicalV4ResearchUniverseHash (securities) {
  const rows = [...securities].map((row) => ({
    cik: Number(row.cik),
    ticker: String(row.ticker),
    exchange: String(row.exchange),
    startDate: datePart(row.startDate),
    endDate: datePart(row.endDate),
    selectionReason: row.selectionReason == null ? null : String(row.selectionReason),
  })).sort((left, right) => left.cik - right.cik || left.ticker.localeCompare(right.ticker) || left.exchange.localeCompare(right.exchange))
  return createHash('sha256').update(JSON.stringify(rows)).digest('hex')
}

function canonicalValue (value) {
  if (Array.isArray(value)) return value.map(canonicalValue)
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonicalValue(value[key])]))
  }
  return value
}

export function canonicalV4ResearchPanelHash (panel) {
  return createHash('sha256').update(JSON.stringify(canonicalValue(panel))).digest('hex')
}

export function validateV4ResearchUniverse (universe, { asOf } = {}) {
  const issues = []
  if (!universe || typeof universe !== 'object') {
    issue(issues, 'V4_RESEARCH_PIT_UNIVERSE_MISSING', 'universe', 'Universe is required')
    return { valid: false, issues, reasons: ['V4_RESEARCH_PIT_UNIVERSE_MISSING'] }
  }
  const effectiveAsOf = asOf ?? universe.asOf
  if (!validDate(effectiveAsOf)) issue(issues, 'V4_RESEARCH_INPUT_MISSING', 'asOf', 'A valid asOf date is required')
  if (universe.asOf !== undefined && datePart(universe.asOf) !== datePart(effectiveAsOf)) issue(issues, 'V4_RESEARCH_INPUT_MISSING', 'universe.asOf', 'Universe asOf must match panel asOf')
  if (!text(universe.selectionSource)) issue(issues, 'V4_RESEARCH_DATA_LINEAGE_MISSING', 'universe.selectionSource', 'Membership selection source is required')
  if (!validDate(universe.universeFrozenAt)) issue(issues, 'V4_RESEARCH_DATA_LINEAGE_MISSING', 'universe.universeFrozenAt', 'Universe freeze timestamp is required')
  if (!HASH.test(universe.universeHash ?? '')) issue(issues, 'V4_RESEARCH_DATA_LINEAGE_MISSING', 'universe.universeHash', 'A SHA-256 universe hash is required')
  if (universe.selectionUniverseHash != null && !HASH.test(universe.selectionUniverseHash)) issue(issues, 'V4_RESEARCH_DATA_LINEAGE_MISSING', 'universe.selectionUniverseHash', 'Selection universe hash must be SHA-256 when provided')
  if (universe.includesDelistings !== true) issue(issues, 'V4_RESEARCH_PIT_UNIVERSE_MISSING', 'universe.includesDelistings', 'Survivor-only universes are not accepted')
  const delistings = universe.delistingCoverage
  if (!delistings || delistings.reviewed !== true || !text(delistings.source)) issue(issues, 'V4_RESEARCH_PIT_UNIVERSE_MISSING', 'universe.delistingCoverage', 'Reviewed delisting coverage is required')
  const evidence = universe.pointInTimeMembershipEvidence
  if (!evidence || !text(evidence.source) || !validDate(evidence.snapshotAt) || !validDate(evidence.availableAt) || !HASH.test(evidence.hash ?? '')) {
    issue(issues, 'V4_RESEARCH_DATA_LINEAGE_MISSING', 'universe.pointInTimeMembershipEvidence', 'Point-in-time membership observation, filing availability and hash are required')
  } else {
    if (datePart(evidence.snapshotAt) > datePart(effectiveAsOf)) issue(issues, 'V4_RESEARCH_PIT_UNIVERSE_MISSING', 'universe.pointInTimeMembershipEvidence.snapshotAt', 'Membership observation follows the entry date')
    if (datePart(evidence.availableAt) > datePart(effectiveAsOf)) issue(issues, 'V4_RESEARCH_PIT_UNIVERSE_MISSING', 'universe.pointInTimeMembershipEvidence.availableAt', 'Membership filing was unavailable at the entry date')
  }
  if (!Array.isArray(universe.securities) || !universe.securities.length) {
    issue(issues, 'V4_RESEARCH_PIT_UNIVERSE_MISSING', 'universe.securities', 'At least one security is required')
  } else {
    const identities = new Set()
    for (const [index, security] of universe.securities.entries()) {
      const path = `universe.securities[${index}]`
      if (!Number.isInteger(Number(security?.cik)) || Number(security.cik) <= 0) issue(issues, 'V4_RESEARCH_INPUT_MISSING', `${path}.cik`, 'A positive integer CIK is required')
      if (!text(security?.ticker) || !text(security?.exchange)) issue(issues, 'V4_RESEARCH_INPUT_MISSING', path, 'Ticker and exchange are required')
      const identity = `${security?.cik}:${security?.exchange}:${security?.ticker}`
      if (identities.has(identity)) issue(issues, 'V4_RESEARCH_INPUT_MISSING', path, 'Duplicate security identity')
      identities.add(identity)
      if (!validDate(security?.startDate)) issue(issues, 'V4_RESEARCH_INPUT_MISSING', `${path}.startDate`, 'A valid frozen membership observation date is required')
      else if (validDate(effectiveAsOf) && datePart(security.startDate) > datePart(effectiveAsOf)) issue(issues, 'V4_RESEARCH_PIT_UNIVERSE_MISSING', `${path}.startDate`, 'Security was not observed in membership by the entry date')
      const membershipEvidence = security?.membershipEvidence
      if (!membershipEvidence || !text(membershipEvidence.source) || datePart(membershipEvidence.observedAt) !== datePart(security?.startDate) || !validDate(membershipEvidence.availableAt)) {
        issue(issues, 'V4_RESEARCH_DATA_LINEAGE_MISSING', `${path}.membershipEvidence`, 'Membership observation and filing availability lineage are required')
      } else if (validDate(effectiveAsOf) && datePart(membershipEvidence.availableAt) > datePart(effectiveAsOf)) {
        issue(issues, 'V4_RESEARCH_PIT_UNIVERSE_MISSING', `${path}.membershipEvidence.availableAt`, 'Membership filing was unavailable at the entry date')
      }
      if (security?.endDate != null) {
        if (!validDate(security.endDate)) issue(issues, 'V4_RESEARCH_INPUT_MISSING', `${path}.endDate`, 'Invalid security end date')
        else if (validDate(security.startDate) && datePart(security.endDate) < datePart(security.startDate)) issue(issues, 'V4_RESEARCH_INPUT_MISSING', `${path}.endDate`, 'Security end date precedes membership observation')
        else if (validDate(effectiveAsOf) && datePart(security.endDate) < datePart(effectiveAsOf)) issue(issues, 'V4_RESEARCH_PIT_UNIVERSE_MISSING', `${path}.endDate`, 'Security was already delisted at the entry date')
      }
    }
    const expected = canonicalV4ResearchUniverseHash(universe.securities)
    if (HASH.test(universe.universeHash ?? '') && expected !== universe.universeHash) issue(issues, 'V4_RESEARCH_DATA_LINEAGE_MISSING', 'universe.universeHash', 'Universe hash does not match canonical membership')
  }
  const reasons = [...new Set(issues.map((row) => row.code))].sort()
  return { valid: issues.length === 0, issues, reasons, securities: universe.securities?.length ?? 0 }
}

function validateDecisionLineage (issues, row, rowPath, decisionAt) {
  if (!validDate(decisionAt)) {
    issue(issues, 'V4_RESEARCH_INPUT_MISSING', `${rowPath}.decisionAt`, 'An explicit decision date is required')
    return
  }
  if (validDate(row?.availableAt) && datePart(row.availableAt) > datePart(decisionAt)) issue(issues, 'V4_RESEARCH_FACT_NOT_PIT', `${rowPath}.availableAt`, 'Input fact was not available at the row decision date')
  if (validDate(row?.effectiveAt) && datePart(row.effectiveAt) > datePart(decisionAt)) issue(issues, 'V4_RESEARCH_FACT_NOT_PIT', `${rowPath}.effectiveAt`, 'Input fact became effective after the row decision date')
  if (validDate(row?.periodEnd) && datePart(row.periodEnd) > datePart(decisionAt)) issue(issues, 'V4_RESEARCH_FACT_NOT_PIT', `${rowPath}.periodEnd`, 'Input period ends after the row decision date')
  const membership = row?.membershipEvidence
  if (membership == null) return
  if (!text(membership.source) || !validDate(membership.observedAt) || !validDate(membership.availableAt)) {
    issue(issues, 'V4_RESEARCH_DATA_LINEAGE_MISSING', `${rowPath}.membershipEvidence`, 'Decision-date membership observation and filing lineage are required when available')
  } else {
    if (datePart(membership.observedAt) > datePart(decisionAt)) issue(issues, 'V4_RESEARCH_FACT_NOT_PIT', `${rowPath}.membershipEvidence.observedAt`, 'Membership observation follows the decision date')
    if (datePart(membership.availableAt) > datePart(decisionAt)) issue(issues, 'V4_RESEARCH_FACT_NOT_PIT', `${rowPath}.membershipEvidence.availableAt`, 'Membership filing was unavailable at the decision date')
  }
}

function validateRowSet (issues, rows, path, { asOf, entryDate, entryYear, outcome, postDecisionOnly = false }) {
  if (!Array.isArray(rows)) {
    issue(issues, 'V4_RESEARCH_INPUT_MISSING', path, 'Row array is required')
    return
  }
  for (const [index, row] of rows.entries()) {
    const rowPath = `${path}[${index}]`
    if (!Number.isInteger(Number(row?.fy))) issue(issues, 'V4_RESEARCH_INPUT_MISSING', `${rowPath}.fy`, 'Fiscal year is required')
    if (!text(row?.source)) issue(issues, 'V4_RESEARCH_DATA_LINEAGE_MISSING', `${rowPath}.source`, 'Fact source is required')
    if (!validDate(row?.availableAt)) issue(issues, 'V4_RESEARCH_DATA_LINEAGE_MISSING', `${rowPath}.availableAt`, 'Fact availability timestamp is required')
    else if (!outcome && validDate(asOf) && datePart(row.availableAt) > datePart(asOf)) issue(issues, 'V4_RESEARCH_FACT_NOT_PIT', `${rowPath}.availableAt`, 'Input fact was not available at entry')
    if (!outcome) validateDecisionLineage(issues, row, rowPath, row?.decisionAt)
    if (row?.unitReconciled !== undefined && (
      ![true, false].includes(row.unitReconciled)
      || !Array.isArray(row.unitReasons)
      || row.unitReconciled && row.unitReasons.length
      || !row.unitReconciled && !row.unitReasons.includes('V4_RESEARCH_UNIT_UNRECONCILED')
      || row.unitAudit?.targetBasis !== 'decision-date-common-share'
      || !['eps', 'weightedShares', 'endingShares'].every((field) => row.unitAudit?.[field]?.rawUnit)
    )) {
      issue(issues, 'V4_RESEARCH_UNIT_UNRECONCILED', `${rowPath}.unitAudit`, 'Unit reconciliation must be explicit and retain registered refusal reasons')
    }
    if (!validDate(row?.periodEnd) && !outcome) issue(issues, 'V4_RESEARCH_DATA_LINEAGE_MISSING', `${rowPath}.periodEnd`, 'Fact period end is required')
    if (outcome && path.endsWith('.observations') && !validDate(row?.periodStart)) issue(issues, 'V4_RESEARCH_DATA_LINEAGE_MISSING', `${rowPath}.periodStart`, 'Outcome period start is required for first-stub cash proration')
    if (validDate(row?.periodStart) && validDate(row?.periodEnd) && datePart(row.periodStart) > datePart(row.periodEnd)) issue(issues, 'V4_RESEARCH_INPUT_MISSING', `${rowPath}.periodStart`, 'Fact period start follows period end')
    if (validDate(row?.periodEnd) && validDate(row?.availableAt) && datePart(row.availableAt) < datePart(row.periodEnd)) {
      issue(issues, 'V4_RESEARCH_DATA_LINEAGE_MISSING', `${rowPath}.availableAt`, 'Fact availability precedes period end')
    }
    if (outcome && Number(row?.fy) > Number(entryYear) && validDate(entryDate) && validDate(row?.availableAt) && datePart(row.availableAt) <= datePart(entryDate)) {
      issue(issues, 'V4_RESEARCH_FACT_NOT_PIT', `${rowPath}.availableAt`, 'Post-entry outcome must become available after entry')
    }
    if (outcome && postDecisionOnly && validDate(row?.periodEnd) && validDate(entryDate) && datePart(row.periodEnd) <= datePart(entryDate)) {
      issue(issues, 'V4_RESEARCH_FACT_NOT_PIT', `${rowPath}.periodEnd`, 'Fixed-decision outcome must end after the decision date')
    }
    if (!outcome && validDate(row?.periodEnd) && validDate(asOf) && datePart(row.periodEnd) > datePart(asOf)) {
      issue(issues, 'V4_RESEARCH_FACT_NOT_PIT', `${rowPath}.periodEnd`, 'Input period ends after entry')
    }
  }
}

function validateV3Forecasts (issues, forecasts, path, asOf) {
  if (!Array.isArray(forecasts)) {
    issue(issues, 'V4_RESEARCH_DATA_LINEAGE_MISSING', path, 'v3 replay forecasts are required')
    return
  }
  for (const [index, row] of forecasts.entries()) {
    const rowPath = `${path}[${index}]`
    validateDecisionLineage(issues, row, rowPath, row?.decisionAt)
    if (validDate(row?.decisionAt) && validDate(asOf) && datePart(row.decisionAt) > datePart(asOf)) issue(issues, 'V4_RESEARCH_FACT_NOT_PIT', `${rowPath}.decisionAt`, 'v3 replay decision follows panel entry')
    if (row?.policyVersion !== 'v3' || !HASH.test(row?.marketInputsSha256 ?? '')) issue(issues, 'V4_RESEARCH_DATA_LINEAGE_MISSING', `${rowPath}.policyVersion`, 'The official baseline must replay policy v3 with frozen market-input lineage')
    if (!['ok', 'refused'].includes(row?.status)) {
      issue(issues, 'V4_RESEARCH_INPUT_MISSING', `${rowPath}.status`, 'Known v3 publication status is required')
    } else if (row.status === 'ok') {
      if (!Number.isFinite(row.value) || !row.band || !Number.isFinite(Number(row.band.low)) || !Number.isFinite(Number(row.band.high)) || Number(row.band.low) > Number(row.band.high) || !Array.isArray(row.reasons) || !Array.isArray(row.warnings) || row.cashProxyMethod !== 'v3-eps-base-times-one-plus-growth') issue(issues, 'V4_RESEARCH_DATA_LINEAGE_MISSING', rowPath, 'Successful v3 replay requires fair value, band, cash-comparator method, reasons and warnings')
    } else if (row.value !== null || row.band !== null || row.cashProxy !== null || !Array.isArray(row.reasons) || !row.reasons.length) {
      issue(issues, 'V4_RESEARCH_INPUT_MISSING', rowPath, 'Refused v3 replay must not publish numeric fair value, band or paired cash forecast')
    }
    const quote = row?.quote
    if (quote != null) {
      const mode = row.quoteSelectionMode ?? quote.selectionMode
      const effectiveDate = quote.effectiveDate ?? row.effectiveAt ?? row.decisionAt
      const lag = validDate(quote.asOf) && validDate(effectiveDate) ? Math.abs(calendarDays(quote.asOf, effectiveDate)) : null
      const timingValid = mode === 'prior-close'
        ? validDate(quote.asOf) && validDate(row?.decisionAt) && datePart(quote.asOf) <= datePart(row.decisionAt)
        : mode === 'on-or-after-effective' && validDate(quote.asOf) && datePart(quote.asOf) >= datePart(effectiveDate)
      if (!text(quote.source) || !text(quote.sourceUrl) || quote.currency !== 'USD' || quote.adjustment !== 'none' || quote.interval !== 'daily'
        || !HASH.test(quote.seriesSha256 ?? '') || !(Number(quote.price) > 0) || !validDate(quote.asOf) || quote.decisionAt !== row?.decisionAt
        || !validDate(quote.effectiveDate) || !['prior-close', 'on-or-after-effective'].includes(quote.selectionMode) || mode !== quote.selectionMode
        || !validDate(quote.nextTradingDay) || datePart(quote.nextTradingDay) <= datePart(quote.asOf)
        || !Number.isInteger(Number(lag)) || Number(quote.quoteLagCalendarDays) !== lag || !(lag >= 0 && lag <= 7) || !timingValid
        || quote.unitAudit?.reconciled !== true || quote.unitAudit?.price !== quote.price || quote.unitAudit?.targetUnit !== 'USD/ordinary-share') {
        issue(issues, 'V4_RESEARCH_DATA_LINEAGE_MISSING', `${rowPath}.quote`, 'Verified quote timing, units and actual trading-session close are required')
      }
      if (!timingValid) issue(issues, 'V4_RESEARCH_FACT_NOT_PIT', `${rowPath}.quote.asOf`, 'Quote is outside the registered decision-close window')
    }
    if (row?.price !== (row?.quote?.price ?? null)) issue(issues, 'V4_RESEARCH_DATA_LINEAGE_MISSING', `${rowPath}.price`, 'Replay price must match the frozen decision-date quote')
    if (row?.marginAssessable !== (row?.status === 'ok' && Boolean(row?.quote) && Number.isFinite(row.marginOfSafety)) || row?.marginAssessable && !Number.isFinite(row.marginOfSafety) || !row?.marginAssessable && row?.marginOfSafety !== null) issue(issues, 'V4_RESEARCH_INPUT_MISSING', rowPath, 'Margin assessability must follow successful valuation, quote availability and a finite margin')
    const rate = row?.rate
    if (rate != null && (!text(rate.source) || !text(rate.sourceUrl) || !validDate(rate.asOf) || !Number.isFinite(Number(rate.yieldPct)) || rate.decisionAt !== row?.decisionAt || validDate(row?.decisionAt) && datePart(rate.asOf) > datePart(row.decisionAt))) {
      issue(issues, rate && validDate(rate.asOf) && validDate(row?.decisionAt) && datePart(rate.asOf) > datePart(row.decisionAt) ? 'V4_RESEARCH_FACT_NOT_PIT' : 'V4_RESEARCH_DATA_LINEAGE_MISSING', `${rowPath}.rate`, 'Historical rate lineage is required')
    }
  }
}

export function validateV4ResearchPanel (panel, { asOf } = {}) {
  const issues = []
  if (!panel || typeof panel !== 'object') {
    issue(issues, 'V4_RESEARCH_INPUT_MISSING', 'panel', 'Panel is required')
    return { valid: false, issues, reasons: ['V4_RESEARCH_INPUT_MISSING'] }
  }
  const effectiveAsOf = asOf ?? panel.asOf
  const universe = panel.universe ? validateV4ResearchUniverse(panel.universe, { asOf: effectiveAsOf }) : null
  if (!universe) issue(issues, 'V4_RESEARCH_PIT_UNIVERSE_MISSING', 'panel.universe', 'A frozen point-in-time universe is required')
  else issues.push(...universe.issues.map((row) => ({ ...row, path: row.path.replace(/^universe/, 'panel.universe') })))
  if (panel.universeHash !== panel.universe?.universeHash) issue(issues, 'V4_RESEARCH_DATA_LINEAGE_MISSING', 'panel.universeHash', 'Panel must reference the frozen universe hash')
  if (!Array.isArray(panel.companies) || !panel.companies.length) issue(issues, 'V4_RESEARCH_INPUT_MISSING', 'panel.companies', 'At least one company is required')
  const universeCiks = new Set((panel.universe?.securities ?? []).map((row) => Number(row.cik)))
  const companyCiks = new Set()
  for (const [companyIndex, company] of (panel.companies ?? []).entries()) {
    const path = `panel.companies[${companyIndex}]`
    const cik = Number(company?.cik)
    if (!universeCiks.has(cik)) issue(issues, 'V4_RESEARCH_PIT_UNIVERSE_MISSING', `${path}.cik`, 'Company is absent from the frozen universe')
    if (companyCiks.has(cik)) issue(issues, 'V4_RESEARCH_INPUT_MISSING', `${path}.cik`, 'Duplicate company CIK')
    companyCiks.add(cik)
    if (!text(company?.ticker) || !text(company?.industry)) issue(issues, 'V4_RESEARCH_INPUT_MISSING', path, 'Ticker and industry are required')
    if (!validDate(company?.entryDate)) issue(issues, 'V4_RESEARCH_INPUT_MISSING', `${path}.entryDate`, 'Explicit entry date is required')
    else if (validDate(effectiveAsOf) && datePart(company.entryDate) > datePart(effectiveAsOf)) issue(issues, 'V4_RESEARCH_FACT_NOT_PIT', `${path}.entryDate`, 'Entry date follows panel asOf')
    if (!Number.isInteger(Number(company?.entryYear))) issue(issues, 'V4_RESEARCH_INPUT_MISSING', `${path}.entryYear`, 'Entry year is required')
    if (!['eligible', 'excluded', 'refused'].includes(company?.status)) issue(issues, 'V4_RESEARCH_INPUT_MISSING', `${path}.status`, 'Known company status is required')
    if (company?.status !== 'eligible' && (!Array.isArray(company.reasons) || !company.reasons.length)) issue(issues, 'V4_RESEARCH_INPUT_MISSING', `${path}.reasons`, 'Excluded and refused companies require reasons')
    if (!HASH.test(company?.factsSha256 ?? '')) issue(issues, 'V4_RESEARCH_DATA_LINEAGE_MISSING', `${path}.factsSha256`, 'Source facts hash is required')
    const security = company?.quoteSecurity
    if (!['ordinary-common', 'adr'].includes(security?.securityPath) || security.quoteCurrency !== 'USD' || security.financialCurrency !== 'USD'
      || !(Number(security.adrRatio) > 0) || security.securityPath === 'ordinary-common' && security.adrRatio !== 1 || !Array.isArray(security.spinOffs)) {
      issue(issues, 'V4_RESEARCH_QUOTE_UNIT_UNRECONCILED', `${path}.quoteSecurity`, 'Quote currency, security path, ADR ratio and spin-off inventory are required')
    }
    const lineage = company.lineage
    if (!lineage || lineage.sourceFactsSha256 !== company.factsSha256 || !Array.isArray(lineage.transformations) || !lineage.transformations.length) {
      issue(issues, 'V4_RESEARCH_DATA_LINEAGE_MISSING', `${path}.lineage`, 'Complete source-to-panel lineage is required')
    }
    if (company?.status === 'eligible' && (!(Number(company?.entryShares) > 0) || !text(company?.entrySharesSource) || !validDate(company?.entrySharesAvailableAt)
      || validDate(company?.decisionAt) && datePart(company.entrySharesAvailableAt) > datePart(company.decisionAt))) {
      issue(issues, 'V4_RESEARCH_DATA_LINEAGE_MISSING', `${path}.entryShares`, 'Eligible companies require fixed entry shares and their PIT source')
    }
    if (!['resolved', 'unresolved', 'insufficient-evidence'].includes(company?.corporateActionAttribution?.status)) {
      issue(issues, 'V4_RESEARCH_DATA_LINEAGE_MISSING', `${path}.corporateActionAttribution`, 'Entry-claim corporate-action attribution status is required')
    }
    validateRowSet(issues, company.epsSeries, `${path}.epsSeries`, { asOf: effectiveAsOf, outcome: false })
    validateRowSet(issues, company.baseYears, `${path}.baseYears`, { asOf: effectiveAsOf, outcome: false })
    validateRowSet(issues, company.revenueChecks, `${path}.revenueChecks`, { asOf: effectiveAsOf, outcome: false })
    const postDecisionOnly = company.split === 'final-holdout' && validDate(company.decisionAt)
    validateRowSet(issues, company.observations, `${path}.observations`, { asOf: effectiveAsOf, entryDate: company.decisionAt ?? company.entryDate, entryYear: company.entryYear, outcome: true, postDecisionOnly })
    validateRowSet(issues, company.epsObservations, `${path}.epsObservations`, { asOf: effectiveAsOf, entryDate: company.decisionAt ?? company.entryDate, entryYear: company.entryYear, outcome: true, postDecisionOnly })
    validateRowSet(issues, company.outcomeAudit, `${path}.outcomeAudit`, { asOf: effectiveAsOf, entryDate: company.decisionAt ?? company.entryDate, entryYear: company.entryYear, outcome: true, postDecisionOnly })
    validateV3Forecasts(issues, company.v3Forecasts, `${path}.v3Forecasts`, effectiveAsOf)
  }
  const reasons = [...new Set(issues.map((row) => row.code))].sort()
  return {
    valid: issues.length === 0,
    issues,
    reasons,
    companies: panel.companies?.length ?? 0,
    asOf: datePart(effectiveAsOf),
    universeHash: panel.universe?.universeHash ?? null,
    selectionUniverseHash: panel.universe?.selectionUniverseHash ?? null,
  }
}

export function validateV4ResearchPitFacts (facts, { asOf } = {}) {
  const issues = []
  if (!validDate(asOf)) {
    issue(issues, 'V4_RESEARCH_INPUT_MISSING', 'asOf', 'A valid asOf date is required')
    return { valid: false, issues, reasons: ['V4_RESEARCH_INPUT_MISSING'], checkedFacts: 0 }
  }
  let checkedFacts = 0
  const visit = (rows, path) => {
    if (!Array.isArray(rows)) return
    for (const [index, fact] of rows.entries()) {
      checkedFacts += 1
      const factPath = `${path}[${index}]`
      if (!text(fact?.accn)) issue(issues, 'V4_RESEARCH_DATA_LINEAGE_MISSING', `${factPath}.accn`, 'SEC accession is required')
      if (!validDate(fact?.filed)) issue(issues, 'V4_RESEARCH_DATA_LINEAGE_MISSING', `${factPath}.filed`, 'Filing date is required')
      else if (datePart(fact.filed) > datePart(asOf)) issue(issues, 'V4_RESEARCH_FACT_NOT_PIT', `${factPath}.filed`, 'Fact was filed after the decision date')
      if (fact?.end != null) {
        if (!validDate(fact.end)) issue(issues, 'V4_RESEARCH_INPUT_MISSING', `${factPath}.end`, 'Invalid fact end date')
        else if (datePart(fact.end) > datePart(asOf)) issue(issues, 'V4_RESEARCH_FACT_NOT_PIT', `${factPath}.end`, 'Fact period ends after the decision date')
      }
      if (fact?.start != null && validDate(fact.start) && validDate(fact.end) && datePart(fact.start) > datePart(fact.end)) {
        issue(issues, 'V4_RESEARCH_INPUT_MISSING', `${factPath}.start`, 'Fact start follows fact end')
      }
    }
  }
  const rootFacts = facts?.facts && typeof facts.facts === 'object' ? facts.facts : facts
  for (const [taxonomy, concepts] of Object.entries(rootFacts ?? {})) {
    for (const [concept, units] of Object.entries(concepts ?? {})) {
      for (const [unit, rows] of Object.entries(units?.units ?? {})) visit(rows, `facts.${taxonomy}.${concept}.units.${unit}`)
    }
  }
  const reasons = [...new Set(issues.map((row) => row.code))].sort()
  return { valid: issues.length === 0, issues, reasons, checkedFacts }
}
