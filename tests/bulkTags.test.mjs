import test from 'node:test'
import assert from 'node:assert/strict'
import { bulkEditTags, parseTagInput, bulkApplyLabel } from '../src/lib/bulkTags.ts'

test('parseTagInput splits on commas and newlines', () => {
  assert.deepEqual(parseTagInput('author:paul foster case, Reviewed\nreviewed'), ['author:paul foster case', 'Reviewed'])
})

test('bulkApplyLabel', () => {
  assert.equal(bulkApplyLabel(1), 'Apply to 1 file')
  assert.equal(bulkApplyLabel(12), 'Apply to 12 files')
})

test('bulkEditTags posts to /maintenance/bulk-tags', async () => {
  const original = globalThis.fetch
  const calls = []
  globalThis.fetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body), headers: init.headers })
    return { ok: true, status: 200, json: async () => ({ ok: true, dry_run: true, count: 2, matched: 3, samples: [] }) }
  }
  try {
    const data = await bulkEditTags('http://127.0.0.1:8765/', 'tok', 'rpi', { query: '*', op: 'rename', tags: ['creator:*'], newTag: 'author:' }, true)
    assert.equal(data.count, 2)
    assert.equal(calls[0].url, 'http://127.0.0.1:8765/maintenance/bulk-tags')
    assert.deepEqual(calls[0].body, { instance: 'rpi', query: '*', op: 'rename', tags: ['creator:*'], new_tag: 'author:', service: 'my tags', dry_run: true, sample_limit: 50 })
    globalThis.fetch = async () => ({ ok: false, status: 404, json: async () => ({ ok: false, error: 'Not found' }) })
    await assert.rejects(bulkEditTags('http://x', '', 'rpi', { query: '*', op: 'add', tags: ['a'] }, false), /Update and restart the Medeia API/)
  } finally {
    globalThis.fetch = original
  }
})
