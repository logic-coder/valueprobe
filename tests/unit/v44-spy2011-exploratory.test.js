import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
const read = (p) => JSON.parse(readFileSync(p, 'utf8'))
const d = read('scripts/research/v4-option3-spy-2011q3-exploratory-diagnostics-2026-12-22.json')
const score = read('scripts/research/v4-option3-spy-2011q3-score.json')
describe('SPY 2011 exploratory post-hoc diagnostics (not confirmatory)', () => {
  it('leaves the frozen score untouched and decomposes the failed gate', () => {
    expect(d.status).toBe('exploratory-posthoc-not-confirmatory-no-threshold-change')
    expect(d.frozenPrimary.decision).toBe('retain-v3')
    expect(d.frozenPrimary.estimate).toBe(score.primaryEstimand.estimate)
    expect(d.frozenPrimary.failedGates).toEqual(['maximumMissedOpportunityRegression'])
    expect(d.baselineVsCandidate.baselineV3Positive).toMatchObject({ n: 60, resolved: 51, overturnRate: 19 / 51 })
    expect(d.baselineVsCandidate.v44Candidates).toMatchObject({ n: 26, resolved: 24, overturnRate: 8 / 24 })
    expect(d.baselineVsCandidate.baselinePositiveRemovedByV44).toMatchObject({ n: 34, resolved: 27, overturnRate: 11 / 27 })
    expect(d.baselineVsCandidate.addedByV44).toBe(0)
  })
  it('reports 12 missed supported names, threshold/point causes, and two v4 outlier flags', () => {
    expect(d.missedOpportunity).toMatchObject({ supportedAll: 16, captured: 4, missed: 12, baselineMissed: 6, regression: 0.375 })
    expect(d.missedOpportunity.missedGroups).toEqual({ 'v3-below-price (also baseline-missed)': 6, 'both-margins-below-10%': 3, 'v4-point/quote-comparability exclusion': 2, 'v3-margin-below-10% only': 1 })
    expect(d.missedOpportunity.missedRows.map((r) => r.ticker).sort()).toEqual(['ALL','AMP','CINF','CMCSA','COF','EOG','FITB','GILD','LUV','MU','UNH','UNM'])
    expect(d.v3PositiveExclusions.n).toBe(34)
    expect(d.qualityFlags.rows.map((r) => r.ticker).sort()).toEqual(['HOG','LUV'])
    expect(d.qualityFlags.rows.find((r) => r.ticker === 'LUV')).toMatchObject({ outcome: 'supported', v4Signal: false, v3Value: 6.08, v4Value: 5272371.68 })
  })
})
