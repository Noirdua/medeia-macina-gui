import test from 'node:test'
import assert from 'node:assert/strict'
import { hydrusInstanceChoices, restoreDeletedTitles, restoreButtonLabel } from '../src/lib/restoreDeletedTitles.ts'

test('hydrusInstanceChoices lists hydrus instances only', () => {
  const choices = hydrusInstanceChoices([
    { name: 'hydrusnetwork', instances: ['rpi', 'desktop'] },
    { name: 'local', instances: ['downloads'] },
    { name: 'archiveorg', instances: ['archive'] },
  ])
  assert.deepEqual(choices.map((c) => c.instance), ['rpi', 'desktop'])
})

test('restoreButtonLabel pluralizes', () => {
  assert.equal(restoreButtonLabel(1), 'Restore 1 title')
  assert.equal(restoreButtonLabel(942), 'Restore 942 titles')
})

test('restoreDeletedTitles posts instance and dry_run with token', async () => {
  const calls = []
  const original = globalThis.fetch
  globalThis.fetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body), headers: init.headers })
    return { ok: true, status: 200, json: async () => ({ ok: true, dry_run: true, count: 1, samples: [{ hash: 'a', title: 't' }] }) }
  }
  try {
    const data = await restoreDeletedTitles('http://127.0.0.1:8765/', 'tok', 'rpi', true)
    assert.equal(data.count, 1)
    assert.equal(calls[0].url, 'http://127.0.0.1:8765/maintenance/restore-deleted-titles')
    assert.deepEqual(calls[0].body, { instance: 'rpi', dry_run: true, sample_limit: 50 })
    assert.equal(calls[0].headers['X-Medeia-Token'], 'tok')

    globalThis.fetch = async () => ({ ok: false, status: 404, json: async () => ({ ok: false, error: 'Not found' }) })
    await assert.rejects(restoreDeletedTitles('http://x', '', 'rpi', false), /Update and restart the Medeia API/)
  } finally {
    globalThis.fetch = original
  }
})
