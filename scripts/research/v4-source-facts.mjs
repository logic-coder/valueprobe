import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'

const root = process.cwd()
const archiveDir = 'scripts/research/v4-source-facts'
const manifestPath = `${archiveDir}/manifest.json`
const sources = [
  { panel: 'scripts/research/v4-research-panel-2015.json', factsDir: 'tmp-historical-facts' },
  { panel: 'scripts/research/v4-research-holdout-2018.json', factsDir: 'tmp-historical-facts' },
  { panel: 'scripts/research/v4-final-holdout-panel-2016.json', factsDir: 'tmp-final-holdout-facts' },
  { panel: 'scripts/research/v4-diagnostic-panel-2016.json', factsDir: 'tmp-diagnostic-2016-facts' },
]
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')
const readJson = (path) => JSON.parse(readFileSync(resolve(root, path), 'utf8'))

export function decodeArchivedFact (bytes, entry) {
  const raw = gunzipSync(bytes)
  if (raw.length !== entry.bytes || hash(raw) !== entry.sha256) throw Error(`Source facts archive mismatch for CIK ${entry.cik}`)
  const parsed = JSON.parse(raw.toString('utf8'))
  if (Number(parsed.cik) !== Number(entry.cik)) throw Error(`Source facts entity mismatch for CIK ${entry.cik}`)
  return raw
}

function sourceInventory () {
  const inventory = new Map()
  for (const source of sources) {
    const panel = readJson(source.panel)
    for (const company of panel.companies) {
      const cik = Number(company.cik)
      const directories = inventory.get(cik) ?? new Set()
      directories.add(source.factsDir)
      inventory.set(cik, directories)
    }
  }
  return [...inventory].sort(([left], [right]) => left - right)
}

export function buildSourceFactsManifest () {
  const files = sourceInventory().map(([cik, directories]) => {
    const candidates = [...directories].map((factsDir) => resolve(root, factsDir, `${cik}.json`))
    const missing = candidates.filter((file) => !existsSync(file))
    if (missing.length === directories.size) throw Error(`Missing source facts for CIK ${cik}`)
    const variants = candidates.map((file) => readFileSync(file))
    if (variants.some((bytes) => hash(bytes) !== hash(variants[0]))) throw Error(`Conflicting source facts for CIK ${cik}`)
    const raw = variants[0]
    return {
      cik,
      file: `${archiveDir}/${cik}.json.gz`,
      sourceDirectories: [...directories].sort(),
      sourceUrl: `https://data.sec.gov/api/xbrl/companyfacts/CIK${String(cik).padStart(10, '0')}.json`,
      bytes: raw.length,
      sha256: hash(raw),
      gzipSha256: hash(gzipSync(raw)),
    }
  })
  return {
    schemaVersion: 1,
    kind: 'v4-replayable-sec-company-facts',
    frozenAt: '2026-11-29T00:00:00Z',
    panels: sources.map((source) => source.panel),
    fileCount: files.length,
    uncompressedBytes: files.reduce((sum, file) => sum + file.bytes, 0),
    files,
  }
}

function writeArchive () {
  const manifest = buildSourceFactsManifest()
  mkdirSync(resolve(root, archiveDir), { recursive: true })
  for (const entry of manifest.files) {
    const raw = readFileSync(resolve(root, entry.sourceDirectories[0], `${entry.cik}.json`))
    const path = resolve(root, entry.file)
    const compressed = gzipSync(raw)
    if (!existsSync(path) || hash(readFileSync(path)) !== entry.gzipSha256) writeFileSync(path, compressed)
  }
  writeFileSync(resolve(root, manifestPath), `${JSON.stringify(manifest, null, 2)}\n`)
  return manifest
}

export function verifySourceFactsArchive () {
  const manifest = readJson(manifestPath)
  if (manifest.schemaVersion !== 1 || manifest.kind !== 'v4-replayable-sec-company-facts' || manifest.fileCount !== manifest.files?.length) {
    throw Error('Invalid source facts archive manifest')
  }
  const inventory = sourceInventory()
  const expectedFiles = inventory.map(([cik, directories]) => ({ cik, sourceDirectories: [...directories].sort() }))
  if (expectedFiles.length !== manifest.fileCount || manifest.uncompressedBytes !== manifest.files.reduce((sum, entry) => sum + Number(entry.bytes), 0)
    || expectedFiles.some((entry, index) => entry.cik !== manifest.files[index]?.cik
      || entry.sourceDirectories.join(',') !== manifest.files[index]?.sourceDirectories?.join(','))) {
    throw Error('Source facts archive does not cover the current frozen panels')
  }
  const byCik = new Map(manifest.files.map((entry) => [Number(entry.cik), entry]))
  for (const source of sources) {
    for (const company of readJson(source.panel).companies) {
      if (byCik.get(Number(company.cik))?.sha256 !== company.factsSha256) throw Error(`Source facts archive is not bound to ${company.ticker} panel lineage`)
    }
  }
  for (const entry of manifest.files) {
    if (!Number.isInteger(Number(entry.cik)) || !(Number(entry.cik) > 0) || entry.file !== `${archiveDir}/${entry.cik}.json.gz`
      || !Number.isInteger(Number(entry.bytes)) || !(Number(entry.bytes) > 0)
      || !/^[a-f0-9]{64}$/.test(entry.sha256 ?? '') || !/^[a-f0-9]{64}$/.test(entry.gzipSha256 ?? '')) {
      throw Error('Invalid source facts archive entry')
    }
    const bytes = readFileSync(resolve(root, entry.file))
    if (hash(bytes) !== entry.gzipSha256) throw Error(`Compressed source facts hash mismatch for CIK ${entry.cik}`)
    decodeArchivedFact(bytes, entry)
  }
  return { valid: true, files: manifest.fileCount, uncompressedBytes: manifest.uncompressedBytes }
}

function restoreArchive () {
  verifySourceFactsArchive()
  const manifest = readJson(manifestPath)
  for (const entry of manifest.files) {
    const raw = decodeArchivedFact(readFileSync(resolve(root, entry.file)), entry)
    for (const directory of entry.sourceDirectories) {
      mkdirSync(resolve(root, directory), { recursive: true })
      writeFileSync(resolve(root, directory, `${entry.cik}.json`), raw)
    }
  }
  return { restored: manifest.fileCount, files: manifest.files.reduce((sum, entry) => sum + entry.sourceDirectories.length, 0) }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(root, 'scripts/research/v4-source-facts.mjs')) {
  const args = process.argv.slice(2)
  if (args.includes('--check') && args.includes('--restore')) throw Error('Choose either --check or --restore')
  const result = args.includes('--restore') ? restoreArchive() : args.includes('--check') ? verifySourceFactsArchive() : writeArchive()
  console.log(JSON.stringify(args.includes('--check') || args.includes('--restore') ? result : { written: result.fileCount, uncompressedBytes: result.uncompressedBytes }, null, 2))
}
