import { createHash } from 'node:crypto'

const HASH = /^[a-f0-9]{64}$/
const DATE = /^\d{4}-\d{2}-\d{2}/
const datePart = (value) => typeof value === 'string' && DATE.test(value) ? value.slice(0, 10) : null
const validDate = (value) => {
  const date = datePart(value)
  return date !== null && !Number.isNaN(Date.parse(`${date}T00:00:00Z`))
}
const text = (value) => typeof value === 'string' && value.trim().length > 0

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
  if (universe.includesDelistings !== true) issue(issues, 'V4_RESEARCH_PIT_UNIVERSE_MISSING', 'universe.includesDelistings', 'Survivor-only universes are not accepted')
  const delistings = universe.delistingCoverage
  if (!delistings || delistings.reviewed !== true || !text(delistings.source)) issue(issues, 'V4_RESEARCH_PIT_UNIVERSE_MISSING', 'universe.delistingCoverage', 'Reviewed delisting coverage is required')
  const evidence = universe.pointInTimeMembershipEvidence
  if (!evidence || !text(evidence.source) || !validDate(evidence.snapshotAt) || !HASH.test(evidence.hash ?? '')) {
    issue(issues, 'V4_RESEARCH_DATA_LINEAGE_MISSING', 'universe.pointInTimeMembershipEvidence', 'Point-in-time membership evidence and hash are required')
  } else if (datePart(evidence.snapshotAt) !== datePart(effectiveAsOf)) {
    issue(issues, 'V4_RESEARCH_PIT_UNIVERSE_MISSING', 'universe.pointInTimeMembershipEvidence.snapshotAt', 'Membership evidence must match the entry date')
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
      if (!membershipEvidence || !text(membershipEvidence.source) || datePart(membershipEvidence.observedAt) !== datePart(security?.startDate)) {
        issue(issues, 'V4_RESEARCH_DATA_LINEAGE_MISSING', `${path}.membershipEvidence`, 'Membership observation lineage is required')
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

function validateRowSet (issues, rows, path, { asOf, entryDate, entryYear, outcome }) {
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
    if (validDate(row?.periodEnd) && validDate(row?.availableAt) && datePart(row.availableAt) < datePart(row.periodEnd)) {
      issue(issues, 'V4_RESEARCH_DATA_LINEAGE_MISSING', `${rowPath}.availableAt`, 'Fact availability precedes period end')
    }
    if (outcome && Number(row?.fy) > Number(entryYear) && validDate(entryDate) && validDate(row?.availableAt) && datePart(row.availableAt) <= datePart(entryDate)) {
      issue(issues, 'V4_RESEARCH_FACT_NOT_PIT', `${rowPath}.availableAt`, 'Post-entry outcome must become available after entry')
    }
    if (!outcome && validDate(row?.periodEnd) && validDate(asOf) && datePart(row.periodEnd) > datePart(asOf)) {
      issue(issues, 'V4_RESEARCH_FACT_NOT_PIT', `${rowPath}.periodEnd`, 'Input period ends after entry')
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
    const lineage = company.lineage
    if (!lineage || lineage.sourceFactsSha256 !== company.factsSha256 || !Array.isArray(lineage.transformations) || !lineage.transformations.length) {
      issue(issues, 'V4_RESEARCH_DATA_LINEAGE_MISSING', `${path}.lineage`, 'Complete source-to-panel lineage is required')
    }
    validateRowSet(issues, company.epsSeries, `${path}.epsSeries`, { asOf: effectiveAsOf, outcome: false })
    validateRowSet(issues, company.baseYears, `${path}.baseYears`, { asOf: effectiveAsOf, outcome: false })
    validateRowSet(issues, company.revenueChecks, `${path}.revenueChecks`, { asOf: effectiveAsOf, outcome: false })
    validateRowSet(issues, company.observations, `${path}.observations`, { asOf: effectiveAsOf, entryDate: company.entryDate, entryYear: company.entryYear, outcome: true })
    validateRowSet(issues, company.epsObservations, `${path}.epsObservations`, { asOf: effectiveAsOf, entryDate: company.entryDate, entryYear: company.entryYear, outcome: true })
    validateRowSet(issues, company.outcomeAudit, `${path}.outcomeAudit`, { asOf: effectiveAsOf, entryDate: company.entryDate, entryYear: company.entryYear, outcome: true })
  }
  const reasons = [...new Set(issues.map((row) => row.code))].sort()
  return {
    valid: issues.length === 0,
    issues,
    reasons,
    companies: panel.companies?.length ?? 0,
    asOf: datePart(effectiveAsOf),
    universeHash: panel.universe?.universeHash ?? null,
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
