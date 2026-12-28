import test from 'node:test'
import assert from 'node:assert/strict'
import {
  SEARCH_SESSION_KEY,
  buildSearchSession,
  clearSearchSession,
  forgetInMemorySearchSession,
  isEmptySearchSession,
  loadSearchSession,
  normalizeSearchSession,
  saveSearchSession,
  shouldRerunRestoredSearch,
} from '../src/lib/searchSession.ts'

function memoryStorage({ quota = Infinity } = {}) {
  const map = new Map()
  return {
    map,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => {
      if (String(value).length > quota) {
        const err = new Error('QuotaExceededError')
        err.name = 'QuotaExceededError'
        throw err
      }
      map.set(key, String(value))
    },
    removeItem: (key) => { map.delete(key) },
  }
}

function table(rowCount) {
  return {
    title: 'Search results',
    columns: ['#', 'Title', 'Tags'],
    rows: Array.from({ length: rowCount }, (_, i) => [String(i + 1), 'Result title ' + i + ' with a moderately long name', 'creator:someone, title:adepts ' + i]),
    actions: [],
    total: rowCount,
    limit: rowCount,
    offset: 0,
  }
}

function snapshot(overrides = {}) {
  return buildSearchSession({
    page: 'workbench',
    action: 'search',
    plugin: 'hydrusnetwork',
    instance: '*',
    query: 'title:*adepts*',
    querySpecials: { creator: 'manly p hall' },
    url: '',
    lastSearchCommand: 'file -search "title:*adepts* limit:600" -plugin hydrusnetwork -instance "*"',
    tablesByMode: { search: table(600) },
    selectedRowsByMode: { search: [2, 5] },
    ...overrides,
  })
}

test.beforeEach(() => {
  clearSearchSession(null)
})

test('search results survive a reload of the same tab via sessionStorage', () => {
  const storage = memoryStorage()
  assert.equal(saveSearchSession(snapshot(), storage), 'full')
  forgetInMemorySearchSession() // reload / Edge sleeping-tab discard
  const restored = loadSearchSession(storage)
  assert.ok(restored)
  assert.equal(restored.query, 'title:*adepts*')
  assert.equal(restored.plugin, 'hydrusnetwork')
  assert.equal(restored.instance, '*')
  assert.deepEqual(restored.querySpecials, { creator: 'manly p hall' })
  assert.equal(restored.tablesByMode.search.rows.length, 600)
  assert.deepEqual(restored.selectedRowsByMode.search, [2, 5])
  assert.match(restored.lastSearchCommand, /limit:600/)
  assert.equal(shouldRerunRestoredSearch(restored), false)
})

test('in-memory copy survives a remount and wins over storage', () => {
  const storage = memoryStorage()
  saveSearchSession(snapshot(), storage)
  const restored = loadSearchSession(storage)
  assert.equal(restored.tablesByMode.search.rows.length, 600)
})

test('quota errors fall back to query/source/last command and request a re-run', () => {
  const storage = memoryStorage({ quota: 2000 })
  assert.equal(saveSearchSession(snapshot(), storage), 'without-results')
  forgetInMemorySearchSession()
  const restored = loadSearchSession(storage)
  assert.ok(restored)
  assert.equal(restored.resultsOmitted, true)
  assert.equal(restored.query, 'title:*adepts*')
  assert.equal(restored.plugin, 'hydrusnetwork')
  assert.deepEqual(restored.tablesByMode, {})
  assert.equal(shouldRerunRestoredSearch(restored), true)
})

test('quota fallback keeps the in-memory full results for remounts without reload', () => {
  const storage = memoryStorage({ quota: 2000 })
  saveSearchSession(snapshot(), storage)
  const restored = loadSearchSession(storage)
  assert.equal(restored.tablesByMode.search.rows.length, 600)
  assert.equal(shouldRerunRestoredSearch(restored), false)
})

test('clearing the search view removes the saved session', () => {
  const storage = memoryStorage()
  saveSearchSession(snapshot(), storage)
  const empty = snapshot({
    query: '',
    querySpecials: {},
    lastSearchCommand: '',
    tablesByMode: {},
    selectedRowsByMode: {},
  })
  assert.equal(isEmptySearchSession(empty), true)
  assert.equal(saveSearchSession(empty, storage), 'cleared')
  assert.equal(storage.getItem(SEARCH_SESSION_KEY), null)
  forgetInMemorySearchSession()
  assert.equal(loadSearchSession(storage), null)
})

test('a typed query without results is still restored', () => {
  const storage = memoryStorage()
  const typed = snapshot({ tablesByMode: {}, lastSearchCommand: '', selectedRowsByMode: {} })
  assert.equal(isEmptySearchSession(typed), false)
  saveSearchSession(typed, storage)
  forgetInMemorySearchSession()
  assert.equal(loadSearchSession(storage).query, 'title:*adepts*')
})

test('corrupt or foreign storage values are ignored', () => {
  const storage = memoryStorage()
  storage.setItem(SEARCH_SESSION_KEY, '{not json')
  assert.equal(loadSearchSession(storage), null)
  storage.setItem(SEARCH_SESSION_KEY, JSON.stringify({ version: 999, query: 'x' }))
  assert.equal(loadSearchSession(storage), null)
  const normalized = normalizeSearchSession({
    version: 1,
    tablesByMode: { search: { columns: 'bad' }, probe: null },
    selectedRowsByMode: { search: [1, 'x', -3, 4] },
    querySpecials: { a: 'b', c: 5 },
  })
  assert.deepEqual(normalized.tablesByMode, { probe: null })
  assert.deepEqual(normalized.selectedRowsByMode, { search: [1, 4] })
  assert.deepEqual(normalized.querySpecials, { a: 'b' })
})

test('storage that throws on read does not break loading', () => {
  const broken = {
    getItem() { throw new Error('blocked') },
    setItem() { throw new Error('blocked') },
    removeItem() { throw new Error('blocked') },
  }
  assert.equal(saveSearchSession(snapshot(), broken), 'failed')
  forgetInMemorySearchSession()
  assert.equal(loadSearchSession(broken), null)
})

test('re-run is only requested for omitted search commands', () => {
  assert.equal(shouldRerunRestoredSearch(null), false)
  const omitted = normalizeSearchSession({ ...snapshot(), tablesByMode: {}, resultsOmitted: true })
  assert.equal(shouldRerunRestoredSearch(omitted), true)
  const notSearch = normalizeSearchSession({ ...snapshot(), tablesByMode: {}, resultsOmitted: true, lastSearchCommand: 'file -download -url "x"' })
  assert.equal(shouldRerunRestoredSearch(notSearch), false)
})
