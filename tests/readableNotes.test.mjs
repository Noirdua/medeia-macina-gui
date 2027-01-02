import test from 'node:test'
import assert from 'node:assert/strict'
import { formatNoteDate, isBookmarksNote, isScreenClipNote, parseMarkdown, placeLabel, shortHash, clipHashOf } from '../src/lib/readableNotes.ts'

test('bookmarks and screen clip notes are recognized', () => {
  assert.equal(isBookmarksNote('bookmarks', '{"version":2,"bookmarks":[]}'), true)
  assert.equal(isBookmarksNote('comment', '{"bookmarks":[]}'), false)
  assert.equal(isScreenClipNote('screen clip', '{"source":"abc"}'), true)
})

test('dates are shown in a friendly local form', () => {
  const text = formatNoteDate('2027-01-01T20:33:00Z')
  assert.match(text, /2027/)
  assert.match(text, /\d:\d\d/)
  assert.equal(formatNoteDate(''), '')
})

test('labels prefer the friendly label', () => {
  assert.equal(placeLabel({ label: 'Page 93', page: 93 }), 'Page 93')
  assert.equal(placeLabel({ page: 4 }), 'Page 4')
  assert.equal(placeLabel({ fraction: 0.4 }), '40%')
})

test('clip ids are shortened and recovered from hash', () => {
  const hash = 'a'.repeat(64)
  assert.equal(shortHash(hash), 'a'.repeat(12) + '…')
  assert.equal(clipHashOf({ hash }), hash)
  assert.equal(clipHashOf({ clip: hash }), hash)
})

test('reading notes markdown is split into blocks', () => {
  const blocks = parseMarkdown('# Reading notes\n\n## Bookmarks\n\n- Page 1 (10%)\n\n> quoted\n\ntext')
  assert.deepEqual(blocks.map((b) => b.kind), ['heading', 'heading', 'list', 'quote', 'paragraph'])
})
