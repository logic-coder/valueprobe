// The chart labels used to be one-size-fits-all (adjusted EPS and diluted
// shares everywhere). These kinds follow the provider's stored calculation
// basis so the definitions shown beside the chart match the numbers returned.
const A_SHARE = new Set(['SHSE', 'SZSE'])
const US = new Set(['NYSE', 'NASDAQ', 'AMEX'])

export function chartBasisKind (symbol, cashflowBasis) {
  const market = String(symbol || '').split(':')[0]
  const basis = String(cashflowBasis || '').trim().toLowerCase()
  if (A_SHARE.has(market) && basis === 'fcff') return 'a-fcff'
  if (A_SHARE.has(market) && basis === 'ocf') return 'a-ocf'
  if (market === 'HKSE' && basis === 'invest') return 'hk-invest'
  if (market === 'HKSE' && (basis === 'ocf' || basis === 'none')) return 'hk-nocash'
  if (US.has(market) && !basis) return 'sec'
  return 'unknown'
}

const COPY_KEYS = Object.freeze({
  'a-fcff': { eps: 'chart_eps_definition_ashare', cash: 'chart_cash_definition_ashare_fcff' },
  'a-ocf': { eps: 'chart_eps_definition_ashare', cash: 'chart_cash_definition_ocf' },
  'hk-invest': { eps: 'chart_eps_definition_hk', cash: 'chart_cash_definition_hk_invest' },
  'hk-nocash': { eps: 'chart_eps_definition_hk', cash: 'chart_cash_definition_ocf' },
  sec: { eps: 'chart_eps_definition_sec', cash: 'chart_cash_definition_sec' },
  unknown: { eps: 'chart_eps_definition', cash: 'chart_cash_definition' },
})

export function chartDefinitionKeys (kind) {
  return COPY_KEYS[kind] || COPY_KEYS.unknown
}
