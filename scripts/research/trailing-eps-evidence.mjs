import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const day = 86400000

function dateNumber (value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN
  const timestamp = Date.parse(value)
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value ? timestamp / day : NaN
}

function disclosedObservation (row, cutoff) {
  const start = dateNumber(row?.start)
  const end = dateNumber(row?.end)
  const filed = dateNumber(row?.filedAt)
  if (!(start <= end && end <= filed && filed <= cutoff) || !Number.isFinite(row?.value) ||
    !/^https:\/\/[^/\s]+\/\S+$/.test(row?.source ?? '')) return null
  return { ...row, firstDay: start, lastDay: end, days: end - start + 1 }
}

/** Reconstruct an indicative trailing diluted EPS solely from aligned reported observations. */
export function trailingEpsEvidence ({ asOf, annual, priorYtd, currentYtd }) {
  const cutoff = dateNumber(asOf)
  const year = disclosedObservation(annual, cutoff)
  const prior = disclosedObservation(priorYtd, cutoff)
  const current = disclosedObservation(currentYtd, cutoff)
  if (!year || !prior || !current) return { status: 'missing-disclosed-eps' }

  const dimensions = ['issuer', 'accountingBasis', 'consolidationBasis', 'currency', 'shareUnit']
  if (dimensions.some((key) => typeof year[key] !== 'string' || !year[key].trim() ||
    year[key] !== prior[key] || year[key] !== current[key]) || !/^[A-Z]{3}$/.test(year.currency)) {
    return { status: 'incompatible-eps-basis' }
  }

  if (prior.source !== current.source || prior.filedAt !== current.filedAt || year.days < 350 || year.days > 378 ||
    current.firstDay !== year.lastDay + 1 || prior.firstDay !== year.firstDay || prior.lastDay >= year.lastDay ||
    current.days < 75 || current.days > 290 || Math.abs(prior.days - current.days) > 7) {
    return { status: 'incompatible-fiscal-periods' }
  }

  const value = year.value - prior.value + current.value
  if (!Number.isFinite(value)) return { status: 'invalid-trailing-eps' }
  // Periodic diluted share denominators can differ. This arithmetic is a proxy,
  // even when all observations share the same currency and security unit.
  return { status: 'indicative-trailing-eps', value: Number(value.toFixed(6)),
    periodEnd: current.end, currency: year.currency, shareUnit: year.shareUnit, sources: [year.source, current.source] }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [path] = process.argv.slice(2)
  if (!path) throw Error('Supply a trailing EPS evidence JSON path')
  console.log(JSON.stringify(trailingEpsEvidence(JSON.parse(readFileSync(path, 'utf8'))), null, 2))
}
