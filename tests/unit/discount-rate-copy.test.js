import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { discountRateDescriptionKey } from '../../src/lib/discountCopy'
import { V4_POLICY } from '../../src/lib/valuationV4'

const json = (path) => JSON.parse(readFileSync(path, 'utf8'))
const v4 = json('public/data/intrinsic/v4.json')
const zh = json('src/i18n/zh-Hans.json')
const en = json('src/i18n/en-US.json')

describe('discount-rate help follows the policy that produced the entry', () => {
  it('describes v4 direct addition for the real JPM record instead of the v3 ceiling rule', () => {
    expect(v4.policyVersion).toBe('v4')
    const jpm = v4.entries['NYSE:JPM']
    expect(jpm.status).toBe('ok')
    const rate = jpm.inputs.rate
    expect(Number.isFinite(rate.yieldPct)).toBe(true)
    expect(rate.equityPremium).toBe(V4_POLICY.equityPremium)
    const requiredReturn = rate.yieldPct + rate.equityPremium
    const expectedDiscount = Math.max(V4_POLICY.discountFloor, Math.min(V4_POLICY.discountMax, requiredReturn))
    expect(rate.requiredReturnPct).toBeCloseTo(requiredReturn, 4)
    expect(jpm.inputs.discountRate).toBeCloseTo(expectedDiscount, 4)
    const continuous = (yieldPct) => Math.max(V4_POLICY.discountFloor, Math.min(V4_POLICY.discountMax, yieldPct + V4_POLICY.equityPremium))
    expect(continuous(4.2)).toBeCloseTo(10.2, 6)
    expect(continuous(4.2)).not.toBe(Math.ceil(4.2) + V4_POLICY.equityPremium)
    expect(discountRateDescriptionKey(v4.policyVersion)).toBe('discount_rate_desc_v4')
    expect(discountRateDescriptionKey('v3')).toBe('discount_rate_desc_v3')
    expect(discountRateDescriptionKey(undefined)).toBe('discount_rate_desc_v4')
    expect(zh.discount_rate_desc_v4).toContain('直接加 6 个百分点，不向上取整')
    expect(zh.discount_rate_desc_v4).toContain('不低于 10%，不高于 30%')
    expect(zh.discount_rate_desc_v4).not.toContain('向上取整，再加 6')
    expect(en.discount_rate_desc_v4).toContain('without rounding it up')
    expect(en.discount_rate_desc_v4).toContain('between 10% and 30%')
    expect(zh.discount_rate_desc_v3).toContain('向上取整')
    expect(en.discount_rate_desc_v3).toContain('round it up')
  })

  it('renders the versioned description from the calculator instead of a fixed string', () => {
    const source = readFileSync('src/components/DcfCalculator.vue', 'utf8')
    expect(source).toContain('discountRateDescriptionKey')
    expect(source).toContain('discountRateDescription')
    expect(source).not.toContain("t('discount_rate_desc')")
  })
})
