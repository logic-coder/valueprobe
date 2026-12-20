// Chart-only transforms. Missing annual observations stay missing: a path must
// break at that year rather than join the surrounding observations.

const isNumber = (value) => value !== null && value !== '' && Number.isFinite(Number(value))

function annualByYear (points) {
  const byYear = new Map()
  for (const point of Array.isArray(points) ? points : []) {
    const rawDate = Array.isArray(point) ? point[0] : point?.date
    const rawValue = Array.isArray(point) ? point[1] : point?.value
    const match = /^(\d{4})(?:-|$)/.exec(String(rawDate || ''))
    if (!match || !isNumber(rawValue)) continue
    byYear.set(Number(match[1]), { value: Number(rawValue), period: String(rawDate) })
  }
  return byYear
}

/** Align EPS and per-share cash by fiscal year, retaining holes inside the window. */
export function buildAnnualComparison (epsPoints, cashPoints, maxYears = 10) {
  const eps = annualByYear(epsPoints)
  const cash = annualByYear(cashPoints)
  const years = [...new Set([...eps.keys(), ...cash.keys()])].sort((a, b) => a - b)
  if (!years.length) return []
  const last = years[years.length - 1]
  const first = Math.max(years[0], last - Math.max(1, maxYears) + 1)
  const rows = []
  for (let year = first; year <= last; year++) {
    const epsPoint = eps.get(year)
    const cashPoint = cash.get(year)
    rows.push({
      year,
      period: epsPoint?.period || cashPoint?.period || String(year),
      eps: epsPoint ? epsPoint.value : null,
      cash: cashPoint ? cashPoint.value : null,
    })
  }
  return rows
}

/** Contiguous runs of present values; null/missing observations split a line. */
export function seriesSegments (rows, field) {
  const segments = []
  let segment = []
  rows.forEach((row, index) => {
    if (isNumber(row[field])) segment.push({ index, value: Number(row[field]) })
    else if (segment.length) { segments.push(segment); segment = [] }
  })
  if (segment.length) segments.push(segment)
  return segments
}

function niceStep (raw) {
  if (!(raw > 0) || !Number.isFinite(raw)) return 1
  const power = 10 ** Math.floor(Math.log10(raw))
  const fraction = raw / power
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10
  return nice * power
}

/** Shared padded linear axis, always including zero so a baseline is visible. */
export function valueAxis (values, targetTicks = 4) {
  const finite = values.filter(isNumber).map(Number)
  if (!finite.length) return null
  const low = Math.min(0, ...finite)
  const high = Math.max(0, ...finite)
  if (low === high) return { min: low === 0 ? 0 : low, max: low === 0 ? 1 : high, step: 1, ticks: low === 0 ? [0, 1] : [high] }
  const step = niceStep((high - low) / Math.max(1, targetTicks))
  const decimals = Math.max(0, -Math.floor(Math.log10(step)) + (step < 1 ? 1 : 0))
  const round = (value) => Number(value.toFixed(Math.min(12, decimals + 2)))
  const min = round(Math.floor(low / step) * step)
  const max = round(Math.ceil(high / step) * step)
  const ticks = []
  const count = Math.round((max - min) / step)
  for (let i = 0; i <= count; i++) ticks.push(round(min + i * step))
  return { min, max, step, ticks }
}
