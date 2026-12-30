import { parseSymbol } from '../config/markets'
import { POLICY_VERSION } from '../lib/policy'
import { withholdPublishedEntry } from '../lib/publicationWithholdings'

const base = import.meta.env.BASE_URL + 'data/valuation/'
const pending = new Map()

function read (path, validate) {
  if (!pending.has(path)) {
    const request = fetch(base + path, path === 'meta.json' ? { cache: 'no-cache' } : undefined)
      .then(async response => {
        if (response.status === 404) return { missing: true }
        if (!response.ok) return null
        // Static hosts may serve the SPA shell in place of an unknown JSON path.
        if (response.headers.get('content-type')?.includes('text/html')) return { missing: true }
        return response.json()
      })
      .then(body => {
        if (body?.missing) {
          pending.delete(path)
          return body
        }
        if (validate(body)) return body
        throw new Error('Invalid valuation data')
      })
      .catch(() => {
        pending.delete(path)
        return null
      })
    pending.set(path, request)
  }
  return pending.get(path)
}

export async function getPolicyArtifact () {
  const meta = await getMetadataRequest()
  return compatibleMeta(meta)
}

// The signal list is a release asset just like summary and details: metadata
// selects one release, then this reader validates only that release's artifact.
export async function getSignalArtifactRelease (validate) {
  // The signal state is a deployment decision, so a cached metadata response
  // must not pin an active list after the site has published a paused release.
  // Metadata is still no-store/no-cache; only the immutable release body is reused.
  pending.delete('meta.json')
  return withRelease(async meta => {
    const pointer = meta.signals
    if (!pointer) return null
    const body = await read(meta.release + '/' + pointer.file, body =>
      body?.schemaVersion === 1 && validate(body) && body.state === pointer.state)
    if (!body || body.missing) return body
    return { artifact: body, release: meta.release }
  })
}

// A deployment or rollback can leave the shell and the published data on
// different policies. Never reload underneath the reader: an unsaved trial would
// be lost. Announce the mismatch once and let the reader reload when convenient.
const announcedMismatch = new Set()
/** Force the next read to revalidate release metadata after a failure or reconnect. */
export function invalidatePolicyMetadata () {
  pending.delete('meta.json')
}
function compatibleMeta (meta) {
  if (!meta || meta.missing) return null
  if (meta.policyVersion === POLICY_VERSION) return meta
  const pair = POLICY_VERSION + ':' + meta.policyVersion
  if (!announcedMismatch.has(pair)) {
    announcedMismatch.add(pair)
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent('fv:policy-mismatch', {
        detail: { expected: POLICY_VERSION, actual: meta.policyVersion },
      }))
    }
  }
  return null
}

export async function getPolicyEntry (symbol) {
  const parsed = parseSymbol(symbol)
  if (!parsed.ok) return { entry: null, meta: null }
  const name = parsed.symbol.replace(':', '-') + '.json'
  return withRelease(async meta => {
    if (!meta.symbols.includes(parsed.symbol)) return { entry: null, meta }
    const body = await read(meta.release + '/' + name, body => body?.release === meta.release && body.entry?.symbol === parsed.symbol)
    if (!body || body.missing) return body
    return { entry: withholdPublishedEntry(body.entry, parsed.symbol), meta }
  })
}

export async function getPolicySummary () {
  const body = await withRelease(meta => read(meta.release + '/summary.json',
    body => body?.release === meta.release && body.entries && typeof body.entries === 'object' && !Array.isArray(body.entries)))
  if (!body?.entries) return null
  const entries = Object.fromEntries(Object.entries(body.entries).map(([symbol, entry]) => [symbol, withholdPublishedEntry(entry, symbol)]))
  return entries
}

async function withRelease (load) {
  const metadataRequest = getMetadataRequest()
  const meta = compatibleMeta(await metadataRequest)
  if (!meta) return null
  // Release files are immutable, so a resolved body stays cached; keys from an older
  // release are not, and a reader that outlives a deploy would otherwise keep them.
  for (const key of pending.keys()) if (key !== 'meta.json' && !key.startsWith(meta.release + '/')) pending.delete(key)
  const result = await load(meta)
  if (!result?.missing) return result
  // Deployments can remove the previous release between loading metadata and a resource.
  if (pending.get('meta.json') === metadataRequest) pending.delete('meta.json')
  const current = await getPolicyArtifact()
  if (!current || current.release === meta.release) return null
  const retry = await load(current)
  if (retry?.missing) return null
  return retry
}

function getMetadataRequest () {
  return read('meta.json', body => body?.schema === 1 && /^[a-f0-9]{20}$/.test(body.release) &&
    typeof body.policyVersion === 'string' && typeof body.generatedAt === 'string' && body.universe && body.coverage && Array.isArray(body.symbols) &&
    (!body.signals || (body.signals.file === 'signals.json' && /^[a-f0-9]{64}$/.test(body.signals.sha256) && ['active', 'paused'].includes(body.signals.state))))
}
