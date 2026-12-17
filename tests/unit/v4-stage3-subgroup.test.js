import { describe, expect, it } from 'vitest'
import { evaluateStage3SubgroupGate } from '../../scripts/research/v4-stage3-subgroup.mjs'

const row = (industry, candidateResolvedSignals, primaryRateRegression) => ({ industry, candidateResolvedSignals, primaryRateRegression })
const check = (subgroup, leaveOneSectorOut = []) => ({ subgroup, leaveOneSectorOut })

describe('stage 3 subgroup protocol', () => {
  it('ignores underpowered sectors but keeps powered sectors and leave-one-out cells', () => {
    const result = evaluateStage3SubgroupGate(check([
      row('Financials', 7, -0.1587),
      row('Services', 3, -0.1667),
      row('Construction', 0, null),
    ], [row('Financials', 11, -0.0107)]))
    expect(result).toMatchObject({ passed: true, allUnderpowered: false, poweredSubgroupCount: 1 })
    expect(result.subgroup.find((entry) => entry.industry === 'Services').underpowered).toBe(true)
  })

  it('does not let an all-underpowered sample auto-pass', () => {
    const result = evaluateStage3SubgroupGate(check([row('Services', 3, 0), row('Mining', 0, null)]))
    expect(result).toMatchObject({ passed: false, allUnderpowered: true, reason: 'all-sectors-underpowered' })
  })

  it('fails a powered sector whose regression exceeds the maximum', () => {
    const result = evaluateStage3SubgroupGate(check([row('Financials', 5, 0.11)]))
    expect(result).toMatchObject({ passed: false, reason: 'powered-cell-regression-exceeds-maximum' })
  })

  it('fails a powered leave-one-out cell whose regression exceeds the maximum', () => {
    const result = evaluateStage3SubgroupGate(check([row('Financials', 5, 0.01)], [row('Financials', 9, 0.08)]))
    expect(result.passed).toBe(false)
  })
})