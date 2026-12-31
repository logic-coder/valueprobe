import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { POLICY_V4_HASH } from '../../src/lib/policy.js'
import { V4_PUBLICATION_CLAIM } from '../../src/lib/publicationClaim.js'
import { evaluatePublicationClaim } from '../../scripts/research/v4-published-candidate-replay.mjs'

const REPORT_PATH = resolve(process.cwd(), 'public/research/v4-research-validation.json')
const report = () => JSON.parse(readFileSync(REPORT_PATH, 'utf8'))
const stalePolicyReport = () => ({ ...report(), releaseCandidatePolicySha256: 'f'.repeat(64) })
function bindReportToCurrentPolicy (value) {
  value.releaseCandidatePolicySha256 = POLICY_V4_HASH
  const review = value.riskBudget?.engineeringEvidence?.independentApproval
  if (review) review.policyHash = POLICY_V4_HASH
  return value
}
function validatedReport () {
  const value = bindReportToCurrentPolicy(report())
  value.status = 'eligible-for-independent-review'
  value.promotion.blockers = []
  value.finalHoldout.tenYearSafetyMargin.passed = true
  value.releaseSample.passed = true
  return value
}

describe('v4 release claim entry', () => {
  it('passes the real --check-claim command for an honest research-preview even when the validation report is stale', () => {
    const output = execFileSync(process.execPath, [
      resolve(process.cwd(), 'node_modules/vite-node/vite-node.mjs'),
      '--script', 'scripts/research/v4-published-candidate-replay.mjs', '--check-claim',
    ], { cwd: process.cwd(), encoding: 'utf8' })
    const result = JSON.parse(output)
    const current = report()
    expect(result.publishedClaim).toBe(V4_PUBLICATION_CLAIM)
    expect(result.currentPolicySha256).toBe(POLICY_V4_HASH)
    expect(result.releaseAllowed).toBe(true)
    expect(result.validationReport.matchesCurrentPolicy).toBe(current.releaseCandidatePolicySha256 === POLICY_V4_HASH)
    if (V4_PUBLICATION_CLAIM === 'research-preview' && current.releaseCandidatePolicySha256 !== POLICY_V4_HASH) {
      expect(result.validationReport.policySha256).toBe(current.releaseCandidatePolicySha256)
      expect(result.supportedClaimForCurrentPolicy).toBeNull()
      expect(result.reason).toContain('No matching validation report')
    }
  }, 30000)

  it('lets research-preview pass with missing or another-policy evidence and records the mismatch', () => {
    const missing = evaluatePublicationClaim({ claim: 'research-preview', report: null })
    expect(missing).toMatchObject({
      publishedClaim: 'research-preview',
      releaseAllowed: true,
      validationReport: { present: false, matchesCurrentPolicy: false, contractValid: null },
      supportedClaimForCurrentPolicy: null,
    })
    const stale = evaluatePublicationClaim({ claim: 'research-preview', report: stalePolicyReport() })
    expect(stale).toMatchObject({
      publishedClaim: 'research-preview',
      currentPolicySha256: POLICY_V4_HASH,
      releaseAllowed: true,
      validationReport: { present: true, matchesCurrentPolicy: false },
      supportedClaimForCurrentPolicy: null,
    })
    expect(stale.reason).toContain('No matching validation report')
  })

  it('rejects validated when the report is missing, for another policy, or not fully passing', () => {
    expect(() => evaluatePublicationClaim({ claim: 'validated', report: null }))
      .toThrow(/requires a research validation report/)
    expect(() => evaluatePublicationClaim({ claim: 'validated', report: stalePolicyReport() }))
      .toThrow(/Release validation must match the selected policy hash/)
    const samePolicyButFailed = bindReportToCurrentPolicy(report())
    expect(() => evaluatePublicationClaim({ claim: 'validated', report: samePolicyButFailed }))
      .toThrow(/exceeds the evidence/)
    for (const breakEvidence of [
      (value) => { value.status = 'blocked' },
      (value) => { value.finalHoldout.tenYearSafetyMargin.passed = false },
      (value) => { value.releaseSample.passed = false },
      (value) => { value.riskBudget.engineering.independentApproval = false },
    ]) {
      const value = validatedReport()
      breakEvidence(value)
      expect(() => evaluatePublicationClaim({ claim: 'validated', report: value })).toThrow(/exceeds the evidence|failed its contract/)
    }
  })

  it('keeps research-preview releasable when report shapes break the contract, without exposing unsupported evidence', () => {
    const malformed = bindReportToCurrentPolicy(report())
    malformed.dataContract = { ...(malformed.dataContract ?? {}), reasons: { not: 'an array' } }
    const preview = evaluatePublicationClaim({ claim: 'research-preview', report: malformed })
    expect(preview.releaseAllowed).toBe(true)
    expect(preview.validationReport.contractValid).toBe(false)
    expect(preview.validationReport.contractIssues.length).toBeGreaterThan(0)
    expect(preview.supportedClaimForCurrentPolicy).toBeNull()
    expect(preview.evidenceForCurrentPolicy).toBeNull()
    expect(() => evaluatePublicationClaim({ claim: 'validated', report: malformed })).toThrow(/failed its contract/)

    const invalidPassing = bindReportToCurrentPolicy(validatedReport())
    invalidPassing.protocolHash = '0'.repeat(64)
    const invalidPreview = evaluatePublicationClaim({ claim: 'research-preview', report: invalidPassing })
    expect(invalidPreview.releaseAllowed).toBe(true)
    expect(invalidPreview.validationReport.contractValid).toBe(false)
    expect(invalidPreview.supportedClaimForCurrentPolicy).toBeNull()
    expect(invalidPreview.evidenceForCurrentPolicy).toBeNull()
    expect(() => evaluatePublicationClaim({ claim: 'validated', report: invalidPassing })).toThrow(/failed its contract/)
  })

  it('does not advertise validated support from a current-hash report with invalid independent review or candidate binding', () => {
    const invalidReview = validatedReport()
    invalidReview.riskBudget.engineeringEvidence.independentApproval.reviewer = 'project owner'
    const preview = evaluatePublicationClaim({ claim: 'research-preview', report: invalidReview })
    expect(preview.releaseAllowed).toBe(true)
    expect(preview.validationReport.contractValid).toBe(true)
    expect(preview.validationReport.bindingIssues.join(' ')).toContain('not independent')
    expect(preview.supportedClaimForCurrentPolicy).toBeNull()
    expect(preview.evidenceForCurrentPolicy).toBeNull()
    expect(preview.reason).toContain('cannot support')
    expect(() => evaluatePublicationClaim({ claim: 'validated', report: invalidReview })).toThrow(/Independent review is marked complete/)

    const wrongCandidate = validatedReport()
    wrongCandidate.finalHoldout.tenYearSafetyMargin.candidate = 'other-candidate'
    const candidatePreview = evaluatePublicationClaim({ claim: 'research-preview', report: wrongCandidate })
    expect(candidatePreview.validationReport.contractValid).toBe(true)
    expect(candidatePreview.validationReport.bindingIssues.join(' ')).toContain('ten-year candidate mismatch')
    expect(candidatePreview.supportedClaimForCurrentPolicy).toBeNull()
    expect(() => evaluatePublicationClaim({ claim: 'validated', report: wrongCandidate })).toThrow(/ten-year report must score the published candidate/)
  })

  it('accepts validated only when the selected policy has complete passing evidence', () => {
    const result = evaluatePublicationClaim({ claim: 'validated', report: validatedReport() })
    expect(result).toMatchObject({
      policyVersion: 'v4',
      publishedClaim: 'validated',
      currentPolicySha256: POLICY_V4_HASH,
      releaseAllowed: true,
      supportedClaimForCurrentPolicy: 'validated',
      validationReport: { present: true, matchesCurrentPolicy: true, contractValid: true, status: 'eligible-for-independent-review' },
      evidenceForCurrentPolicy: {
        empiricalGatesPassed: true,
        tenYearSafetyMarginPassed: true,
        releaseSamplePassed: true,
        independentReviewCompleted: true,
      },
    })
  })

  it('wires the real claim check into npm run verify', () => {
    const pkg = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8'))
    expect(pkg.scripts['research:v4:published-candidate:check-claim'])
      .toBe('vite-node --script scripts/research/v4-published-candidate-replay.mjs --check-claim')
    const verifyParts = pkg.scripts.verify.split('&&').map((part) => part.trim())
    expect(verifyParts).toEqual(['npm run verify:core', 'npm run verify:research', 'npm run smoke:pages'])
    const researchParts = pkg.scripts['verify:research'].split('&&').map((part) => part.trim())
    expect(researchParts).toContain('npm run research:v4:published-candidate:check-claim')
  })
})
