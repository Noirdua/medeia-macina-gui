import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildPaginatedSearchCommand,
  computePaginationState,
  formatResultRangeLabel,
  stripPaginationTokens,
} from '../src/lib/searchPagination.ts'

test('stripPaginationTokens removes limit and offset while preserving structured tags', () => {
  assert.equal(
    stripPaginationTokens('person:manly p hall,title:*cell* limit:50 offset:100'),
    'person:manly p hall,title:*cell*',
  )
  assert.equal(
    stripPaginationTokens('limit=250, person:manly p hall, offset=50'),
    'person:manly p hall',
  )
})

test('buildPaginatedSearchCommand injects and replaces limit/offset cleanly', () => {
  const base = 'file -search "person:manly p hall" -plugin hydrusnetwork -instance "*"'
  assert.equal(
    buildPaginatedSearchCommand(base, { limit: 50, offset: 0 }),
    'file -search "person:manly p hall limit:50" -plugin hydrusnetwork -instance "*"',
  )
  const page2 = buildPaginatedSearchCommand(base, { limit: 50, offset: 50 })
  assert.equal(
    page2,
    'file -search "person:manly p hall limit:50 offset:50" -plugin hydrusnetwork -instance "*"',
  )
  const resized = buildPaginatedSearchCommand(page2, { limit: 250, offset: 0 })
  assert.equal(
    resized,
    'file -search "person:manly p hall limit:250" -plugin hydrusnetwork -instance "*"',
  )
})

test('computePaginationState calculates pages, bounds, and showBar accurately', () => {
  const p1 = computePaginationState({ rowCount: 50, total: 587, limit: 50, offset: 0 })
  assert.equal(p1.page, 1)
  assert.equal(p1.totalPages, 12)
  assert.equal(p1.startIndex, 1)
  assert.equal(p1.endIndex, 50)
  assert.equal(p1.hasPrevious, false)
  assert.equal(p1.hasNext, true)
  assert.equal(p1.showBar, true)

  const p2 = computePaginationState({ rowCount: 50, total: 587, limit: 50, offset: 50 })
  assert.equal(p2.page, 2)
  assert.equal(p2.startIndex, 51)
  assert.equal(p2.endIndex, 100)
  assert.equal(p2.hasPrevious, true)
  assert.equal(p2.hasNext, true)

  const last = computePaginationState({ rowCount: 37, total: 587, limit: 50, offset: 550 })
  assert.equal(last.page, 12)
  assert.equal(last.startIndex, 551)
  assert.equal(last.endIndex, 587)
  assert.equal(last.hasPrevious, true)
  assert.equal(last.hasNext, false)

  const small = computePaginationState({ rowCount: 12, total: 12, limit: 50, offset: 0 })
  assert.equal(small.showBar, false)
})

test('formatResultRangeLabel formats paged and unpaged result headers', () => {
  assert.equal(
    formatResultRangeLabel({ rowCount: 50, total: 587, offset: 0 }),
    '· Showing 1–50 of 587 results',
  )
  assert.equal(
    formatResultRangeLabel({ rowCount: 50, total: 587, offset: 50 }),
    '· Showing 51–100 of 587 results',
  )
  assert.equal(
    formatResultRangeLabel({ rowCount: 12, total: 12, offset: 0 }),
    '· 12 results',
  )
  assert.equal(
    formatResultRangeLabel({ rowCount: 1, total: 1, offset: 0 }),
    '· 1 result',
  )
  assert.equal(formatResultRangeLabel({ rowCount: 0, total: null, offset: 0 }), null)
})
