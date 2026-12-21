import { describe, expect, it } from 'vitest'
import { chartBasisKind, chartDefinitionKeys } from '../../src/lib/chartBasis.js'

describe('earnings and cash chart basis', () => {
  it('classifies only combinations the data providers actually emit', () => {
    expect(chartBasisKind('SHSE:600028', 'fcff')).toBe('a-fcff')
    expect(chartBasisKind('SZSE:000333', 'fcff')).toBe('a-fcff')
    expect(chartBasisKind('SHSE:600036', 'ocf')).toBe('a-ocf')
    expect(chartBasisKind('HKSE:00175', 'invest')).toBe('hk-invest')
    expect(chartBasisKind('HKSE:00005', 'ocf')).toBe('hk-nocash')
    expect(chartBasisKind('HKSE:00005', 'none')).toBe('hk-nocash')
    expect(chartBasisKind('NASDAQ:AAPL', null)).toBe('sec')
    expect(chartBasisKind('NYSE:KO', '')).toBe('sec')
  })

  it('uses the neutral definition for unknown or inconsistent metadata', () => {
    for (const [symbol, basis] of [['SHSE:601398', ''], ['SHSE:601398', 'invest'], ['HKSE:00175', 'fcff'], ['NASDAQ:AAPL', 'fcff'], ['LSE:ABC', '']]) {
      expect(chartBasisKind(symbol, basis), symbol + ' ' + basis).toBe('unknown')
      expect(chartDefinitionKeys('unknown')).toEqual({ eps: 'chart_eps_definition', cash: 'chart_cash_definition' })
    }
  })

  it('routes adjusted, reported, operating-only and SEC earnings through distinct definitions', () => {
    expect(chartDefinitionKeys('a-fcff')).toEqual({ eps: 'chart_eps_definition_ashare', cash: 'chart_cash_definition_ashare_fcff' })
    expect(chartDefinitionKeys('a-ocf')).toEqual({ eps: 'chart_eps_definition_ashare', cash: 'chart_cash_definition_ocf' })
    expect(chartDefinitionKeys('hk-invest')).toEqual({ eps: 'chart_eps_definition_hk', cash: 'chart_cash_definition_hk_invest' })
    expect(chartDefinitionKeys('hk-nocash')).toEqual({ eps: 'chart_eps_definition_hk', cash: 'chart_cash_definition_ocf' })
    expect(chartDefinitionKeys('sec')).toEqual({ eps: 'chart_eps_definition_sec', cash: 'chart_cash_definition_sec' })
  })
})
