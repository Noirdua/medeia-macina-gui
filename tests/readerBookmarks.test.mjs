import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const page = fs.readFileSync(path.join(root, 'src/pages/MedeiaPage.tsx'), 'utf8')

test('opening the ebook reader passes the Hydrus hash and instance for bookmarks', () => {
  const start = page.indexOf('const openBook = useCallback(')
  assert.ok(start > 0, 'openBook exists')
  const body = page.slice(start, page.indexOf('window.open(readerUrl', start))
  assert.match(body, /readerUrl\.searchParams\.set\('hash', meta\.hash\)/)
  assert.match(body, /readerUrl\.searchParams\.set\('instance', meta\.instance\)/)
})

test('details page playback meta falls back to the details target hash', () => {
  const start = page.indexOf('const detailPlaybackMeta = {')
  const body = page.slice(start, start + 600)
  assert.match(body, /table\?\.details\?\.target\?\.hash/)
})
