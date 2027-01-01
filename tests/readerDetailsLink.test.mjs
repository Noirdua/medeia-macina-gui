import { currentGuiUrl, parseDetailsLink } from '../src/lib/readerGui.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const page = fs.readFileSync(path.join(root, 'src/pages/MedeiaPage.tsx'), 'utf8')

test('?details=<hash>&instance= opens the item details page', () => {
  const start = page.indexOf('parseDetailsLink(window.location.search)')
  assert.ok(start > 0, 'deep link reads the details parameter')
  const body = page.slice(start, start + 1200)
  assert.match(body, /openRelatedItem\(hash, instance\)/)
})

test('the reader receives the GUI base URL without query credentials', () => {
  assert.equal(currentGuiUrl({ origin: 'http://192.168.1.20:5174', pathname: '/' }), 'http://192.168.1.20:5174/')
  assert.equal(currentGuiUrl({ origin: 'https://desktop.tail1234.ts.net', pathname: '/medeia/index.html' }), 'https://desktop.tail1234.ts.net/medeia/')
  assert.match(page, /readerUrl\.searchParams\.set\('gui', currentGuiUrl\(\)\)/)
})

test('details links parse the hash and instance', () => {
  const hash = 'a'.repeat(64)
  assert.deepEqual(parseDetailsLink('?details=' + hash.toUpperCase() + '&instance=rpi'), { hash, instance: 'rpi' })
  assert.equal(parseDetailsLink('?details=invalid'), null)
})
