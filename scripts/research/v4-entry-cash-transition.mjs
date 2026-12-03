import { fullTenYearPeriods } from './v4-research-validation-lib.mjs'

const DAY = 86400000
export const nextCashDay = (day) => new Date(Date.parse(day) + DAY).toISOString().slice(0, 10)

function dayNumber (day) {
  const timestamp = Date.parse(day)
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === day ? timestamp / DAY : NaN
}

/** A consolidated report can span a legal issuer change only with documented accounting continuity. */
export function bridgeOneForOneAnnualCash ({ entryAt, event, basis, statements }) {
  const [term] = event.terms
  const successor = term?.successors?.[0]
  if (event.kind !== 'exchange' || event.terms.length !== 1 || term.cashUSD !== 0 ||
    term.successors.length !== 1 || successor.shares !== 1) return { status: 'separate-transition-periods-required' }
  if (!basis || !(dayNumber(event.effectiveAt) > dayNumber(entryAt)) ||
    basis.accountingPredecessorCik !== event.cik || basis.fromCik !== event.cik || basis.toCik !== successor.cik ||
    basis.effectiveAt !== event.effectiveAt || basis.acquireeIncludedFrom !== event.effectiveAt || !basis.financialSource || !basis.accountingSource) {
    return { status: 'accounting-continuity-unverified' }
  }
  const rows = fullTenYearPeriods(statements, entryAt)
  if (rows.length < 10 || rows[0].periodStart > entryAt) return { status: 'mature-periods-incomplete' }
  let crossingCount = 0
  for (const [index, row] of rows.entries()) {
    const end = dayNumber(row.periodEnd)
    const length = end - dayNumber(row.periodStart) + 1
    if (!(length >= 350 && length <= 380 && end < dayNumber(row.availableAt)) ||
      (index > 0 && row.periodStart !== nextCashDay(rows[index - 1].periodEnd))) return { status: 'fiscal-gap-or-overlap' }
    const crosses = row.periodStart <= event.effectiveAt && row.periodEnd >= event.effectiveAt
    const reportingCik = row.periodEnd < event.effectiveAt ? basis.fromCik : basis.toCik
    if (row.reportingCik !== reportingCik || (crosses && (row.periodEnd !== basis.transitionPeriodEnd || row.source !== basis.financialSource))) {
      return { status: 'transition-statement-unverified' }
    }
    crossingCount += Number(crosses)
  }
  return crossingCount === 1 ? { status: 'continuous-reported-periods', rows } : { status: 'transition-statement-unverified' }
}
