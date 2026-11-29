import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const root = process.cwd()
const indexPath = resolve(root, 'scripts/research/v4-evidence/filing-times.json')
const exchangeTimeZones = Object.freeze({ NASDAQ: 'America/New_York', NYSE: 'America/New_York' })
const regularCloseMinutes = 16 * 60
let cachedFilingTimes

export function loadFilingTimes () {
  if (cachedFilingTimes) return cachedFilingTimes
  const index = JSON.parse(readFileSync(indexPath, 'utf8'))
  const filings = new Map()
  for (const issuer of index.issuers) {
    for (const filing of issuer.filings) filings.set(filing.accession, { ...filing, cik: issuer.cik, entityName: issuer.entityName })
  }
  cachedFilingTimes = filings
  return filings
}

export function addCalendarDays (date, days) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10)
}

function zonedParts (timestamp, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(timestamp))
  return Object.fromEntries(parts.filter((part) => part.type !== 'literal').map((part) => [part.type, part.value]))
}

export function filingAvailability (fact, exchange = 'NYSE', filingTimes = null) {
  const archived = filingTimes?.get?.(fact?.accn) ?? null
  const acceptanceDateTime = archived?.acceptanceDateTime ?? fact?.acceptanceDateTime ?? null
  const filingDate = archived?.filingDate ?? fact?.filed ?? null
  const timeZone = exchangeTimeZones[exchange]
  if (!timeZone || !filingDate) return { acceptedAt: null, effectiveDate: null, sameDayCloseEligible: false, precision: 'missing', reason: 'V4_RESEARCH_FILING_TIME_MISSING' }
  if (!acceptanceDateTime) {
    return {
      acceptedAt: null,
      effectiveDate: addCalendarDays(filingDate, 1),
      sameDayCloseEligible: false,
      precision: 'date-only',
      rule: 'date-only-filing-effective-next-calendar-day-then-next-trading-session',
      reason: 'V4_RESEARCH_FILING_TIME_MISSING',
      source: archived ?? null,
    }
  }
  const accepted = new Date(acceptanceDateTime)
  if (Number.isNaN(accepted.getTime())) return { acceptedAt: acceptanceDateTime, effectiveDate: null, sameDayCloseEligible: false, precision: 'invalid', reason: 'V4_RESEARCH_FILING_TIME_INVALID', source: archived ?? null }
  const local = zonedParts(accepted, timeZone)
  const localDate = `${local.year}-${local.month}-${local.day}`
  const minuteOfDay = Number(local.hour) * 60 + Number(local.minute)
  const sameDayCloseEligible = localDate === filingDate && minuteOfDay < regularCloseMinutes
  return {
    acceptedAt: accepted.toISOString(),
    acceptedLocalAt: `${localDate}T${local.hour}:${local.minute}:${local.second}`,
    exchange,
    exchangeTimeZone: timeZone,
    regularCloseLocal: '16:00:00',
    effectiveDate: sameDayCloseEligible ? localDate : addCalendarDays(localDate, 1),
    sameDayCloseEligible,
    precision: 'timestamp',
    rule: sameDayCloseEligible ? 'accepted-before-regular-close-same-day-close-eligible' : 'accepted-at-or-after-regular-close-next-trading-session',
    source: archived ?? null,
  }
}
