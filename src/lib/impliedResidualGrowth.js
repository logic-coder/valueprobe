/**
 * Read-only inverse for the residual-income value in dcf.js. This lives in its
 * own module so the hashed production policy source stays byte-identical. It
 * repeats the same unrounded arithmetic; the inverse tests pin its answers
 * against residualIncomeValue.
 */
import { round2 } from './dcf'

const IMPLIED_ITERATIONS = 60
const clamp01 = (value) => Math.min(1, Math.max(0, value))

function residualIncomeUnrounded (tbv, eps, discountRate, growthRate, terminalGrowthRate, years = 10, fadeYears = years) {
  const book0 = Number(tbv)
  const earnings0 = Number(eps)
  const r = Number(discountRate) / 100
  const n = Math.max(1, Math.round(Number(fadeYears) || 10))
  if (!(book0 > 0) || !(earnings0 > 0) || !(r >= 0)) return null
  const roe0 = earnings0 / book0
  const gStable = r > 0 ? Math.min(Math.max(Number(terminalGrowthRate) / 100, 0), r - 0.005) : Math.max(Number(terminalGrowthRate) / 100, 0)
  const retainStable = r > 0 ? clamp01(gStable / r) : 1
  const gHist = Number(growthRate) / 100
  const retainNow = roe0 > 0 ? clamp01(gHist / roe0) : retainStable
  let book = book0
  let pv = 0
  for (let t = 1; t <= n; t++) {
    const weight = n <= 1 ? 1 : (t - 1) / (n - 1)
    const roe = roe0 + (r - roe0) * weight
    pv += book * (roe - r) / Math.pow(1 + r, t)
    const retain = retainNow + (retainStable - retainNow) * weight
    book += book * roe * retain
  }
  const fair = book0 + pv
  if (!Number.isFinite(fair) || fair <= 0) return null
  return { fairValue: fair, roe: roe0 * 100, growth: gStable * 100 }
}

/**
 * The starting-growth rate whose residual-income value equals the price.
 * Growth only moves the share of earnings retained, so the search is the
 * economically meaningful range from no retention (0%) to full retention
 * (today's ROE). Beyond that range the model is flat. It therefore reports
 * why a price has no single answer instead of returning an arbitrary edge
 * value.
 */
export function impliedResidualGrowth (tbv, eps, discountRate, terminalGrowthRate, years = 10, fadeYears = years, price) {
  const target = Number(price)
  const start = residualIncomeUnrounded(tbv, eps, discountRate, 0, terminalGrowthRate, years, fadeYears)
  if (!start || !Number.isFinite(target) || !(target > 0)) return { status: 'invalid', growth: null }
  const upper = start.roe
  const fairAt = (growth) => residualIncomeUnrounded(tbv, eps, discountRate, growth, terminalGrowthRate, years, fadeYears)?.fairValue
  const lowFair = start.fairValue
  const highFair = fairAt(upper)
  if (!Number.isFinite(highFair) || !Number.isFinite(lowFair)) return { status: 'invalid', growth: null }
  const range = { low: round2(Math.min(lowFair, highFair)), high: round2(Math.max(lowFair, highFair)), roe: round2(upper) }
  if (Math.abs(highFair - lowFair) < 1e-9) return { status: 'flat', growth: null, ...range }
  const lower = Math.min(lowFair, highFair)
  const upperFair = Math.max(lowFair, highFair)
  // The displayed value is rounded to cents. A price equal to the displayed
  // end value can therefore sit a fraction of a cent outside the raw range.
  if (target < lower - 0.005 || target > upperFair + 0.005) return { status: 'outside', growth: null, ...range }
  const samples = 160
  const values = []
  for (let i = 0; i <= samples; i++) {
    const growth = upper * i / samples
    const fair = fairAt(growth)
    if (!Number.isFinite(fair)) return { status: 'invalid', growth: null }
    values.push({ growth, fair: fair - target })
  }
  const tolerance = Math.max(1e-9, Math.abs(target) * 1e-10)
  const roots = []
  const addRoot = (growth) => { if (!roots.some((x) => Math.abs(x - growth) < 1e-6)) roots.push(growth) }
  for (let i = 0; i < samples; i++) {
    const left = values[i]; const right = values[i + 1]
    if (Math.abs(left.fair) <= tolerance) addRoot(left.growth)
    if (Math.abs(right.fair) <= tolerance) addRoot(right.growth)
    if (left.fair !== 0 && right.fair !== 0 && ((left.fair < 0 && right.fair > 0) || (left.fair > 0 && right.fair < 0))) {
      let lo = left.growth; let hi = right.growth
      for (let i = 0; i < IMPLIED_ITERATIONS; i++) {
        const mid = (lo + hi) / 2
        const fair = fairAt(mid) - target
        if ((fair < 0) === (left.fair < 0)) lo = mid
        else hi = mid
      }
      addRoot((lo + hi) / 2)
    }
  }
  if (!roots.length && (target < lower || target > upperFair)) {
    const boundary = target < lower
      ? (lowFair < highFair ? 0 : upper)
      : (lowFair < highFair ? upper : 0)
    return { status: 'solved', growth: boundary.toFixed(2), ...range }
  }
  if (!roots.length) return { status: 'invalid', growth: null, ...range }
  if (roots.length > 1) return { status: 'multiple', growth: null, roots: roots.map((x) => x.toFixed(2)), ...range }
  const root = roots[0]
  const residual = Math.abs((fairAt(root) ?? NaN) - target)
  if (!Number.isFinite(residual) || residual > Math.max(0.01, Math.abs(target) * 1e-8)) return { status: 'unconverged', growth: null, ...range }
  return { status: 'solved', growth: root.toFixed(2), ...range }
}
