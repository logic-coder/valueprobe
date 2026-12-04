import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { traceEntryClaim } from './v4-entry-claim-events.mjs'
import { CONTINUATION_CANDIDATE } from './v4-continuation-policy.mjs'

const inputSha256 = {}
function read (name) {
  const bytes = readFileSync(new URL(`./v4-evidence/${name}.json`, import.meta.url))
  inputSha256[name] = createHash('sha256').update(bytes).digest('hex')
  return JSON.parse(bytes)
}
const cohorts = ['select-sector-expanded-entry-replay-2015', 'select-sector-supplemental-entry-replay-2015', 'midcap-400-entry-replay-2013']
const entries = new Map(cohorts.flatMap((name) => {
  const report = read(name)
  assert.deepEqual(report.candidate, CONTINUATION_CANDIDATE)
  return report.issuers.filter((row) => row.signals).map((row) => [row.cik, { ...row, decisionAt: report.decisionAt }])
}))
function context (cik, ticker) {
  const entry = entries.get(cik)
  assert.equal(entry.ticker, ticker)
  assert.ok(entry.signals.v3 && entry.signals[CONTINUATION_CANDIDATE.id])
  const date = new Date(`${entry.decisionAt}T00:00:00Z`)
  date.setUTCFullYear(date.getUTCFullYear() + 10)
  return { cik, ticker, decisionAt: entry.decisionAt, anniversary: date.toISOString().slice(0, 10),
    priceUSD: entry.price, v3: entry.forecast.v3, candidate: entry.forecast[CONTINUATION_CANDIDATE.id], signals: entry.signals,
    discountRatePct: entry.forecast.kernel.discountRatePct }
}
const cancel = (id, cik, effectiveAt, source) => ({ id, cik, effectiveAt, source, kind: 'extinguishment',
  terms: [{ id: 'none', cashUSD: 0, successors: [] }] })
const follow = ({ cik, decisionAt, discountRatePct }, through, events) => traceEntryClaim({ cik, entryAt: decisionAt, through, discountRatePct, events })[0]

const arch = context(1037676, 'ACI')
const archPlan = cancel('arch-plan-class-1g', arch.cik, '2016-10-05', 'https://www.sec.gov/Archives/edgar/data/1037676/000110465916144709/a16-18078_2ex2d1.htm')
const archEvents = follow(arch, arch.anniversary, [archPlan])
assert.deepEqual(archEvents.sharesAfterReviewedEvents, [])
const archAnnual = [
  { fiscalYear: 2013, amountUSD: 0.12, sharesPerEntryShare: 1, source: 'https://www.sec.gov/Archives/edgar/data/1037676/000104746914001604/a2218540z10-k.htm' },
  { fiscalYear: 2014, amountUSD: 0.10, sharesPerEntryShare: 0.1, source: 'https://www.sec.gov/Archives/edgar/data/1037676/000110465916105176/a15-23239_210k.htm' },
  { fiscalYear: 2015, amountUSD: 0, sharesPerEntryShare: 0.1, source: 'https://www.sec.gov/Archives/edgar/data/1037676/000110465916105176/a15-23239_210k.htm' },
]
const archCashUpper = Number(archAnnual.reduce((sum, row) => sum + row.amountUSD * row.sharesPerEntryShare, 0).toFixed(6))

const denbury = context(945764, 'DNR')
const seriesB = {
  source: 'https://www.sec.gov/Archives/edgar/data/945764/000094576420000137/den-20200918x8kemergen.htm',
  effectiveAt: '2020-09-18', warrantsPerCancelledCommon: 0.00259485, strikeUSD: 35.41,
  expiresAt: '2023-09-18', expirySource: 'https://www.sec.gov/Archives/edgar/data/945764/000094576423000167/den-20230930.htm',
  strikeSource: 'https://www.sec.gov/Archives/edgar/data/945764/000119312523247519/d537588ddefm14a.htm',
}
const exxon = { effectiveAt: '2023-11-02', sharesPerNewDenburyCommon: 0.84,
  source: 'https://www.sec.gov/Archives/edgar/data/945764/000094576423000140/den-20231102.htm' }
assert.ok(seriesB.effectiveAt < seriesB.expiresAt && seriesB.expiresAt < exxon.effectiveAt && exxon.effectiveAt < denbury.anniversary)
const cashlessExample = { warrants: 1041, newShares: 628,
  source: 'https://www.sec.gov/Archives/edgar/data/945764/000094576423000116/xslF345X05/wf-form4_169291181035931.xml' }
const grossShares = seriesB.warrantsPerCancelledCommon * exxon.sharesPerNewDenburyCommon

const diamond = context(949039, 'DO')
const emergenceWarrants = { effectiveAt: '2021-04-23', aggregate: 7_526_894, initialStrikeUSD: 29.22,
  source: 'https://www.sec.gov/Archives/edgar/data/949039/000119312521196262/d180977ds1.htm',
  strikeSource: 'https://www.sec.gov/Archives/edgar/data/949039/000095017024022282/do-20231231.htm' }
const noble = { effectiveAt: '2024-09-04', cashPerNewDiamondCommonUSD: 5.65, nobleSharesPerNewDiamondCommon: 0.2316,
  lastExerciseAt: '2024-12-03', source: 'https://www.sec.gov/Archives/edgar/data/949039/000119312524212705/d886651dex101.htm',
  expirySource: 'https://www.sec.gov/Archives/edgar/data/1895262/000162828025006184/ne-20241231.htm' }
assert.ok(emergenceWarrants.effectiveAt < noble.effectiveAt && noble.effectiveAt < noble.lastExerciseAt && noble.lastExerciseAt < diamond.anniversary)

const endo = context(1100962, 'ENDP')
const endoExchange = { id: 'endo-holding-reorganization', kind: 'exchange', cik: endo.cik, effectiveAt: '2014-02-28',
  source: 'https://www.sec.gov/Archives/edgar/data/1593034/000159303414000034/R11.htm',
  terms: [{ id: 'ordinary', cashUSD: 0, successors: [{ cik: 1593034, ticker: 'ENDP', shares: 1 }] }] }
const endoCancellation = cancel('endo-plan', 1593034, '2024-04-23', 'https://www.sec.gov/Archives/edgar/data/2008861/000200886125000007/ndoi-20241231.htm')
const endoStates = [endo.anniversary, endoCancellation.effectiveAt].map((through) => ({ through,
  ...follow(endo, through, [endoExchange, endoCancellation]) }))
assert.deepEqual(endoStates.map(({ sharesAfterReviewedEvents }) => sharesAfterReviewedEvents), [[{ cik: 1593034, shares: 1 }], []])

const report = { schemaVersion: 1, role: 'reviewed-distressed-shareholder-claims-separate-from-operating-cash-validation',
  inputSha256, scoredIssuers: 0, cases: [
    { ...arch, status: 'common-stock-extinguished-before-anniversary', archPlan,
      closingSource: 'https://www.sec.gov/Archives/edgar/data/1037676/000110465916149399/a16-19353_38k.htm',
      reverseSplitSource: 'https://www.sec.gov/Archives/edgar/data/1037676/000110465915055585/a15-16252_18k.htm',
      archAnnual, roundLotGrossCashPerEntryShareUpperUSD: archCashUpper, coveredByThisCashUpper: archCashUpper >= arch.priceUSD,
      basis: 'Continuous holder in multiples of ten original shares. Annual dividends include all of the entry fiscal year as an upper limit. No fractional cash or stock sales.', archEvents },
    { ...denbury, status: 'exercise-dependent-successor-claim', seriesB, exxon, cashlessExample,
      grossExxonSharesPerCancelledCommonIfExercisedBeforeExpiry: grossShares,
      exerciseCashPerCancelledCommonUSD: seriesB.warrantsPerCancelledCommon * seriesB.strikeUSD,
      exxonSharesPerCancelledCommonAtObservedCashlessFraction: grossShares * cashlessExample.newShares / cashlessExample.warrants,
      warrantsRemainingIfUnexercisedAtAnniversary: 0 },
    { ...diamond, status: 'exercise-dependent-successor-claim', emergenceWarrants, noble,
      nobleSharePriceToCoverInitialStrikeUSD: (emergenceWarrants.initialStrikeUSD - noble.cashPerNewDiamondCommonUSD) / noble.nobleSharesPerNewDiamondCommon,
      warrantsRemainingIfUnexercisedAtAnniversary: 0 },
    { ...endo, status: 'common-stock-extinguished-after-anniversary', endoExchange, endoCancellation, endoStates },
  ] }
const file = new URL('./v4-evidence/distressed-shareholder-claims-2013-2015.json', import.meta.url)
const body = `${JSON.stringify(report, null, 2)}\n`
if (process.argv.includes('--check')) assert.equal(readFileSync(file, 'utf8'), body)
else {
  const temporary = new URL(`${file.href}.tmp`)
  writeFileSync(temporary, body)
  renameSync(temporary, file)
}
console.log(JSON.stringify(report.cases.map(({ ticker, status, priceUSD, v3, candidate }) => ({ ticker, status, priceUSD, v3, candidate })), null, 2))
