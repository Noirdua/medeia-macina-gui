import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { readerTarget, setReaderTarget } from '../src/lib/readableNotes.ts'

test('PDF bookmark passes its location, page and fraction to the reader', () => {
  const entry = { location: 'epubcfi(/6/186)', label: 'Page 93', page: 93, fraction: 0.40, kind: 'pdf' }
  const params = new URLSearchParams()
  setReaderTarget(params, readerTarget(entry) || { location: "" })
  assert.equal(params.get('goto'), entry.location)
  assert.equal(params.get('goto_page'), '93')
  assert.equal(params.get('goto_fraction'), '0.4')
  assert.equal(params.get('goto_kind'), 'pdf')
  assert.equal(params.get('goto_label'), 'Page 93')
})

test('range highlights and EPUB last positions can be opened', () => {
  assert.equal(readerTarget({ location: 'epubcfi(/6/4!/4,/2,/6)' })?.location, 'epubcfi(/6/4!/4,/2,/6)')
  assert.equal(readerTarget({ location: 'epubcfi(/6/8)', fraction: 0 })?.fraction, 0)
})

test('entries without a usable CFI use page or fraction, otherwise hide the action', () => {
  assert.deepEqual(readerTarget({ location: 'start', page: 12, kind: 'pdf' }), { location: '', page: '12', kind: 'pdf' })
  assert.deepEqual(readerTarget({ location: 'start', fraction: 0.3 }), { location: '', fraction: 0.3 })
  assert.equal(readerTarget({ location: 'start' }), null)
  assert.equal(readerTarget({ location: 'unknown entry' }), null)
  assert.equal(readerTarget(null), null)
  const params = new URLSearchParams()
  setReaderTarget(params, undefined)
  assert.equal(params.toString(), '')
})

test('details view and reader opening pass the whole target', () => {
  const notes = fs.readFileSync(new URL('../src/components/ReadableNotes.tsx', import.meta.url), 'utf8')
  assert.match(notes, /open\(position\)/)
  assert.equal((notes.match(/onOpen=\{open\(item\)\}/g) || []).length, 4)
  const page = fs.readFileSync(new URL('../src/pages/MedeiaPage.tsx', import.meta.url), 'utf8')
  assert.match(page, /setReaderTarget\(readerUrl\.searchParams, goto\)/)
})
