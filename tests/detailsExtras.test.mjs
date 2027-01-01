import test from 'node:test'
import assert from 'node:assert/strict'
import { describeNoteJson, splitNoteLinks, relationItemLabel, thumbnailUrl } from '../src/lib/detailsExtras.ts'

test('JSON notes are pretty printed and summarized', () => {
  const info = describeNoteJson('{"version":1,"bookmarks":[{},{}],"deleted":{}}')
  assert.equal(info.isJson, true)
  assert.equal(info.summary, '2 bookmarks')
  assert.match(info.pretty, /\n  "version": 1/)
  assert.equal(describeNoteJson('just text').isJson, false)
  assert.equal(describeNoteJson('{broken').isJson, false)
})

test('note links are detected and trailing punctuation stays outside', () => {
  const parts = splitNoteLinks('see https://example.com/a?b=1. then http://x.org/p)')
  assert.deepEqual(parts.filter((p) => p.href).map((p) => p.href), ['https://example.com/a?b=1', 'http://x.org/p'])
  assert.equal(parts.map((p) => p.text).join(''), 'see https://example.com/a?b=1. then http://x.org/p)')
})

test('relation labels fall back to a short hash and thumbnails carry the token', () => {
  assert.equal(relationItemLabel({ hash: 'abcdef0123456789', title: 'My title' }), 'My title')
  assert.equal(relationItemLabel({ hash: 'abcdef0123456789abcd' }), 'abcdef012345…')
  assert.match(thumbnailUrl('http://api/', 'tok', 'rpi', 'abc'), /\/details\/thumbnail\?instance=rpi&hash=abc&token=tok$/)
})

test('bookmark summaries count screen clips separately from notes', () => {
  const body = JSON.stringify({ version: 2, bookmarks: [], annotations: [{ type: 'note' }, { type: 'highlight' }, { type: 'clip' }] })
  assert.equal(describeNoteJson(body).summary, '0 bookmarks, 1 note, 1 highlight, 1 clip')
})
