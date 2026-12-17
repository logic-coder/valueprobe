import { readFileSync } from 'node:fs'

export const STAGE3_SUBGROUP_PROTOCOL = Object.freeze({
  minimumSubgroupSize: 5,
  maximumSubgroupOverturnRegression: 0.05,
})

export function evaluateStage3SubgroupGate (check, options = {}) {
  const minimumSubgroupSize = options.minimumSubgroupSize ?? STAGE3_SUBGROUP_PROTOCOL.minimumSubgroupSize
  const maximum = options.maximum ?? STAGE3_SUBGROUP_PROTOCOL.maximumSubgroupOverturnRegression
  const annotate = (rows) => (Array.isArray(rows) ? rows : []).map((row) => {
    const underpowered = !Number.isFinite(row.candidateResolvedSignals) || row.candidateResolvedSignals < minimumSubgroupSize
    return {
      ...row,
      underpowered,
      regressionPassed: underpowered ? null : Number.isFinite(row.primaryRateRegression) && row.primaryRateRegression <= maximum,
    }
  })
  const subgroups = annotate(check?.subgroup)
  const leaveOneSectorOut = annotate(check?.leaveOneSectorOut)
  const poweredSubgroups = subgroups.filter((row) => !row.underpowered)
  const poweredLeaveOneOut = leaveOneSectorOut.filter((row) => !row.underpowered)
  const allUnderpowered = poweredSubgroups.length === 0
  const passed = !allUnderpowered
    && poweredSubgroups.every((row) => row.regressionPassed === true)
    && poweredLeaveOneOut.every((row) => row.regressionPassed === true)
  return {
    passed,
    reason: allUnderpowered ? 'all-sectors-underpowered'
      : passed ? 'powered-cells-within-maximum-regression'
        : 'powered-cell-regression-exceeds-maximum',
    minimumSubgroupSize,
    maximumRegression: maximum,
    allUnderpowered,
    poweredSubgroupCount: poweredSubgroups.length,
    poweredLeaveOneSectorOutCount: poweredLeaveOneOut.length,
    subgroup: subgroups,
    leaveOneSectorOut,
  }
}

if (process.argv[1]?.endsWith('v4-stage3-subgroup.mjs')) {
  const option = (name, fallback) => {
    const index = process.argv.indexOf(name)
    return index >= 0 ? process.argv[index + 1] : fallback
  }
  const source = option('--score', 'public/research/v4-release-sample-outcome-score-repaired.json')
  const score = JSON.parse(readFileSync(source, 'utf8'))
  const check = score.checks?.find((row) => row.gate === 'maximumSubgroupOverturnRegression')
  if (!check) throw Error('score is missing maximumSubgroupOverturnRegression')
  const stage3 = evaluateStage3SubgroupGate(check)
  const checks = score.checks.map((row) => row.gate === 'maximumSubgroupOverturnRegression'
    ? { ...row, passed: stage3.passed, stage3 }
    : row)
  const failedGates = checks.filter((row) => !row.passed).map((row) => row.gate)
  console.log(JSON.stringify({
    status: 'proposed-protocol-review',
    protocol: 'stage3-subgroup-v1',
    source,
    stage3,
    failedGatesUnderStage3: failedGates,
    passedUnderStage3: failedGates.length === 0,
  }, null, 2))
}