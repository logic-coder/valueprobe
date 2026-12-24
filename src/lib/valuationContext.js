// Shared valuation contract: one context, one route switch, one price calculation.
// Evidence selection happens once when the published entry is created; trials only
// change the explicit assumptions in the context. Price and eligibility are kept
// outside this module.
import {
  fundingConsistentOwnerEarnings, impliedGrowth, impliedOwnerGrowth, presentValue,
  residualIncomeValue, round2, unroundedPresentValue,
} from './dcf.js'
import { impliedResidualGrowth } from './impliedResidualGrowth.js'

export const PUBLISHED_ROUTES = Object.freeze([
  'owner-funding-consistent',
  'residual-income',
  'cash-conversion-proxy',
  'assumed-payout-proxy',
  'reported-payout-proxy',
  'unfunded-growth-proxy',
])
export const TRIAL_ROUTE = 'present-value'
const PROXY_ROUTES = new Set([
  'cash-conversion-proxy', 'assumed-payout-proxy', 'reported-payout-proxy', 'unfunded-growth-proxy',
])
const ALL_ROUTES = new Set([...PUBLISHED_ROUTES, TRIAL_ROUTE])
export const OVERRIDE_FIELDS = Object.freeze([
  'base', 'growth', 'discountRate', 'terminalGrowthRate', 'years',
  'yearsOfTerminalGrowth', 'tbv', 'fadeYears', 'addToFairValue',
])

const numberOrNull = (value) => {
  if (value === null || value === undefined || value === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}
const requiredNumber = (value) => numberOrNull(value)
const finiteNumber = (value) => typeof value === 'number' && Number.isFinite(value)
const round4 = (value) => Math.round(value * 10000) / 10000

function cleanContext (context) {
  const route = context?.valuationPath
  if (!ALL_ROUTES.has(route)) return null
  if (!finiteNumber(context.base) || !(context.base > 0)) return null
  if (!finiteNumber(context.valuationBase) || !(context.valuationBase > 0)) return null
  if (!finiteNumber(context.discountRate) || !Number.isFinite(context.growth) ||
    !finiteNumber(context.terminalGrowthRate) || !finiteNumber(context.years) ||
    !finiteNumber(context.yearsOfTerminalGrowth)) return null
  if (route === 'owner-funding-consistent' && !(finiteNumber(context.fundingRoe) && context.fundingRoe > 0)) return null
  if (route === 'residual-income') {
    if (!finiteNumber(context.tbv) || !(context.tbv > 0) || !finiteNumber(context.fadeYears)) return null
  }
  return Object.freeze(context)
}

function commonContext (fields) {
  return {
    schemaVersion: 1,
    source: fields.source || 'trial',
    symbol: fields.symbol ?? null,
    policyVersion: fields.policyVersion ?? null,
    policyHash: fields.policyHash ?? null,
    valuationPath: fields.valuationPath,
    base: fields.base,
    valuationBase: fields.valuationBase ?? fields.base,
    growth: fields.growth,
    discountRate: fields.discountRate,
    terminalGrowthRate: fields.terminalGrowthRate,
    years: fields.years,
    yearsOfTerminalGrowth: fields.yearsOfTerminalGrowth,
    tbv: fields.tbv ?? null,
    fadeYears: fields.fadeYears ?? null,
    fundingRoe: fields.fundingRoe ?? null,
    levelRoe: fields.levelRoe ?? null,
    payoutRatio: fields.payoutRatio ?? null,
    addToFairValue: Boolean(fields.addToFairValue),
    terminalReturnMode: 'maintain',
    currency: fields.currency ?? null,
  }
}

/** Build the one canonical context for a published, valued entry. */
export function buildPublishedContext (entry, meta = {}) {
  if (!entry || entry.status !== 'ok') return null
  const i = entry.inputs || {}
  const route = i.valuationPath
  if (!PUBLISHED_ROUTES.includes(route)) return null
  const base = requiredNumber(i.eps)
  const valuationBase = PROXY_ROUTES.has(route) ? requiredNumber(i.reinvestedBase) : base
  const context = commonContext({
    source: 'published',
    symbol: entry.symbol ?? null,
    policyVersion: meta.policyVersion ?? null,
    policyHash: meta.policyHash ?? null,
    valuationPath: route,
    base,
    valuationBase,
    growth: Number(i.growth),
    discountRate: Number(i.discountRate),
    terminalGrowthRate: Number(i.terminalGrowthRate),
    years: Number(i.years),
    yearsOfTerminalGrowth: Number(i.yearsOfTerminalGrowth),
    tbv: numberOrNull(i.tangibleBook),
    fadeYears: numberOrNull(i.residualFadeYears),
    fundingRoe: numberOrNull(i.fundingRoe),
    levelRoe: numberOrNull(i.levelRoe),
    payoutRatio: numberOrNull(i.payoutRatio),
    addToFairValue: i.addToFairValue === true,
    currency: i.reportingCurrency ?? null,
  })
  return cleanContext(context)
}

/** Explicit trial context for manual calculations or a user-selected other model. */
export function buildTrialContext (fields = {}) {
  const route = fields.valuationPath || TRIAL_ROUTE
  if (!ALL_ROUTES.has(route)) return null
  const base = Number(fields.base)
  return cleanContext(commonContext({
    ...fields,
    source: 'trial',
    valuationPath: route,
    base,
    valuationBase: fields.valuationBase ?? base,
    growth: Number(fields.growth),
    discountRate: Number(fields.discountRate),
    terminalGrowthRate: Number(fields.terminalGrowthRate),
    years: Number(fields.years),
    yearsOfTerminalGrowth: Number(fields.yearsOfTerminalGrowth),
    tbv: numberOrNull(fields.tbv),
    fadeYears: numberOrNull(fields.fadeYears) ?? (route === 'residual-income' ? Number(fields.years) : null),
    fundingRoe: numberOrNull(fields.fundingRoe),
    levelRoe: numberOrNull(fields.levelRoe),
    payoutRatio: numberOrNull(fields.payoutRatio),
    addToFairValue: fields.addToFairValue === true,
  }))
}

/** Apply only explicit, allowlisted assumption changes; never mutate the source. */
export function withOverrides (context, overrides = {}) {
  if (!context || !overrides || typeof overrides !== 'object') return context
  const keys = Object.keys(overrides).filter((key) => overrides[key] !== undefined)
  for (const key of keys) {
    if (!OVERRIDE_FIELDS.includes(key)) throw new TypeError('Unsupported valuation override: ' + key)
  }
  if (!keys.length) return context
  const next = { ...context, source: 'trial' }
  for (const key of keys) {
    if (key === 'addToFairValue') {
      next.addToFairValue = Boolean(overrides[key])
      continue
    }
    const value = Number(overrides[key])
    if (!Number.isFinite(value)) throw new TypeError('Invalid valuation override: ' + key)
    next[key] = value
  }
  if (Object.prototype.hasOwnProperty.call(overrides, 'base') && PROXY_ROUTES.has(context.valuationPath)) {
    // Preserve the published payout relation for a trial. The default path uses
    // the persisted reinvestedBase itself, so its centre is not re-rounded.
    next.valuationBase = next.base > 0 && context.base > 0
      ? context.valuationBase * (next.base / context.base)
      : 0
  } else if (Object.prototype.hasOwnProperty.call(overrides, 'base')) {
    next.valuationBase = next.base
  }
  if (context.valuationPath === 'residual-income' && Object.prototype.hasOwnProperty.call(overrides, 'years') &&
    !Object.prototype.hasOwnProperty.call(overrides, 'fadeYears')) next.fadeYears = next.years
  return Object.freeze(next)
}

function priceDetail (context) {
  const route = context.valuationPath
  if (route === 'owner-funding-consistent') {
    const result = fundingConsistentOwnerEarnings({
      base: context.base,
      fundingRoe: context.fundingRoe,
      growth: context.growth,
      terminalGrowthRate: context.terminalGrowthRate,
      discountRate: context.discountRate,
      years: context.years,
      yearsOfTerminalGrowth: context.yearsOfTerminalGrowth,
      terminalReturnMode: context.terminalReturnMode || 'maintain',
    })
    if (!result || !(result.fairValue > 0)) return null
    return {
      fairValue: result.fairValue,
      rawValue: result.rawFairValue,
      growthValue: result.growthValue,
      terminalValue: result.terminalValue,
      finiteTerminalValue: result.finiteTerminalValue,
      continuationValue: result.continuationValue,
      effectiveTerminalGrowth: result.effectiveTerminalGrowth,
      terminalShare: result.terminalShare,
      payoutStart: result.payoutStart,
      payoutTerminal: result.payoutTerminal,
      externalFunding: Boolean(result.externalFunding),
      externalEquityPv: result.externalEquityPv ?? 0,
      minimumPayout: result.minimumPayout,
    }
  }
  if (route === 'residual-income') {
    const result = residualIncomeValue(
      context.tbv, context.base, context.discountRate, context.growth,
      context.terminalGrowthRate, context.years, context.fadeYears,
    )
    if (!result || !(result.fairValue > 0)) return null
    return {
      fairValue: result.fairValue,
      rawValue: result.fairValue,
      growthValue: null,
      terminalValue: null,
      finiteTerminalValue: null,
      continuationValue: null,
      effectiveTerminalGrowth: null,
      terminalShare: null,
      externalFunding: false,
      externalEquityPv: 0,
    }
  }
  const addBook = context.addToFairValue === true
  const tbv = addBook ? (context.tbv ?? 0) : 0
  const base = context.valuationBase
  const raw = unroundedPresentValue(tbv, context.years, context.discountRate, context.growth,
    base, context.terminalGrowthRate, context.yearsOfTerminalGrowth, addBook)
  const result = presentValue(tbv, context.years, context.discountRate, context.growth,
    base, context.terminalGrowthRate, context.yearsOfTerminalGrowth, addBook)
  if (!Number.isFinite(result.fairValue) || !(result.fairValue > 0)) return null
  const total = result.growthValue + result.terminalValue
  return {
    fairValue: result.fairValue,
    rawValue: raw.fairValue,
    growthValue: result.growthValue,
    terminalValue: result.terminalValue,
    finiteTerminalValue: result.finiteTerminalValue,
    continuationValue: result.continuationValue,
    effectiveTerminalGrowth: result.effectiveTerminalGrowth,
    terminalShare: total > 0 ? round4(result.terminalValue / total) : null,
    externalFunding: false,
    externalEquityPv: 0,
  }
}

function valueAt (context, discountRate, growthRate) {
  const detail = priceDetail(withOverrides(context, { discountRate, growth: growthRate }))
  return detail ? detail.fairValue : null
}

/** The same four discount/growth scenes the V4 writer used for its published band. */
function bandOfContext (context, value) {
  const r = context.discountRate
  const g = context.growth
  const t = context.terminalGrowthRate
  const roe = context.fundingRoe ?? context.levelRoe ?? null
  const lowDiscount = r + 2
  const highDiscount = Math.max(r - 2, t + 2)
  const lowGrowth = Math.max(0, g - 2)
  const highGrowth = Math.min(g + 2, 15, roe == null ? 15 : Math.max(0, roe))
  const scenes = [[lowDiscount, g], [lowDiscount, lowGrowth], [highDiscount, g], [highDiscount, highGrowth]]
  const values = scenes.map(([discount, growth]) => valueAt(context, discount, growth))
    .filter((candidate) => Number.isFinite(candidate) && candidate > 0)
  return {
    low: values.length ? Math.min(...values) : null,
    mid: value,
    high: values.length ? Math.max(...values) : null,
  }
}

/** One pure pricing entry for official, trial and manual contexts. */
export function runValuation (context, overrides = null) {
  if (!context) return { status: 'invalid', value: null, rawValue: null, band: { low: null, mid: null, high: null } }
  const active = overrides ? withOverrides(context, overrides) : context
  if (!cleanContext(active)) return { status: 'invalid', value: null, rawValue: null, band: { low: null, mid: null, high: null } }
  const detail = priceDetail(active)
  if (!detail) return { status: 'invalid', value: null, rawValue: null, band: { low: null, mid: null, high: null }, route: active.valuationPath }
  const value = round2(detail.fairValue)
  return {
    status: 'ok',
    route: active.valuationPath,
    value,
    rawValue: detail.rawValue,
    band: bandOfContext(active, value),
    growthValue: detail.growthValue,
    terminalValue: detail.terminalValue,
    finiteTerminalValue: detail.finiteTerminalValue,
    continuationValue: detail.continuationValue,
    effectiveTerminalGrowth: detail.effectiveTerminalGrowth,
    terminalShare: detail.terminalShare,
    externalFunding: detail.externalFunding,
    externalEquityPv: detail.externalEquityPv,
    minimumPayout: detail.minimumPayout ?? null,
    payoutStart: detail.payoutStart ?? null,
    payoutTerminal: detail.payoutTerminal ?? null,
  }
}

/** Route-aware inverse. W5 adds the forward funding check to the owner branch. */
export function runReverse (context, price) {
  const target = Number(price)
  if (!context || !Number.isFinite(target) || target <= 0) return { status: 'invalid', growth: null }
  if (context.valuationPath === 'owner-funding-consistent') {
    return impliedOwnerGrowth({
      base: context.base, fundingRoe: context.fundingRoe, discountRate: context.discountRate,
      price: target, terminalGrowthRate: context.terminalGrowthRate, years: context.years,
      yearsOfTerminalGrowth: context.yearsOfTerminalGrowth,
    })
  }
  if (context.valuationPath === 'residual-income') {
    return impliedResidualGrowth(
      context.tbv, context.base, context.discountRate, context.terminalGrowthRate,
      context.years, context.fadeYears ?? context.years, target,
    )
  }
  const addBook = context.addToFairValue === true
  const growth = impliedGrowth(
    addBook ? (context.tbv ?? 0) : 0, context.years, context.discountRate, context.valuationBase,
    target, context.terminalGrowthRate, target, context.yearsOfTerminalGrowth, addBook,
  )
  return { status: growth == null ? 'outside' : 'solved', growth }
}

export function valuationPathOf (context) {
  return context?.valuationPath ?? null
}
