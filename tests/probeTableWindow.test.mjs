import test from 'node:test'
import assert from 'node:assert/strict'
import {
  clearVisibleIds,
  computeRowWindow,
  countSelectedIds,
  selectAllVisibleIds,
  selectedIdSetOf,
  toggleSelectedId,
} from '../src/lib/probeTableWindow.ts'

test('selectedIdSetOf gives O(1) membership for selected ids', () => {
  const set = selectedIdSetOf(['a', 'b', 'a'])
  assert.equal(set.size, 2)
  assert.equal(set.has('a'), true)
  assert.equal(set.has('c'), false)
})

test('toggleSelectedId adds and removes without reordering the rest', () => {
  assert.deepEqual(toggleSelectedId(['a', 'c'], 'b'), ['a', 'c', 'b'])
  assert.deepEqual(toggleSelectedId(['a', 'b', 'c'], 'b'), ['a', 'c'])
  const ids = ['a']
  assert.deepEqual(toggleSelectedId(ids, 'b'), ['a', 'b'])
  assert.deepEqual(ids, ['a'])
})

test('countSelectedIds counts only ids present in the set', () => {
  const selected = selectedIdSetOf(['x', 'z', 'hidden'])
  assert.equal(countSelectedIds(['x', 'y', 'z'], selected), 2)
  assert.equal(countSelectedIds([], selected), 0)
})

test('select all / clear only affect the visible downloadable ids', () => {
  const selected = ['hidden-by-filter', 'a']
  assert.deepEqual(selectAllVisibleIds(selected, ['a', 'b', 'c']), ['hidden-by-filter', 'a', 'b', 'c'])
  assert.deepEqual(clearVisibleIds(['hidden-by-filter', 'a', 'b'], ['a', 'b', 'c']), ['hidden-by-filter'])
})

test('window at the top renders the first rows plus overscan', () => {
  const win = computeRowWindow({ scrollTop: 0, viewportHeight: 360, rowHeight: 37, rowCount: 2361, overscan: 8, headerHeight: 37 })
  assert.equal(win.start, 0)
  assert.equal(win.padTop, 0)
  // ceil((360-37)/37)+1 = 10 visible rows, plus 8 overscan
  assert.equal(win.end, 18)
  assert.equal(win.padTop + (win.end - win.start) * 37 + win.padBottom, 2361 * 37)
})

test('window in the middle keeps overscan on both sides and preserves total height', () => {
  const win = computeRowWindow({ scrollTop: 37 * 1000, viewportHeight: 360, rowHeight: 37, rowCount: 2361, overscan: 8, headerHeight: 37 })
  assert.equal(win.start, 992)
  assert.equal(win.end, 1018)
  assert.equal(win.padTop, 992 * 37)
  assert.equal(win.padBottom, (2361 - 1018) * 37)
  assert.ok(win.end - win.start < 40)
})

test('window at the bottom ends on the last row with no bottom spacer', () => {
  const rowCount = 588
  const maxScroll = rowCount * 37 + 37 - 360
  const win = computeRowWindow({ scrollTop: maxScroll, viewportHeight: 360, rowHeight: 37, rowCount, overscan: 8, headerHeight: 37 })
  assert.equal(win.end, rowCount)
  assert.equal(win.padBottom, 0)
  assert.ok(win.start < rowCount)
})

test('a stale scroll position past the end is clamped to the last rows', () => {
  const win = computeRowWindow({ scrollTop: 999999, viewportHeight: 360, rowHeight: 37, rowCount: 100, overscan: 4, headerHeight: 37 })
  assert.equal(win.end, 100)
  assert.ok(win.start < 100)
  assert.ok(win.end > win.start)
})

test('short lists and empty lists render everything', () => {
  const small = computeRowWindow({ scrollTop: 0, viewportHeight: 360, rowHeight: 37, rowCount: 5, overscan: 8 })
  assert.deepEqual(small, { start: 0, end: 5, padTop: 0, padBottom: 0 })
  const empty = computeRowWindow({ scrollTop: 50, viewportHeight: 360, rowHeight: 37, rowCount: 0 })
  assert.deepEqual(empty, { start: 0, end: 0, padTop: 0, padBottom: 0 })
})

test('negative scroll and missing viewport fall back safely', () => {
  const win = computeRowWindow({ scrollTop: -20, viewportHeight: 0, rowHeight: 37, rowCount: 500 })
  assert.equal(win.start, 0)
  assert.ok(win.end > 0 && win.end < 500)
})
