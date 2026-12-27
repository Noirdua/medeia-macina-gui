import test from 'node:test'
import assert from 'node:assert/strict'
import {
  formatProbeSizeTotal,
  formatProbeTotalBytes,
  parseSizeText,
  probeRowSizeBytes,
  sumProbeRowSizes,
} from '../src/lib/probeSize.ts'

const KB = 1024
const MB = 1024 ** 2
const GB = 1024 ** 3
const TB = 1024 ** 4

test('sums numeric byte sizes from probe rows', () => {
  const total = sumProbeRowSizes([{ size: 1000 }, { size: 2000 }, { size: 500 }])
  assert.deepEqual(total, { bytes: 3500, known: 3, unknown: 0, estimated: false })
})

test('reads size_bytes, filesize and filesize_approx when size is missing or zero', () => {
  assert.equal(probeRowSizeBytes({ size: 0, size_bytes: 4096 }).bytes, 4096)
  assert.equal(probeRowSizeBytes({ filesize: 2048 }).bytes, 2048)
  assert.deepEqual(probeRowSizeBytes({ filesize_approx: 3000 }), { bytes: 3000, estimated: true })
  // Numeric size wins over the fallback fields.
  assert.equal(probeRowSizeBytes({ size: 10, size_bytes: 999 }).bytes, 10)
  // Numeric strings of plain bytes are accepted.
  assert.equal(probeRowSizeBytes({ size: '12345' }).bytes, 12345)
})

test('falls back to parsing formatted size strings', () => {
  assert.equal(parseSizeText('512 B').bytes, 512)
  assert.equal(parseSizeText('12.4 MB').bytes, 12.4 * MB)
  assert.equal(parseSizeText('3GiB').bytes, 3 * GB)
  assert.equal(parseSizeText('1.5 TB').bytes, 1.5 * TB)
  assert.equal(parseSizeText('2 kb').bytes, 2 * KB)
  assert.equal(parseSizeText('1,024 KB').bytes, 1024 * KB)
  assert.equal(probeRowSizeBytes({ size: '12.4 MB' }).bytes, 12.4 * MB)
  assert.deepEqual(probeRowSizeBytes({ size: '~512 KB' }), { bytes: 512 * KB, estimated: true })
})

test('counts missing, zero and unparseable sizes as unknown', () => {
  const total = sumProbeRowSizes([
    { size: 100 },
    { size: 0 },
    {},
    { size: null },
    { size: '' },
    { size: '—' },
    { size: 'Unknown' },
    { size: '12 furlongs' },
    { size: -5 },
  ])
  assert.deepEqual(total, { bytes: 100, known: 1, unknown: 8, estimated: false })
})

test('marks totals that include estimated sizes', () => {
  const total = sumProbeRowSizes([{ size: MB, size_estimated: true }, { size: MB }])
  assert.equal(total.estimated, true)
  assert.equal(formatProbeSizeTotal(total), '~2.0 MB')
})

test('formats totals in B, KB, MB, GB and TB like the table', () => {
  assert.equal(formatProbeTotalBytes(512), '512 B')
  assert.equal(formatProbeTotalBytes(1.5 * KB), '1.5 KB')
  assert.equal(formatProbeTotalBytes(12.44 * MB), '12 MB')
  assert.equal(formatProbeTotalBytes(250 * MB), '250 MB')
  assert.equal(formatProbeTotalBytes(4.25 * GB), '4.3 GB')
  assert.equal(formatProbeTotalBytes(18.44 * GB), '18 GB')
  assert.equal(formatProbeTotalBytes(2.5 * TB), '2.5 TB')
  assert.equal(formatProbeTotalBytes(1023.99 * MB), '1.0 GB')
})

test('summary text shows size, unknown count, or size unknown', () => {
  assert.equal(formatProbeSizeTotal(sumProbeRowSizes([])), '')
  assert.equal(formatProbeSizeTotal(sumProbeRowSizes(Array.from({ length: 2347 }, () => ({ size: 8 * MB })))), '18 GB')
  assert.equal(
    formatProbeSizeTotal(sumProbeRowSizes([{ size: 9 * GB }, { size: 0 }, { size: 0 }, {}])),
    '9.0 GB, 3 unknown',
  )
  assert.equal(formatProbeSizeTotal(sumProbeRowSizes([{ size: 0 }, {}])), 'size unknown')
})
