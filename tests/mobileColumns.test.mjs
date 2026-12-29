import test from 'node:test'
import assert from 'node:assert/strict'
import {
  essentialColumnKind,
  mobileColumnIndices,
  normalizeColumnName,
  visibleColumnIndices,
} from '../src/lib/mobileColumns.ts'

test('matches essential columns case-insensitively with common aliases', () => {
  assert.equal(essentialColumnKind('Title'), 'title')
  assert.equal(essentialColumnKind('NAME'), 'title')
  assert.equal(essentialColumnKind('Tag'), 'tags')
  assert.equal(essentialColumnKind('Tags'), 'tags')
  assert.equal(essentialColumnKind('TITLE'), 'title')
  assert.equal(essentialColumnKind('file_name'), 'title')
  assert.equal(essentialColumnKind('Filename'), 'title')
  assert.equal(essentialColumnKind('File'), 'title')
  assert.equal(essentialColumnKind('file:title'), 'title')
  assert.equal(essentialColumnKind('  TAGS '), 'tags')
})

test('ignores non-essential columns, including size and extension', () => {
  for (const name of ['#', 'Instance', 'Plugin', 'Store', 'Hash', 'Source', 'Duration', 'Uploader', '', 'Size', 'File size', 'filesize', 'file_size', 'Ext', 'Extension', 'EXT.']) {
    assert.equal(essentialColumnKind(name), null, name)
  }
  assert.equal(normalizeColumnName('  File_Size '), 'file size')
})

test('keeps only Title and Tag from a Hydrus-style table in API order', () => {
  const columns = ['Title', 'Tag', 'Instance', 'Plugin', 'Size', 'Ext']
  assert.deepEqual(mobileColumnIndices(columns), [0, 1])
  assert.deepEqual(mobileColumnIndices(columns).map((i) => columns[i]), ['Title', 'Tag'])
})

test('keeps the original order when essentials appear in a different order', () => {
  const columns = ['#', 'Ext', 'Plugin', 'Size', 'Tags', 'Hash', 'Title']
  assert.deepEqual(mobileColumnIndices(columns), [4, 6])
})

test('prefers Title over Name and shows each essential once', () => {
  assert.deepEqual(mobileColumnIndices(['Name', 'Title', 'Tags', 'Tag']), [1, 3])
  assert.deepEqual(mobileColumnIndices(['Name', 'Title', 'Tags']), [1, 2])
  assert.deepEqual(mobileColumnIndices(['Name', 'Size']), [0])
  assert.deepEqual(mobileColumnIndices(['Size', 'Ext', 'Tags']), [2])
})

test('falls back to the first two columns when no essential column exists', () => {
  assert.deepEqual(mobileColumnIndices(['Artist', 'Artist ID', 'Popularity', 'Albums', 'Followers']), [0, 1])
  assert.deepEqual(mobileColumnIndices(['Region', 'CRC']), [0, 1])
  assert.deepEqual(mobileColumnIndices(['Only']), [0])
  assert.deepEqual(mobileColumnIndices(['Plugin', 'Hash', 'Size', 'Ext']), [0, 1])
  assert.deepEqual(mobileColumnIndices(['A', 'B', 'C', 'D', 'E'], 2), [0, 1])
})

test('handles empty or missing column lists', () => {
  assert.deepEqual(mobileColumnIndices([]), [])
  assert.deepEqual(mobileColumnIndices(undefined), [])
  assert.deepEqual(mobileColumnIndices(null), [])
})

test('desktop keeps every column unchanged', () => {
  const columns = ['Title', 'Tag', 'Instance', 'Plugin', 'Size', 'Ext']
  assert.deepEqual(visibleColumnIndices(columns, false), [0, 1, 2, 3, 4, 5])
  assert.deepEqual(visibleColumnIndices(columns, true), [0, 1])
})
