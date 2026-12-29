import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveUploadScope, restoreSearchScope } from '../src/lib/workbenchNavigation.ts'
import { UploadFieldsCache, resolveUploadTargetValues } from '../src/lib/uploadFieldsCache.ts'
import {
  buildSearchSession,
  forgetInMemorySearchSession,
  loadSearchSession,
  saveSearchSession,
  clearSearchSession,
} from '../src/lib/searchSession.ts'

const plugins = [
  { name: 'local', label: 'Local', cmdlets: [], instances: ['main', 'other'], supports_search: true, supports_upload: true },
  { name: 'matrix', label: 'Matrix', cmdlets: [], instances: ['work'], supports_search: true, supports_upload: true },
  { name: 'archiveorg', label: 'Archive', cmdlets: [], instances: [], supports_search: true, supports_upload: false },
  { name: 'disabled', label: 'Disabled', cmdlets: [], instances: ['main'], supports_upload: true, configured: false },
]

const field = { key: 'room', label: 'Room', type: 'text', required: true, placeholder: '', help: '', default: 'general' }
const target = (plugin = 'matrix', instance = 'work') => ({ apiUrl: 'http://api', token: 'test-token', plugin, instance })
const response = (fields, ok = true) => ({ ok, json: async () => ({ ok, fields }) })

function deferred() {
  let resolve
  const promise = new Promise((r) => { resolve = r })
  return { promise, resolve }
}

test('Upload resolves a concrete instance without changing the Search scope', () => {
  const search = { plugin: 'local', instance: '*' }
  assert.deepEqual(resolveUploadScope(search, plugins, 'local'), { plugin: 'local', instance: 'main', changedPlugin: false })
  assert.deepEqual(search, { plugin: 'local', instance: '*' })
  assert.deepEqual(resolveUploadScope({ plugin: 'local', instance: 'other' }, plugins, 'local'), { plugin: 'local', instance: 'other', changedPlugin: false })
})

test('Upload falls back to the default upload destination for search-only or unavailable plugins', () => {
  for (const plugin of ['archiveorg', 'disabled', '', 'missing']) {
    assert.deepEqual(resolveUploadScope({ plugin, instance: '' }, plugins, 'matrix'), { plugin: 'matrix', instance: 'work', changedPlugin: true })
  }
  assert.deepEqual(resolveUploadScope({ plugin: 'archiveorg', instance: '' }, [], 'local'), { plugin: 'archiveorg', instance: '', changedPlugin: false })
})

test('returning to Search restores all instances, specific instances, and search filters', () => {
  const saved = { plugin: 'local', instance: '*', querySpecials: { all: 'true' } }
  assert.deepEqual(restoreSearchScope(saved, plugins), saved)
  assert.deepEqual(restoreSearchScope({ plugin: 'local', instance: 'other', querySpecials: {} }, plugins)?.instance, 'other')
  assert.deepEqual(restoreSearchScope({ plugin: 'archiveorg', instance: '', querySpecials: {} }, plugins), { plugin: 'archiveorg', instance: '', querySpecials: {} })
  assert.deepEqual(restoreSearchScope({ plugin: '', instance: '', querySpecials: {} }, plugins), { plugin: '', instance: '', querySpecials: {} })
})

test('Search scope restoration handles removed plugins and instances', () => {
  assert.equal(restoreSearchScope(null, plugins), null)
  assert.equal(restoreSearchScope({ plugin: 'disabled', instance: 'main', querySpecials: {} }, plugins), null)
  assert.equal(restoreSearchScope({ plugin: 'removed', instance: '*', querySpecials: {} }, plugins), null)
  assert.equal(restoreSearchScope({ plugin: 'local', instance: 'removed', querySpecials: {} }, plugins)?.instance, '*')
})

test('prefetched destination fields and defaults are immediately available to Upload', async () => {
  const calls = []
  const cache = new UploadFieldsCache(async (url, options) => {
    calls.push({ url, options })
    return response([field])
  })
  let notifications = 0
  const unsubscribe = cache.subscribe(() => { notifications++ })
  await cache.load(target())
  const entry = cache.get(target())
  assert.equal(entry.status, 'ready')
  assert.deepEqual(entry.fields, [field])
  assert.deepEqual(resolveUploadTargetValues(entry.fields), { room: 'general' })
  assert.deepEqual(resolveUploadTargetValues(entry.fields, { room: 'custom' }), { room: 'custom' })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, 'http://api/upload/fields?plugin=matrix&instance=work')
  assert.equal(calls[0].options.headers['X-Medeia-Token'], 'test-token')
  assert.equal(notifications, 1)

  await cache.load(target())
  assert.equal(calls.length, 1)
  unsubscribe()
})

test('destinations without extra fields are cached as ready', async () => {
  const cache = new UploadFieldsCache(async () => response([]))
  assert.equal(cache.get(target('local', 'main')), undefined)
  await cache.load(target('local', 'main'))
  assert.deepEqual(cache.get(target('local', 'main')), { status: 'ready', fields: [] })
})

test('destination cache isolates plugins, instances, API servers, and credentials', async () => {
  const cache = new UploadFieldsCache(async () => response([field]))
  await cache.load(target())
  assert.equal(cache.get(target('local', 'work')), undefined)
  assert.equal(cache.get(target('matrix', 'other')), undefined)
  assert.equal(cache.get({ ...target(), apiUrl: 'http://other-api' }), undefined)
  assert.equal(cache.get({ ...target(), token: 'other' }), undefined)
})

test('concurrent prefetch and Upload requests share one request', async () => {
  const pending = deferred()
  let calls = 0
  const cache = new UploadFieldsCache(async () => {
    calls++
    return pending.promise
  })
  const first = cache.load(target())
  assert.equal(cache.get(target()).status, 'loading')
  await cache.load(target(), { refresh: true })
  assert.equal(calls, 1)
  pending.resolve(response([field]))
  await first
  assert.equal(cache.get(target()).status, 'ready')
})

test('background refresh and catalog invalidation keep cached fields visible', async () => {
  let next = Promise.resolve(response([field]))
  const cache = new UploadFieldsCache(() => next)
  await cache.load(target())
  const cached = cache.get(target())

  const pending = deferred()
  next = pending.promise
  cache.invalidate()
  const refresh = cache.load(target())
  assert.equal(cache.get(target()), cached)
  const updated = { ...field, choices: ['a', 'b'] }
  pending.resolve(response([updated]))
  await refresh
  assert.deepEqual(cache.get(target()), { status: 'ready', fields: [updated] })

  next = Promise.resolve(response([], false))
  await cache.load(target(), { refresh: true })
  assert.deepEqual(cache.get(target()), { status: 'ready', fields: [updated] })
})

test('invalidated in-flight responses cannot overwrite newer destination fields', async () => {
  const old = deferred()
  const recent = deferred()
  let calls = 0
  const cache = new UploadFieldsCache(() => (++calls === 1 ? old.promise : recent.promise))
  const first = cache.load(target())
  cache.invalidate()
  const second = cache.load(target())
  recent.resolve(response([{ ...field, label: 'New' }]))
  await second
  old.resolve(response([{ ...field, label: 'Old' }]))
  await first
  assert.equal(cache.get(target()).fields[0].label, 'New')
})

test('failed initial destination requests finish loading and can be retried', async () => {
  let fail = true
  const cache = new UploadFieldsCache(async () => {
    if (fail) throw new Error('offline')
    return response([field])
  })
  await cache.load(target())
  assert.deepEqual(cache.get(target()), { status: 'error', fields: [] })
  fail = false
  await cache.load(target())
  assert.deepEqual(cache.get(target()), { status: 'ready', fields: [field] })
})

test('saved Search scope survives reloading while on Upload', () => {
  const data = new Map()
  const storage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
  }
  try {
    const savedSearchScope = { plugin: 'local', instance: '*', querySpecials: { all: 'true' } }
    saveSearchSession(buildSearchSession({
      page: 'workbench',
      action: 'add',
      plugin: 'local',
      instance: 'main',
      query: 'example',
      querySpecials: {},
      url: '',
      lastSearchCommand: '',
      tablesByMode: {},
      selectedRowsByMode: {},
      savedSearchScope,
    }), storage)
    forgetInMemorySearchSession()
    assert.deepEqual(loadSearchSession(storage).savedSearchScope, savedSearchScope)
  } finally {
    clearSearchSession(storage)
  }
})
