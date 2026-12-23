import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { deriveV4PublicationClaim, publicationClaimIssue, V4_RELEASE_CLAIMS } from '../../scripts/lib/release-claim.mjs'
import { V4_PUBLICATION_CLAIM } from '../../src/lib/publicationClaim.js'

const report = () => ({
  status: 'eligible-for-independent-review',
  promotion: { blockers: [] },
  finalHoldout: { tenYearSafetyMargin: { passed: true } },
  releaseSample: { passed: false },
  riskBudget: { engineering: { independentApproval: false } },
})

describe('v4 publication claim', () => {
  it('keeps the damaged ten-year evidence as research-preview, not validated', () => {
    const current = JSON.parse(readFileSync(resolve(process.cwd(), 'public/research/v4-research-validation.json'), 'utf8'))
    expect(current.status).toBe('blocked')
    expect(current.promotion.blockers).toEqual(['V4_RESEARCH_PRIMARY_MARGIN_NOT_MET', 'V4_RESEARCH_SAMPLE_INSUFFICIENT'])
    expect(current.riskBudget.engineering.independentApproval).toBe(false)
    expect(deriveV4PublicationClaim(current)).toMatchObject({
      claim: 'research-preview',
      evidence: {
        empiricalGatesPassed: false,
        tenYearSafetyMarginPassed: false,
        releaseSamplePassed: false,
        independentReviewCompleted: false,
      },
    })
  })

  it('keeps a pending independent review separate from an otherwise valid empirical result', () => {
    const pending = report()
    pending.finalHoldout.tenYearSafetyMargin.passed = true
    expect(deriveV4PublicationClaim(pending)).toMatchObject({
      claim: 'research-preview',
      evidence: { empiricalGatesPassed: true, tenYearSafetyMarginPassed: true, releaseSamplePassed: false, independentReviewCompleted: false },
    })
  })

  it('supports the validated claim only when every evidence layer passes', () => {
    const validated = () => {
      const value = report()
      value.releaseSample.passed = true
      value.riskBudget.engineering.independentApproval = true
      return value
    }
    expect(deriveV4PublicationClaim(validated()).claim).toBe('validated')
    for (const breakEvidence of [
      value => { value.status = 'blocked'; value.promotion.blockers.push('V4_RESEARCH_PRIMARY_MARGIN_NOT_MET') },
      value => { value.finalHoldout.tenYearSafetyMargin.passed = false },
      value => { value.releaseSample.passed = false },
      value => { value.riskBudget.engineering.independentApproval = false },
    ]) {
      const value = validated()
      breakEvidence(value)
      expect(deriveV4PublicationClaim(value).claim).toBe('research-preview')
    }
  })

  it('allows an evidence-backed claim but rejects a validated claim ahead of the evidence', () => {
    const current = JSON.parse(readFileSync(resolve(process.cwd(), 'public/research/v4-research-validation.json'), 'utf8'))
    expect(publicationClaimIssue(current, 'research-preview')).toBeNull()
    expect(publicationClaimIssue(current, 'validated')).toContain('exceeds the evidence')
    expect(publicationClaimIssue(current, 'verified')).toContain('Unknown')
  })

  it('declares a supported claim that the method page can render', () => {
    const current = JSON.parse(readFileSync(resolve(process.cwd(), 'public/research/v4-research-validation.json'), 'utf8'))
    expect(V4_RELEASE_CLAIMS).toContain(V4_PUBLICATION_CLAIM)
    expect(publicationClaimIssue(current, V4_PUBLICATION_CLAIM)).toBeNull()
    expect(JSON.parse(readFileSync(resolve(process.cwd(), 'src/i18n/en-US.json'), 'utf8'))).toHaveProperty('method_v4_validation')
    expect(JSON.parse(readFileSync(resolve(process.cwd(), 'src/i18n/zh-Hans.json'), 'utf8'))).toHaveProperty('method_v4_validated')
  })

  it('keeps CI on the claim gate instead of an owner-SHA exception', () => {
    const workflow = readFileSync(resolve(process.cwd(), '.github/workflows/pages.yml'), 'utf8')
    expect(workflow).toContain('--check-claim')
    expect(workflow).not.toContain('VALUEPROBE_V4_EXCEPTION_SHA')
    expect(workflow).not.toContain('--require-ready')
  })
})
