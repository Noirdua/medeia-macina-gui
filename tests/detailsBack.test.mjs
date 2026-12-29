import test from 'node:test'
import assert from 'node:assert/strict'
import {
  isDetailsView,
  isSearchCommand,
  pushReturnPoint,
  restoreDetailsOrigin,
  sameResultTable,
  sanitizeDetailsBack,
  shouldRememberOrigin,
} from '../src/lib/detailsBack.ts'
import {
  SEARCH_SESSION_KEY,
  buildSearchSession,
  clearSearchSession,
  forgetInMemorySearchSession,
  loadSearchSession,
  normalizeSearchSession,
  saveSearchSession,
  shouldRerunRestoredSearch,
} from '../src/lib/searchSession.ts'

const results = (overrides = {}) => ({
  title: 'Search results',
  columns: ['#', 'Title'],
  rows: [['1', 'First'], ['2', 'Second'], ['3', 'Third']],
  actions: [{ view: 'item', label: 'Open' }, { view: 'item', label: 'Open' }, { view: 'browse', label: 'Browse' }],
  total: 1500,
  limit: 500,
  offset: 1000,
  ...overrides,
})

const details = () => ({
  title: 'Item Details',
  columns: [],
  rows: [],
  actions: [],
  details: { fields: [{ label: 'Title', value: 'First' }], namespace_tags: [], freeform_tags: [] },
})

const point = (overrides = {}) => ({
  table: results(),
  selectedRows: [1, 3],
  query: 'title:*adepts*',
  querySpecials: { creator: 'manly p hall' },
  lastSearchCommand: 'file -search "title:*adepts*" -plugin hydrusnetwork',
  scrollTop: 840,
  windowScrollY: 320,
  ...overrides,
})

const normalize = (data) => ({
  ...data,
  columns: data.columns || [],
  rows: data.rows || [],
  actions: data.actions || [],
})

function api(handlers) {
  const calls = []
  const post = async (path, body) => {
    calls.push({ path, body })
    if (!handlers[path]) throw new Error('Unexpected request: ' + path)
    const value = handlers[path]
    if (value instanceof Error) throw value
    return value
  }
  return { calls, options: { online: true, post, normalize } }
}

function memoryStorage({ quota = Infinity } = {}) {
  const map = new Map()
  return {
    getItem: (key) => (map.has(key) ? map.get(key) ?? null : null),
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

const session = (overrides = {}) => buildSearchSession({
  page: 'workbench',
  action: 'search',
  plugin: 'hydrusnetwork',
  instance: '*',
  query: 'title:*adepts*',
  querySpecials: {},
  url: '',
  lastSearchCommand: point().lastSearchCommand,
  tablesByMode: { search: details() },
  selectedRowsByMode: { search: [] },
  ...overrides,
})

test.beforeEach(() => clearSearchSession(null))

test('item details and browsing remember the originating table', () => {
  assert.equal(isDetailsView(details()), true)
  assert.equal(isDetailsView(results()), false)
  assert.equal(isDetailsView(null), false)
  assert.equal(isDetailsView(results({ details: { fields: [], namespace_tags: ['title:adepts'], freeform_tags: [] } })), true)
  assert.equal(shouldRememberOrigin('item', results({ columns: [], rows: [] })), true)
  assert.equal(shouldRememberOrigin('browse', results()), true)
  assert.equal(shouldRememberOrigin(undefined, details()), true)
  assert.equal(shouldRememberOrigin(undefined, results()), false)
  assert.equal(shouldRememberOrigin('download', results()), false)
})

test('return points form an immutable nested stack capped at ten entries', () => {
  const first = point()
  const initial = pushReturnPoint(undefined, first)
  const nested = pushReturnPoint(initial, point({ browsed: true }))
  assert.equal(initial.length, 1)
  assert.equal(nested.length, 2)
  assert.equal(nested[0], first)
  let stack = []
  for (let i = 0; i < 12; i++) stack = pushReturnPoint(stack, point({ scrollTop: i }))
  assert.deepEqual(stack.map((entry) => entry.scrollTop), [2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
})

test('table comparison distinguishes different pages, rows, and detail views', () => {
  assert.equal(sameResultTable(results(), results()), true)
  assert.equal(sameResultTable(results(), results({ offset: 0 })), false)
  assert.equal(sameResultTable(results(), results({ columns: ['#', 'Name'] })), false)
  assert.equal(sameResultTable(results(), results({ rows: [['1', 'Changed'], ['2', 'Second'], ['3', 'Third']] })), false)
  assert.equal(sameResultTable(results(), details()), false)
  assert.equal(isSearchCommand('file -search "adepts"'), true)
  assert.equal(isSearchCommand('file -search "adepts" | file -download'), false)
  assert.equal(isSearchCommand('file -download'), false)
})

test('back restores the saved table through API history without rerunning the search', async () => {
  const saved = point()
  const { calls, options } = api({ '/history': { found: true, ...results() } })
  const restored = await restoreDetailsOrigin(saved, 'search', options)
  assert.equal(restored.table, saved.table)
  assert.deepEqual(restored.selectedRows, [1, 3])
  assert.deepEqual(calls, [{ path: '/history', body: { direction: 'previous' } }])
})

test('back reruns the exact saved search when API history is missing or different', async () => {
  for (const history of [
    { found: false },
    new Error('API restarted'),
    { found: true, ...results({ offset: 0 }) },
    { found: true, ...details() },
  ]) {
    const saved = point()
    const { calls, options } = api({ '/history': history, '/search': results() })
    const restored = await restoreDetailsOrigin(saved, 'search', options)
    assert.equal(restored.table, saved.table)
    assert.deepEqual(restored.selectedRows, [1, 3])
    assert.deepEqual(calls[1], { path: '/search', body: { command: saved.lastSearchCommand } })
  }
})

test('changed search results keep only selections whose rows are unchanged', async () => {
  const refreshed = results({ rows: [['1', 'First'], ['2', 'Second'], ['3', 'Replacement']] })
  const { options } = api({ '/history': { found: false }, '/search': refreshed })
  const restored = await restoreDetailsOrigin(point(), 'search', options)
  assert.deepEqual(restored.table, refreshed)
  assert.deepEqual(restored.selectedRows, [1])
})

test('offline and failed restores still return the saved results', async () => {
  const saved = point()
  const offline = api({})
  assert.deepEqual(
    await restoreDetailsOrigin(saved, 'search', { ...offline.options, online: false }),
    { table: saved.table, selectedRows: saved.selectedRows },
  )
  assert.equal(offline.calls.length, 0)

  const failed = api({ '/history': { found: false }, '/search': new Error('unavailable') })
  assert.equal((await restoreDetailsOrigin(saved, 'search', failed.options)).table, saved.table)

  const probe = api({ '/history': { found: false } })
  assert.equal((await restoreDetailsOrigin(saved, 'probe', probe.options)).table, saved.table)
  assert.equal(probe.calls.length, 1)

  const unsafe = api({ '/history': { found: false } })
  await restoreDetailsOrigin(point({ lastSearchCommand: 'file -search x | file -download' }), 'search', unsafe.options)
  assert.equal(unsafe.calls.length, 1)
})

test('details and their return points survive a reload', () => {
  const storage = memoryStorage()
  const detailsBackByMode = {
    search: [point(), point({ table: details(), selectedRows: [] })],
    probe: [point({ lastSearchCommand: '', browsed: true })],
  }
  assert.equal(saveSearchSession(session({ detailsBackByMode }), storage), 'full')
  forgetInMemorySearchSession()
  const restored = loadSearchSession(storage)
  assert.ok(restored)
  assert.equal(isDetailsView(restored.tablesByMode.search), true)
  assert.deepEqual(restored.detailsBackByMode, detailsBackByMode)

  // Returning to results, or starting a new search, persists the cleared stack.
  saveSearchSession({ ...restored, tablesByMode: { search: results() }, detailsBackByMode: {} }, storage)
  forgetInMemorySearchSession()
  assert.deepEqual(loadSearchSession(storage)?.detailsBackByMode, {})
})

test('older sessions without detailsBackByMode still load', () => {
  const restored = normalizeSearchSession(session())
  assert.ok(restored)
  assert.equal(restored.detailsBackByMode, undefined)
})

test('stored detailsBackByMode drops malformed entries and normalizes fields', () => {
  for (const bad of [null, 'bad', 42, []]) {
    assert.deepEqual(normalizeSearchSession(session({ detailsBackByMode: bad }))?.detailsBackByMode, {})
  }
  const storage = memoryStorage()
  storage.setItem(SEARCH_SESSION_KEY, JSON.stringify(session({
    detailsBackByMode: {
      invalid: 'not a list',
      empty: [null, [], { table: null }],
      search: [
        { table: { columns: 'bad', rows: [] } },
        { table: { columns: [], rows: 'bad' } },
        {
          table: { columns: ['Title'], rows: [['First']], actions: 'bad' },
          selectedRows: [1, '2', 0, -1, 1.5, 'bad'],
          query: 7,
          querySpecials: { creator: 'valid', bad: 3 },
          lastSearchCommand: false,
          scrollTop: -20,
          windowScrollY: '100',
          browsed: 'yes',
          unexpected: true,
        },
      ],
      probe: Array.from({ length: 12 }, (_, i) => point({ scrollTop: i, browsed: true })),
    },
  })))
  const restored = loadSearchSession(storage)
  assert.ok(restored?.detailsBackByMode)
  assert.deepEqual(Object.keys(restored.detailsBackByMode).sort(), ['probe', 'search'])
  assert.deepEqual(restored.detailsBackByMode.search, [{
    table: { columns: ['Title'], rows: [['First']], actions: [] },
    selectedRows: [1, 2],
    query: '',
    querySpecials: { creator: 'valid' },
    lastSearchCommand: '',
    scrollTop: 0,
    windowScrollY: 0,
  }])
  assert.equal(restored.detailsBackByMode.probe.length, 10)
  assert.equal(restored.detailsBackByMode.probe[0].scrollTop, 2)
  assert.equal(restored.detailsBackByMode.probe[0].browsed, true)
  assert.equal(sanitizeDetailsBack({ search: [point({ scrollTop: Infinity, windowScrollY: NaN })] }).search[0].scrollTop, 0)
  assert.equal(sanitizeDetailsBack({ search: [point({ scrollTop: Infinity, windowScrollY: NaN })] }).search[0].windowScrollY, 0)
})

test('quota fallback drops saved return points but retains the search and full memory copy', () => {
  const big = results({ rows: Array.from({ length: 100 }, (_, i) => [String(i), 'Long result title '.repeat(3)]) })
  const storage = memoryStorage({ quota: 1500 })
  const value = session({ detailsBackByMode: { search: [point({ table: big })] } })
  assert.equal(saveSearchSession(value, storage), 'without-results')
  assert.equal(loadSearchSession(storage)?.detailsBackByMode?.search[0].table.rows.length, 100)
  forgetInMemorySearchSession()
  const restored = loadSearchSession(storage)
  assert.ok(restored)
  assert.deepEqual(restored.detailsBackByMode, {})
  assert.equal(restored.resultsOmitted, true)
  assert.equal(restored.lastSearchCommand, value.lastSearchCommand)
  assert.equal(shouldRerunRestoredSearch(restored), true)
})
