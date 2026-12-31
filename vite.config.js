import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { policyDelivery } from './scripts/lib/policy-delivery.mjs'
import { DEV_PORT, PREVIEW_PORT } from './scripts/lib/ports.mjs'
import { KNOWN_FACT_ISSUE_SYMBOLS, isKnownFactIssue } from './src/config/knownFactIssues.js'
import { maskWithheldStock } from './src/lib/publicationWithholdings.js'

const here = fileURLToPath(new URL('.', import.meta.url))
// Pages answers unknown paths with 404.html; the app is hash-routed, so the shell is
// all a stale or hand-typed deep link needs.
const pagesFallback = () => ({
  name: 'pages-404-fallback',
  apply: 'build',
  closeBundle () {
    const out = resolve(here, 'dist')
    copyFileSync(resolve(out, 'index.html'), resolve(out, '404.html'))
  },
})

// Published snapshots are calculation inputs for the current page. A confirmed
// fact error must not leak the old trial seeds or chart history through the
// static snapshot file, even though the raw source snapshot stays in the repo
// for a source-verified rebuild. The dev server and the built dist use the same
// shared mask; the client API applies it again to any cached/other-provider body.
const SNAPSHOT_FILE = /^([A-Z]{2,})-(.+\.json)$/
const symbolOfSnapshot = (name) => {
  const match = SNAPSHOT_FILE.exec(name)
  return match ? match[1] + ':' + match[2].slice(0, -5) : null
}
const publicationSnapshotIsolation = () => {
  let build = false
  return {
    name: 'publication-snapshot-isolation',
    configResolved (config) { build = config.command === 'build' },
    configureServer (server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url || '').split('?')[0]
        const mount = server.config.base + 'data/'
        if (!path.startsWith(mount)) return next()
        const name = path.slice(mount.length)
        const symbol = symbolOfSnapshot(name)
        if (!symbol || !isKnownFactIssue(symbol)) return next()
        const file = resolve(here, 'public/data', name)
        if (!existsSync(file)) return next()
        res.statusCode = 200
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify(maskWithheldStock(JSON.parse(readFileSync(file, 'utf8')), symbol)))
      })
    },
    closeBundle () {
      if (!build) return
      const out = resolve(here, 'dist/data')
      for (const symbol of KNOWN_FACT_ISSUE_SYMBOLS) {
        const target = resolve(out, symbol.replace(':', '-') + '.json')
        if (!existsSync(target)) continue
        const masked = maskWithheldStock(JSON.parse(readFileSync(target, 'utf8')), symbol)
        writeFileSync(target, JSON.stringify(masked, null, 2) + '\n')
      }
    },
  }
}

// Canonical/OG URLs need an absolute origin on a static host; VITE_SITE_URL carries it
// from the deploy workflow, and the base path is a working fallback for local/forks.
const siteUrl = () => ({
  name: 'site-url',
  // Pre: the default build-html pass decodeURI()s hrefs, which trips over an
  // invalid percent token. Plain __SITE_URL__ is inert until this replaces it.
  transformIndexHtml: {
    order: 'pre',
    handler (html) {
      const url = (process.env.VITE_SITE_URL || process.env.VITE_BASE || '/').replace(/\/?$/, '/')
      return html.split('__SITE_URL__').join(url)
    },
  },
})

const EDGAR_UA = 'valueprobe/1.0 (open-source research; contact: logic159@163.com)'
// Keys are anchored. Vite keeps the first prefix that matches, and a short key
// is a prefix of a longer one: `/sec` was swallowing `/secdata`, so companyfacts
// landed on www.sec.gov and came back as a Drupal 404. The same trap sits on
// `/em` (`/emhis`, `/emf10`, `/emdc`) and `/fx` (`/fxer`).
const proxy = {
  '^/secdata/': {
    target: 'https://data.sec.gov',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/secdata/, ''),
    headers: { 'User-Agent': EDGAR_UA, 'Accept-Encoding': 'gzip, deflate' },
  },
  '^/sec/': {
    target: 'https://www.sec.gov',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/sec/, ''),
    headers: { 'User-Agent': EDGAR_UA, 'Accept-Encoding': 'gzip, deflate' },
  },
  '^/emhis/': {
    target: 'https://push2his.eastmoney.com',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/emhis/, ''),
    headers: { 'User-Agent': EDGAR_UA },
  },
  '^/emf10/': {
    target: 'https://emweb.securities.eastmoney.com',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/emf10/, ''),
    headers: { 'User-Agent': EDGAR_UA, Referer: 'https://emweb.securities.eastmoney.com/' },
  },
  '^/emdcweb/': {
    target: 'https://datacenter-web.eastmoney.com',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/emdcweb/, ''),
    headers: { 'User-Agent': EDGAR_UA, Referer: 'https://data.eastmoney.com/' },
  },
  '^/emdc/': {
    target: 'https://datacenter.eastmoney.com',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/emdc/, ''),
    headers: { 'User-Agent': EDGAR_UA, Referer: 'https://emweb.securities.eastmoney.com/' },
  },
  '^/em/': {
    target: 'https://push2.eastmoney.com',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/em/, ''),
    headers: { 'User-Agent': EDGAR_UA },
  },
  '^/fxer/': {
    target: 'https://open.er-api.com',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/fxer/, ''),
    headers: { 'User-Agent': EDGAR_UA },
  },
  '^/fx/': {
    target: 'https://api.frankfurter.dev',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/fx/, ''),
    headers: { 'User-Agent': EDGAR_UA },
  },
}

export default defineConfig({
  // GitHub Pages project sites live under /<repo>/; VITE_BASE carries that.
  base: process.env.VITE_BASE || '/',
  plugins: [vue({ template: { compilerOptions: { isCustomElement: (tag) => tag === 'font' } } }), pagesFallback(), siteUrl(), policyDelivery(), publicationSnapshotIsolation()],
  esbuild: false,
  server: { host: '127.0.0.1', port: DEV_PORT, proxy },
  preview: { host: '127.0.0.1', port: PREVIEW_PORT, proxy },
  build: {
    target: 'esnext',
    sourcemap: false,
    minify: 'terser',
    rollupOptions: {
      output: {
        // Charts and the component kit are stable vendors; keep them out of the page chunk.
        manualChunks: (id) => {
          if (!id.includes('node_modules')) return
          if (id.includes('echarts') || id.includes('zrender')) return 'echarts'
          if (id.includes('quasar')) return 'quasar'
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.js'],
    // Tests create and tear down temp directories under Windows/jsdom. The
    // threads pool intermittently hit EPERM; fork workers with file parallelism
    // passed repeated full-suite runs (2026-12-31: 3/3, 174 files / 1415 tests).
    // Use --no-file-parallelism as the explicit fallback on a constrained host.
    pool: 'forks',
    fileParallelism: true,
  },
})
