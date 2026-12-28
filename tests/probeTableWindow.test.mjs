import test from 'node:test'
import assert from 'node:assert/strict'
import {
  RESULT_TABLE_WINDOW_THRESHOLD,
  averageMeasuredHeight,
  buildRowOffsets,
  computeRowWindow,
  computeVariableRowWindow,
  shouldWindowResultRows,
} from '../src/lib/probeTableWindow.ts'

test('window at the top starts at 0 and includes visible rows plus overscan', () => {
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

test('shouldWindowResultRows keeps <= 1000 rows unwindowed and virtualizes > 1000 rows', () => {
  assert.equal(RESULT_TABLE_WINDOW_THRESHOLD, 1000)
  assert.equal(shouldWindowResultRows(0), false)
  assert.equal(shouldWindowResultRows(500), false)
  assert.equal(shouldWindowResultRows(600), false)
  assert.equal(shouldWindowResultRows(1000), false)
  assert.equal(shouldWindowResultRows(1001), true)
  assert.equal(shouldWindowResultRows(2500), true)
  assert.equal(shouldWindowResultRows(100, 50), true)
  assert.equal(shouldWindowResultRows(50, 50), false)
})

test('averageMeasuredHeight averages positive measured values and falls back when empty', () => {
  assert.equal(averageMeasuredHeight([], 76), 76)
  assert.equal(averageMeasuredHeight([0, 0, undefined], 76), 76)
  assert.equal(averageMeasuredHeight([80, 0, 120, undefined, 100], 76), 100)
})

test('buildRowOffsets computes prefix sums using measured heights and fallback', () => {
  const offsets = buildRowOffsets(5, [70, 0, 110, undefined, 90], 80)
  assert.deepEqual(Array.from(offsets), [0, 70, 150, 260, 340, 430])
})

test('computeVariableRowWindow aligns variable-height rows and preserves total height', () => {
  const heights = Array.from({ length: 2000 }, (_, i) => 70 + (i % 4) * 20)
  const offsets = buildRowOffsets(heights.length, heights, 80)
  const total = offsets[heights.length]
  const viewportHeight = 600
  const headerHeight = 38
  const overscanPx = 800

  for (const scrollTop of [0, 15000, 80000, total]) {
    const win = computeVariableRowWindow({
      scrollTop,
      viewportHeight,
      rowCount: heights.length,
      offsets,
      overscanPx,
      headerHeight,
    })
    assert.ok(win.start >= 0 && win.start < win.end && win.end <= heights.length)
    const renderedHeight = offsets[win.end] - offsets[win.start]
    assert.equal(Math.round(win.padTop + renderedHeight + win.padBottom), Math.round(total))
    const clampedTop = Math.min(scrollTop, Math.max(0, total + headerHeight - viewportHeight))
    const viewBottom = clampedTop + viewportHeight - headerHeight
    // Rendered slice must fully cover the visible viewport with no blank gap
    assert.ok(offsets[win.start] <= clampedTop, `start offset ${offsets[win.start]} > scrollTop ${clampedTop}`)
    assert.ok(offsets[win.end] >= Math.min(total, viewBottom), `end offset ${offsets[win.end]} < viewBottom ${viewBottom}`)
  }
})

test('computeVariableRowWindow handles empty and short lists cleanly', () => {
  const emptyOffsets = buildRowOffsets(0, [], 76)
  assert.deepEqual(
    computeVariableRowWindow({ scrollTop: 0, viewportHeight: 560, rowCount: 0, offsets: emptyOffsets }),
    { start: 0, end: 0, padTop: 0, padBottom: 0 },
  )
  const shortOffsets = buildRowOffsets(3, [80, 90, 100], 80)
  assert.deepEqual(
    computeVariableRowWindow({ scrollTop: 0, viewportHeight: 560, rowCount: 3, offsets: shortOffsets, overscanPx: 600, headerHeight: 38 }),
    { start: 0, end: 3, padTop: 0, padBottom: 0 },
  )
})
