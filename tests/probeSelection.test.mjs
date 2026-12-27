import test from 'node:test'
import assert from 'node:assert/strict'
import {
  probeAllowsMultiSelect,
  probeDownloadUrlArgs,
  probeRowDownloadUrls,
} from '../src/lib/probeSelection.ts'

const audioRows = [
  { id: 'live:set 1.flac', label: 'set 1.flac', url: 'https://archive.org/download/live/set%201.flac', kind: 'audio' },
  { id: 'live:set 2.flac', label: 'set 2.flac', url: 'https://archive.org/download/live/set%202.flac', kind: 'audio' },
  { id: 'live:set 1.mp3', label: 'set 1.mp3', url: 'https://archive.org/download/live/set%201.mp3', kind: 'audio' },
]

test('explicit selection_mode multiple enables multi-select', () => {
  assert.equal(probeAllowsMultiSelect({ plugin: 'archiveorg', selection_mode: 'multiple' }, audioRows), true)
})

test('explicit selection_mode single keeps single-select even with distinct urls', () => {
  assert.equal(probeAllowsMultiSelect({ plugin: 'archiveorg', selection_mode: 'single' }, audioRows), false)
})

test('fallback enables multi-select for non-YouTube probes with distinct direct urls', () => {
  assert.equal(probeAllowsMultiSelect({ plugin: 'archiveorg' }, audioRows), true)
})

test('fallback ignores a Borrow row beside distinct file rows', () => {
  const rows = [{ id: '__borrow__', kind: 'borrow', label: 'Borrow & download via Archive.org' }, ...audioRows]
  assert.equal(probeAllowsMultiSelect({ plugin: 'archiveorg' }, rows), true)
})

test('fallback stays single-select when urls are missing or duplicated', () => {
  assert.equal(probeAllowsMultiSelect({ plugin: 'libgen' }, [
    { id: 'a', url: 'https://example.test/a' },
    { id: 'b' },
  ]), false)
  assert.equal(probeAllowsMultiSelect({ plugin: 'libgen' }, [
    { id: 'a', url: 'https://example.test/same' },
    { id: 'b', url: 'https://example.test/same' },
  ]), false)
  assert.equal(probeAllowsMultiSelect({ plugin: 'archiveorg' }, [audioRows[0]]), false)
})

test('YouTube format picking and playlists stay single-select', () => {
  const formats = [
    { id: '137', url: 'https://rr1.googlevideo.com/videoplayback?itag=137' },
    { id: '136', url: 'https://rr1.googlevideo.com/videoplayback?itag=136' },
  ]
  assert.equal(probeAllowsMultiSelect({ plugin: 'ytdlp', extractor: 'youtube' }, formats), false)
  assert.equal(probeAllowsMultiSelect({ plugin: 'ytdlp' }, formats), false)
  assert.equal(probeAllowsMultiSelect({ plugin: 'archiveorg', url: 'https://www.youtube.com/watch?v=abc' }, formats), false)
  assert.equal(probeAllowsMultiSelect({ plugin: 'archiveorg', playlist: true, selection_mode: 'multiple' }, audioRows), false)
})

test('download url args repeat -url for every distinct downloadable row', () => {
  const rows = [
    { id: '__borrow__', kind: 'borrow' },
    ...audioRows,
    { id: 'dup', url: audioRows[0].url },
    { id: '__screenshot__', kind: 'screenshot', url: 'https://example.test/page' },
  ]
  const urls = probeRowDownloadUrls(rows)
  assert.deepEqual(urls, audioRows.map((row) => row.url))
  assert.deepEqual(probeDownloadUrlArgs(urls), [
    '-url', audioRows[0].url,
    '-url', audioRows[1].url,
    '-url', audioRows[2].url,
  ])
})
