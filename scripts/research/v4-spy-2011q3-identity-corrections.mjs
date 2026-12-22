import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { auditCohort } from './v4-security-identity.mjs'

// Six rows from the 2011-11-30 settlement extract need a dated identity
// correction. Four are a different security/ticker quoted for the right
// issuer. Two are only truncated settlement descriptions.
const fixes = [
  { settlementTicker: 'PFH', settlementCusip: '126797208', correctTicker: 'PRU', correctCik: 1137774, correctCusip: '744320102', kind: 'replace-quote', reason: 'CORP ASSET CABCO 7.62% 3/01/97 is not Prudential common; the same archive has PRU ordinary common.' },
  { settlementTicker: 'BNY', settlementCusip: '09248L106', correctTicker: 'BK', correctCik: 1390777, correctCusip: '064058100', kind: 'replace-quote', reason: 'BLACKROCK NEW YORK MUNICIPAL I is not Bank of New York Mellon common; the same archive has BK ordinary common.' },
  { settlementTicker: 'BKR', settlementCusip: '057149106', correctTicker: 'BHI', correctCik: 808362, correctCusip: '057224107', kind: 'replace-quote+correct-cik', reason: 'BAKER MICHAEL CORP is not Baker Hughes; the same archive has BHI ordinary common. CIK 808362 is the Baker Hughes entity used in the prior cross-cohort identity replay, not current Baker Hughes Co CIK 1701605.' },
  { settlementTicker: 'AVGO', settlementCusip: 'Y0486S104', correctTicker: 'BRCM', correctCik: 1054374, correctCusip: '111320107', kind: 'replace-quote+correct-cik', reason: 'AVAGO TECH LTD is not the held Broadcom Corp.; the same archive has BRCM ordinary common. CIK 1054374 is the historical Broadcom Corp entity used in the prior cross-cohort identity replay, not current Broadcom Inc. CIK 1730168.' },
  { settlementTicker: 'CEG', settlementCusip: '210371100', correctTicker: 'CEG', correctCik: 1868275, correctCusip: '210371100', kind: 'confirm-same-quote', reason: 'The truncated settlement description is the issuer already led by CIK 1868275; the CUSIP and archive row name agree.' },
  { settlementTicker: 'FIS', settlementCusip: '31620M106', correctTicker: 'FIS', correctCik: 1136893, correctCusip: '31620M106', kind: 'confirm-same-quote', reason: 'The truncated settlement description is the issuer already led by CIK 1136893; the CUSIP and archive row name agree.' },
]

const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'))
const sha = (p) => createHash('sha256').update(fs.readFileSync(p)).digest('hex')
const quotesPath = 'scripts/research/v4-evidence/spy-500-2011q3-quote-evidence.json'
const leadsPath = 'scripts/research/v4-evidence/spy-500-2011q3-identity-leads.json'
const quotes = read(quotesPath)
const leads = read(leadsPath)
const archive = 'tmp-cnsfails201111b.zip'
const archiveSha = sha(archive)
if (archiveSha !== quotes.source.sha256) throw Error('settlement archive hash changed')
const pycode = "import zipfile,csv,io,json; z=zipfile.ZipFile('" + archive + "'); f=io.TextIOWrapper(z.open(z.namelist()[0]),encoding='utf-8-sig',errors='replace',newline=''); rdr=csv.DictReader(f,delimiter='|'); out=[r for r in rdr if r['SETTLEMENT DATE']=='20111130']; print(json.dumps(out))"
const archiveRows = JSON.parse(execFileSync('python', ['-c', pycode], { maxBuffer: 1024 * 1024 * 200 }).toString())
const byKey = new Map(archiveRows.map((r) => [String(r.SYMBOL || '').trim().toUpperCase() + '|' + String(r.CUSIP || '').trim(), r]))

const correctedQuotes = quotes.securities.map((row) => ({ ...row }))
const correctedLeads = structuredClone(leads)
const corrections = []
for (const fix of fixes) {
  const index = correctedQuotes.findIndex((r) => r.ticker === fix.settlementTicker && r.cusip === fix.settlementCusip)
  if (index < 0) throw Error('flagged quote not found: ' + fix.settlementTicker)
  const old = correctedQuotes[index]
  const raw = byKey.get(fix.correctTicker + '|' + fix.correctCusip)
  if (!raw || !raw.PRICE || raw.PRICE.trim() === '.' || raw.PRICE.trim() === '') throw Error('same-day corrected ordinary row not found: ' + fix.correctTicker)
  const newQuote = {
    cik: fix.correctCik,
    ticker: fix.correctTicker,
    previousCloseUSD: Number(raw.PRICE),
    settlementDate: raw['SETTLEMENT DATE'],
    cusip: raw.CUSIP.trim(),
    description: raw.DESCRIPTION,
    archive: 'cnsfails201111b.zip',
    correctedFrom: { cik: old.cik, ticker: old.ticker, cusip: old.cusip, description: old.description, previousCloseUSD: old.previousCloseUSD },
    correction: fix.kind,
  }
  if (fix.kind === 'confirm-same-quote') {
    for (const key of ['cik', 'ticker', 'cusip', 'previousCloseUSD']) if (newQuote[key] !== old[key]) throw Error('unexpected changed quote field for ' + fix.settlementTicker + ': ' + key)
  }
  correctedQuotes[index] = newQuote
  const candidateLeads = correctedLeads.rows.filter((r) => Number(r.cik) === Number(old.cik) && r.securityName)
  if (candidateLeads.length !== 1) throw Error('identity lead ambiguous/missing for ' + fix.settlementTicker + ': ' + candidateLeads.length)
  const lead = candidateLeads[0]
  lead.correctedFromCik = lead.cik
  lead.cik = fix.correctCik
  corrections.push({
    settlementTicker: old.ticker,
    settlementCusip: old.cusip,
    leadCik: old.cik,
    holdingName: lead.securityName,
    observedDescription: old.description,
    observedPreviousCloseUSD: old.previousCloseUSD,
    status: 'verified-common',
    kind: fix.kind,
    reason: fix.reason,
    correctSecurity: { cik: fix.correctCik, ticker: fix.correctTicker, cusip: fix.correctCusip, description: raw.DESCRIPTION, previousCloseUSD: Number(raw.PRICE), settlementDate: raw['SETTLEMENT DATE'] },
    evidence: [
      { file: quotesPath, sha256: sha(quotesPath) },
      { file: leadsPath, sha256: sha(leadsPath) },
      { file: 'scripts/research/v4-evidence/v44-identity-missing-cik-replay-2026-12-21.json', sha256: sha('scripts/research/v4-evidence/v44-identity-missing-cik-replay-2026-12-21.json') },
      { file: 'scripts/research/v4-evidence/sec-company-tickers-exchange-2026-12-18.json', sha256: sha('scripts/research/v4-evidence/sec-company-tickers-exchange-2026-12-18.json') },
    ],
  })
}

const before = auditCohort({ leads, evidence: quotes })
const after = auditCohort({ leads: correctedLeads, evidence: { ...quotes, securities: correctedQuotes }, corrections })
if (after.counts['verified-common'] !== correctedQuotes.length) throw Error('corrected quote rows not all verified: ' + JSON.stringify(after.counts))

const outCorrections = {
  schemaVersion: 1,
  role: 'spy-500-2011q3-settlement-identity-corrections',
  observedAt: '2026-12-22',
  decisionAt: '2011-11-29',
  settlementDate: '20111130',
  status: 'six-flagged-settlement-identities-resolved-from-same-day-archive',
  archive: { file: archive, sha256: archiveSha },
  principle: 'Use the archived same-day ordinary security row for that issuer. Do not use a price from a preferred, fund or different issuer. Two lead CIK numbers are corrected to the historical operating company used by the earlier cross-cohort replay.',
  beforeCounts: before.counts,
  afterCounts: after.counts,
  corrections,
  notes: ['Raw evidence files are unchanged. Corrected quote and lead files are separate, hash-bound derivatives of them.', 'The 261 identity-unresolved and 6 quote-not-found holding lines are retained; no missing row was imputed.'],
}
fs.writeFileSync('scripts/research/v4-evidence/spy-500-2011q3-identity-corrections.json', JSON.stringify(outCorrections, null, 2) + '\n')

const outQuotes = {
  ...quotes,
  role: 'spy-500-2011q3-entry-quote-evidence-identity-corrected',
  correctionFile: 'scripts/research/v4-evidence/spy-500-2011q3-identity-corrections.json',
  correctionsApplied: corrections.length,
  counts: { ...quotes.counts, matchedQuotes: correctedQuotes.length },
  securities: correctedQuotes,
}
fs.writeFileSync('scripts/research/v4-evidence/spy-500-2011q3-quote-evidence-corrected.json', JSON.stringify(outQuotes, null, 2) + '\n')

const outLeads = { ...correctedLeads, role: 'spy-500-2011q3-identity-leads-identity-corrected', correctionFile: 'scripts/research/v4-evidence/spy-500-2011q3-identity-corrections.json', correctionsApplied: corrections.filter((c) => c.kind.includes('correct-cik')).length }
fs.writeFileSync('scripts/research/v4-evidence/spy-500-2011q3-identity-leads-corrected.json', JSON.stringify(outLeads) + '\n')

console.log(JSON.stringify({ before: before.counts, after: after.counts, corrected: corrections.map((x) => [x.settlementTicker, x.correctSecurity.ticker, x.correctSecurity.previousCloseUSD]) }, null, 2))
