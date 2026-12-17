import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { STAGE3_SUBGROUP_PROTOCOL, evaluateStage3SubgroupGate } from './v4-stage3-subgroup.mjs'

// Unsealed stage3 subgroup-gate precheck for the 2013 MidCap confirmatory arm.
// Reads the frozen registration/preview/entry replay, the new SEC-SIC sector map
// and the diagnostic V3 baseline-repair evidence; writes one precheck artifact.
// This is not the registered score or the formal gate audit.

const INPUTS = Object.freeze({
  registration: './v4-confirmatory-preregistration-2013-midcap-v4.json',
  stage3: './v4-stage3-subgroup.mjs',
  entryReplay: './v4-evidence/midcap-400-v4-entry-replay-2013.json',
  preview: './v4-evidence/midcap-400-v4-outcome-preview-2013.json',
  sectorMap: './v4-evidence/midcap-400-sector-map-2013.json',
  baselineEvidence: './v4-evidence/midcap-400-baseline-claim-paths-2013.json',
  baselineRepairEvaluator: './v4-midcap-baseline-repair.mjs',
})
const OUTPUT_PATH = './v4-evidence/midcap-400-stage3-precheck-2013.json'
const MINIMUM_SUBGROUP_SIZE = 5
const MAXIMUM_REGRESSION = 0.05
const TARGETS = Object.freeze(['ACI', 'ASNA', 'CNL', 'DLX', 'DST', 'XLS', 'ESI'])
// These seven classifications are asserted by scripts/research/v4-midcap-baseline-repair.mjs --check.
// They are a diagnostic overlay on the frozen preview, not part of the preview artifact itself.
const FULL_REPAIR_CLASSIFICATION = Object.freeze({
  ACI: 'overturned', ASNA: 'overturned', CNL: 'supported', DLX: 'overturned',
  DST: 'supported', XLS: 'supported', ESI: 'overturned',
})
const TEN_ROW_CLASSIFICATION = Object.freeze({ ASNA: 'overturned', DLX: 'overturned' })
const CLASSIFICATIONS = Object.freeze(['supported', 'overturned', 'continuation-dependent', 'insufficient-evidence'])
const GROUPINGS = Object.freeze([
  {
    id: 'secDivision',
    field: 'secDivision',
    sort: 'lexical',
    definition: 'SEC SIC division from the sectorFor(sic) numeric-band mapping reused from scripts/research/v4-release-outcome-panel.mjs; the release outcome score stage3 check uses the same labels: <1000 Agriculture, <1500 Mining, <1800 Construction, <4000 Manufacturing, <4900 Utilities, <5200 Wholesale, <6000 Retail, <6800 Financials, <9000 Services, else Public administration.',
  },
  { id: 'sicMajorGroup', field: 'sicMajorGroup', sort: 'numeric', definition: 'SEC SIC 2-digit major group (first two digits of the four-digit SIC, zero padded).' },
  { id: 'sic', field: 'sic', sort: 'numeric', definition: 'Exact four-digit SEC SIC code.' },
])

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')
const read = (relativePath) => {
  const bytes = readFileSync(fileURLToPath(new URL(relativePath, import.meta.url)))
  return { sha256: sha256(bytes), data: relativePath.endsWith('.json') ? JSON.parse(bytes.toString('utf8')) : null }
}
const finite = (value) => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value))
const round4 = (value) => finite(value) ? Math.round(Number(value) * 10000) / 10000 : null
const ratio = (numerator, denominator) => finite(numerator) && finite(denominator) && denominator !== 0 ? numerator / denominator : null
const sectorFor = (sic) => sic === null ? 'Unclassified' : sic < 1000 ? 'Agriculture' : sic < 1500 ? 'Mining' : sic < 1800 ? 'Construction' : sic < 4000 ? 'Manufacturing' : sic < 4900 ? 'Utilities' : sic < 5200 ? 'Wholesale' : sic < 6000 ? 'Retail' : sic < 6800 ? 'Financials' : sic < 9000 ? 'Services' : 'Public administration'
const tally = (rows) => Object.fromEntries(CLASSIFICATIONS.map((key) => [key, rows.filter((row) => row.classification === key).length]))
const summarizeSignals = (rows) => {
  const classification = tally(rows)
  const resolved = rows.filter((row) => row.classification !== 'insufficient-evidence')
  return {
    positiveSignals: rows.length,
    resolvedSignals: resolved.length,
    unresolvedSignals: rows.length - resolved.length,
    overturnedSignals: classification.overturned,
    primaryRate: resolved.length ? round4(classification.overturned / resolved.length) : null,
    classification,
  }
}
const applyOutcomeOverlay = (rows, overlay) => rows.map((row) => overlay[row.ticker]
  ? { ...row, status: 'resolved', classification: overlay[row.ticker] }
  : row)
const compactCell = (row) => ({
  industry: row.industry ?? row.excludedSector,
  candidateResolvedSignals: row.candidateResolvedSignals,
  primaryRateRegression: row.primaryRateRegression,
})

const registration = read(INPUTS.registration)
const stage3Source = read(INPUTS.stage3)
const entryReplay = read(INPUTS.entryReplay)
const preview = read(INPUTS.preview)
const sectorMap = read(INPUTS.sectorMap)
const baselineEvidence = read(INPUTS.baselineEvidence)
const baselineRepairEvaluator = read(INPUTS.baselineRepairEvaluator)
const reg = registration.data
const addendum = reg.protocol.stage3Addendum
const decisionAt = reg.universe.decisionAt

assert.equal(reg.role, 'v4-confirmatory-sample-preregistration')
assert.equal(reg.status, 'registered-before-v4-scoring')
assert.equal(reg.scored, false)
assert.equal(reg.panelSealed, false)
assert.equal(reg.candidate?.id, 'symmetricBlend')
assert.equal(reg.baseline, 'v3')
assert.equal(addendum.file, 'scripts/research/v4-stage3-subgroup.mjs')
assert.equal(addendum.minimumSubgroupSize, MINIMUM_SUBGROUP_SIZE)
assert.equal(addendum.underpoweredSectorsNeutral, true)
assert.equal(addendum.allUnderpoweredRequiresOtherGates, true)
assert.equal(reg.gates.minimumSectorSignals, MINIMUM_SUBGROUP_SIZE)
assert.equal(reg.gates.maximumSubgroupOverturnRegression, MAXIMUM_REGRESSION)
assert.equal(STAGE3_SUBGROUP_PROTOCOL.minimumSubgroupSize, MINIMUM_SUBGROUP_SIZE)
assert.equal(STAGE3_SUBGROUP_PROTOCOL.maximumSubgroupOverturnRegression, MAXIMUM_REGRESSION)

assert.equal(preview.data.role, 'midcap-400-v4-outcome-preview')
assert.equal(preview.data.status, 'preview-not-a-sealed-score')
assert.equal(preview.data.decisionAt, decisionAt)
assert.equal(preview.data.sourceSha256.registration, registration.sha256)
assert.equal(preview.data.sourceSha256.entryReplay, entryReplay.sha256)
assert.equal(entryReplay.data.decisionAt, decisionAt)
assert.equal(entryReplay.data.rows.length, 128)
assert.equal(preview.data.rows.length, 13)
assert.equal(preview.data.baselineSignalRows.length, 17)
const v3Signal = (entry) => entry?.v3?.status === 'ok' && Number(entry?.price) > 0 && finite(entry?.v3?.value) && Number(entry.v3.value) > Number(entry.price)
const candidateSignal = (entry) => entry?.v4?.signal === true
assert.deepEqual(entryReplay.data.rows.filter(candidateSignal).map((row) => row.cik).sort((a, b) => a - b), preview.data.rows.map((row) => row.cik).sort((a, b) => a - b))
assert.deepEqual(entryReplay.data.rows.filter(v3Signal).map((row) => row.cik).sort((a, b) => a - b), preview.data.baselineSignalRows.map((row) => row.cik).sort((a, b) => a - b))

assert.equal(sectorMap.data.role, 'midcap-400-entry-issuer-sec-sic-sector-map')
assert.equal(sectorMap.data.decisionAt, decisionAt)
assert.equal(sectorMap.data.input.entryReplaySha256, entryReplay.sha256)
assert.equal(sectorMap.data.entries.length, entryReplay.data.rows.length)
const sectorMapByCik = new Map(sectorMap.data.entries.map((row) => [row.cik, row]))
assert.equal(sectorMapByCik.size, sectorMap.data.entries.length)
for (const entry of entryReplay.data.rows) {
  const mapped = sectorMapByCik.get(entry.cik)
  assert.ok(mapped, 'sector map missing cik ' + entry.cik)
  assert.equal(mapped.ticker, entry.ticker)
  assert.ok(Number.isFinite(mapped.sic), 'sector map missing numeric sic for ' + entry.ticker)
  assert.ok(typeof mapped.sicDescription === 'string' && mapped.sicDescription.length > 0, 'sector map missing sicDescription for ' + entry.ticker)
  assert.equal(mapped.secDivision, sectorFor(mapped.sic), 'secDivision mismatch for ' + entry.ticker)
  assert.equal(mapped.sicMajorGroup, String(mapped.sic).padStart(4, '0').slice(0, 2), 'sicMajorGroup mismatch for ' + entry.ticker)
  assert.match(mapped.sourceUrl, /^https:\/\/data\.sec\.gov\/submissions\/CIK\d{10}\.json$/)
  assert.ok(Number.isFinite(Date.parse(mapped.fetchedAt)), 'fetchedAt missing for ' + entry.ticker)
}

assert.equal(baselineEvidence.data.role, 'midcap-400-baseline-outcome-claim-paths-and-repairs')
assert.equal(baselineEvidence.data.status, 'diagnostic-evidence-not-integrated-into-preview')
assert.equal(baselineEvidence.data.decisionAt, decisionAt)
const baselineInputs = baselineEvidence.data.inputs
assert.equal(baselineInputs['scripts/research/v4-evidence/midcap-400-v4-outcome-preview-2013.json'], preview.sha256)
assert.equal(baselineInputs['scripts/research/v4-evidence/midcap-400-v4-entry-replay-2013.json'], entryReplay.sha256)
assert.equal(baselineInputs['scripts/research/v4-confirmatory-preregistration-2013-midcap-v4.json'], registration.sha256)
assert.deepEqual([...preview.data.baselineSignalCounts.unresolvedTickers].sort(), [...TARGETS].sort())
assert.deepEqual(Object.keys(FULL_REPAIR_CLASSIFICATION).sort(), [...TARGETS].sort())
assert.equal(baselineEvidence.data.claimPaths.length, 6)
assert.ok(baselineEvidence.data.claimPaths.every((claimPath) => claimPath.terminalClaim === true && claimPath.attributionStatus === 'resolved'))
assert.deepEqual(baselineEvidence.data.claimPaths.map((claimPath) => claimPath.ticker).sort(), TARGETS.filter((ticker) => ticker !== 'DLX').sort())
assert.deepEqual([...new Set(baselineEvidence.data.repairs.map((repair) => repair.ticker))], ['DLX'])
assert.equal(baselineEvidence.data.repairs.length, 3)

const expectedCounts = {
  frozenPreview: {
    candidate: { supported: 1, overturned: 6, 'continuation-dependent': 3, 'insufficient-evidence': 3 },
    baseline: { supported: 1, overturned: 5, 'continuation-dependent': 4, 'insufficient-evidence': 7 },
  },
  baselineRepairedOnly: {
    candidate: { supported: 1, overturned: 6, 'continuation-dependent': 3, 'insufficient-evidence': 3 },
    baseline: { supported: 4, overturned: 9, 'continuation-dependent': 4, 'insufficient-evidence': 0 },
  },
  baselineRepairedConsistent: {
    candidate: { supported: 3, overturned: 7, 'continuation-dependent': 3, 'insufficient-evidence': 0 },
    baseline: { supported: 4, overturned: 9, 'continuation-dependent': 4, 'insufficient-evidence': 0 },
  },
  repairTenRowCompatible: {
    candidate: { supported: 1, overturned: 7, 'continuation-dependent': 3, 'insufficient-evidence': 2 },
    baseline: { supported: 1, overturned: 7, 'continuation-dependent': 4, 'insufficient-evidence': 5 },
  },
}
const previewCandidate = preview.data.rows
const previewBaseline = preview.data.baselineSignalRows
const scenarios = {
  frozenPreview: {
    description: 'Canonical frozen preview classifications: baseline 10/17 resolved and candidate 10/13 resolved.',
    candidateRows: previewCandidate,
    baselineRows: previewBaseline,
  },
  baselineRepairedOnly: {
    description: 'Diagnostic overlay: apply the seven asserted baseline repaired outcomes to V3 baseline rows only; candidate stays as frozen preview. Baseline 17/17 resolved, candidate 10/13 resolved.',
    candidateRows: previewCandidate,
    baselineRows: applyOutcomeOverlay(previewBaseline, FULL_REPAIR_CLASSIFICATION),
  },
  baselineRepairedConsistent: {
    description: 'Diagnostic overlay applied consistently to both arms: baseline gets all seven repaired outcomes; candidate gets the three overlapping repaired outcomes (ASNA, DST, XLS). Baseline 17/17 and candidate 13/13 resolved.',
    candidateRows: applyOutcomeOverlay(previewCandidate, FULL_REPAIR_CLASSIFICATION),
    baselineRows: applyOutcomeOverlay(previewBaseline, FULL_REPAIR_CLASSIFICATION),
  },
  repairTenRowCompatible: {
    description: 'Diagnostic 10-observation-builder-compatible overlay: only DLX and ASNA repaired; ASNA also repairs the candidate row. Baseline 12/17 and candidate 11/13 resolved.',
    candidateRows: applyOutcomeOverlay(previewCandidate, TEN_ROW_CLASSIFICATION),
    baselineRows: applyOutcomeOverlay(previewBaseline, TEN_ROW_CLASSIFICATION),
  },
}
for (const [id, scenario] of Object.entries(scenarios)) {
  scenario.candidateCounts = summarizeSignals(scenario.candidateRows)
  scenario.baselineCounts = summarizeSignals(scenario.baselineRows)
  assert.deepEqual(scenario.candidateCounts.classification, expectedCounts[id].candidate, id + ' candidate classification counts')
  assert.deepEqual(scenario.baselineCounts.classification, expectedCounts[id].baseline, id + ' baseline classification counts')
  if (id === 'frozenPreview') {
    assert.equal(scenario.candidateCounts.positiveSignals, preview.data.counts.positiveSignals)
    assert.equal(scenario.candidateCounts.resolvedSignals, preview.data.counts.resolvedPositiveSignals)
    assert.equal(scenario.baselineCounts.resolvedSignals, preview.data.baselineSignalCounts.resolvedSignals)
    assert.equal(scenario.baselineCounts.unresolvedSignals, preview.data.baselineSignalCounts.unresolvedSignals)
  }
}

function interpretAddendum (stage3) {
  const subgroupFailures = stage3.subgroup.filter((row) => !row.underpowered && row.regressionPassed !== true)
  const leaveOneFailures = stage3.leaveOneSectorOut.filter((row) => !row.underpowered && row.regressionPassed !== true)
  const underpoweredSectors = stage3.subgroup.filter((row) => row.underpowered).map((row) => row.industry)
  if (stage3.allUnderpowered) {
    return {
      status: 'pending-neutral',
      passed: null,
      pending: true,
      blocking: false,
      countedAsFailure: false,
      requiresOtherGates: true,
      rawPassed: stage3.passed,
      rawReason: stage3.reason,
      underpoweredSubgroupSectors: underpoweredSectors,
      failedSubgroupCells: [],
      failedLeaveOneSectorOutCells: [],
      leaveOneSectorOutCellsExceedingMaximum: leaveOneFailures.map(compactCell),
      reason: 'all-sectors-underpowered: underpoweredSectorsNeutral=true makes every underpowered sector neutral; allUnderpoweredRequiresOtherGates=true defers the gate to the other gates instead of treating the raw passed=false as a failure',
    }
  }
  if (stage3.passed) {
    return {
      status: 'pass',
      passed: true,
      pending: false,
      blocking: false,
      countedAsFailure: false,
      requiresOtherGates: false,
      rawPassed: stage3.passed,
      rawReason: stage3.reason,
      underpoweredSubgroupSectors: underpoweredSectors,
      failedSubgroupCells: [],
      failedLeaveOneSectorOutCells: [],
      leaveOneSectorOutCellsExceedingMaximum: [],
      reason: stage3.reason,
    }
  }
  return {
    status: 'fail',
    passed: false,
    pending: false,
    blocking: true,
    countedAsFailure: true,
    requiresOtherGates: false,
    rawPassed: stage3.passed,
    rawReason: stage3.reason,
    underpoweredSubgroupSectors: underpoweredSectors,
    failedSubgroupCells: subgroupFailures.map(compactCell),
    failedLeaveOneSectorOutCells: leaveOneFailures.map(compactCell),
    leaveOneSectorOutCellsExceedingMaximum: leaveOneFailures.map(compactCell),
    reason: stage3.reason,
  }
}

function buildGroupEvaluation (scenario, grouping) {
  const sectors = [...new Set(sectorMap.data.entries.map((entry) => entry[grouping.field]))]
  sectors.sort(grouping.sort === 'numeric' ? (left, right) => Number(left) - Number(right) : (left, right) => left.localeCompare(right))
  const entryCounts = new Map()
  for (const entry of sectorMap.data.entries) entryCounts.set(entry[grouping.field], (entryCounts.get(entry[grouping.field]) ?? 0) + 1)
  const subgroup = sectors.map((sector) => {
    const candidateRows = scenario.candidateRows.filter((row) => sectorMapByCik.get(row.cik)[grouping.field] === sector)
    const baselineRows = scenario.baselineRows.filter((row) => sectorMapByCik.get(row.cik)[grouping.field] === sector)
    const candidate = summarizeSignals(candidateRows)
    const baseline = summarizeSignals(baselineRows)
    return {
      industry: sector,
      entries: entryCounts.get(sector) ?? 0,
      candidatePositiveSignals: candidate.positiveSignals,
      candidateResolvedSignals: candidate.resolvedSignals,
      candidateUnresolvedSignals: candidate.unresolvedSignals,
      candidateOverturned: candidate.overturnedSignals,
      candidatePrimaryRate: candidate.primaryRate,
      candidateClassification: candidate.classification,
      candidateSignalTickers: candidateRows.map((row) => row.ticker).sort(),
      candidateResolvedTickers: candidateRows.filter((row) => row.classification !== 'insufficient-evidence').map((row) => row.ticker).sort(),
      baselinePositiveSignals: baseline.positiveSignals,
      baselineResolvedSignals: baseline.resolvedSignals,
      baselineUnresolvedSignals: baseline.unresolvedSignals,
      baselineOverturned: baseline.overturnedSignals,
      baselinePrimaryRate: baseline.primaryRate,
      baselineClassification: baseline.classification,
      baselineSignalTickers: baselineRows.map((row) => row.ticker).sort(),
      baselineResolvedTickers: baselineRows.filter((row) => row.classification !== 'insufficient-evidence').map((row) => row.ticker).sort(),
      primaryRateRegression: finite(candidate.primaryRate) && finite(baseline.primaryRate) ? round4(candidate.primaryRate - baseline.primaryRate) : null,
    }
  })
  const leaveOneSectorOut = sectors.map((sector) => {
    const candidateRows = scenario.candidateRows.filter((row) => sectorMapByCik.get(row.cik)[grouping.field] !== sector)
    const baselineRows = scenario.baselineRows.filter((row) => sectorMapByCik.get(row.cik)[grouping.field] !== sector)
    const candidate = summarizeSignals(candidateRows)
    const baseline = summarizeSignals(baselineRows)
    return {
      excludedSector: sector,
      entriesExcluded: entryCounts.get(sector) ?? 0,
      entriesRemaining: sectorMap.data.entries.length - (entryCounts.get(sector) ?? 0),
      candidateResolvedSignals: candidate.resolvedSignals,
      baselineResolvedSignals: baseline.resolvedSignals,
      candidateOverturned: candidate.overturnedSignals,
      baselineOverturned: baseline.overturnedSignals,
      candidatePrimaryRate: candidate.primaryRate,
      baselinePrimaryRate: baseline.primaryRate,
      primaryRateRegression: finite(candidate.primaryRate) && finite(baseline.primaryRate) ? round4(candidate.primaryRate - baseline.primaryRate) : null,
    }
  })
  const stage3 = evaluateStage3SubgroupGate({ subgroup, leaveOneSectorOut }, { minimumSubgroupSize: MINIMUM_SUBGROUP_SIZE, maximum: MAXIMUM_REGRESSION })
  assert.equal(stage3.minimumSubgroupSize, addendum.minimumSubgroupSize)
  assert.equal(stage3.maximumRegression, reg.gates.maximumSubgroupOverturnRegression)
  assert.equal(stage3.subgroup.length, sectors.length)
  assert.equal(stage3.leaveOneSectorOut.length, sectors.length)
  assert.equal(stage3.allUnderpowered, stage3.poweredSubgroupCount === 0)
  return { grouping: grouping.id, definition: grouping.definition, sectorCount: sectors.length, stage3, addendum: interpretAddendum(stage3) }
}

const evidenceBases = {}
for (const [id, scenario] of Object.entries(scenarios)) {
  const groupings = {}
  for (const grouping of GROUPINGS) groupings[grouping.id] = buildGroupEvaluation(scenario, grouping)
  evidenceBases[id] = {
    description: scenario.description,
    candidateCounts: scenario.candidateCounts,
    baselineCounts: scenario.baselineCounts,
    groupings,
  }
}
const primary = evidenceBases.frozenPreview.groupings.secDivision
const primarySectorTable = primary.stage3.subgroup.map((row) => ({
  sector: row.industry,
  entries: row.entries,
  candidatePositiveSignals: row.candidatePositiveSignals,
  candidateResolvedSignals: row.candidateResolvedSignals,
  candidatePrimaryRate: row.candidatePrimaryRate,
  baselinePositiveSignals: row.baselinePositiveSignals,
  baselineResolvedSignals: row.baselineResolvedSignals,
  baselinePrimaryRate: row.baselinePrimaryRate,
  primaryRateRegression: row.primaryRateRegression,
  underpowered: row.underpowered,
  regressionPassed: row.regressionPassed,
  candidateResolvedTickers: row.candidateResolvedTickers,
  baselineResolvedTickers: row.baselineResolvedTickers,
}))
const gateResult = {
  gate: 'maximumSubgroupOverturnRegression',
  evidenceBasis: 'frozenPreview',
  grouping: 'secDivision',
  status: primary.addendum.status,
  passed: primary.addendum.passed,
  pending: primary.addendum.pending,
  blocking: primary.addendum.blocking,
  allUnderpowered: primary.stage3.allUnderpowered,
  rawStage3Passed: primary.stage3.passed,
  rawStage3Reason: primary.stage3.reason,
  poweredSubgroupCount: primary.stage3.poweredSubgroupCount,
  poweredLeaveOneSectorOutCount: primary.stage3.poweredLeaveOneSectorOutCount,
  minimumSubgroupSize: primary.stage3.minimumSubgroupSize,
  maximumRegression: primary.stage3.maximumRegression,
  failedSubgroupCells: primary.addendum.failedSubgroupCells,
  failedLeaveOneSectorOutCells: primary.addendum.failedLeaveOneSectorOutCells,
  minimumSectorSignalsView: {
    threshold: reg.gates.minimumSectorSignals,
    subgroupCellsMeetingMinimum: primary.stage3.poweredSubgroupCount,
    subgroupCellsUnderpowered: primary.stage3.subgroup.length - primary.stage3.poweredSubgroupCount,
    leaveOneSectorOutCellsMeetingMinimum: primary.stage3.poweredLeaveOneSectorOutCount,
    leaveOneSectorOutCellsUnderpowered: primary.stage3.leaveOneSectorOut.length - primary.stage3.poweredLeaveOneSectorOutCount,
    poweredSubgroupSectors: primary.stage3.subgroup.filter((row) => !row.underpowered).map((row) => row.industry),
    note: 'The stage3 evaluator uses minimumSubgroupSize only to decide power and does not emit a separate minimumSectorSignals pass flag. Under the addendum underpowered cells are neutral and all-underpowered defers to other gates; primary frozenPreview/secDivision has 1 of 8 subgroup cells meeting the minimum and 8 of 8 leave-one-sector-out cells meeting it.',
  },
  sectorTable: primarySectorTable,
  note: 'Primary view uses the frozen preview outcomes and the SEC SIC division mapping (same sector frontier as the V4 release stage3 check). Baseline-repair overlays and finer SIC groupings are in evidenceBases / stage3GateByEvidenceAndGrouping.',
}
const stage3GateByEvidenceAndGrouping = []
for (const [evidenceBasis, basis] of Object.entries(evidenceBases)) {
  for (const grouping of GROUPINGS) {
    const cell = basis.groupings[grouping.id]
    stage3GateByEvidenceAndGrouping.push({
      evidenceBasis,
      grouping: grouping.id,
      status: cell.addendum.status,
      pending: cell.addendum.pending,
      blocking: cell.addendum.blocking,
      rawStage3Passed: cell.stage3.passed,
      rawStage3Reason: cell.stage3.reason,
      allUnderpowered: cell.stage3.allUnderpowered,
      poweredSubgroupCount: cell.stage3.poweredSubgroupCount,
      poweredLeaveOneSectorOutCount: cell.stage3.poweredLeaveOneSectorOutCount,
      failedSubgroupCells: cell.addendum.failedSubgroupCells,
      failedLeaveOneSectorOutCells: cell.addendum.failedLeaveOneSectorOutCells,
      leaveOneSectorOutCellsExceedingMaximum: cell.addendum.leaveOneSectorOutCellsExceedingMaximum,
    })
  }
}
const groupingStatus = GROUPINGS.map((grouping) => ({
  grouping: grouping.id,
  byEvidenceBasis: Object.fromEntries(Object.entries(evidenceBases).map(([id, basis]) => [id, basis.groupings[grouping.id].addendum.status])),
  allUnderpoweredByEvidenceBasis: Object.fromEntries(Object.entries(evidenceBases).map(([id, basis]) => [id, basis.groupings[grouping.id].stage3.allUnderpowered])),
}))

const report = {
  schemaVersion: 1,
  role: 'midcap-400-v4-stage3-subgroup-precheck',
  status: 'unsealed-precheck-not-registered-score',
  generatedBy: 'scripts/research/v4-midcap-stage3-precheck.mjs',
  registrationId: reg.registrationId,
  decisionAt,
  candidate: reg.candidate,
  baseline: reg.baseline,
  stage3Addendum: {
    file: addendum.file,
    sha256: stage3Source.sha256,
    minimumSubgroupSize: addendum.minimumSubgroupSize,
    maximumSubgroupOverturnRegression: reg.gates.maximumSubgroupOverturnRegression,
    minimumSectorSignals: reg.gates.minimumSectorSignals,
    underpoweredSectorsNeutral: addendum.underpoweredSectorsNeutral,
    allUnderpoweredRequiresOtherGates: addendum.allUnderpoweredRequiresOtherGates,
    semantics: 'Underpowered cells (candidateResolvedSignals < 5) have regressionPassed=null and are neutral. The gate fails only when at least one subgroup cell is powered and a powered subgroup or powered leave-one-sector-out cell has regression > 0.05. If every subgroup cell is underpowered the raw evaluator returns passed=false/all-sectors-underpowered; under allUnderpoweredRequiresOtherGates=true this precheck records pending-neutral and defers to the other gates rather than treating it as a failure.',
  },
  sourceSha256: {
    registration: registration.sha256,
    entryReplay: entryReplay.sha256,
    outcomePreview: preview.sha256,
    sectorMap: sectorMap.sha256,
    baselineClaimPaths: baselineEvidence.sha256,
    baselineRepairEvaluator: baselineRepairEvaluator.sha256,
    stage3Subgroup: stage3Source.sha256,
  },
  inputIntegrity: {
    registrationFrozenAndUnsealed: true,
    previewMatchesRegistrationAndEntryReplayHashes: true,
    entrySignalsMatchPreviewRows: true,
    sectorMapCoversAll128EntryCiks: true,
    sectorMapAllSicPresent: true,
    sectorMapDivisionAndMajorGroupRecomputed: true,
    baselineEvidenceHashesMatchInputs: true,
    baselineEvidenceTargetsEqualUnresolvedBaselineSignals: true,
    baselineRepairCountsMatchAssertedEvaluator: true,
    stage3ThresholdsMatchRegistration: true,
  },
  sectorMap: {
    file: INPUTS.sectorMap,
    sha256: sectorMap.sha256,
    status: sectorMap.data.status,
    fetchedAtEarliest: sectorMap.data.source.fetchedAtEarliest,
    fetchedAtLatest: sectorMap.data.source.fetchedAtLatest,
    entryRows: sectorMap.data.input.entryRows,
    mappedEntries: sectorMap.data.counts.mappedEntries,
    missingSic: sectorMap.data.counts.missingSic,
    uniqueSic: sectorMap.data.counts.uniqueSic,
    uniqueMajorGroups: sectorMap.data.counts.uniqueMajorGroups,
    secDivisionCounts: sectorMap.data.counts.secDivisionCounts,
    sourceMethod: sectorMap.data.source.method,
    ambiguities: sectorMap.data.ambiguities,
  },
  baselineRepairEvidence: {
    file: INPUTS.baselineEvidence,
    sha256: baselineEvidence.sha256,
    status: baselineEvidence.data.status,
    evaluator: INPUTS.baselineRepairEvaluator,
    evaluatorSha256: baselineRepairEvaluator.sha256,
    fullRepairClassificationByTicker: FULL_REPAIR_CLASSIFICATION,
    tenRowCompatibleClassificationByTicker: TEN_ROW_CLASSIFICATION,
    fullRepairBaselineCounts: evidenceBases.baselineRepairedOnly.baselineCounts,
    fullRepairConsistentCandidateCounts: evidenceBases.baselineRepairedConsistent.candidateCounts,
    tenRowCompatibleBaselineCounts: evidenceBases.repairTenRowCompatible.baselineCounts,
    tenRowCompatibleCandidateCounts: evidenceBases.repairTenRowCompatible.candidateCounts,
    note: 'The seven repaired classifications are the ones asserted by v4-midcap-baseline-repair.mjs --check (EXPECTED map): ACI, CNL, DLX, ASNA, DST, XLS, ESI. This precheck imports them as a diagnostic overlay; the preview remains the canonical frozen artifact and was not modified.',
  },
  definitions: {
    candidateResolvedSignals: 'Candidate (symmetricBlend) positive signals in the cell whose outcome classification is not insufficient-evidence.',
    baselineResolvedSignals: 'V3 baseline positive signals in the cell whose outcome classification is not insufficient-evidence.',
    primaryRate: 'overturned / (overturned + supported + continuation-dependent) among resolved positive signals, rounded to four decimals; same as modelMetrics.primaryRate in the V4 safety-margin scorer.',
    primaryRateRegression: 'round4(candidatePrimaryRate - baselinePrimaryRate); positive means the candidate has the higher overturn rate. The gate passes a powered cell only when this is finite and <= 0.05. This is the candidate-minus-baseline sign used by diagnosticEffectivenessGates and the release stage3 check.',
    underpowered: 'Not finite candidateResolvedSignals, or candidateResolvedSignals < 5. Underpowered rows have regressionPassed=null and are ignored in the powered-cell pass rule.',
    leaveOneSectorOut: 'Recompute candidate and baseline primaryRates after removing all resolved positive signals in the excluded sector from the 128-entry ledger; candidateResolvedSignals is the remaining candidate resolved-signal count. Regression is reduced-sample candidate rate minus reduced-sample baseline rate (compareLeaveOneOutWithBaseline=true), matching diagnosticEffectivenessGates.',
    sectorCounts: 'entries is the number of mapped entry rows in the sector; candidatePositiveSignals and baselinePositiveSignals are positive signals before outcome resolution; resolved counts exclude insufficient-evidence.',
  },
  gateResult,
  summary: {
    primaryEvidenceBasis: 'frozenPreview',
    primaryGrouping: 'secDivision',
    primaryGateStatus: gateResult.status,
    primaryGateBlocks: gateResult.blocking,
    primaryGatePending: gateResult.pending,
    allUnderpowered: gateResult.allUnderpowered,
    poweredSubgroupCount: gateResult.poweredSubgroupCount,
    poweredLeaveOneSectorOutCount: gateResult.poweredLeaveOneSectorOutCount,
    poweredSubgroupSectors: gateResult.minimumSectorSignalsView.poweredSubgroupSectors,
    failingSubgroupCells: gateResult.failedSubgroupCells,
    failingLeaveOneSectorOutCells: gateResult.failedLeaveOneSectorOutCells,
    groupingStatus,
    headline: 'Stage3 FAILS under the primary SEC SIC division grouping on frozen preview evidence: Manufacturing is the only powered subgroup (5 candidate resolved signals; candidate primaryRate 0.8 vs baseline 0.6, regression +0.2 > 0.05) and 7 of 8 powered leave-one-sector-out cells exceed 0.05. It also fails under baseline-repaired evidence at the same grouping. At SIC 2-digit or 4-digit grouping every subgroup cell is underpowered, so the addendum makes stage3 pending-neutral and defers to other gates.',
    mappingCaveat: 'The registration does not freeze a sector taxonomy. The primary SEC-division mapping reuses the sectorFor(sic) labels and matches the release stage3 check sectors; under a finer SIC grouping the same data becomes all-underpowered and pending-neutral. The mapping choice is outcome-determinative and must be resolved against the intended preregistered sector definition.',
  },
  stage3GateByEvidenceAndGrouping,
  evidenceBases,
  caveats: [
    'Unsealed precheck: registration.panelSealed=false, registration.scored=false and preview.status=preview-not-a-sealed-score. This artifact is not the registered score or the formal gate audit.',
    'No sector taxonomy is frozen in the registration. Primary sectors are SEC SIC divisions computed from the single current SEC submissions SIC via the sectorFor(sic) bands reused from scripts/research/v4-release-outcome-panel.mjs; 2-digit SIC major groups and 4-digit SIC codes are reported as grouping sensitivity. The gate is FAIL at the coarse division grain but PENDING-NEUTRAL (all subgroup cells underpowered) at either finer SIC grain.',
    'The SIC snapshot is current (fetched 2026-12-17), not point-in-time 2013. 128/128 entry CIKs returned SEC submissions with a SIC and sicDescription; 79 unique SIC codes and 36 major groups map into 8 SEC divisions. 29 current SEC names differ from the name active on 2013-01-30 and 58 entry tickers are absent from the current SEC tickers array (delisted, acquired, renamed or preferred-only); identity is anchored on CIK. See the map ambiguities.',
    'Sector map and LOO domain is the delivered 128-row entry ledger. The 272 registered holdings absent from the entry replay are not mapped or included; sector entry counts and all cell results are conditional on this ledger.',
    'Baseline repair evidence is diagnostic and not integrated into the frozen preview. Frozen-preview SHA-256 is preserved. Full repair raises resolved baseline signals from 10 to 17 and consistent candidate resolution from 10 to 13; all SEC-division results still fail. The ten-row-compatible overlay also fails.',
    'At finer SIC grains the raw evaluator returns all-sectors-underpowered (passed=false). Under the addendum this is pending-neutral, not a failure. Some powered leave-one-sector-out cells at those grains still show regression > 0.05 (recorded in leaveOneSectorOutCellsExceedingMaximum), but the raw stage3 rule defers when no subgroup cell is powered.',
    'primaryRateRegression uses rounded four-decimal primary rates before subtraction, mirroring diagnosticEffectivenessGates, so values are rounded to four decimals and can differ by 0.0001 from an unrounded ratio difference (for example 0.5556-0.4444=0.1112).',
    'Statistical power is nominal: 13 candidate positive signals, 10 resolved under the frozen preview (13 after consistent full repair). One coarse sector (Manufacturing, 36 of 128 entry rows) supplies all 5-6 resolved candidate signals needed to power any subgroup cell; all other divisions are underpowered even at minimumSubgroupSize=5.',
  ],
}

const content = JSON.stringify(report, null, 2) + '\n'
const target = fileURLToPath(new URL(OUTPUT_PATH, import.meta.url))
if (process.argv.includes('--check')) {
  assert.equal(readFileSync(target, 'utf8'), content, 'MidCap stage3 precheck artifact is not the deterministic output of v4-midcap-stage3-precheck.mjs')
} else {
  const temporary = target + '.tmp'
  writeFileSync(temporary, content)
  renameSync(temporary, target)
}
console.log(JSON.stringify({
  output: OUTPUT_PATH,
  gateResult: { status: gateResult.status, blocking: gateResult.blocking, allUnderpowered: gateResult.allUnderpowered, poweredSubgroupCount: gateResult.poweredSubgroupCount, poweredLeaveOneSectorOutCount: gateResult.poweredLeaveOneSectorOutCount, failingSubgroupCells: gateResult.failedSubgroupCells, failingLeaveOneSectorOutCount: gateResult.failedLeaveOneSectorOutCells.length },
  matrix: stage3GateByEvidenceAndGrouping.map((row) => ({ evidenceBasis: row.evidenceBasis, grouping: row.grouping, status: row.status, poweredSubgroupCount: row.poweredSubgroupCount, poweredLeaveOneSectorOutCount: row.poweredLeaveOneSectorOutCount })),
}, null, 2))
