import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'

// The 2015 release sample is frozen evidence from 2026-12-13. Its candidate
// binding is the then-current v4-shadow-12 policy, not whichever policy the
// working tree runs today. Keep these frozen so later policy changes do not
// rewrite a sample that was sealed before outcomes.
const FROZEN_RELEASE_SAMPLE_POLICY_VERSION = 'v4-shadow-12'
const FROZEN_RELEASE_SAMPLE_POLICY_SHA256 = 'bfd058cfcdb72883f7ce297910c5657b0a52046020f73c197431fffde7accda5'

const root = 'scripts/research/v4-evidence/'
const registrationPath = 'scripts/research/v4-release-roster-registration-2015.json'
const hashes = {}
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')
function read (path) {
  const bytes = readFileSync(path)
  hashes[path] = sha256(bytes)
  return JSON.parse(bytes)
}
const registration = read(registrationPath)
const roster = read('scripts/research/' + registration.rosterFile)
const identity = read(root + 'spdr-russell-1000-identity-leads-2015.json')
const close = read(root + 'spdr-russell-1000-close-leads-2015.json')
const covers = read(root + 'spdr-russell-1000-entry-covers-2015.json')
const ownership = read(root + 'spdr-russell-1000-post-roster-ownership-2015.json')
const sic = read(root + 'spdr-russell-1000-entry-sic-2015.json')
const actionIndex = read(root + 'spdr-russell-1000-entry-action-index-2015.json')
const reviews = read(root + 'spdr-russell-1000-entry-action-reviews-2015.json')

// The member list may only rest on evidence recorded before any outcome is opened.
assert.equal(registration.status, 'source-roster-frozen-before-company-outcomes')
assert.equal(registration.decisionGate.panelSealed, false)
assert.equal(registration.decisionGate.scored, false)
assert.equal(identity.registrationSha256, hashes[registrationPath])
assert.equal(registration.rosterSha256, hashes['scripts/research/' + registration.rosterFile])
assert.equal(roster.rows.length, 1031)
assert.equal(identity.rows.length, 1031)
assert.deepEqual(identity.counts, {
  'conflicting-periodic-filing-names': 5, 'conflicting-primary-symbols': 3,
  'insufficient-share-class-filing-evidence': 74, 'multiple-roster-lines-for-issuer': 6,
  'no-contemporaneous-symbol-evidence': 36, 'no-periodic-filing-name-match': 50,
  'previous-roster-or-related-issuer': 644, 'primary-symbol-and-class-lead': 213
})
assert.equal(identity.sampleSealed, false)
assert.equal(identity.scoredIssuers, 0)
for (const [name, artifact] of [['close-leads', close], ['entry-covers', covers], ['ownership', ownership], ['entry-sic', sic], ['action-index', actionIndex]]) {
  assert.equal(artifact.decisionAt, registration.decisionAt, name)
  if ('scoredIssuers' in artifact) assert.equal(artifact.scoredIssuers, 0, name)
  if (artifact.inputSha256?.['spdr-russell-1000-identity-leads-2015.json']) assert.equal(artifact.inputSha256['spdr-russell-1000-identity-leads-2015.json'], hashes[root + 'spdr-russell-1000-identity-leads-2015.json'], name)
}
for (const artifact of [close, covers]) {
  assert.equal(artifact.inputSha256[registrationPath.replace('scripts/research/', '')], hashes[registrationPath])
  assert.equal(artifact.inputSha256[registration.rosterFile.replace('v4-evidence/', '')], hashes['scripts/research/' + registration.rosterFile])
}
assert.equal(actionIndex.inputSha256['spdr-russell-1000-entry-action-reviews-2015.json'], hashes[root + 'spdr-russell-1000-entry-action-reviews-2015.json'])
assert.equal(close.rows.length, 213)
assert.equal(covers.securities.length, 213)
assert.equal(ownership.rows.length, 213)
assert.equal(sic.rows.length, 213)

const leads = identity.rows.filter(row => row[1] === 'primary-symbol-and-class-lead')
const leadLines = new Set(leads.map(row => row[0]))
assert.equal(leadLines.size, 213)
const byLine = new Map(roster.rows.map((row, index) => [index + 1, row]))
const byLead = (rows, key = 'rosterLine') => new Map(rows.map(row => [row[key], row]))
const closeByLine = byLead(close.rows, 0)
const coverByLine = byLead(covers.securities)
const ownershipByLine = byLead(ownership.rows)
assert.deepEqual(new Set(closeByLine.keys()), leadLines)
assert.deepEqual(new Set(coverByLine.keys()), leadLines)
assert.deepEqual(new Set(ownershipByLine.keys()), leadLines)
assert.deepEqual(new Set(sic.rows.map(row => row.cik)), new Set(leads.map(row => row[2][0])))
const reviewByCik = new Map(reviews.events.map(event => [event.cik, event]))
assert.equal(reviews.events.length, 6)
assert.equal(reviews.events.filter(event => event.kind === 'common-claim-terminated-before-entry').length, 2)
assert.equal(actionIndex.inputSha256['spdr-russell-1000-entry-action-reviews-2015.json'], hashes[root + 'spdr-russell-1000-entry-action-reviews-2015.json'])

const counts = {}
const rows = identity.rows.map(([line, status, ciks, , symbol]) => {
  assert.ok(byLine.has(line))
  const cik = ciks.length === 1 ? ciks[0] : null
  if (status !== 'primary-symbol-and-class-lead') {
    counts[status] = (counts[status] ?? 0) + 1
    return { rosterLine: line, cik, ticker: null, decision: 'excluded', reason: status }
  }
  const closeRow = closeByLine.get(line)
  const cover = coverByLine.get(line)
  const held = ownershipByLine.get(line)
  const industry = sic.rows.find(row => row.cik === cik)
  assert.ok(industry)
  assert.equal(closeRow[1], cik)
  assert.equal(closeRow[2], symbol)
  assert.equal(cover.cik, cik)
  assert.equal(cover.ticker, symbol)
  assert.equal(held.cik, cik)
  assert.equal(held.ticker, symbol)
  assert.equal(industry.cik, cik)
  assert.equal(industry.ticker, symbol)
  const review = reviewByCik.get(cik) ?? null
  if (review) assert.equal(review.symbol, symbol)
  const evidence = { close: closeRow[3], cover: cover.status, ownership: held.status, sic: industry.sic ?? null, action: review?.kind ?? null }
  const excluded = review?.kind === 'common-claim-terminated-before-entry'
  counts[excluded ? 'common-claim-terminated-before-entry' : 'member'] = (counts[excluded ? 'common-claim-terminated-before-entry' : 'member'] ?? 0) + 1
  return { rosterLine: line, cik, ticker: symbol, decision: excluded ? 'excluded' : 'member', reason: excluded ? review.kind : status, evidence }
})
assert.equal(rows.length, 1031)
assert.equal(counts.member, 211)
assert.equal(counts['common-claim-terminated-before-entry'], 2)
assert.equal(Object.values(counts).reduce((sum, value) => sum + value, 0), 1031)
const members = rows.filter(row => row.decision === 'member')
assert.equal(new Set(members.map(row => row.cik)).size, members.length)
assert.equal(members.filter(row => row.evidence.close === 'both-close-values-match').length, 160)
assert.equal(members.filter(row => row.evidence.cover === 'ordinary-listing-verified').length, 184)
assert.equal(members.filter(row => row.evidence.ownership === 'two-filing-symbol-and-class-corroborated').length, 165)

const inputSha256 = Object.fromEntries(Object.entries(hashes).map(([path, hash]) => [path.replace('scripts/research/', ''), hash]))
const report = {
  schemaVersion: 1,
  role: 'russell-1000-release-sample-frozen-before-outcomes',
  registeredAt: registration.registeredAt,
  frozenAt: '2026-12-13',
  decisionAt: registration.decisionAt,
  fund: registration.fund,
  candidate: { policyVersion: FROZEN_RELEASE_SAMPLE_POLICY_VERSION, policySha256: FROZEN_RELEASE_SAMPLE_POLICY_SHA256 },
  rosterSha256: registration.rosterSha256,
  inputSha256,
  columns: ['rosterLine', 'cik', 'ticker', 'decision', 'reason', 'evidence'],
  counts,
  sampleSealed: true,
  scoredIssuers: 0,
  rows
}
const output = root + 'spdr-russell-1000-release-sample-2015.json'
const body = JSON.stringify(report, null, 2) + '\n'
if (process.argv.includes('--check')) assert.equal(readFileSync(output, 'utf8'), body)
else writeFileSync(output, body)
console.log(JSON.stringify(counts, null, 2))
