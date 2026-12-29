import test from 'node:test'
import assert from 'node:assert/strict'
import {
  computeResultTableMaxHeight,
  RESULT_TABLE_BOTTOM_MARGIN,
  RESULT_TABLE_MIN_HEIGHT,
} from '../src/lib/resultTableLayout.ts'

test('fits the results table and card to the available viewport height', () => {
  for (const viewportHeight of [768, 1080, 1440]) {
    const height = computeResultTableMaxHeight({ viewportHeight, tableTop: 286, belowTable: 21 })
    assert.equal(viewportHeight - (286 + height + 21), RESULT_TABLE_BOTTOM_MARGIN)
  }
})

test('shrinks the table when controls above it grow', () => {
  const base = { viewportHeight: 1080, tableTop: 233, belowTable: 21 }
  assert.equal(
    computeResultTableMaxHeight(base) - computeResultTableMaxHeight({ ...base, tableTop: 386 }),
    153,
  )
})

test('rounds down to avoid an outer scrollbar and keeps a minimum height on small screens', () => {
  assert.equal(computeResultTableMaxHeight({ viewportHeight: 1080, tableTop: 286.4, belowTable: 21 }), 760)
  assert.equal(computeResultTableMaxHeight({ viewportHeight: 480, tableTop: 286, belowTable: 21 }), RESULT_TABLE_MIN_HEIGHT)
  assert.equal(computeResultTableMaxHeight({
    viewportHeight: 1000, tableTop: 200, belowTable: 20, bottomMargin: 16, minHeight: 250,
  }), 764)
})
