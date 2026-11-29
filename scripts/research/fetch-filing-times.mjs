import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { basename, relative, resolve } from 'node:path'
import { gzipSync, gunzipSync } from 'node:zlib'

const root = process.cwd()
const evidenceDir = resolve(root, 'scripts/research/v4-evidence')
const archiveDir = resolve(evidenceDir, 'submissions')
const indexPath = resolve(evidenceDir, 'filing-times.json')
const sourceBase = 'https://data.sec.gov/submissions/'
const membershipAccessions = [
  '0000950123-10-117744', '0000950123-11-103653', '0001193125-12-518282',
  '0001193125-13-486376', '0001193125-14-456559', '0001193125-15-412510',
  '0001193125-16-794541', '0001193125-17-371615', '0001193125-18-351994',
]
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')
const cikUrl = (cik) => `${sourceBase}CIK${String(cik).padStart(10, '0')}.json`
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'))

function neededFilings () {
  const needed = new Map([[1041130, new Set(membershipAccessions)]])
  for (const directory of ['tmp-historical-facts', 'tmp-final-holdout-facts', 'tmp-diagnostic-2016-facts']) {
    for (const file of readdirSync(resolve(root, directory)).filter((name) => name.endsWith('.json'))) {
      const cik = Number(file.slice(0, -5))
      const raw = readJson(resolve(root, directory, file))
      const accessions = needed.get(cik) ?? new Set()
      for (const taxonomy of Object.values(raw.facts ?? {})) {
        for (const concept of Object.values(taxonomy ?? {})) {
          for (const rows of Object.values(concept?.units ?? {})) {
            for (const fact of rows ?? []) if (fact.form === '10-K' && fact.accn) accessions.add(fact.accn)
          }
        }
      }
      needed.set(cik, accessions)
    }
  }
  return needed
}

function filingArrays (payload) {
  const recent = payload?.filings?.recent ?? payload
  return Array.isArray(recent?.accessionNumber) ? recent : null
}

function recentFilings (payload) {
  const recent = filingArrays(payload)
  if (!recent) return []
  return recent.accessionNumber.map((accessionNumber, index) => ({
    accession: accessionNumber,
    filingDate: recent.filingDate[index],
    reportDate: recent.reportDate[index],
    acceptanceDateTime: recent.acceptanceDateTime[index],
    form: recent.form[index],
    primaryDocument: recent.primaryDocument[index],
  }))
}

function infoValue (html, label) {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return html.match(new RegExp(`<div class="infoHead">${escaped}</div>\\s*<div class="info">([^<]+)</div>`, 'i'))?.[1]?.trim() ?? null
}

function indexFilings (html) {
  const filingDate = infoValue(html, 'Filing Date')
  const accepted = infoValue(html, 'Accepted')
  const reportDate = infoValue(html, 'Period of Report')
  const form = html.match(/<div class="formContent">[\s\S]*?<strong>Form ([^<]+)<\/strong>/i)?.[1]?.trim()
  const accession = html.match(/SEC<\/acronym> Accession <acronym[^>]*>No\.<\/acronym><\/strong>\s*([\d-]+)/i)?.[1]
  if (!accession || !filingDate || !accepted || !form) throw Error('SEC filing index fields are incomplete')
  let utc = Date.parse(`${accepted.replace(' ', 'T')}Z`)
  const formatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = Object.fromEntries(formatter.formatToParts(new Date(utc)).map((part) => [part.type, part.value]))
    const local = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second))
    utc += local - utc
  }
  return [{
    accession,
    filingDate,
    reportDate,
    acceptanceDateTime: new Date(utc).toISOString().replace('.000Z', 'Z'),
    acceptanceTimeZone: 'America/New_York',
    form,
    primaryDocument: null,
  }]
}

async function fetchFilingIndex (url, archive) {
  const response = await fetch(url, { headers: { 'User-Agent': 'ValueProbe research contact logic-coder' }, signal: AbortSignal.timeout(30000) })
  if (!response.ok) throw Error(`${response.status} ${url}`)
  const bytes = Buffer.from(await response.arrayBuffer())
  const compressed = gzipSync(bytes, { level: 9 })
  if (existsSync(archive) && readFileSync(archive).equals(compressed)) return bytes
  writeFileSync(archive, compressed)
  return bytes
}

async function fetchArchive (url, archive) {
  const response = await fetch(url, { headers: { 'User-Agent': 'ValueProbe research contact logic-coder' }, signal: AbortSignal.timeout(30000) })
  if (!response.ok) throw Error(`${response.status} ${url}`)
  const bytes = Buffer.from(await response.arrayBuffer())
  const compressed = gzipSync(bytes, { level: 9 })
  if (existsSync(archive) && readFileSync(archive).equals(compressed)) return bytes
  writeFileSync(archive, compressed)
  return bytes
}

function sourceRecord (url, archive, bytes) {
  return { url, archive: relative(root, archive).replaceAll('\\', '/'), sha256: hash(bytes), bytes: bytes.length }
}

async function fetchIndex () {
  mkdirSync(archiveDir, { recursive: true })
  const issuers = []
  const missing = []
  for (const [cik, accessions] of [...neededFilings()].sort((left, right) => left[0] - right[0])) {
    const recentArchive = resolve(archiveDir, `${cik}-recent.json.gz`)
    const recentBytes = await fetchArchive(cikUrl(cik), recentArchive)
    const payload = JSON.parse(recentBytes)
    const recentSource = sourceRecord(cikUrl(cik), recentArchive, recentBytes)
    const found = new Map(recentFilings(payload).map((row) => [row.accession, { row, source: recentSource }]))
    const additionalSources = []
    for (const file of payload.filings?.files ?? []) {
      if ([...accessions].every((accession) => found.has(accession))) break
      const url = sourceBase + file.name
      const archive = resolve(archiveDir, `${cik}-${basename(file.name)}.gz`)
      const bytes = await fetchArchive(url, archive)
      const source = sourceRecord(url, archive, bytes)
      additionalSources.push(source)
      for (const row of recentFilings(JSON.parse(bytes))) found.set(row.accession, { row, source })
      await new Promise((done) => setTimeout(done, 120))
    }
    for (const accession of [...accessions].sort()) {
      if (found.has(accession)) continue
      const url = `https://www.sec.gov/Archives/edgar/data/${cik}/${accession.replaceAll('-', '')}/${accession}-index.htm`
      const archive = resolve(archiveDir, `${cik}-${accession}-index.htm.gz`)
      const bytes = await fetchFilingIndex(url, archive)
      const source = sourceRecord(url, archive, bytes)
      additionalSources.push(source)
      for (const row of indexFilings(bytes.toString('utf8'))) found.set(row.accession, { row, source })
      await new Promise((done) => setTimeout(done, 120))
    }
    const filings = [...accessions].sort().flatMap((accession) => {
      const foundRow = found.get(accession)
      if (!foundRow) {
        missing.push({ cik, accession })
        return []
      }
      return [{ ...foundRow.row, source: foundRow.source }]
    })
    issuers.push({ cik, entityName: payload.entityName ?? payload.name ?? null, source: recentSource, additionalSources, filings })
    await new Promise((done) => setTimeout(done, 120))
  }
  const index = {
    schemaVersion: 1,
    retrievedAt: new Date().toISOString(),
    source: 'SEC submissions metadata',
    acceptancePrecision: 'timestamp',
    issuers,
  }
  const temporary = `${indexPath}.tmp`
  writeFileSync(temporary, `${JSON.stringify(index, null, 2)}\n`)
  renameSync(temporary, indexPath)
  console.log(JSON.stringify({ out: 'scripts/research/v4-evidence/filing-times.json', issuers: issuers.length, filings: issuers.reduce((sum, issuer) => sum + issuer.filings.length, 0), missing }, null, 2))
}

function checkIndex () {
  const index = readJson(indexPath)
  const errors = []
  if (index.schemaVersion !== 1 || index.acceptancePrecision !== 'timestamp' || !Array.isArray(index.issuers)) errors.push('invalid filing-time index schema')
  const seen = new Set()
  let filings = 0
  for (const issuer of index.issuers ?? []) {
    for (const source of [issuer.source, ...(issuer.additionalSources ?? [])]) {
      const bytes = gunzipSync(readFileSync(resolve(root, source.archive)))
      if (hash(bytes) !== source.sha256 || bytes.length !== source.bytes) errors.push(`archive hash mismatch ${source.archive}`)
    }
    const recentBytes = gunzipSync(readFileSync(resolve(root, issuer.source.archive)))
    if (hash(recentBytes) !== issuer.source.sha256) errors.push(`submissions hash mismatch ${issuer.cik}`)
    const available = new Map(recentFilings(JSON.parse(recentBytes)).map((row) => [row.accession, row]))
    for (const source of issuer.additionalSources ?? []) {
      const bytes = gunzipSync(readFileSync(resolve(root, source.archive)))
      const rows = source.url.endsWith('.json') ? recentFilings(JSON.parse(bytes)) : indexFilings(bytes.toString('utf8'))
      for (const row of rows) available.set(row.accession, row)
    }
    for (const filing of issuer.filings ?? []) {
      filings += 1
      const key = `${issuer.cik}:${filing.accession}`
      if (seen.has(key)) errors.push(`duplicate filing ${key}`)
      seen.add(key)
      const actual = available.get(filing.accession)
      if (!actual || ['accession', 'filingDate', 'reportDate', 'acceptanceDateTime', 'form', 'primaryDocument'].some((field) => actual[field] !== filing[field])) errors.push(`filing metadata mismatch ${key}`)
      if (!filing.acceptanceDateTime || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(filing.acceptanceDateTime)) errors.push(`acceptance timestamp missing ${key}`)
    }
  }
  if (errors.length) throw Error(errors.join('\n'))
  console.log(JSON.stringify({ valid: true, issuers: index.issuers.length, filings, sha256: hash(readFileSync(indexPath)) }, null, 2))
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(root, 'scripts/research/fetch-filing-times.mjs')) {
  if (process.argv.includes('--fetch')) await fetchIndex()
  else checkIndex()
}
