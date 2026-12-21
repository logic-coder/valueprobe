#!/usr/bin/env node
// Rehearse the screening rollback chain on three independently built sub-path bundles:
// current V4.4 -> paused (no qualified rollback rule) -> restored current V4.4.
// The live signal file changes only through scripts/signal-policy.mjs --select.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { dirname, extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { verifySignalPolicy } from '../signal-policy.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const scratch = resolve(root, 'tmp-signal-rollback-cycle-2026-12-20')
const out = (name) => resolve(scratch, name)
const reportPath = resolve(root, 'scripts/research/v4-signal-rollback-cycle-2026-12-20.json')
const policyScript = resolve(root, 'scripts/signal-policy.mjs')
const vite = resolve(root, 'node_modules/vite/bin/vite.js')
const signalsFile = resolve(root, 'public/data/signals.json')
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex')
const baseEnv = { ...process.env, VITE_BASE: '/valueprobe/', VITE_SITE_URL: 'https://logic-coder.github.io/valueprobe/', VITE_TRANSPORT: 'direct' }

function select (state) {
  const run = spawnSync(process.execPath, [policyScript, '--select', state], { cwd: root, encoding: 'utf8' })
  if (run.status !== 0) throw new Error('signal selection failed: ' + run.stderr + run.stdout)
  const verified = verifySignalPolicy(root)
  assert.equal(verified.ok, true, JSON.stringify(verified))
  assert.equal(verified.state, state)
  return verified
}

function build (name) {
  const outDir = out(name)
  rmSync(outDir, { recursive: true, force: true })
  const run = spawnSync(process.execPath, [vite, 'build', '--outDir', outDir, '--emptyOutDir', '--logLevel', 'warn'], { cwd: root, env: baseEnv, encoding: 'utf8' })
  if (run.status !== 0) throw new Error('build failed: ' + run.stderr + run.stdout)
  return outDir
}

function treeHash (dir) {
  const hash = createHash('sha256')
  const walk = (relative) => {
    for (const name of readdirSync(resolve(dir, relative)).sort()) {
      const next = relative ? join(relative, name) : name
      if (statSync(resolve(dir, next)).isDirectory()) walk(next)
      else hash.update(next).update('\0').update(readFileSync(resolve(dir, next)))
    }
  }
  walk('')
  return hash.digest('hex')
}

function staticServer (dir) {
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.woff': 'font/woff', '.woff2': 'font/woff2', '.png': 'image/png', '.ico': 'image/x-icon' }
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1')
    if (!url.pathname.startsWith('/valueprobe/')) { res.statusCode = 404; res.end('not under /valueprobe/'); return }
    const relative = decodeURIComponent(url.pathname.slice('/valueprobe/'.length)) || 'index.html'
    const target = resolve(dir, relative)
    if (!target.startsWith(dir + sep)) { res.statusCode = 404; res.end(); return }
    let file = target
    try { if (!statSync(file).isFile()) file = resolve(dir, 'index.html') } catch { file = extname(relative) ? file : resolve(dir, 'index.html') }
    let bytes
    try { bytes = readFileSync(file) } catch { res.statusCode = 404; res.end('not found'); return }
    res.statusCode = 200
    res.setHeader('Content-Type', types[extname(file)] || 'application/octet-stream')
    res.end(bytes)
  })
  return new Promise((done) => server.listen(0, '127.0.0.1', () => done({ server, url: 'http://127.0.0.1:' + server.address().port + '/valueprobe/' })))
}

const browser = await chromium.launch({ channel: 'chromium', headless: true })
const phases = []
const checks = {}
let activeSha256
try {
  assert.equal(verifySignalPolicy(root).state, 'active', 'start from the active screening state')
  activeSha256 = sha(readFileSync(signalsFile))
  rmSync(scratch, { recursive: true, force: true })
  const cases = [
    { name: 'current', state: 'active', heading: /V4\.4 可比双边际 10% 信号/, title: /V4\.4 可比双边际 10% 信号 · valueprobe/, current: 52, retained: 52 },
    { name: 'paused', state: 'paused', heading: '筛选已暂停', title: /筛选已暂停 · valueprobe/, current: 0, retained: 52 },
    { name: 'restored', state: 'active', heading: /V4\.4 可比双边际 10% 信号/, title: /V4\.4 可比双边际 10% 信号 · valueprobe/, current: 52, retained: 52 },
  ]
  for (const item of cases) {
    select(item.state)
    const outDir = build(item.name)
    const meta = JSON.parse(readFileSync(resolve(outDir, 'data/valuation/meta.json'), 'utf8'))
    const signalSha = sha(readFileSync(signalsFile))
    assert.equal(sha(readFileSync(resolve(outDir, 'data/signals.json'))), signalSha, item.name + ' legacy download differs from the selected artifact')
    assert.equal(sha(readFileSync(resolve(outDir, 'data/valuation', meta.release, 'signals.json'))), signalSha, item.name + ' release signal differs from the selected artifact')
    assert.deepEqual(meta.signals, { file: 'signals.json', state: item.state, sha256: signalSha }, item.name + ' metadata signal pointer disagrees')
    const previousRelease = phases.at(-1)?.release
    const served = await staticServer(outDir)
    const context = await browser.newContext({ locale: 'zh-CN', viewport: { width: 1440, height: 1200 } })
    const page = await context.newPage()
    const errors = []
    const requests = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('request', (request) => requests.push(request.url()))
    try {
      await page.goto(served.url + '#/signals', { waitUntil: 'domcontentloaded' })
      await page.getByRole('heading', { name: item.heading, exact: typeof item.heading === 'string' }).waitFor({ timeout: 30000 })
      await page.locator('.signals__table tbody tr').first().waitFor({ timeout: 30000 })
      const rowCount = await page.locator('.signals__table tbody tr').count()
      assert.equal(rowCount, 52, item.name + ' reference row count')
      const text = await page.locator('.signals__summary').innerText()
      if (item.state === 'active') assert.match(text, /52/)
      else { assert.match(text, /当前筛选 0 条/); assert.match(text, /上一批合格参考 52 条/); assert.equal(await page.locator('.signals__paused').count(), 1) }
      assert.match(await page.title(), item.title)
      const download = await context.request.get(served.url + 'data/valuation/' + meta.release + '/signals.json')
      assert.equal(download.status(), 200)
      const bytes = await download.body()
      const legacy = await context.request.get(served.url + 'data/signals.json')
      assert.equal(sha(await legacy.body()), signalSha, item.name + ' legacy download bytes differ')
      if (previousRelease) {
        const old = await context.request.get(served.url + 'data/valuation/' + previousRelease + '/signals.json')
        assert.equal(old.status(), 404, item.name + ' still serves the previous release resource')
      }
      assert.ok(requests.some((raw) => raw.endsWith('/data/valuation/' + meta.release + '/signals.json')), item.name + ' page did not load the metadata-selected signal')
      assert.ok(!requests.some((raw) => /\/data\/signals\.json(?:\?|$)/.test(raw)), item.name + ' page loaded the legacy signal URL')
      const downloaded = JSON.parse(bytes)
      assert.equal(downloaded.state, item.state)
      assert.equal(downloaded.summary.signals, item.current)
      assert.equal(downloaded.summary.retainedSignals ?? downloaded.summary.signals, item.retained)
      if (item.state === 'paused') {
        assert.equal(downloaded.rows.length, 0)
        assert.equal(downloaded.lastQualified.rows.length, 52)
      } else {
        assert.equal(sha(bytes), activeSha256)
        assert.equal(downloaded.rows.length, 52)
      }
      await page.goto(served.url + '#/stock/SHSE:601398/dcf', { waitUntil: 'domcontentloaded' })
      await page.getByTestId('dcf-fair-value').waitFor({ timeout: 30000 })
      const value = await page.getByTestId('dcf-fair-value').innerText()
      assert.notEqual(value.trim(), 'n/a', item.name + ' stock page lost its verified value')
      assert.ok(requests.some((raw) => raw.includes('/data/valuation/' + meta.release + '/SHSE-601398.json')), item.name + ' loaded the matching release detail')
      assert.deepEqual(errors, [], item.name + ' page errors')
      phases.push({ name: item.name, state: item.state, outDir: 'tmp-signal-rollback-cycle-2026-12-20/' + item.name, release: meta.release, buildTreeSha256: treeHash(outDir), signalsSha256: sha(bytes), currentSignals: downloaded.summary.signals, retainedSignals: item.retained, browserRows: rowCount, stockValue: value.trim(), passed: true })
      checks[item.name] = true
    } finally { await context.close(); await new Promise((done) => served.server.close(done)) }
  }
  assert.equal(sha(readFileSync(signalsFile)), activeSha256, 'restored active bytes must equal the original')
  checks.restoredExactOriginal = true
  console.log('signal rollback cycle passed: ' + phases.map((p) => p.name + '=' + p.signalsSha256.slice(0, 12)).join(' '))
} finally {
  await browser.close()
  // Always put the committed production state back, even if an assertion failed.
  const restored = spawnSync(process.execPath, [policyScript, '--select', 'active'], { cwd: root, encoding: 'utf8' })
  if (restored.status !== 0) console.error('could not restore active signal state: ' + restored.stderr)
}
const finalOk = Object.keys(checks).length === 4 && Object.values(checks).every(Boolean)
const report = { schemaVersion: 1, role: 'v4-signal-rollback-cycle-build-rehearsal', at: new Date().toISOString(), status: finalOk ? 'cycle-pass-not-deployed' : 'cycle-fail', basePath: '/valueprobe/', activeSha256, checks, phases }
await import('node:fs').then(({ writeFileSync }) => writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n'))
if (!finalOk) process.exit(1)
