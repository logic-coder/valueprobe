import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { gzipSync } from 'node:zlib'
import { decodeArchivedFact } from '../../scripts/research/v4-source-facts.mjs'

const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')
const entryFor = (raw, cik = 1) => ({ cik, bytes: raw.length, sha256: hash(raw) })

describe('versioned source facts archive', () => {
  it('restores the exact original JSON bytes and rejects tampering', () => {
    const raw = Buffer.from('{"cik":1,"facts":{}}\n')
    const compressed = gzipSync(raw)
    expect(decodeArchivedFact(compressed, entryFor(raw))).toEqual(raw)
    expect(() => decodeArchivedFact(gzipSync(Buffer.from('{"cik":1,"facts":{"changed":true}}')), entryFor(raw))).toThrow('archive mismatch')
    expect(() => decodeArchivedFact(gzipSync(Buffer.from('{"cik":2}')), entryFor(Buffer.from('{"cik":2}')))).toThrow('entity mismatch')
  })
})
