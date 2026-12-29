import test from 'node:test'
import assert from 'node:assert/strict'
import { isHydrusDetailsTarget, fetchDebugMetadata } from '../src/lib/debugMetadata.ts'

test('debug button only targets hydrusnetwork details', () => {
  assert.equal(isHydrusDetailsTarget('hydrusnetwork', 'hydrus_main'), true)
  assert.equal(isHydrusDetailsTarget('hydrus', 'x'), true)
  assert.equal(isHydrusDetailsTarget('', 'hydrus_main'), true)
  assert.equal(isHydrusDetailsTarget('local', 'hydrus_main'), false)
  assert.equal(isHydrusDetailsTarget('', 'archive'), false)
})

test('fetchDebugMetadata calls /debug-metadata with token and reports errors', async () => {
  const calls = []
  const original = globalThis.fetch
  globalThis.fetch = async (url, init) => {
    calls.push({ url, headers: init.headers })
    return { ok: true, status: 200, json: async () => ({ ok: true, metadata: { metadata: [] } }) }
  }
  try {
    const data = await fetchDebugMetadata('http://127.0.0.1:8765/', 'tok', 'hydrus main', 'abc')
    assert.deepEqual(data.metadata, { metadata: [] })
    assert.equal(calls[0].url, 'http://127.0.0.1:8765/debug-metadata?instance=hydrus+main&hash=abc')
    assert.equal(calls[0].headers['X-Medeia-Token'], 'tok')

    globalThis.fetch = async () => ({ ok: false, status: 404, json: async () => ({ ok: false, unsupported: true, error: "Debug metadata is not supported by 'hydrusnetwork'." }) })
    await assert.rejects(fetchDebugMetadata('http://x', '', 'h', 'a'), /not supported/)
  } finally {
    globalThis.fetch = original
  }
})
