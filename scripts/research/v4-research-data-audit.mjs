import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { canonicalV4ResearchPanelHash, validateV4ResearchPanel } from './v4-research-data-contract.mjs'
import { V4_RESEARCH_PROTOCOL, v4ResearchProtocolHash } from './v4-research-protocol.mjs'
import { buildV4ResearchTrainingRows } from './v4-research-validation-lib.mjs'
import { verifySourceFactsArchive } from './v4-source-facts.mjs'

const args = process.argv.slice(2)
const option = (name, fallback = null) => {
  const inline = args.find((arg) => arg.startsWith(`--${name}=`))
  if (inline) return inline.slice(name.length + 3)
  const index = args.indexOf(`--${name}`)
  return index >= 0 && args[index + 1] && !args[index + 1].startsWith('--') ? args[index + 1] : fallback
}
const root = process.cwd()
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')
const finalHoldoutPath = 'scripts/research/v4-final-holdout-panel-2016.json'
const diagnosticPath = 'scripts/research/v4-diagnostic-panel-2016.json'
const panelPaths = ['scripts/research/v4-research-panel-2015.json', 'scripts/research/v4-research-holdout-2018.json', finalHoldoutPath, diagnosticPath]
const panelPath = option('panel', panelPaths[0])
const holdoutPath = option('holdout', finalHoldoutPath)
const factsDir = option('facts-dir', 'tmp-historical-facts')
const finalFactsDir = 'tmp-final-holdout-facts'
const diagnosticFactsDir = 'tmp-diagnostic-2016-facts'
const out = option('out', 'public/research/v4-research-data-audit.json')
const check = args.includes('--check')
const issues = []
let sourceFactsArchive = null
try {
  const archive = verifySourceFactsArchive()
  sourceFactsArchive = { ...archive, manifestSha256: hash(readFileSync(resolve(root, 'scripts/research/v4-source-facts/manifest.json'))) }
} catch (error) {
  issue('V4_RESEARCH_DATA_LINEAGE_MISSING', 'scripts/research/v4-source-facts/manifest.json', error.message)
}
const issue = (code, path, message) => issues.push({ code, path, message })
const readJson = (path) => JSON.parse(readFileSync(resolve(root, path), 'utf8'))
const date = (value) => typeof value === 'string' ? value.slice(0, 10) : null
const panels = []
for (const path of [...new Set([...panelPaths, panelPath, holdoutPath])]) {
  const panel = readJson(path)
  const panelFactsDir = path === finalHoldoutPath ? finalFactsDir : path === diagnosticPath ? diagnosticFactsDir : factsDir
  const marketPath = path === finalHoldoutPath
    ? 'scripts/research/v4-evidence/final-holdout-decision-market-inputs.json'
    : path === diagnosticPath ? 'scripts/research/v4-evidence/diagnostic-decision-market-inputs.json'
      : 'scripts/research/v4-evidence/decision-market-inputs.json'
  const marketInputsSha256 = hash(readFileSync(resolve(root, marketPath)))
  const contract = validateV4ResearchPanel(panel)
  if (!contract.valid) for (const row of contract.issues) issue(row.code, `${path}:${row.path}`, row.message)
  let factRows = 0
  for (const company of panel.companies ?? []) {
    const file = `${panelFactsDir}/${company.cik}.json`
    if (!existsSync(resolve(root, file))) {
      issue('V4_RESEARCH_DATA_LINEAGE_MISSING', `${path}:${company.ticker}`, 'Source facts file is missing')
      continue
    }
    const bytes = readFileSync(resolve(root, file))
    if (hash(bytes) !== company.factsSha256) issue('V4_RESEARCH_DATA_LINEAGE_MISSING', `${path}:${company.ticker}`, 'Source facts hash does not match panel lineage')
    const facts = JSON.parse(bytes)
    const accessions = new Set(Object.values(facts.facts ?? {}).flatMap((taxonomy) =>
      Object.values(taxonomy).flatMap((concept) => Object.values(concept.units ?? {}).flat()
        .map((row) => row.accn?.replaceAll('-', '')))))
    factRows += accessions.size
    const rowSets = [company.epsSeries, company.baseYears, company.revenueChecks, company.observations, company.epsObservations, company.outcomeAudit]
    for (const rows of rowSets) for (const row of rows ?? []) {
      const accession = row.source?.match(/data\/\d+\/([^/]+)\//)?.[1]
      if (accession && !accessions.has(accession)) issue('V4_RESEARCH_DATA_LINEAGE_MISSING', `${path}:${company.ticker}:${row.fy}`, 'Fact source accession is absent from source Company Facts')
    }
    for (const row of company.v3Forecasts ?? []) {
      if (date(row.decisionAt) > date(panel.asOf)) issue('V4_RESEARCH_FACT_NOT_PIT', `${path}:${company.ticker}:v3:${row.fy}`, 'v3 replay decision follows panel asOf')
      if (row.policyVersion !== 'v3') issue('V4_RESEARCH_DATA_LINEAGE_MISSING', `${path}:${company.ticker}:v3:${row.fy}`, 'v3 forecast policy lineage is missing')
      if (row.marketInputsSha256 !== marketInputsSha256) issue('V4_RESEARCH_DATA_LINEAGE_MISSING', `${path}:${company.ticker}:v3:${row.fy}`, 'Decision-date market input hash does not match frozen evidence')
    }
  }
  const coverage = contract.valid ? buildV4ResearchTrainingRows(panel).coverage : null
  const role = path === finalHoldoutPath ? 'final-holdout-unsealed' : path === diagnosticPath ? 'independent-diagnostic' : path === panelPaths[1] ? 'diagnostic-not-final-holdout' : 'development'
  panels.push({ path, asOf: panel.asOf, role, valid: contract.valid, companies: panel.companies?.length ?? 0,
    eligible: (panel.companies ?? []).filter((company) => company.status === 'eligible').length,
    refused: (panel.companies ?? []).filter((company) => company.status === 'refused').length,
    sourceAccessions: factRows, universeHash: panel.universeHash, coverage })
}

const manifest = readJson('scripts/research/v4-evidence/manifest.json')
for (const item of manifest.files) {
  const file = resolve(root, item.file)
  if (!existsSync(file)) issue('V4_RESEARCH_DATA_LINEAGE_MISSING', item.file, 'Archived membership or lifecycle evidence is missing')
  else if (hash(readFileSync(file)) !== item.sha256) issue('V4_RESEARCH_DATA_LINEAGE_MISSING', item.file, 'Archived evidence hash does not match manifest')
}
const budget = readJson('scripts/research/v4-research-risk-budget.json')
if (budget.protocolHash !== v4ResearchProtocolHash()) issue('V4_RESEARCH_RISK_BUDGET_MISSING', 'riskBudget.protocolHash', 'Risk budget is not bound to the current protocol')
const holdout = panels.find((panel) => panel.path === holdoutPath)
const holdoutPanel = holdout ? readJson(holdout.path) : null
if (budget.finalHoldout?.sealed === true) {
  if (!holdout || budget.finalHoldout.universeHash !== holdoutPanel?.universe?.selectionUniverseHash || budget.finalHoldout.source !== holdout.path || budget.finalHoldout.panelSha256 !== canonicalV4ResearchPanelHash(holdoutPanel)) {
    issue('V4_RESEARCH_HOLDOUT_NOT_SCORED', 'riskBudget.finalHoldout', 'Risk budget does not identify the audited holdout selection and canonical panel')
  }
}
if (holdoutPanel) {
  const lifecycle = readJson('scripts/research/v4-final-holdout-lifecycle-2016.json')
  const selected = new Set(holdoutPanel.companies.map((company) => Number(company.cik)))
  if (lifecycle.issuers.length !== selected.size || lifecycle.issuers.some((row) => !selected.has(Number(row.cik)))) {
    issue('V4_RESEARCH_DATA_LINEAGE_MISSING', 'finalHoldout.lifecycle', 'Lifecycle inventory must cover every selected issuer exactly once')
  }
  if (holdoutPanel.companies.some((company) => !company.corporateActionAttribution || company.corporateActionAttribution.sha256 !== hash(readFileSync(resolve(root, 'scripts/research/v4-final-holdout-lifecycle-2016.json'))))) {
    issue('V4_RESEARCH_DATA_LINEAGE_MISSING', 'finalHoldout.corporateActionAttribution', 'Every issuer must bind the frozen lifecycle inventory')
  }
}
const issueCounts = {}
for (const row of issues) issueCounts[row.code] = (issueCounts[row.code] ?? 0) + 1
const report = {
  schemaVersion: 1,
  kind: 'v4-research-pit-data-audit',
  policyVersion: V4_RESEARCH_PROTOCOL.version,
  protocolHash: v4ResearchProtocolHash(),
  promoted: false,
  input: { panel: panelPath, holdout: holdoutPath, factsDir, finalHoldoutFactsDir: finalFactsDir, diagnosticFactsDir },
  valid: issues.length === 0,
  panels,
  evidenceFiles: manifest.files.length,
  sourceFactsArchive,
  issueCounts,
  issues: issues.slice(0, 50),
  methodology: 'Audit frozen membership evidence, versioned raw Company Facts archives, source-fact hashes, row-level accession lineage, input/outcome dates, genuine v3 replay lineage, and protocol-bound holdout identity. Future outcome facts are not misclassified as entry inputs.',
}
const body = `${JSON.stringify(report, null, 2)}\n`
if (check) {
  if (readFileSync(resolve(root, out), 'utf8') !== body) throw Error('V4 research data audit differs from committed research artifact')
} else writeFileSync(resolve(root, out), body)
console.log(JSON.stringify({ valid: report.valid, panels: panels.map((panel) => ({ path: panel.path, valid: panel.valid, companies: panel.companies, eligible: panel.eligible, refused: panel.refused, coverage: panel.coverage && { forecasts: panel.coverage.forecasts, published: panel.coverage.published, cashRows: panel.coverage.cashRows, pairedCashRows: panel.coverage.pairedCashRows, quoteMissing: panel.coverage.quoteMissing, fallbacks: panel.coverage.fallbacks } })), evidenceFiles: report.evidenceFiles, sourceFactsArchive, issues: issues.length, out }, null, 2))
if (!check && !report.valid) process.exitCode = 1
