import { describe, it, expect } from 'vitest'
import { evaluateGoReadiness } from '../../scripts/research/v4-go-readiness.mjs'

// Helper: build a fully-passing mock report
function passingReport () {
  return {
    status: 'eligible-for-independent-review',
    promotion: { blockers: [] },
    releaseSample: { passed: true, scoreSha256: 'abc123' },
    finalHoldout: { tenYearSafetyMargin: { passed: true } },
    riskBudget: {
      engineering: { independentApproval: true },
      engineeringEvidence: {
        independentApproval: {
          at: '2026-12-20',
          reviewer: 'Jane Doe (independent reviewer, not involved in v4 implementation)',
          commands: ['npm run verify', 'npm run research:v4:research:check'],
          result: 'all gates pass',
          artifactHashes: { riskBudget: 'abc', validation: 'def', freeze: 'ghi', score: 'jkl' },
        },
      },
    },
  }
}

function passingScore () {
  return {
    passed: true,
    power: { powered: true },
    checks: [
      { gate: 'minimumResolvedSignals', passed: true },
      { gate: 'maximumUnresolvedShare', passed: true },
      { gate: 'economicMargin', passed: true },
      { gate: 'maximumRefusalRate', passed: true },
      { gate: 'coverageNonInferiority', passed: true },
      { gate: 'maximumMissedOpportunityRegression', passed: true },
      { gate: 'minimumPaired', passed: true },
      { gate: 'pairedNull', passed: true },
      { gate: 'maximumSubgroupOverturnRegression', passed: true },
      { gate: 'comparisonCoverageNonInferiority', passed: true },
    ],
  }
}

function passingFreeze (scoreHash = 'abc123') {
  return {
    hashes: { score: { file: 'x', sha256: scoreHash } },
    outcomeFactsShards: [],
  }
}

const validEvidence = {
  valid: true,
  issues: [],
}

const passingFreezeVerification = { pass: true, total: 10, passed: 10, mismatches: [] }

describe('v4-go-readiness', () => {
  it('current artifacts: ready=false with release sample failures and independent approval blocker', () => {
    const result = evaluateGoReadiness()
    expect(result.ready).toBe(false)
    expect(result.blockers).toContain('releaseSample.passed=false')
    expect(result.blockers.some((b) => b.startsWith('failed release gates:'))).toBe(true)
    expect(result.blockers).toContain('independentApproval=false')
    expect(result.blockers).toContain('independentReview evidence missing')
  })

  it('all-pass mock: ready=true', () => {
    const report = passingReport()
    const scoreHash = report.releaseSample.scoreSha256
    const result = evaluateGoReadiness({
      report,
      score: passingScore(),
      freeze: passingFreeze(scoreHash),
      independentReviewEvidence: validEvidence,
      freezeVerification: passingFreezeVerification,
      scoreFileHash: scoreHash,
    })
    expect(result.ready).toBe(true)
    expect(result.blockers).toHaveLength(0)
  })

  it('release sample any gate failure: ready=false', () => {
    const score = passingScore()
    score.checks[1].passed = false // maximumUnresolvedShare
    const report = passingReport()
    const scoreHash = report.releaseSample.scoreSha256
    const result = evaluateGoReadiness({
      report,
      score,
      freeze: passingFreeze(scoreHash),
      independentReviewEvidence: validEvidence,
      freezeVerification: passingFreezeVerification,
      scoreFileHash: scoreHash,
    })
    expect(result.ready).toBe(false)
    expect(result.blockers.some((b) => b.includes('maximumUnresolvedShare'))).toBe(true)
  })

  it('score file hash mismatch: ready=false', () => {
    const report = passingReport()
    report.releaseSample.scoreSha256 = 'different_hash'
    const result = evaluateGoReadiness({
      report,
      score: passingScore(),
      freeze: passingFreeze('yet_another_hash'),
      independentReviewEvidence: validEvidence,
      freezeVerification: passingFreezeVerification,
      scoreFileHash: 'actual_file_hash',
    })
    expect(result.ready).toBe(false)
    expect(result.blockers.some((b) => b.includes('scoreSha256 mismatch'))).toBe(true)
  })

  it('independent review evidence missing: ready=false', () => {
    const report = passingReport()
    const scoreHash = report.releaseSample.scoreSha256
    const result = evaluateGoReadiness({
      report: { ...report, riskBudget: { ...report.riskBudget, engineeringEvidence: { independentApproval: null } } },
      score: passingScore(),
      freeze: passingFreeze(scoreHash),
      independentReviewEvidence: { valid: false, issues: ['independentReview evidence missing'] },
      freezeVerification: passingFreezeVerification,
      scoreFileHash: scoreHash,
    })
    expect(result.ready).toBe(false)
    expect(result.blockers).toContain('independentReview evidence missing')
  })

  it('reviewer is project owner/implementer: ready=false', () => {
    const report = passingReport()
    report.riskBudget.engineeringEvidence.independentApproval.reviewer = 'project owner (participated in v4 implementation)'
    const scoreHash = report.releaseSample.scoreSha256
    const result = evaluateGoReadiness({
      report,
      score: passingScore(),
      freeze: passingFreeze(scoreHash),
      independentReviewEvidence: { valid: false, issues: ['independentReview reviewer is the project owner/implementer, not independent'] },
      freezeVerification: passingFreezeVerification,
      scoreFileHash: scoreHash,
    })
    expect(result.ready).toBe(false)
    expect(result.blockers.some((b) => b.includes('not independent'))).toBe(true)
  })
})
