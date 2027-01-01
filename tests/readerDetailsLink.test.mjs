import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const page = fs.readFileSync(path.join(root, 'src/pages/MedeiaPage.tsx'), 'utf8')

test('?details=<hash>&instance= opens the item details page', () => {
  const start = page.indexOf("params.get('details')")
  assert.ok(start > 0, 'deep link reads the details parameter')
  const body = page.slice(start - 400, start + 900)
  assert.match(body, /\^\[0-9a-f\]\{64\}\$/)
  assert.match(body, /params\.get\('instance'\)/)
  assert.match(body, /openRelatedItem\(hash, instance\)/)
})
